import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { StudentGroupEntity } from 'src/modules/student-groups/entities/student-group.entity';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { LessonScope } from 'src/modules/lesson/models/lesson-scope.enum';
import { SemestersService } from 'src/modules/semester/services/semesters.service';
import { ISemesterItemModel } from 'src/modules/semester/models/semester-item.model';
import { IGetOverviewStatsModel } from '../models/get-overview-stats.model';
import { IOverviewNextLessonModel, IOverviewPersonalStatsModel, IOverviewStatsModel } from '../models/overview-stats.model';
import { StatsMapper } from '../mappers/stats.mapper';

dayjs.extend(utc);
dayjs.extend(timezone);

interface IPeriod {
  from: Date;
  to: Date;
}

interface IOverviewBounds {
  now: Date;
  week: IPeriod;
  today: IPeriod;
}

const DAY_FORMAT = 'YYYY-MM-DD';

/** General counters ignore lesson visibility; personal ones are computed per role, each with its own scope */
@Injectable()
export class StatsService {
  private readonly defaultTz: string;

  constructor(
    private readonly semestersService: SemestersService,
    private readonly lessonAccessService: LessonAccessService,
    private readonly statsMapper: StatsMapper,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    @InjectRepository(StudentGroupEntity)
    private studentGroupsRepository: Repository<StudentGroupEntity>,
    configService: ConfigService,
  ) {
    this.defaultTz = configService.getOrThrow<string>('schedule.tz');
  }

  async getOverview(actor: ILessonActorModel, { tz, }: IGetOverviewStatsModel): Promise<IOverviewStatsModel> {
    const bounds = this.bounds(tz ?? this.defaultTz);
    const [{ currentSemester, semesterLessons, }, studentGroups, teaching, studying,] = await Promise.all([
      this.getSemesterStats(),
      this.studentGroupsRepository.count(),
      actor.teacherId ? this.getPersonalStats(actor, LessonScope.TEACHING, bounds) : null,
      actor.studentGroupId ? this.getPersonalStats(actor, LessonScope.STUDYING, bounds) : null,
    ]);
    return {
      currentSemester,
      semesterLessons,
      studentGroups,
      personal: { teaching, studying, },
    };
  }

  private async getSemesterStats(): Promise<{ currentSemester: ISemesterItemModel | null; semesterLessons: number | null }> {
    const currentSemester = await this.semestersService.getCurrent();
    const semesterLessons = currentSemester
      ? await this.lessonsRepository.count({ where: { semesterId: currentSemester.id, }, })
      : null;
    return { currentSemester, semesterLessons, };
  }

  private async getPersonalStats(actor: ILessonActorModel, scope: LessonScope, { now, week, today, }: IOverviewBounds): Promise<IOverviewPersonalStatsModel> {
    const [nextLesson, weekLessons, todayLessons,] = await Promise.all([
      this.getNextLesson(actor, scope, now),
      this.countInPeriod(actor, scope, week),
      this.countInPeriod(actor, scope, today),
    ]);
    return { nextLesson, weekLessons, todayLessons, };
  }

  private async getNextLesson(actor: ILessonActorModel, scope: LessonScope, now: Date): Promise<IOverviewNextLessonModel | null> {
    const lesson = await this.scopedLessonsQuery(actor, scope)
      .select(['ls.id', 'ls.name', 'ls.date', 'ls.duration',])
      .andWhere('ls.date > :now', { now, })
      .orderBy('ls.date', 'ASC')
      .addOrderBy('ls.id', 'ASC')
      .limit(1)
      .getOne();
    return lesson ? this.statsMapper.lessonToNextLesson(lesson) : null;
  }

  private async countInPeriod(actor: ILessonActorModel, scope: LessonScope, { from, to, }: IPeriod): Promise<number> {
    return await this.scopedLessonsQuery(actor, scope)
      .andWhere('ls.date >= :from AND ls.date < :to', { from, to, })
      .getCount();
  }

  private scopedLessonsQuery(actor: ILessonActorModel, scope: LessonScope): SelectQueryBuilder<LessonEntity> {
    return this.lessonAccessService.applyScope(this.lessonsRepository.createQueryBuilder('ls'), actor, [scope,]);
  }

  /**
   * ISO week (Monday first) and the current day in `tz`, as half-open intervals.
   * Bounds are built from calendar days, so a DST switch inside the week does not shift midnight.
   */
  private bounds(tz: string): IOverviewBounds {
    const now = new Date();
    const local = dayjs(now).tz(tz);
    const daysSinceMonday = (local.day() + 6) % 7;
    const midnight = (daysOffset: number) => dayjs.tz(local.add(daysOffset, 'day').format(DAY_FORMAT), tz).toDate();
    return {
      now,
      week: { from: midnight(-daysSinceMonday), to: midnight(7 - daysSinceMonday), },
      today: { from: midnight(0), to: midnight(1), },
    };
  }
}
