import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { ManagedDisciplineMaterialsService } from '../services/managed-discipline-materials.service';
import { EditMaterialRequestDto } from '../dto/edit-material-request.dto';
import { IMaterialItemModel } from '../models/material-item.model';

/** Teacher domain: teachers of the discipline and the head of its department, see DisciplineAccessService */
@ApiTags('Discipline materials')
@Controller('api/disciplines/:disciplineId/materials')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard)
export class DisciplineMaterialsController {
  constructor(
    private readonly managedMaterialsService: ManagedDisciplineMaterialsService,
  ) {}

  @Get()
  async getMaterials(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel[]> {
    return await this.managedMaterialsService.getAll(disciplineId, actor);
  }

  @Post()
  async createMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() data: EditMaterialRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.createMaterial(disciplineId, data, actor);
  }

  @Put(':materialId')
  async editMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() data: EditMaterialRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.editMaterial(disciplineId, materialId, data, actor);
  }

  @Delete(':materialId')
  async deleteMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.deleteMaterial(disciplineId, materialId, actor);
  }
}
