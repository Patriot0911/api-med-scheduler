import { Injectable } from '@nestjs/common';
import { MaterialsService, TMaterialsRestriction } from './materials.service';
import { MaterialAccessService } from './material-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IMaterialItemModel } from '../models/material-item.model';
import { ICreateMaterialModel } from '../models/create-material.model';
import { IEditMaterialModel } from '../models/edit-material.model';
import { IMaterialLinkModel } from '../models/material-link.model';
import { IGetMaterialsFiltersModel } from '../models/get-materials-filters.model';
import { MaterialLinkType } from '../models/material-link-type.enum';
import { MaterialScope } from '../models/material-scope.enum';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';

/**
 * Materials in the teacher domain: a material the actor cannot see → 404, then the target (404 / 403) or authorship (403),
 * then the base service with the visibility restrictions, and the flags for the actor.
 */
@Injectable()
export class ManagedMaterialsService {
  constructor(
    private readonly materialsService: MaterialsService,
    private readonly materialAccessService: MaterialAccessService,
  ) {}

  async getPage(
    { scope, ...filters }: IGetMaterialsFiltersModel,
    actor: ILessonActorModel,
  ): Promise<IGenericListPayloadResponse<IMaterialItemModel>> {
    const { teacherId, } = actor;
    if (teacherId === null) {
      return { items: [], meta: { count: 0, }, };
    }
    const { items, meta, } = await this.materialsService.getPage(
      filters,
      (materialsQb) => {
        this.visibility(actor)(materialsQb);
        if (scope === MaterialScope.OWN) {
          materialsQb.andWhere('mt.createdByTeacherId = :ownTeacherId', { ownTeacherId: teacherId, });
        }
      },
      this.materialAccessService.linksRestriction(actor),
    );
    return { items: await this.materialAccessService.withFlags(actor, items), meta, };
  }

  async getById(materialId: string, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    const item = await this.materialsService.getById(materialId, this.visibility(actor), this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  /** Discipline — all linked (editing it makes them visible); lesson — only the visible ones; meeting — all linked */
  async getLinked(link: IMaterialLinkModel, actor: ILessonActorModel): Promise<IMaterialItemModel[]> {
    await this.materialAccessService.assertCanSeeTarget(actor, link);
    const items = await this.materialsService.getLinked(
      link,
      link.type === MaterialLinkType.LESSON ? this.visibility(actor) : undefined,
      this.materialAccessService.linksRestriction(actor),
    );
    return await this.materialAccessService.withFlags(actor, items);
  }

  async createMaterial({ link, ...data }: ICreateMaterialModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    this.materialAccessService.assertIsTeacher(actor);
    if (link) {
      await this.materialAccessService.assertCanLink(actor, link);
    }
    const item = await this.materialsService.createMaterial(data, actor.teacherId, link, this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  async editMaterial(materialId: string, data: IEditMaterialModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    await this.findEditable(materialId, actor);
    const item = await this.materialsService.editMaterial(materialId, data, this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  async deleteMaterial(materialId: string, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    await this.findEditable(materialId, actor);
    const item = await this.materialsService.deleteMaterial(materialId, this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  async linkMaterial(materialId: string, link: IMaterialLinkModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    await this.materialsService.findOrFail(materialId, this.visibility(actor));
    await this.materialAccessService.assertCanLink(actor, link);
    const item = await this.materialsService.linkMaterial(materialId, link, this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  async unlinkMaterial(materialId: string, link: IMaterialLinkModel, actor: ILessonActorModel): Promise<IMaterialItemModel> {
    const material = await this.materialsService.findOrFail(materialId, this.visibility(actor));
    await this.materialsService.assertLinkExists(materialId, link);
    await this.materialAccessService.assertCanUnlink(actor, material, link);
    // the actor may no longer see the material after this, the item is still returned to whoever made the change
    const item = await this.materialsService.unlinkMaterial(materialId, link, this.materialAccessService.linksRestriction(actor));
    return await this.withFlags(actor, item);
  }

  private async findEditable(materialId: string, actor: ILessonActorModel): Promise<void> {
    const material = await this.materialsService.findOrFail(materialId, this.visibility(actor));
    this.materialAccessService.assertCanEdit(actor, material);
  }

  private async withFlags(actor: ILessonActorModel, item: IMaterialItemModel): Promise<IMaterialItemModel> {
    const [flagged,] = await this.materialAccessService.withFlags(actor, [item,]);
    return flagged;
  }

  private visibility(actor: ILessonActorModel): TMaterialsRestriction {
    return (materialsQb) => this.materialAccessService.applyVisibility(materialsQb, 'mt', actor);
  }
}
