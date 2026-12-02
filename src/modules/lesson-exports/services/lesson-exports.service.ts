import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { ICreateLessonExportModel } from '../models/create-lesson-export.model';
import { ILessonExportParamsModel, TNormalizedLessonExportParams } from '../models/lesson-export-params.model';
import {
  EXPORT_DEFAULT_COLUMNS,
  EXPORT_DEFAULT_LOCALE,
  EXPORT_DEFAULT_TZ,
  EXPORT_GENERATION_DEADLINE_MS,
} from '../lesson-exports.constants';
import { LessonsExportDataService } from './lessons-export-data.service';
import { LessonsListRendererService } from './lessons-list-renderer.service';
import { ExportSlotsService } from './export-slots.service';

dayjs.extend(utc);
dayjs.extend(timezone);

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Generates the file straight into the response; nothing is stored on the server.
 * Every check happens before the first byte, so a refusal is still a JSON error with its status.
 */
@Injectable()
export class LessonExportsService {
  private readonly maxLessons: number;

  constructor(
    private readonly lessonAccessService: LessonAccessService,
    private readonly lessonsExportDataService: LessonsExportDataService,
    private readonly lessonsListRendererService: LessonsListRendererService,
    private readonly exportSlotsService: ExportSlotsService,
    configService: ConfigService,
  ) {
    this.maxLessons = configService.getOrThrow<number>('exports.maxLessons');
  }

  async exportToResponse(actor: ILessonActorModel, { kind, params, }: ICreateLessonExportModel, response: Response): Promise<void> {
    this.lessonAccessService.assertCanExport(actor, kind);
    if (!actor.userId) {
      throw new UnauthorizedException();
    }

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

    const slot = this.exportSlotsService.tryAcquire(actor.userId);
    if (!slot.acquired) {
      response.off('close', onClose);
      if (slot.reason === 'user_busy') {
        throw new HttpException('An export is already in progress', HttpStatus.TOO_MANY_REQUESTS);
      }
      throw new ServiceUnavailableException('Too many exports in progress, try again later');
    }

    const deadlineTimer = setTimeout(() => {
      deadlineExceeded = true;
      abortController.abort(new Error('Export generation deadline exceeded'));
    }, EXPORT_GENERATION_DEADLINE_MS);
    try {
      const normalizedParams = this.normalizeParams(params);
      const lessonsCount = await this.lessonsExportDataService.countLessons(kind, normalizedParams, actor);
      if (clientGone || this.isConnectionClosed(response)) {
        return;
      }
      if (deadlineExceeded) {
        throw new ServiceUnavailableException('Export took too long, narrow the period or filters');
      }
      if (lessonsCount > this.maxLessons) {
        throw new BadRequestException(
          `Too many lessons to export: ${lessonsCount} (max ${this.maxLessons}); narrow the period or filters`,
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
          this.lessonsExportDataService.iterateLessons(kind, normalizedParams, actor),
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
    semesterIds, visibility, columns, tz, locale,
  }: ILessonExportParamsModel): TNormalizedLessonExportParams {
    return {
      dateFrom, dateTo, search, teacherIds, studentGroupIds, groupTagIds, departmentIds, lessonGroupIds, withoutLessonGroup,
      semesterIds, visibility,
      columns: columns ?? EXPORT_DEFAULT_COLUMNS,
      tz: tz ?? EXPORT_DEFAULT_TZ,
      locale: locale ?? EXPORT_DEFAULT_LOCALE,
    };
  }

  private buildFileName({ dateFrom, dateTo, tz, }: TNormalizedLessonExportParams): string {
    const format = (date: string) => dayjs(date).tz(tz).format('YYYY-MM-DD');
    return `lessons_${format(dateFrom)}_${format(dateTo)}.xlsx`;
  }
}
