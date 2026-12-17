import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { ManagedDisciplinesService } from '../services/managed-disciplines.service';
import { ManagedDisciplineMaterialsService } from '../services/managed-discipline-materials.service';
import { GetDisciplinesRequestDto } from '../dto/get-disciplines-request.dto';
import { CreateDisciplineRequestDto } from '../dto/create-discipline-request.dto';
import { EditDisciplineRequestDto } from '../dto/edit-discipline-request.dto';
import { SetDisciplineTeachersRequestDto } from '../dto/set-discipline-teachers-request.dto';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { IDisciplineDictionaryItem } from '../models/discipline-dictionary-item.model';
import { IMyDisciplineItemModel } from '../models/my-discipline-item.model';

/** Teacher domain, see DisciplineAccessService. Admins work with all disciplines through /admin/disciplines. */
@ApiTags('Disciplines')
@Controller('api/disciplines')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard)
export class DisciplinesController {
  constructor(
    private readonly managedDisciplinesService: ManagedDisciplinesService,
    private readonly managedMaterialsService: ManagedDisciplineMaterialsService,
  ) {}

  @Get()
  async getDisciplines(
    @Query() query: GetDisciplinesRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IGenericListPayloadResponse<IDisciplineListItemModel>> {
    return await this.managedDisciplinesService.getAll(query, actor);
  }

  @Get('usable')
  async getUsableDisciplines(@LessonActor() actor: ILessonActorModel): Promise<IDisciplineDictionaryItem[]> {
    return await this.managedDisciplinesService.getUsable(actor);
  }

  @Get('my')
  async getMyDisciplines(@LessonActor() actor: ILessonActorModel): Promise<IMyDisciplineItemModel[]> {
    return await this.managedMaterialsService.getMyDisciplines(actor);
  }

  @Get(':disciplineId')
  async getDiscipline(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IDisciplineItemModel> {
    return await this.managedDisciplinesService.getById(disciplineId, actor);
  }

  @Post()
  async createDiscipline(
    @Body() data: CreateDisciplineRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IDisciplineItemModel> {
    return await this.managedDisciplinesService.createDiscipline(data, actor);
  }

  @Put(':disciplineId')
  async renameDiscipline(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() data: EditDisciplineRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IDisciplineItemModel> {
    return await this.managedDisciplinesService.renameDiscipline(disciplineId, data, actor);
  }

  @Put(':disciplineId/teachers')
  async setDisciplineTeachers(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() { teacherIds, }: SetDisciplineTeachersRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IDisciplineItemModel> {
    return await this.managedDisciplinesService.setDisciplineTeachers(disciplineId, teacherIds, actor);
  }

  @Delete(':disciplineId')
  async deleteDiscipline(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IDisciplineItemModel> {
    return await this.managedDisciplinesService.deleteDiscipline(disciplineId, actor);
  }
}
