import { Injectable } from '@nestjs/common';
import { DisciplinesService } from './disciplines.service';
import { DisciplineMaterialsService } from './discipline-materials.service';
import { DisciplineAccessService } from './discipline-access.service';
import { DisciplineEntity } from '../entities/discipline.entity';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IMaterialItemModel } from '../models/material-item.model';
import { IEditMaterialModel } from '../models/edit-material.model';
import { IMyDisciplineItemModel } from '../models/my-discipline-item.model';
import { MeetingAccessService } from 'src/modules/meetings/services/meeting-access.service';

/**
 * Materials in the teacher domain: a discipline the actor cannot see → 404 `discipline-not-found`,
 * then a material of another discipline → 404, then not the author or the head → 403.
 */
@Injectable()
export class ManagedDisciplineMaterialsService {
  constructor(
    private readonly disciplinesService: DisciplinesService,
    private readonly materialsService: DisciplineMaterialsService,
    private readonly disciplineAccessService: DisciplineAccessService,
    private readonly meetingAccessService: MeetingAccessService,
  ) {}

  async getMyDisciplines(actor: ILessonActorModel): Promise<IMyDisciplineItemModel[]> {
    return actor.teacherId ? await this.disciplinesService.getByTeacher(actor.teacherId) : [];
  }

  async getAll(disciplineId: string, actor: ILessonActorModel): Promise<IMaterialItemModel[]> {
    const discipline = await this.findVisible(disciplineId, actor);
    const items = await this.withVisibleApprovals(actor, await this.materialsService.getAll(disciplineId));
    return items.map((item) => this.disciplineAccessService.withMaterialFlags(actor, discipline, item));
  }

  async createMaterial(disciplineId: string, data: IEditMaterialModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    const discipline = await this.findVisible(disciplineId, actor);
    const item = await this.materialsService.createMaterial(disciplineId, data, actor.teacherId);
    return this.disciplineAccessService.withMaterialFlags(actor, discipline, item);
  }

  async editMaterial(disciplineId: string, materialId: string, data: IEditMaterialModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    const discipline = await this.findEditable(disciplineId, materialId, actor);
    const [item,] = await this.withVisibleApprovals(actor, [await this.materialsService.editMaterial(disciplineId, materialId, data),]);
    return this.disciplineAccessService.withMaterialFlags(actor, discipline, item);
  }

  async deleteMaterial(disciplineId: string, materialId: string, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    const discipline = await this.findEditable(disciplineId, materialId, actor);
    const [item,] = await this.withVisibleApprovals(actor, [await this.materialsService.deleteMaterial(disciplineId, materialId),]);
    return this.disciplineAccessService.withMaterialFlags(actor, discipline, item);
  }

  /** The meeting title and date are shown to everyone who sees the material, its id — only if the actor sees the meeting */
  private async withVisibleApprovals(actor: ILessonActorModel, items: IMaterialItemModel[]): Promise<IMaterialItemModel[]> {
    const meetingIds = [...new Set(items.flatMap(({ approvedAt, }) => (approvedAt?.meetingId ? [approvedAt.meetingId,] : []))),];
    const visible = await this.meetingAccessService.getVisibleIds(actor, meetingIds);
    return items.map((item) => (item.approvedAt?.meetingId && !visible.has(item.approvedAt.meetingId)
      ? { ...item, approvedAt: { ...item.approvedAt, meetingId: null, }, }
      : item));
  }

  private async findVisible(disciplineId: string, actor: ILessonActorModel): Promise<DisciplineEntity> {
    const discipline = await this.disciplinesService.findOrFail(disciplineId);
    await this.disciplineAccessService.assertCanSeeMaterials(actor, discipline);
    return discipline;
  }

  private async findEditable(disciplineId: string, materialId: string, actor: ILessonActorModel): Promise<DisciplineEntity> {
    const discipline = await this.findVisible(disciplineId, actor);
    const material = await this.materialsService.findOrFail(disciplineId, materialId);
    this.disciplineAccessService.assertCanEditMaterial(actor, discipline, material);
    return discipline;
  }
}
