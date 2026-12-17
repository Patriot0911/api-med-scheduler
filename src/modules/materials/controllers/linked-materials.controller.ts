import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { ManagedMaterialsService } from '../services/managed-materials.service';
import { IMaterialItemModel } from '../models/material-item.model';
import { MaterialLinkType } from '../models/material-link-type.enum';

/** Teacher domain: materials linked to a discipline, lesson or meeting, see MaterialAccessService.assertCanSeeTarget */
@ApiTags('Materials')
@Controller('api')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard)
export class LinkedMaterialsController {
  constructor(
    private readonly managedMaterialsService: ManagedMaterialsService,
  ) {}

  @Get('disciplines/:disciplineId/materials')
  async getDisciplineMaterials(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel[]> {
    return await this.managedMaterialsService.getLinked({ type: MaterialLinkType.DISCIPLINE, targetId: disciplineId, }, actor);
  }

  @Get('lessons/:lessonId/materials')
  async getLessonMaterials(
    @Param('lessonId', ParseUUIDPipe) lessonId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel[]> {
    return await this.managedMaterialsService.getLinked({ type: MaterialLinkType.LESSON, targetId: lessonId, }, actor);
  }

  @Get('meetings/:meetingId/materials')
  async getMeetingMaterials(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel[]> {
    return await this.managedMaterialsService.getLinked({ type: MaterialLinkType.MEETING, targetId: meetingId, }, actor);
  }
}
