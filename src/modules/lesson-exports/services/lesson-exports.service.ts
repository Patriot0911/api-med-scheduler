import {
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { ICreateAdminLessonExportModel, ICreateLessonExportModel } from '../models/create-lesson-export.model';
import { LessonExportKind } from '../models/lesson-export-kind.enum';
import { LessonExportScope } from '../models/lesson-export-scope.enum';
import { TLessonExportSource } from '../models/lesson-export-source.model';
import { ILessonExportParamsModel, TNormalizedLessonExportParams } from '../models/lesson-export-params.model';
import {
  EXPORT_DEFAULT_COLUMNS,
  EXPORT_DEFAULT_LOCALE,
  EXPORT_GENERATION_DEADLINE_MS,
  XLSX_CONTENT_TYPE,
} from '../lesson-exports.constants';
import { LessonsExportDataService } from './lessons-export-data.service';
import { LessonsListRendererService } from './lessons-list-renderer.service';
import { ExportSlotsService } from './export-slots.service';
import { AppException, AppBadRequestException, AppForbiddenException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * Generates the file straight into the response; nothing is stored on the server.
 * Both export endpoints share it: slots, deadline, count and stream.
 * Every check happens before the first byte, so a refusal is still a JSON error with its status.
 */
@Injectable()
export class LessonExportsService {
  private readonly maxLessons: number;
  private readonly defaultTz: string;

  constructor(
    private readonly lessonAccessService: LessonAccessService,
    private readonly lessonsExportDataService: LessonsExportDataService,
    private readonly lessonsListRendererService: LessonsListRendererService,
    private readonly exportSlotsService: ExportSlotsService,
    configService: ConfigService,
  ) {
    this.maxLessons = configService.getOrThrow<number>('exports.maxLessons');
    this.defaultTz = configService.getOrThrow<string>('schedule.tz');
  }

  /** Teacher domain: the access rule decides first, then the scope fixes the source */
  async exportToResponse(actor: ILessonActorModel, { kind, scope, params, }: ICreateLessonExportModel, response: Response): Promise<void> {
    this.lessonAccessService.assertCanExport(actor, kind, scope);
    if (!actor.userId) {
      throw new UnauthorizedException();
    }
    await this.streamExport(actor.userId, kind, this.toSource(scope, actor), params, response);
  }

  /** Admin panel: every lesson, access is checked by the endpoint permissions */
  async exportAllToResponse(userId: string, { kind, params, }: ICreateAdminLessonExportModel, response: Response): Promise<void> {
    await this.streamExport(userId, kind, { type: 'admin', }, params, response);
  }

  private toSource(scope: LessonExportScope, actor: ILessonActorModel): TLessonExportSource {
    switch (scope) {
      case LessonExportScope.DEPARTMENT:
        return { type: 'department', actor, };
      default:
        throw new AppForbiddenException(ErrorCode.ExportNotAvailable, 'This export is not available');
    }
  }

  private async streamExport(
    userId: string,
    kind: LessonExportKind,
    source: TLessonExportSource,
    params: ILessonExportParamsModel,
    response: Response,
  ): Promise<void> {
    const abortController = new AbortController();
    let clientGone = false;
    let deadlineExceeded = false;
    const onClose = () => {
      if (!response.writableFinished) {
        clientGone = true;
        abortController.abort(new Error('Client closed the connection'));
      }
    };
    response.once('close', onClose);
    // `close` may have fired before the listener was attached
    if (this.isConnectionClosed(response)) {
      response.off('close', onClose);
      return;
    }

    const slot = this.exportSlotsService.tryAcquire(userId);
    if (!slot.acquired) {
      response.off('close', onClose);
      if (slot.reason === 'user_busy') {
        throw new AppException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.ExportInProgress, 'An export is already in progress');
      }
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.ExportsBusy, 'Too many exports in progress, try again later');
    }

    const deadlineTimer = setTimeout(() => {
      deadlineExceeded = true;
      abortController.abort(new Error('Export generation deadline exceeded'));
    }, EXPORT_GENERATION_DEADLINE_MS);
    try {
      const normalizedParams = this.normalizeParams(params);
      const lessonsCount = await this.lessonsExportDataService.countLessons(kind, source, normalizedParams);
      if (clientGone || this.isConnectionClosed(response)) {
        return;
      }
      if (deadlineExceeded) {
        throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.ExportTimeout, 'Export took too long, narrow the period or filters');
      }
      if (lessonsCount > this.maxLessons) {
        throw new AppBadRequestException(
          ErrorCode.ExportTooManyLessons,
          `Too many lessons to export: ${lessonsCount} (max ${this.maxLessons}); narrow the period or filters`,
          { params: { count: lessonsCount, max: this.maxLessons, }, },
        );
      }

      const fileName = this.buildFileName(normalizedParams);
      response.status(HttpStatus.OK).set({
        'Content-Type': XLSX_CONTENT_TYPE,
        'Content-Disposition': `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      try {
        await this.lessonsListRendererService.render(
          response,
          this.lessonsExportDataService.iterateLessons(kind, source, normalizedParams),
          normalizedParams,
          { maxLessons: this.maxLessons, signal: abortController.signal, },
        );
      } catch (error) {
        // the status is already sent: a cut connection is the only way to tell the client the file is broken
        response.destroy();
        if (!clientGone) {
          throw error;
        }
      }
    } finally {
      clearTimeout(deadlineTimer);
      response.off('close', onClose);
      slot.release();
    }
  }

  private isConnectionClosed(response: Response): boolean {
    return response.destroyed || response.req.socket.destroyed;
  }

  private normalizeParams({
    dateFrom, dateTo, search, teacherIds, studentGroupIds, groupTagIds, departmentIds, lessonGroupIds, withoutLessonGroup,
    semesterIds, lessonTypeIds, disciplineIds, visibility, columns, tz, locale,
  }: ILessonExportParamsModel): TNormalizedLessonExportParams {
    return {
      dateFrom, dateTo, search, teacherIds, studentGroupIds, groupTagIds, departmentIds, lessonGroupIds, withoutLessonGroup,
      semesterIds, lessonTypeIds, disciplineIds, visibility,
      columns: columns ?? EXPORT_DEFAULT_COLUMNS,
      tz: tz ?? this.defaultTz,
      locale: locale ?? EXPORT_DEFAULT_LOCALE,
    };
  }

  private buildFileName({ dateFrom, dateTo, tz, }: TNormalizedLessonExportParams): string {
    const format = (date: string) => dayjs(date).tz(tz).format('YYYY-MM-DD');
    return `lessons_${format(dateFrom)}_${format(dateTo)}.xlsx`;
  }
}
