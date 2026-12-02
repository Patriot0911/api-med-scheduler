import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { CurrentUser } from 'src/modules/auth/decorator/current-user.decorator';
import type { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';
import { Permission } from 'src/shared/models/permission.enum';
import { CreateAdminLessonExportRequestDto } from '../dto/create-admin-lesson-export-request.dto';
import { LessonExportsService } from '../services/lesson-exports.service';
import { UserThrottlerGuard } from '../guards/user-throttler.guard';
import { XLSX_CONTENT_TYPE } from '../lesson-exports.constants';

/** Admin panel: every lesson, whatever its visibility, teachers or department */
@ApiTags('Admin: Lesson exports')
@Controller('api/admin/lessons/exports')
export class AdminLessonExportsController {
  constructor(
    private readonly lessonExportsService: LessonExportsService,
  ) {}

  @Post()
  @ApiBearerAuth()
  @ApiProduces(XLSX_CONTENT_TYPE)
  @UseGuards(JwtAccessGuard, PermissionsGuard, UserThrottlerGuard)
  @Permissions(Permission.READ_LESSONS, Permission.MANAGE_LESSONS)
  async createExport(
    @Body() dto: CreateAdminLessonExportRequestDto,
    @CurrentUser() { sub, }: IAccessTokenPayload,
    @Res() response: Response,
  ): Promise<void> {
    await this.lessonExportsService.exportAllToResponse(sub, dto, response);
  }
}
