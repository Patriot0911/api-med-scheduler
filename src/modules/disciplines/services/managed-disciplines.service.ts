import { Injectable } from '@nestjs/common';
import { DisciplinesService } from './disciplines.service';
import { DisciplineAccessService } from './discipline-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { IGetDisciplinesFiltersModel } from '../models/get-disciplines-filters.model';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { IDisciplineDictionaryItem } from '../models/discipline-dictionary-item.model';
import { ICreateDisciplineModel } from '../models/create-discipline.model';
import { IEditDisciplineModel } from '../models/edit-discipline.model';
import { IMyDisciplineItemModel } from '../models/my-discipline-item.model';

/** Disciplines in the teacher domain: not a head → 403 before 404; another department's discipline → 403 after it */
@Injectable()
export class ManagedDisciplinesService {
  constructor(
    private readonly disciplinesService: DisciplinesService,
    private readonly disciplineAccessService: DisciplineAccessService,
  ) {}

  async getAll(filters: IGetDisciplinesFiltersModel, actor: ILessonActorModel): Promise<IGenericListPayloadResponse<IDisciplineListItemModel>> {
    this.disciplineAccessService.assertCanManage(actor);
    const page = await this.disciplinesService.getAll({ ...filters, departmentIds: [actor.headOfDepartmentId,], });
    return { ...page, items: page.items.map((item) => this.disciplineAccessService.withFlags(actor, item)), };
  }

  async getUsable(actor: ILessonActorModel): Promise<IDisciplineDictionaryItem[]> {
    return await this.disciplinesService.getDictionary(
      (disciplinesQb) => this.disciplineAccessService.applyUsable(disciplinesQb, 'dsc', actor),
    );
  }

  async getMyDisciplines(actor: ILessonActorModel): Promise<IMyDisciplineItemModel[]> {
    return actor.teacherId ? await this.disciplinesService.getByTeacher(actor.teacherId) : [];
  }

  async getById(disciplineId: string, actor: ILessonActorModel): Promise<IDisciplineItemModel> {
    this.disciplineAccessService.assertCanManage(actor);
    const item = await this.disciplinesService.getById(disciplineId);
    this.disciplineAccessService.assertCanEdit(actor, item);
    return this.disciplineAccessService.withFlags(actor, item);
  }

  async createDiscipline(data: ICreateDisciplineModel, actor: ILessonActorModel): Promise<IDisciplineItemModel> {
    this.disciplineAccessService.assertCanManage(actor);
    const item = await this.disciplinesService.createDiscipline(data, actor.headOfDepartmentId, actor.teacherId);
    return this.disciplineAccessService.withFlags(actor, item);
  }

  async renameDiscipline(disciplineId: string, data: IEditDisciplineModel, actor: ILessonActorModel): Promise<IDisciplineItemModel> {
    await this.assertCanEdit(disciplineId, actor);
    return this.disciplineAccessService.withFlags(actor, await this.disciplinesService.renameDiscipline(disciplineId, data));
  }

  async setDisciplineTeachers(disciplineId: string, teacherIds: string[], actor: ILessonActorModel): Promise<IDisciplineItemModel> {
    await this.assertCanEdit(disciplineId, actor);
    return this.disciplineAccessService.withFlags(actor, await this.disciplinesService.setDisciplineTeachers(disciplineId, teacherIds));
  }

  async deleteDiscipline(disciplineId: string, actor: ILessonActorModel): Promise<IDisciplineItemModel> {
    await this.assertCanEdit(disciplineId, actor);
    return this.disciplineAccessService.withFlags(actor, await this.disciplinesService.deleteDiscipline(disciplineId));
  }

  private async assertCanEdit(disciplineId: string, actor: ILessonActorModel): Promise<void> {
    this.disciplineAccessService.assertCanManage(actor);
    this.disciplineAccessService.assertCanEdit(actor, await this.disciplinesService.findOrFail(disciplineId));
  }
}
