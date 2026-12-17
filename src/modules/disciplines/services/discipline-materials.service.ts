import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DisciplineEntity } from '../entities/discipline.entity';
import { DisciplineMaterialEntity } from '../entities/discipline-material.entity';
import { MeetingMaterialEntity } from 'src/modules/meetings/entities/meeting-material.entity';
import { IMeetingApprovalModel } from 'src/modules/meetings/models/meeting-approval.model';
import { DisciplinesMapper } from '../mappers/disciplines.mapper';
import { IMaterialItemModel } from '../models/material-item.model';
import { IEditMaterialModel } from '../models/edit-material.model';
import { toSafeHttpsHref } from 'src/shared/validation/safe-https-url.validator';
import { AppBadRequestException, AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { Permission } from 'src/shared/models/permission.enum';

export const MAX_DISCIPLINE_MATERIALS = 200;

type TMaterialFields = Pick<DisciplineMaterialEntity, 'title' | 'url' | 'description'>;

/**
 * Materials of a discipline without access checks: used as is by the admin endpoints and behind DisciplineAccessService
 * by the teacher domain. A material is always looked up by the pair (id, discipline id). Items come with `canEdit` true.
 * A missing discipline is checked first, so it wins over `material-not-found`.
 */
@Injectable()
export class DisciplineMaterialsService {
  constructor(
    private readonly disciplinesMapper: DisciplinesMapper,
    @InjectRepository(DisciplineMaterialEntity)
    private materialsRepository: Repository<DisciplineMaterialEntity>,
    @InjectRepository(MeetingMaterialEntity)
    private meetingMaterialsRepository: Repository<MeetingMaterialEntity>,
  ) {}

  async getAll(disciplineId: string): Promise<IMaterialItemModel[]> {
    await this.assertDisciplineExists(disciplineId);
    const materials = await this.materialsRepository.find({
      where: { disciplineId, },
      relations: { createdByTeacher: { user: true, }, },
      order: { createdAt: 'DESC', id: 'DESC', },
    });
    const approvals = await this.getApprovals(materials.map(({ id, }) => id));
    return materials.map((material) => this.disciplinesMapper.materialToItem(material, approvals.get(material.id) ?? null));
  }

  /** Admin panel: read_disciplines alone only shows materials */
  async getAllAsAdmin(disciplineId: string, permissions: Permission[]): Promise<IMaterialItemModel[]> {
    const canEdit = permissions.includes(Permission.MANAGE_DISCIPLINES) || permissions.includes(Permission.ADMIN);
    const items = await this.getAll(disciplineId);
    return items.map((item) => ({ ...item, canEdit, }));
  }

  async getById(disciplineId: string, materialId: string): Promise<IMaterialItemModel> {
    const material = await this.materialsRepository.findOne({
      where: { id: materialId, disciplineId, },
      relations: { createdByTeacher: { user: true, }, },
    });
    if (!material) {
      throw this.notFound();
    }
    const approvals = await this.getApprovals([materialId,]);
    return this.disciplinesMapper.materialToItem(material, approvals.get(materialId) ?? null);
  }

  async findOrFail(disciplineId: string, materialId: string): Promise<DisciplineMaterialEntity> {
    await this.assertDisciplineExists(disciplineId);
    const material = await this.materialsRepository.findOne({ where: { id: materialId, disciplineId, }, });
    if (!material) {
      throw this.notFound();
    }
    return material;
  }

  /** The discipline row is locked, so concurrent inserts cannot exceed the limit */
  async createMaterial(disciplineId: string, data: IEditMaterialModel, createdByTeacherId: string | null): Promise<IMaterialItemModel> {
    const fields = this.toFields(data);
    const materialId = await this.materialsRepository.manager.transaction(async (manager) => {
      const discipline = await manager
        .createQueryBuilder(DisciplineEntity, 'dsc')
        .select('dsc.id')
        .where('dsc.id = :disciplineId', { disciplineId, })
        .setLock('pessimistic_write')
        .getOne();
      if (!discipline) {
        throw this.disciplineNotFound();
      }
      if (await manager.count(DisciplineMaterialEntity, { where: { disciplineId, }, }) >= MAX_DISCIPLINE_MATERIALS) {
        throw new AppConflictException(
          ErrorCode.MaterialsLimitReached,
          `A discipline can have at most ${MAX_DISCIPLINE_MATERIALS} materials`,
          { params: { max: MAX_DISCIPLINE_MATERIALS, }, },
        );
      }
      const material = new DisciplineMaterialEntity();
      material.disciplineId = disciplineId;
      material.title = fields.title;
      material.url = fields.url;
      material.description = fields.description;
      material.createdByTeacherId = createdByTeacherId;
      return (await manager.save(material)).id;
    });
    return await this.getById(disciplineId, materialId);
  }

  /** Full replacement of title, url and description; the author stays */
  async editMaterial(disciplineId: string, materialId: string, data: IEditMaterialModel): Promise<IMaterialItemModel> {
    const fields = this.toFields(data);
    await this.assertDisciplineExists(disciplineId);
    const { affected, } = await this.materialsRepository.update({ id: materialId, disciplineId, }, fields);
    if (!affected) {
      throw this.notFound();
    }
    return await this.getById(disciplineId, materialId);
  }

  async deleteMaterial(disciplineId: string, materialId: string): Promise<IMaterialItemModel> {
    await this.assertDisciplineExists(disciplineId);
    const item = await this.getById(disciplineId, materialId);
    const { affected, } = await this.materialsRepository.delete({ id: materialId, disciplineId, });
    if (!affected) {
      throw this.notFound();
    }
    return item;
  }

  /** With the meeting id as is: the teacher domain hides it for meetings the actor does not see */
  private async getApprovals(materialIds: string[]): Promise<Map<string, IMeetingApprovalModel>> {
    if (materialIds.length === 0) {
      return new Map();
    }
    const rows = await this.meetingMaterialsRepository
      .createQueryBuilder('mm')
      .innerJoinAndSelect('mm.meeting', 'mtg')
      .where('mm.materialId IN (:...materialIds)', { materialIds, })
      .getMany();
    return new Map(rows.map(({ materialId, meeting, }) => [materialId, { meetingId: meeting.id, title: meeting.title, date: meeting.date, },]));
  }

  private toFields({ title, url, description, }: IEditMaterialModel): TMaterialFields {
    const href = toSafeHttpsHref(url.trim());
    if (!href) {
      throw new AppBadRequestException(ErrorCode.InvalidUrl, 'The link must be an https URL without credentials', { field: 'url', });
    }
    return {
      title: title.trim(),
      url: href,
      description: description?.trim() || null,
    };
  }

  private async assertDisciplineExists(disciplineId: string): Promise<void> {
    if (!await this.materialsRepository.manager.existsBy(DisciplineEntity, { id: disciplineId, })) {
      throw this.disciplineNotFound();
    }
  }

  private disciplineNotFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.DisciplineNotFound, 'Discipline not found');
  }

  private notFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.MaterialNotFound, 'Material not found');
  }
}
