import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, QueryFailedError, Repository, SelectQueryBuilder } from 'typeorm';
import { SemesterEntity, SEMESTERS_NO_OVERLAP } from '../entities/semester.entity';
import { IEditSemesterModel } from '../models/edit-semester.model';
import { ICreateSemesterModel } from '../models/create-semester.model';
import { IGetSemestersFiltersModel } from '../models/get-semesters-filters-model';
import { ISemesterListItemModel } from '../models/semester-list-item.model';
import { SemestersMapper } from '../mappers/semesters.mapper';
import { ISemesterItemModel } from '../models/semester-item.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { ISemesterDictionaryItem } from '../models/semester-dictionary-item.model';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { SemesterResolver } from './semester-resolver.service';
import { ILessonsSampleModel, ISemesterPreviewModel, ISemesterPreviewRequestModel } from '../models/semester-preview.model';
import { ISemesterDeleteResultModel, ISemesterSaveResultModel } from '../models/semester-save-result.model';
import { IAttachLessonsModel } from '../models/attach-lessons.model';
import { IEditSemesterPeriodsModel, ISemesterPeriodModel } from '../models/semester-period.model';
import { AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { SEMESTER_LESSONS_SAMPLE_SIZE } from '../semester.constants';
import { CacheService } from 'src/shared/cache/cache.service';
import { CACHE_KEYS, DICTIONARY_CACHE_TTL_MS } from 'src/shared/cache/cache-keys';

const PG_EXCLUSION_VIOLATION = '23P01';

const EMPTY_SAMPLE: ILessonsSampleModel = { items: [], count: 0, };

/**
 * One semester at a time: the service checks overlaps before writing (409 with the conflicting semester),
 * the `semesters_no_overlap` constraint guards against races. Lessons belong to a semester by association,
 * a lesson's day (SCHEDULE_TZ) matters only for attaching and previews.
 */
@Injectable()
export class SemestersService {
  constructor(
    private readonly semestersMapper: SemestersMapper,
    private readonly semesterResolver: SemesterResolver,
    @InjectRepository(SemesterEntity)
    private semestersRepository: Repository<SemesterEntity>,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    private readonly cache: CacheService,
  ) {}

  async getSemesterDictionary(): Promise<ISemesterDictionaryItem[]> {
    return await this.cache.getOrSet(CACHE_KEYS.dictionaries.semesters, async () => {
      const semesters = await this.semestersRepository.find({
        order: { dateFrom: 'ASC', id: 'ASC', },
      });
      return semesters.map(
        (s) => this.semestersMapper.entityToDictionaryItem(s),
      );
    }, DICTIONARY_CACHE_TTL_MS);
  }

  async getAll(params: IGetSemestersFiltersModel): Promise<IGenericListPayloadResponse<ISemesterListItemModel>> {
    const { page, pageSize, dateFrom, dateTo, search, } = params;
    const semQb = this.semestersRepository
      .createQueryBuilder('sem')
      .orderBy('sem.dateFrom', 'ASC')
      .addOrderBy('sem.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (dateFrom) {
      semQb.andWhere('sem.dateTo >= :dateFrom', { dateFrom, });
    }
    if (dateTo) {
      semQb.andWhere('sem.dateFrom <= :dateTo', { dateTo, });
    }
    if (search) {
      semQb.andWhere('sem.name ILIKE :search', { search: `%${search}%`, });
    }

    const [semestersData, total,] = await semQb.getManyAndCount();
    const lessonsCounts = await this.countLessons(semestersData.map((semester) => semester.id));

    return {
      items: semestersData.map(
        (s) => this.semestersMapper.entityToListItem(s, lessonsCounts.get(s.id) ?? 0),
      ),
      meta: { count: total, },
    };
  }

  async getById(semesterId: string): Promise<ISemesterItemModel> {
    return this.semestersMapper.entityToItem(await this.findOrFail(this.semestersRepository.manager, semesterId));
  }

  async getCurrent(): Promise<ISemesterItemModel | null> {
    const today = this.semesterResolver.today();
    const semester = await this.semestersRepository
      .createQueryBuilder('sem')
      .where('sem.dateFrom <= :today AND sem.dateTo >= :today', { today, })
      .orderBy('sem.dateFrom', 'ASC')
      .getOne();
    return semester ? this.semestersMapper.entityToItem(semester) : null;
  }

  async preview({ semesterId, dateFrom, dateTo, }: ISemesterPreviewRequestModel): Promise<ISemesterPreviewModel> {
    if (semesterId) {
      await this.findOrFail(this.semestersRepository.manager, semesterId);
    }
    const overlaps = await this.findOverlapping(this.semestersRepository.manager, { dateFrom, dateTo, }, semesterId);
    const lessonsOutside = semesterId
      ? await this.sampleLessons(
        this.lessonsInPeriodQuery({ dateFrom, dateTo, }, false).andWhere('ls.semesterId = :semesterId', { semesterId, }),
      )
      : EMPTY_SAMPLE;
    const unassignedInside = await this.sampleLessons(
      this.lessonsInPeriodQuery({ dateFrom, dateTo, }, true).andWhere('ls.semesterId IS NULL'),
    );
    return {
      overlaps: overlaps.map((semester) => this.semestersMapper.entityToItem(semester)),
      lessonsOutside,
      unassignedInside,
    };
  }

  async createSemester({ name, dateFrom, dateTo, attachLessons, }: ICreateSemesterModel): Promise<ISemesterSaveResultModel> {
    return await this.invalidatingDictionary(() => this.withOverlapGuard(() => this.semestersRepository.manager.transaction(async (manager) => {
      await this.assertNoOverlap(manager, { dateFrom, dateTo, });
      const semester = await manager.save(manager.create(SemesterEntity, { name, dateFrom, dateTo, }));
      return {
        semester: this.semestersMapper.entityToItem(semester),
        attachedCount: await this.attachLessons(manager, semester, attachLessons),
      };
    })));
  }

  /** Lessons attached earlier stay attached even when they end up outside the new period */
  async editSemester({ name, dateFrom, dateTo, attachLessons, }: IEditSemesterModel, semesterId: string): Promise<ISemesterSaveResultModel> {
    return await this.invalidatingDictionary(() => this.withOverlapGuard(() => this.semestersRepository.manager.transaction(async (manager) => {
      const semester = await this.findOrFail(manager, semesterId, true);
      await this.assertNoOverlap(manager, { dateFrom, dateTo, }, semesterId);
      Object.assign(semester, { name, dateFrom, dateTo, });
      await manager.update(SemesterEntity, { id: semesterId, }, { name, dateFrom, dateTo, });
      return {
        semester: this.semestersMapper.entityToItem(semester),
        attachedCount: await this.attachLessons(manager, semester, attachLessons),
      };
    })));
  }

  /** Neighbours can move a shared boundary at once: overlaps are checked only after every row is updated */
  async editPeriods({ items, }: IEditSemesterPeriodsModel): Promise<ISemesterItemModel[]> {
    const ids = items.map((item) => item.id);
    return await this.invalidatingDictionary(() => this.withOverlapGuard(() => this.semestersRepository.manager.transaction(async (manager) => {
      await manager.query(`SET CONSTRAINTS ${SEMESTERS_NO_OVERLAP} DEFERRED`);
      const locked = await manager.find(SemesterEntity, {
        where: { id: In(ids), },
        select: { id: true, },
        lock: { mode: 'pessimistic_write', },
        order: { id: 'ASC', },
      });
      if (locked.length !== ids.length) {
        throw this.notFound();
      }
      for (const { id, dateFrom, dateTo, } of items) {
        await manager.update(SemesterEntity, { id, }, { dateFrom, dateTo, });
      }

      const conflict = await manager
        .createQueryBuilder(SemesterEntity, 'other')
        .innerJoin(SemesterEntity, 'sem', 'sem.id <> other.id AND sem.dateFrom <= other.dateTo AND other.dateFrom <= sem.dateTo')
        .where('sem.id IN (:...ids)', { ids, })
        .orderBy('other.dateFrom', 'ASC')
        .addOrderBy('other.id', 'ASC')
        .getOne();
      if (conflict) {
        throw this.overlap(conflict);
      }

      const semesters = await manager.find(SemesterEntity, { where: { id: In(ids), }, order: { dateFrom: 'ASC', id: 'ASC', }, });
      return semesters.map((semester) => this.semestersMapper.entityToItem(semester));
    })));
  }

  /** The semester's lessons stay in the schedule without a semester */
  async deleteSemester(semesterId: string): Promise<ISemesterDeleteResultModel> {
    return await this.invalidatingDictionary(() => this.semestersRepository.manager.transaction(async (manager) => {
      const semester = await this.findOrFail(manager, semesterId, true);
      const { affected, } = await manager.update(LessonEntity, { semesterId, }, { semesterId: null, });
      await manager.delete(SemesterEntity, { id: semesterId, });
      return {
        semester: this.semestersMapper.entityToItem(semester),
        detachedCount: affected ?? 0,
      };
    }));
  }

  private async invalidatingDictionary<R>(write: () => Promise<R>): Promise<R> {
    const result = await write();
    await this.cache.delete(CACHE_KEYS.dictionaries.semesters);
    return result;
  }

  private async findOrFail(manager: EntityManager, semesterId: string, lock = false): Promise<SemesterEntity> {
    const semester = await manager.findOne(SemesterEntity, {
      where: { id: semesterId, },
      ...(lock ? { lock: { mode: 'pessimistic_write', }, } as const : {}),
    });
    if (!semester) {
      throw this.notFound();
    }
    return semester;
  }

  private notFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.SemesterNotFound, 'Semester not found');
  }

  private overlap(other: SemesterEntity, field?: string): AppConflictException {
    return new AppConflictException(
      ErrorCode.SemesterOverlap,
      `The period overlaps the semester "${other.name}" (${other.dateFrom} – ${other.dateTo}): only one semester may cover a day`,
      { field, params: { name: other.name, dateFrom: other.dateFrom, dateTo: other.dateTo, }, },
    );
  }

  private async findOverlapping(manager: EntityManager, { dateFrom, dateTo, }: ISemesterPeriodModel, exceptId?: string): Promise<SemesterEntity[]> {
    const semQb = manager
      .createQueryBuilder(SemesterEntity, 'sem')
      .where('sem.dateFrom <= :dateTo AND sem.dateTo >= :dateFrom', { dateFrom, dateTo, })
      .orderBy('sem.dateFrom', 'ASC')
      .addOrderBy('sem.id', 'ASC');
    if (exceptId) {
      semQb.andWhere('sem.id <> :exceptId', { exceptId, });
    }
    return await semQb.getMany();
  }

  private async assertNoOverlap(manager: EntityManager, period: ISemesterPeriodModel, exceptId?: string): Promise<void> {
    const [first,] = await this.findOverlapping(manager, period, exceptId);
    if (first) {
      throw this.overlap(first, 'dateFrom');
    }
  }

  /** A race the pre-check missed: the constraint gives the same 409, without the other semester */
  private async withOverlapGuard<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      const driverError = error instanceof QueryFailedError
        ? error.driverError as { code?: string; constraint?: string }
        : undefined;
      if (driverError?.code === PG_EXCLUSION_VIOLATION && driverError.constraint === SEMESTERS_NO_OVERLAP) {
        throw new AppConflictException(ErrorCode.SemesterOverlap, 'The period overlaps another semester: only one semester may cover a day');
      }
      throw error;
    }
  }

  private async attachLessons(manager: EntityManager, semester: SemesterEntity, attach: IAttachLessonsModel | undefined): Promise<number> {
    if (!attach) {
      return 0;
    }
    const updateQb = manager
      .createQueryBuilder()
      .update(LessonEntity)
      .set({ semesterId: semester.id, })
      .where('"semester_id" IS NULL AND "date" IS NOT NULL')
      .andWhere(`${this.semesterResolver.dayExpression('"date"')} BETWEEN :dateFrom AND :dateTo`, {
        scheduleTz: this.semesterResolver.tz,
        dateFrom: semester.dateFrom,
        dateTo: semester.dateTo,
      });
    if (attach.mode === 'selected') {
      updateQb.andWhere('"id" IN (:...lessonIds)', { lessonIds: attach.lessonIds ?? [], });
    }
    const { affected, } = await updateQb.execute();
    return affected ?? 0;
  }

  /** Dated lessons whose day (SCHEDULE_TZ) is inside or outside the period */
  private lessonsInPeriodQuery({ dateFrom, dateTo, }: ISemesterPeriodModel, inside: boolean): SelectQueryBuilder<LessonEntity> {
    return this.lessonsRepository
      .createQueryBuilder('ls')
      .where('ls.date IS NOT NULL')
      .andWhere(`${this.semesterResolver.dayExpression('ls.date')} ${inside ? '' : 'NOT '}BETWEEN :dateFrom AND :dateTo`, {
        scheduleTz: this.semesterResolver.tz,
        dateFrom,
        dateTo,
      });
  }

  private async sampleLessons(lessonsQb: SelectQueryBuilder<LessonEntity>): Promise<ILessonsSampleModel> {
    const count = await lessonsQb.getCount();
    if (count === 0) {
      return EMPTY_SAMPLE;
    }
    const firstIds = await lessonsQb
      .select('ls.id', 'id')
      .orderBy('ls.date', 'ASC')
      .addOrderBy('ls.id', 'ASC')
      .limit(SEMESTER_LESSONS_SAMPLE_SIZE)
      .getRawMany<{ id: string }>();
    const lessons = await this.lessonsRepository.find({
      where: { id: In(firstIds.map(({ id, }) => id)), },
      relations: { lessonGroup: true, studentGroupLessons: { studentGroup: true, }, },
    });
    const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson,]));
    return {
      items: firstIds
        .map(({ id, }) => lessonsById.get(id))
        .filter((lesson): lesson is LessonEntity => !!lesson)
        .map((lesson) => this.semestersMapper.lessonToShort(lesson)),
      count,
    };
  }

  private async countLessons(semesterIds: string[]): Promise<Map<string, number>> {
    if (semesterIds.length === 0) {
      return new Map();
    }
    const rows = await this.lessonsRepository
      .createQueryBuilder('ls')
      .select('ls.semesterId', 'semesterId')
      .addSelect('COUNT(*)::int', 'lessonsCount')
      .where('ls.semesterId IN (:...semesterIds)', { semesterIds, })
      .groupBy('ls.semesterId')
      .getRawMany<{ semesterId: string; lessonsCount: number }>();
    return new Map(rows.map(({ semesterId, lessonsCount, }) => [semesterId, lessonsCount,]));
  }
}
