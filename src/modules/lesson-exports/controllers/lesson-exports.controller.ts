import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { CreateLessonExportRequestDto } from '../dto/create-lesson-export-request.dto';
import { LessonExportsService } from '../services/lesson-exports.service';
import { UserThrottlerGuard } from '../guards/user-throttler.guard';

@ApiTags('Lesson exports')
@Controller('api/lessons/exports')
export class LessonExportsController {
  constructor(
    private readonly lessonExportsService: LessonExportsService,
  ) {}

  @Post()
  @ApiBearerAuth()
  @ApiProduces('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @UseGuards(JwtAccessGuard, UserThrottlerGuard)
  async createExport(
    @Body() dto: CreateLessonExportRequestDto,
    @LessonActor() actor: ILessonActorModel,
    @Res() response: Response,
  ): Promise<void> {
    await this.lessonExportsService.exportToResponse(actor, dto, response);
  }
}
