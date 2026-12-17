import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { MaterialEntity } from '../entities/material.entity';
import { MaterialDisciplineEntity } from '../entities/material-discipline.entity';
import { MaterialLessonEntity } from '../entities/material-lesson.entity';
import { MeetingMaterialEntity } from 'src/modules/meetings/entities/meeting-material.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { MaterialsMapper } from '../mappers/materials.mapper';
import { IMaterialItemModel, IMaterialLinksModel } from '../models/material-item.model';
import { IEditMaterialModel } from '../models/edit-material.model';
import { IMaterialLinkModel } from '../models/material-link.model';
import { MaterialLinkType } from '../models/material-link-type.enum';
import { IGetAdminMaterialsFiltersModel, IGetMaterialsFiltersModel } from '../models/get-materials-filters.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { toSafeHttpsHref } from 'src/shared/validation/safe-https-url.validator';
import { AppBadRequestException, AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { Permission } from 'src/shared/models/permission.enum';

export const MAX_MATERIALS_PER_AUTHOR = 500;

export type TMaterialsRestriction = (materialsQb: SelectQueryBuilder<MaterialEntity>) => void;

/** Which links the actor sees: lessons under the `ls` alias, meetings under `mtg` */
export interface IMaterialLinksRestriction {
  lessons: (linksQb: SelectQueryBuilder<MaterialLessonEntity>) => void;
  meetings: (linksQb: SelectQueryBuilder<MeetingMaterialEntity>) => void;
}

export type TMaterialsPageFilters = Omit<IGetMaterialsFiltersModel, 'scope'> & Partial<IGetAdminMaterialsFiltersModel>;

interface ILinkTarget {
  linkTable: string;
  linkColumn: string;
  targetTable: string;
  max: number;
  notFound: () => AppNotFoundException;
}

const LINK_TARGETS: Record<MaterialLinkType, ILinkTarget> = {
  [MaterialLinkType.DISCIPLINE]: {
    linkTable: 'material_disciplines',
    linkColumn: 'discipline_id',
    targetTable: 'disciplines',
    max: 200,
    notFound: () => new AppNotFoundException(ErrorCode.DisciplineNotFound, 'Discipline not found'),
  },
  [MaterialLinkType.LESSON]: {
    linkTable: 'material_lessons',
    linkColumn: 'lesson_id',
    targetTable: 'lessons',
    max: 50,
    notFound: () => new AppNotFoundException(ErrorCode.LessonNotFound, 'Lesson not found'),
  },
  [MaterialLinkType.MEETING]: {
    linkTable: 'meeting_materials',
    linkColumn: 'meeting_id',
    targetTable: 'meetings',
    max: 100,
    notFound: () => new AppNotFoundException(ErrorCode.MeetingNotFound, 'Meeting not found'),
  },
};

type TMaterialFields = Pick<MaterialEntity, 'title' | 'url' | 'description'>;

/**
 * Materials and their links without access checks: used as is by the admin endpoints and behind MaterialAccessService
 * by the teacher domain (it passes visibility as restrictions). Items come with `canEdit` and `canUnlink` true.
 */
@Injectable()
export class MaterialsService {
  constructor(
    private readonly materialsMapper: MaterialsMapper,
    @InjectRepository(MaterialEntity)
    private materialsRepository: Repository<MaterialEntity>,
    @InjectRepository(MaterialDisciplineEntity)
    private materialDisciplinesRepository: Repository<MaterialDisciplineEntity>,
    @InjectRepository(MaterialLessonEntity)
    private materialLessonsRepository: Repository<MaterialLessonEntity>,
    @InjectRepository(MeetingMaterialEntity)
    private meetingMaterialsRepository: Repository<MeetingMaterialEntity>,
  ) {}

  async getPage(
    filters: TMaterialsPageFilters,
    restrict?: TMaterialsRestriction,
    linksRestriction?: IMaterialLinksRestriction,
  ): Promise<IGenericListPayloadResponse<IMaterialItemModel>> {
    const { page, pageSize, search, disciplineIds, unlinked, notLinkedToType, notLinkedToId, authorIds, departmentIds, withoutAuthor, } = filters;
    const materialsQb = this.materialsQuery()
      .orderBy('mt.updatedAt', 'DESC')
      .addOrderBy('mt.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (search) {
      materialsQb.andWhere(new Brackets((searchQb) => {
        searchQb
          .where('mt.title ILIKE :search', { search: `%${search}%`, })
          .orWhere('mt.description ILIKE :search', { search: `%${search}%`, });
      }));
    }
    if (disciplineIds?.length) {
      materialsQb.andWhere(
        'EXISTS (SELECT 1 FROM material_disciplines fmd WHERE fmd.material_id = mt.id AND fmd.discipline_id IN (:...disciplineIds))',
        { disciplineIds, },
      );
    }
    if (unlinked) {
      for (const { linkTable, } of Object.values(LINK_TARGETS)) {
        materialsQb.andWhere(`NOT EXISTS (SELECT 1 FROM ${linkTable} ful WHERE ful.material_id = mt.id)`);
      }
    }
    if (notLinkedToType && notLinkedToId) {
      const { linkTable, linkColumn, } = LINK_TARGETS[notLinkedToType];
      materialsQb.andWhere(
        `NOT EXISTS (SELECT 1 FROM ${linkTable} fnl WHERE fnl.material_id = mt.id AND fnl.${linkColumn} = :notLinkedToId)`,
        { notLinkedToId, },
      );
    }
    if (authorIds?.length) {
      materialsQb.andWhere('mt.createdByTeacherId IN (:...authorIds)', { authorIds, });
    }
    if (departmentIds?.length) {
      materialsQb.andWhere(
        'EXISTS (SELECT 1 FROM teachers fat WHERE fat.id = mt.created_by_teacher_id AND fat.department_id IN (:...authorDepartmentIds))',
        { authorDepartmentIds: departmentIds, },
      );
    }
    if (withoutAuthor) {
      materialsQb.andWhere('mt.createdByTeacherId IS NULL');
    }
    restrict?.(materialsQb);
    const [materials, total,] = await materialsQb.getManyAndCount();
    return { items: await this.toItems(materials, linksRestriction), meta: { count: total, }, };
  }

  async getPageAsAdmin(filters: TMaterialsPageFilters, permissions: Permission[]): Promise<IGenericListPayloadResponse<IMaterialItemModel>> {
    const canEdit = this.adminCanEdit(permissions);
    const { items, meta, } = await this.getPage(filters);
    return { items: items.map((item) => this.withAdminFlags(item, canEdit)), meta, };
  }

  /** Materials linked to the target, the latest link first */
  async getLinked(
    { type, targetId, }: IMaterialLinkModel,
    restrict?: TMaterialsRestriction,
    linksRestriction?: IMaterialLinksRestriction,
  ): Promise<IMaterialItemModel[]> {
    const { linkTable, linkColumn, } = LINK_TARGETS[type];
    const materialsQb = this.materialsQuery()
      .innerJoin(linkTable, 'lnk', `lnk.material_id = mt.id AND lnk.${linkColumn} = :linkedTargetId`, { linkedTargetId: targetId, })
      .orderBy('lnk.created_at', 'DESC')
      .addOrderBy('mt.id', 'DESC');
    restrict?.(materialsQb);
    return await this.toItems(await materialsQb.getMany(), linksRestriction);
  }

  async getById(materialId: string, restrict?: TMaterialsRestriction, linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel> {
    const materialsQb = this.materialsQuery().where('mt.id = :materialId', { materialId, });
    restrict?.(materialsQb);
    const material = await materialsQb.getOne();
    if (!material) {
      throw this.notFound();
    }
    const [item,] = await this.toItems([material,], linksRestriction);
    return item;
  }

  async getByIdAsAdmin(materialId: string, permissions: Permission[]): Promise<IMaterialItemModel> {
    return this.withAdminFlags(await this.getById(materialId), this.adminCanEdit(permissions));
  }

  async findOrFail(materialId: string, restrict?: TMaterialsRestriction): Promise<MaterialEntity> {
    const materialsQb = this.materialsRepository
      .createQueryBuilder('mt')
      .select(['mt.id', 'mt.createdByTeacherId',])
      .where('mt.id = :materialId', { materialId, });
    restrict?.(materialsQb);
    const material = await materialsQb.getOne();
    if (!material) {
      throw this.notFound();
    }
    return material;
  }

  /**
   * The author row is locked, so concurrent inserts cannot exceed the per-author limit; no limit without an author (admin panel).
   * The optional link goes into the same transaction; its access rules are the caller's business.
   */
  async createMaterial(
    data: IEditMaterialModel,
    createdByTeacherId: string | null,
    link?: IMaterialLinkModel | null,
    linksRestriction?: IMaterialLinksRestriction,
  ): Promise<IMaterialItemModel> {
    const fields = this.toFields(data);
    const materialId = await this.materialsRepository.manager.transaction(async (manager) => {
      if (createdByTeacherId) {
        await manager
          .createQueryBuilder(TeacherEntity, 't')
          .select('t.id')
          .where('t.id = :createdByTeacherId', { createdByTeacherId, })
          .setLock('pessimistic_write')
          .getOne();
        if (await manager.countBy(MaterialEntity, { createdByTeacherId, }) >= MAX_MATERIALS_PER_AUTHOR) {
          throw new AppConflictException(
            ErrorCode.MaterialsLimitReached,
            `A teacher can have at most ${MAX_MATERIALS_PER_AUTHOR} materials`,
            { params: { max: MAX_MATERIALS_PER_AUTHOR, }, },
          );
        }
      }
      const material = new MaterialEntity();
      material.title = fields.title;
      material.url = fields.url;
      material.description = fields.description;
      material.createdByTeacherId = createdByTeacherId;
      const { id, } = await manager.save(material);
      if (link) {
        await this.insertLink(manager, id, link);
      }
      return id;
    });
    return await this.getById(materialId, undefined, linksRestriction);
  }

  /** Full replacement of title, url and description; the author stays */
  async editMaterial(materialId: string, data: IEditMaterialModel, linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel> {
    const { affected, } = await this.materialsRepository.update({ id: materialId, }, this.toFields(data));
    if (!affected) {
      throw this.notFound();
    }
    return await this.getById(materialId, undefined, linksRestriction);
  }

  /** The links go with it (ON DELETE CASCADE); the item is returned as it was before */
  async deleteMaterial(materialId: string, linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel> {
    const item = await this.getById(materialId, undefined, linksRestriction);
    const { affected, } = await this.materialsRepository.delete({ id: materialId, });
    if (!affected) {
      throw this.notFound();
    }
    return item;
  }

  /** Idempotent: an existing link is left as is, before the limit is checked */
  async linkMaterial(materialId: string, link: IMaterialLinkModel, linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel> {
    await this.materialsRepository.manager.transaction(async (manager) => {
      if (!await manager.existsBy(MaterialEntity, { id: materialId, })) {
        throw this.notFound();
      }
      await this.insertLink(manager, materialId, link);
    });
    return await this.getById(materialId, undefined, linksRestriction);
  }

  async assertLinkExists(materialId: string, { type, targetId, }: IMaterialLinkModel): Promise<void> {
    const { linkTable, linkColumn, } = LINK_TARGETS[type];
    const row = await this.materialsRepository.manager
      .createQueryBuilder()
      .select('1', 'found')
      .from(linkTable, 'lnk')
      .where('lnk.material_id = :materialId', { materialId, })
      .andWhere(`lnk.${linkColumn} = :targetId`, { targetId, })
      .getRawOne<{ found: number }>();
    if (!row) {
      throw this.linkNotFound();
    }
  }

  async unlinkMaterial(materialId: string, { type, targetId, }: IMaterialLinkModel, linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel> {
    if (!await this.materialsRepository.existsBy({ id: materialId, })) {
      throw this.notFound();
    }
    const { linkTable, linkColumn, } = LINK_TARGETS[type];
    const { affected, } = await this.materialsRepository.manager
      .createQueryBuilder()
      .delete()
      .from(linkTable)
      .where('material_id = :materialId', { materialId, })
      .andWhere(`${linkColumn} = :targetId`, { targetId, })
      .execute();
    if (!affected) {
      throw this.linkNotFound();
    }
    return await this.getById(materialId, undefined, linksRestriction);
  }

  private withAdminFlags(item: IMaterialItemModel, canEdit: boolean): IMaterialItemModel {
    const { disciplines, lessons, meetings, } = item.links;
    return {
      ...item,
      canEdit,
      links: {
        disciplines: disciplines.map((link) => ({ ...link, canUnlink: canEdit, })),
        lessons: lessons.map((link) => ({ ...link, canUnlink: canEdit, })),
        meetings: meetings.map((link) => ({ ...link, canUnlink: canEdit, })),
      },
      hiddenLinksCount: 0,
    };
  }

  private adminCanEdit(permissions: Permission[]): boolean {
    return permissions.includes(Permission.MANAGE_MATERIALS) || permissions.includes(Permission.ADMIN);
  }

  /** The target row is locked, so concurrent links cannot exceed the per-target limit */
  private async insertLink(manager: EntityManager, materialId: string, { type, targetId, }: IMaterialLinkModel): Promise<void> {
    const { linkTable, linkColumn, targetTable, max, notFound, } = LINK_TARGETS[type];
    const target = await manager
      .createQueryBuilder()
      .select('trg.id', 'id')
      .from(targetTable, 'trg')
      .where('trg.id = :targetId', { targetId, })
      .setLock('pessimistic_write')
      .getRawOne<{ id: string }>();
    if (!target) {
      throw notFound();
    }
    const existing = await manager
      .createQueryBuilder()
      .select('COUNT(*)::int', 'count')
      .addSelect('COALESCE(BOOL_OR(lnk.material_id = :materialId), false)', 'linked')
      .from(linkTable, 'lnk')
      .where(`lnk.${linkColumn} = :targetId`, { targetId, materialId, })
      .getRawOne<{ count: number; linked: boolean }>();
    if (existing?.linked) {
      return;
    }
    if ((existing?.count ?? 0) >= max) {
      throw new AppConflictException(
        ErrorCode.MaterialLinksLimitReached,
        `At most ${max} materials can be linked to one ${type}`,
        { params: { max, }, },
      );
    }
    switch (type) {
      case MaterialLinkType.DISCIPLINE:
        await manager.insert(MaterialDisciplineEntity, { materialId, disciplineId: targetId, });
        break;
      case MaterialLinkType.LESSON:
        await manager.insert(MaterialLessonEntity, { materialId, lessonId: targetId, });
        break;
      case MaterialLinkType.MEETING:
        await manager.insert(MeetingMaterialEntity, { materialId, meetingId: targetId, });
        break;
    }
  }

  private materialsQuery(): SelectQueryBuilder<MaterialEntity> {
    return this.materialsRepository
      .createQueryBuilder('mt')
      .leftJoinAndSelect('mt.createdByTeacher', 'creator')
      .leftJoinAndSelect('creator.user', 'creatorUser');
  }

  private async toItems(materials: MaterialEntity[], linksRestriction?: IMaterialLinksRestriction): Promise<IMaterialItemModel[]> {
    const { links, hidden, } = await this.getLinks(materials.map(({ id, }) => id), linksRestriction);
    return materials.map((material) => this.materialsMapper.entityToItem(
      material,
      links.get(material.id) ?? this.emptyLinks(),
      hidden.get(material.id) ?? 0,
    ));
  }

  /**
   * A fixed number of queries for any number of materials. With a restriction only the visible lessons and meetings
   * are loaded, the rest is counted as hidden; disciplines are always shown.
   */
  private async getLinks(
    materialIds: string[],
    restriction?: IMaterialLinksRestriction,
  ): Promise<{ links: Map<string, IMaterialLinksModel>; hidden: Map<string, number> }> {
    const links = new Map<string, IMaterialLinksModel>();
    const hidden = new Map<string, number>();
    if (materialIds.length === 0) {
      return { links, hidden, };
    }
    const lessonsQb = this.materialLessonsRepository
      .createQueryBuilder('mll')
      .innerJoinAndSelect('mll.lesson', 'ls')
      .innerJoinAndSelect('ls.lessonType', 'lt')
      .leftJoinAndSelect('ls.discipline', 'ldsc')
      .leftJoinAndSelect('ls.lessonGroup', 'lg')
      .where('mll.materialId IN (:...materialIds)', { materialIds, })
      .orderBy('ls.date', 'ASC', 'NULLS LAST')
      .addOrderBy('ls.id', 'ASC');
    const meetingsQb = this.meetingMaterialsRepository
      .createQueryBuilder('mml')
      .innerJoinAndSelect('mml.meeting', 'mtg')
      .where('mml.materialId IN (:...materialIds)', { materialIds, })
      .orderBy('mtg.date', 'ASC')
      .addOrderBy('mtg.id', 'ASC');
    if (restriction) {
      restriction.lessons(lessonsQb);
      restriction.meetings(meetingsQb);
    }
    const [disciplines, lessons, meetings, totals,] = await Promise.all([
      this.materialDisciplinesRepository
        .createQueryBuilder('mdl')
        .innerJoinAndSelect('mdl.discipline', 'dsc')
        .innerJoinAndSelect('dsc.department', 'dep')
        .where('mdl.materialId IN (:...materialIds)', { materialIds, })
        .orderBy('dsc.name', 'ASC')
        .addOrderBy('dep.name', 'ASC')
        .addOrderBy('dsc.id', 'ASC')
        .getMany(),
      lessonsQb.getMany(),
      meetingsQb.getMany(),
      restriction ? this.countLessonAndMeetingLinks(materialIds) : Promise.resolve(new Map<string, number>()),
    ]);
    const linksOf = (materialId: string): IMaterialLinksModel => {
      const existing = links.get(materialId);
      if (existing) {
        return existing;
      }
      const created = this.emptyLinks();
      links.set(materialId, created);
      return created;
    };
    disciplines.forEach((row) => linksOf(row.materialId).disciplines.push(this.materialsMapper.disciplineToLink(row)));
    lessons.forEach((row) => linksOf(row.materialId).lessons.push(this.materialsMapper.lessonToLink(row)));
    meetings.forEach((row) => linksOf(row.materialId).meetings.push(this.materialsMapper.meetingToLink(row)));
    for (const [materialId, total,] of totals) {
      const visible = links.get(materialId);
      hidden.set(materialId, total - (visible ? visible.lessons.length + visible.meetings.length : 0));
    }
    return { links, hidden, };
  }

  private async countLessonAndMeetingLinks(materialIds: string[]): Promise<Map<string, number>> {
    const rows: { materialId: string; linksCount: number }[] = await this.materialsRepository.manager.query(
      `SELECT lnk.material_id AS "materialId", COUNT(*)::int AS "linksCount"
      FROM (
        SELECT material_id FROM material_lessons WHERE material_id = ANY($1::uuid[])
        UNION ALL SELECT material_id FROM meeting_materials WHERE material_id = ANY($1::uuid[])
      ) lnk
      GROUP BY lnk.material_id`,
      [materialIds,],
    );
    return new Map(rows.map(({ materialId, linksCount, }) => [materialId, linksCount,]));
  }

  private emptyLinks(): IMaterialLinksModel {
    return { disciplines: [], lessons: [], meetings: [], };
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

  private linkNotFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.MaterialLinkNotFound, 'The material is not linked to this target');
  }

  private notFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.MaterialNotFound, 'Material not found');
  }
}
