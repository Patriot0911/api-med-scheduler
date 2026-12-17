import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import { MeetingEntity } from '../entities/meeting.entity';
import { MeetingDepartmentEntity } from '../entities/meeting-department.entity';
import { MeetingTeacherEntity } from '../entities/meeting-teacher.entity';
import { MeetingMaterialEntity } from '../entities/meeting-material.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DisciplineMaterialEntity } from 'src/modules/disciplines/entities/discipline-material.entity';
import { IMeetingParticipantsModel, MeetingsMapper } from '../mappers/meetings.mapper';
import { IMeetingItemModel } from '../models/meeting-item.model';
import { IMeetingListItemModel } from '../models/meeting-list-item.model';
import { IEditMeetingModel } from '../models/edit-meeting.model';
import { IGetAdminMeetingsFiltersModel, IGetMyMeetingsFiltersModel } from '../models/get-meetings-filters.model';
import { MAX_MEETING_DURATION } from '../dto/edit-meeting-request.dto';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { toSafeHttpsHref } from 'src/shared/validation/safe-https-url.validator';
import { AppBadRequestException, AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { Permission } from 'src/shared/models/permission.enum';

export type TMeetingsRestriction = (meetingsQb: SelectQueryBuilder<MeetingEntity>) => void;
export type TMaterialsRestriction = (materialsQb: SelectQueryBuilder<DisciplineMaterialEntity>, disciplineAlias: string) => void;

type TMeetingFields = Pick<MeetingEntity, 'title' | 'date' | 'duration' | 'meetingUrl' | 'notes'>;

interface IMeetingLinks {
  departmentIds: string[];
  teacherIds: string[];
  materialIds: string[];
}

/**
 * Meetings without access checks: used as is by the admin endpoints and behind MeetingAccessService by the teacher domain
 * (it passes the visibility and the material rules as restrictions). Items come with `canEdit` true.
 */
@Injectable()
export class MeetingsService {
  constructor(
    private readonly meetingsMapper: MeetingsMapper,
    @InjectRepository(MeetingEntity)
    private meetingsRepository: Repository<MeetingEntity>,
    @InjectRepository(MeetingDepartmentEntity)
    private meetingDepartmentsRepository: Repository<MeetingDepartmentEntity>,
    @InjectRepository(MeetingTeacherEntity)
    private meetingTeachersRepository: Repository<MeetingTeacherEntity>,
    @InjectRepository(MeetingMaterialEntity)
    private meetingMaterialsRepository: Repository<MeetingMaterialEntity>,
  ) {}

  /** Meetings that overlap `[from, to)`; the lower bound on `date` lets the date index work */
  async getInPeriod({ from, to, }: IGetMyMeetingsFiltersModel, restrict: TMeetingsRestriction): Promise<IMeetingListItemModel[]> {
    const periodFrom = new Date(from);
    const meetingsQb = this.meetingsQuery()
      .where('mtg.date < :periodTo', { periodTo: new Date(to), })
      .andWhere('mtg.date + mtg.duration * interval \'1 minute\' > :periodFrom', { periodFrom, })
      .andWhere('mtg.date > :periodIndexFrom', { periodIndexFrom: new Date(periodFrom.getTime() - MAX_MEETING_DURATION * 60_000), })
      .orderBy('mtg.date', 'ASC')
      .addOrderBy('mtg.id', 'ASC');
    restrict(meetingsQb);
    return await this.toItems(await meetingsQb.getMany());
  }

  async getPage(
    { page, pageSize, search, dateFrom, dateTo, departmentIds, }: IGetAdminMeetingsFiltersModel,
    restrict?: TMeetingsRestriction,
  ): Promise<IGenericListPayloadResponse<IMeetingListItemModel>> {
    const meetingsQb = this.meetingsQuery()
      .orderBy('mtg.date', 'DESC')
      .addOrderBy('mtg.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (search) {
      meetingsQb.andWhere('mtg.title ILIKE :search', { search: `%${search}%`, });
    }
    if (dateFrom) {
      meetingsQb.andWhere('mtg.date >= :dateFrom', { dateFrom, });
    }
    if (dateTo) {
      meetingsQb.andWhere('mtg.date <= :dateTo', { dateTo, });
    }
    if (departmentIds?.length) {
      meetingsQb.andWhere(
        'EXISTS (SELECT 1 FROM meeting_departments fmd WHERE fmd.meeting_id = mtg.id AND fmd.department_id IN (:...departmentIds))',
        { departmentIds, },
      );
    }
    restrict?.(meetingsQb);
    const [meetings, total,] = await meetingsQb.getManyAndCount();
    return { items: await this.toItems(meetings), meta: { count: total, }, };
  }

  /** Admin panel: read_meetings alone only shows meetings */
  async getPageAsAdmin(filters: IGetAdminMeetingsFiltersModel, permissions: Permission[]): Promise<IGenericListPayloadResponse<IMeetingListItemModel>> {
    const canEdit = this.adminCanEdit(permissions);
    const { items, meta, } = await this.getPage(filters);
    return { items: items.map((item) => ({ ...item, canEdit, })), meta, };
  }

  async getById(meetingId: string, restrict?: TMeetingsRestriction): Promise<IMeetingItemModel> {
    const meetingsQb = this.meetingsQuery().where('mtg.id = :meetingId', { meetingId, });
    restrict?.(meetingsQb);
    const meeting = await meetingsQb.getOne();
    if (!meeting) {
      throw this.notFound();
    }
    const [item,] = await this.toItems([meeting,]);
    return item;
  }

  async getByIdAsAdmin(meetingId: string, permissions: Permission[]): Promise<IMeetingItemModel> {
    return { ...await this.getById(meetingId), canEdit: this.adminCanEdit(permissions), };
  }

  async findOrFail(meetingId: string, restrict?: TMeetingsRestriction): Promise<MeetingEntity> {
    const meetingsQb = this.meetingsRepository
      .createQueryBuilder('mtg')
      .select(['mtg.id', 'mtg.createdByTeacherId',])
      .where('mtg.id = :meetingId', { meetingId, });
    restrict?.(meetingsQb);
    const meeting = await meetingsQb.getOne();
    if (!meeting) {
      throw this.notFound();
    }
    return meeting;
  }

  async createMeeting(data: IEditMeetingModel, createdByTeacherId: string | null, restrictMaterials?: TMaterialsRestriction): Promise<IMeetingItemModel> {
    const fields = this.toFields(data);
    const links = this.toLinks(data);
    const meetingId = await this.meetingsRepository.manager.transaction(async (manager) => {
      await this.assertParticipantsExist(manager, links);
      await this.assertMaterialsApprovable(manager, links.materialIds, null, restrictMaterials);
      const meeting = new MeetingEntity();
      meeting.title = fields.title;
      meeting.date = fields.date;
      meeting.duration = fields.duration;
      meeting.meetingUrl = fields.meetingUrl;
      meeting.notes = fields.notes;
      meeting.createdByTeacherId = createdByTeacherId;
      const { id, } = await manager.save(meeting);
      await this.insertLinks(manager, id, links);
      return id;
    });
    return await this.getById(meetingId);
  }

  /**
   * Full replacement of the fields, participants and materials; the author stays.
   * Only newly added materials are checked, so the ones already approved here stay even if the rules no longer allow them.
   */
  async editMeeting(meetingId: string, data: IEditMeetingModel, restrictMaterials?: TMaterialsRestriction): Promise<IMeetingItemModel> {
    await this.findOrFail(meetingId);
    const fields = this.toFields(data);
    const links = this.toLinks(data);
    await this.meetingsRepository.manager.transaction(async (manager) => {
      const current = await manager.find(MeetingMaterialEntity, { where: { meetingId, }, select: { materialId: true, }, });
      const currentIds = new Set(current.map(({ materialId, }) => materialId));
      const addedIds = links.materialIds.filter((materialId) => !currentIds.has(materialId));
      await this.assertParticipantsExist(manager, links);
      await this.assertMaterialsApprovable(manager, addedIds, meetingId, restrictMaterials);
      const { affected, } = await manager.update(MeetingEntity, { id: meetingId, }, {
        title: fields.title,
        date: fields.date,
        duration: fields.duration,
        meetingUrl: fields.meetingUrl,
        notes: fields.notes,
      });
      if (!affected) {
        throw this.notFound();
      }
      await manager.delete(MeetingDepartmentEntity, { meetingId, });
      await manager.delete(MeetingTeacherEntity, { meetingId, });
      await manager.delete(MeetingMaterialEntity, { meetingId, });
      await this.insertLinks(manager, meetingId, links);
    });
    return await this.getById(meetingId);
  }

  /** Participants and approvals go with it (ON DELETE CASCADE) */
  async deleteMeeting(meetingId: string): Promise<IMeetingItemModel> {
    const item = await this.getById(meetingId);
    const { affected, } = await this.meetingsRepository.delete({ id: meetingId, });
    if (!affected) {
      throw this.notFound();
    }
    return item;
  }

  private meetingsQuery(): SelectQueryBuilder<MeetingEntity> {
    return this.meetingsRepository
      .createQueryBuilder('mtg')
      .leftJoinAndSelect('mtg.createdByTeacher', 'creator')
      .leftJoinAndSelect('creator.user', 'creatorUser');
  }

  private async toItems(meetings: MeetingEntity[]): Promise<IMeetingItemModel[]> {
    const participants = await this.getParticipants(meetings.map(({ id, }) => id));
    return meetings.map((meeting) => this.meetingsMapper.entityToItem(meeting, participants.get(meeting.id) ?? this.emptyParticipants()));
  }

  /** Loaded without the visibility rules: whoever sees a meeting sees all its participants */
  private async getParticipants(meetingIds: string[]): Promise<Map<string, IMeetingParticipantsModel>> {
    const result = new Map<string, IMeetingParticipantsModel>();
    if (meetingIds.length === 0) {
      return result;
    }
    const [departments, teachers, materials,] = await Promise.all([
      this.meetingDepartmentsRepository
        .createQueryBuilder('md')
        .innerJoinAndSelect('md.department', 'dep')
        .where('md.meetingId IN (:...meetingIds)', { meetingIds, })
        .orderBy('dep.name', 'ASC')
        .addOrderBy('dep.id', 'ASC')
        .getMany(),
      this.meetingTeachersRepository
        .createQueryBuilder('mtc')
        .innerJoinAndSelect('mtc.teacher', 't')
        .innerJoinAndSelect('t.user', 'u')
        .where('mtc.meetingId IN (:...meetingIds)', { meetingIds, })
        .orderBy('u.fullName', 'ASC')
        .addOrderBy('t.id', 'ASC')
        .getMany(),
      this.meetingMaterialsRepository
        .createQueryBuilder('mm')
        .innerJoinAndSelect('mm.material', 'mt')
        .innerJoinAndSelect('mt.discipline', 'dsc')
        .innerJoinAndSelect('dsc.department', 'dep')
        .where('mm.meetingId IN (:...meetingIds)', { meetingIds, })
        .orderBy('mt.title', 'ASC')
        .addOrderBy('mt.id', 'ASC')
        .getMany(),
    ]);
    const participantsOf = (meetingId: string): IMeetingParticipantsModel => {
      const existing = result.get(meetingId);
      if (existing) {
        return existing;
      }
      const created = this.emptyParticipants();
      result.set(meetingId, created);
      return created;
    };
    departments.forEach((row) => participantsOf(row.meetingId).departments.push(this.meetingsMapper.departmentToRef(row)));
    teachers.forEach((row) => participantsOf(row.meetingId).teachers.push(this.meetingsMapper.teacherToRef(row)));
    materials.forEach((row) => participantsOf(row.meetingId).materials.push(this.meetingsMapper.materialToRef(row)));
    return result;
  }

  private emptyParticipants(): IMeetingParticipantsModel {
    return { departments: [], teachers: [], materials: [], };
  }

  private async assertParticipantsExist(manager: EntityManager, { departmentIds, teacherIds, }: IMeetingLinks): Promise<void> {
    if (departmentIds.length === 0 && teacherIds.length === 0) {
      throw new AppBadRequestException(
        ErrorCode.MeetingParticipantsRequired,
        'A meeting needs at least one participant department or teacher',
        { field: 'teacherIds', },
      );
    }
    if (departmentIds.length > 0 && await manager.count(DepartmentEntity, { where: { id: In(departmentIds), }, }) !== departmentIds.length) {
      throw new AppBadRequestException(ErrorCode.DepartmentsNotFound, 'Some of the meeting departments do not exist', { field: 'departmentIds', });
    }
    if (teacherIds.length > 0 && await manager.count(TeacherEntity, { where: { id: In(teacherIds), }, }) !== teacherIds.length) {
      throw new AppBadRequestException(ErrorCode.TeachersNotFound, 'Some of the meeting teachers do not exist', { field: 'teacherIds', });
    }
  }

  /**
   * Existence (and, in the teacher domain, visibility) first, without telling which one failed;
   * only then whether a material is approved at another meeting — without revealing that meeting.
   */
  private async assertMaterialsApprovable(
    manager: EntityManager,
    materialIds: string[],
    meetingId: string | null,
    restrict?: TMaterialsRestriction,
  ): Promise<void> {
    if (materialIds.length === 0) {
      return;
    }
    const materialsQb = manager
      .createQueryBuilder(DisciplineMaterialEntity, 'mt')
      .innerJoin('mt.discipline', 'dsc')
      .where('mt.id IN (:...approvedMaterialIds)', { approvedMaterialIds: materialIds, });
    restrict?.(materialsQb, 'dsc');
    if (await materialsQb.getCount() !== materialIds.length) {
      throw new AppBadRequestException(ErrorCode.MaterialsNotFound, 'Some of the materials do not exist', { field: 'materialIds', });
    }
    const approvedQb = manager
      .createQueryBuilder(MeetingMaterialEntity, 'mm')
      .where('mm.materialId IN (:...approvedMaterialIds)', { approvedMaterialIds: materialIds, });
    if (meetingId) {
      approvedQb.andWhere('mm.meetingId <> :meetingId', { meetingId, });
    }
    if (await approvedQb.getExists()) {
      throw new AppConflictException(
        ErrorCode.MaterialAlreadyApproved,
        'Some of the materials are already approved at another meeting',
        { field: 'materialIds', },
      );
    }
  }

  private async insertLinks(manager: EntityManager, meetingId: string, { departmentIds, teacherIds, materialIds, }: IMeetingLinks): Promise<void> {
    if (departmentIds.length > 0) {
      await manager.insert(MeetingDepartmentEntity, departmentIds.map((departmentId) => ({ meetingId, departmentId, })));
    }
    if (teacherIds.length > 0) {
      await manager.insert(MeetingTeacherEntity, teacherIds.map((teacherId) => ({ meetingId, teacherId, })));
    }
    if (materialIds.length > 0) {
      await manager.insert(MeetingMaterialEntity, materialIds.map((materialId) => ({ meetingId, materialId, })));
    }
  }

  // the link is never echoed back in the message
  private toFields({ title, date, duration, meetingUrl, notes, }: IEditMeetingModel): TMeetingFields {
    const rawUrl = meetingUrl?.trim();
    const href = rawUrl ? toSafeHttpsHref(rawUrl) : null;
    if (rawUrl && !href) {
      throw new AppBadRequestException(ErrorCode.InvalidUrl, 'The link must be an https URL without credentials', { field: 'meetingUrl', });
    }
    return {
      title: title.trim(),
      date,
      duration,
      meetingUrl: href,
      notes: notes?.trim() || null,
    };
  }

  private toLinks({ departmentIds, teacherIds, materialIds, }: IEditMeetingModel): IMeetingLinks {
    return {
      departmentIds: [...new Set(departmentIds ?? []),],
      teacherIds: [...new Set(teacherIds ?? []),],
      materialIds: [...new Set(materialIds ?? []),],
    };
  }

  private adminCanEdit(permissions: Permission[]): boolean {
    return permissions.includes(Permission.MANAGE_MEETINGS) || permissions.includes(Permission.ADMIN);
  }

  private notFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.MeetingNotFound, 'Meeting not found');
  }
}
