import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { StudentGroupEntity } from 'src/modules/student-groups/entities/student-group.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { StudentEntity } from 'src/modules/users/entities/student.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { MeetingEntity } from 'src/modules/meetings/entities/meeting.entity';
import { MeetingAccessService } from 'src/modules/meetings/services/meeting-access.service';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { LessonScope } from 'src/modules/lesson/models/lesson-scope.enum';
import { SemestersService } from 'src/modules/semester/services/semesters.service';
import { ISemesterItemModel } from 'src/modules/semester/models/semester-item.model';
import { IGetOverviewStatsModel } from '../models/get-overview-stats.model';
import {
  ICompletedTeachingStatsModel,
  IOverviewNextLessonModel,
  IOverviewNextMeetingModel,
  IOverviewPersonalStatsModel,
  IOverviewStatsModel,
  IOverviewStudyingStatsModel,
  IOverviewTeachingStatsModel,
} from '../models/overview-stats.model';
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
  month: IPeriod;
  year: IPeriod;
}

const DAY_FORMAT = 'YYYY-MM-DD';

/** General counters ignore lesson visibility; personal ones are computed per role, each with its own scope */
@Injectable()
export class StatsService {
  private readonly defaultTz: string;

  constructor(
    private readonly semestersService: SemestersService,
    private readonly lessonAccessService: LessonAccessService,
    private readonly meetingAccessService: MeetingAccessService,
    private readonly statsMapper: StatsMapper,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    @InjectRepository(StudentGroupEntity)
    private studentGroupsRepository: Repository<StudentGroupEntity>,
    @InjectRepository(TeacherEntity)
    private teachersRepository: Repository<TeacherEntity>,
    @InjectRepository(StudentEntity)
    private studentsRepository: Repository<StudentEntity>,
    @InjectRepository(DepartmentEntity)
    private departmentsRepository: Repository<DepartmentEntity>,
    @InjectRepository(MeetingEntity)
    private meetingsRepository: Repository<MeetingEntity>,
    configService: ConfigService,
  ) {
    this.defaultTz = configService.getOrThrow<string>('schedule.tz');
  }

  async getOverview(actor: ILessonActorModel, { tz, }: IGetOverviewStatsModel): Promise<IOverviewStatsModel> {
    const bounds = this.bounds(tz ?? this.defaultTz);
    const [{ currentSemester, semesterLessons, }, studentGroups, teachers, teaching, studying,] = await Promise.all([
      this.getSemesterStats(),
      this.studentGroupsRepository.count(),
      this.teachersRepository.count(),
      actor.teacherId ? this.getTeachingStats(actor, bounds) : null,
      actor.userId && actor.studentGroupId ? this.getStudyingStats(actor, actor.userId, actor.studentGroupId, bounds) : null,
    ]);
    return {
      currentSemester,
      semesterLessons,
      studentGroups,
      teachers,
      personal: { teaching, studying, },
    };
  }

  private async getTeachingStats(actor: ILessonActorModel, bounds: IOverviewBounds): Promise<IOverviewTeachingStatsModel> {
    const [personal, nextMeeting, department, month, year,] = await Promise.all([
      this.getPersonalStats(actor, LessonScope.TEACHING, bounds),
      this.getNextMeeting(actor, bounds.now),
      actor.departmentId ? this.departmentsRepository.findOne({ where: { id: actor.departmentId, }, select: { id: true, name: true, }, }) : null,
      this.getCompleted(actor, LessonScope.TEACHING, bounds.month, bounds.now),
      this.getCompleted(actor, LessonScope.TEACHING, bounds.year, bounds.now),
    ]);
    return {
      ...personal,
      nextMeeting,
      departmentName: department?.name ?? null,
      isHeadOfDepartment: actor.headOfDepartmentId !== null,
      completed: { month, year, },
    };
  }

  private async getStudyingStats(actor: ILessonActorModel, userId: string, studentGroupId: string, bounds: IOverviewBounds): Promise<IOverviewStudyingStatsModel> {
    const [personal, group, student, month, year,] = await Promise.all([
      this.getPersonalStats(actor, LessonScope.STUDYING, bounds),
      this.studentGroupsRepository.findOneOrFail({ where: { id: studentGroupId, }, select: { id: true, name: true, studyYear: true, }, }),
      this.studentsRepository.findOne({ where: { userId, }, select: { id: true, isGroupMonitor: true, }, }),
      this.getCompleted(actor, LessonScope.STUDYING, bounds.month, bounds.now),
      this.getCompleted(actor, LessonScope.STUDYING, bounds.year, bounds.now),
    ]);
    return {
      ...personal,
      groupName: group.name,
      studyYear: group.studyYear,
      isGroupMonitor: student?.isGroupMonitor ?? false,
      completed: {
        month: { lessons: month.lessons, },
        year: { lessons: year.lessons, },
      },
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

  private async getNextMeeting(actor: ILessonActorModel, now: Date): Promise<IOverviewNextMeetingModel | null> {
    const meetingsQb = this.meetingsRepository
      .createQueryBuilder('mtg')
      .select(['mtg.id', 'mtg.title', 'mtg.date', 'mtg.duration', 'mtg.meetingUrl',])
      .where('mtg.date > :now', { now, })
      .orderBy('mtg.date', 'ASC')
      .addOrderBy('mtg.id', 'ASC')
      .limit(1);
    const meeting = await this.meetingAccessService.applyVisibility(meetingsQb, 'mtg', actor).getOne();
    return meeting ? this.statsMapper.meetingToNextMeeting(meeting) : null;
  }

  private async countInPeriod(actor: ILessonActorModel, scope: LessonScope, { from, to, }: IPeriod): Promise<number> {
    return await this.scopedLessonsQuery(actor, scope)
      .andWhere('ls.date >= :from AND ls.date < :to', { from, to, })
      .getCount();
  }

  /** Lessons of the role that have already ended; the scope is an EXISTS predicate, so rows are not multiplied */
  private async getCompleted(actor: ILessonActorModel, scope: LessonScope, { from, to, }: IPeriod, now: Date): Promise<ICompletedTeachingStatsModel> {
    const row = await this.scopedLessonsQuery(actor, scope)
      .select('COUNT(*)', 'lessons')
      .addSelect('COALESCE(SUM(ls.duration), 0)', 'minutes')
      .andWhere('ls.date >= :from AND ls.date < :to', { from, to, })
      .andWhere('ls.date + ls.duration * interval \'1 minute\' <= :now', { now, })
      .getRawOne<{ lessons: string; minutes: string }>();
    return { lessons: Number(row?.lessons ?? 0), minutes: Number(row?.minutes ?? 0), };
  }

  private scopedLessonsQuery(actor: ILessonActorModel, scope: LessonScope): SelectQueryBuilder<LessonEntity> {
    return this.lessonAccessService.applyScope(this.lessonsRepository.createQueryBuilder('ls'), actor, [scope,]);
  }

  /**
   * ISO week (Monday first), the current day, month and year in `tz`, as half-open intervals.
   * Bounds are built from calendar days, so a DST switch inside the period does not shift midnight.
   */
  private bounds(tz: string): IOverviewBounds {
    const now = new Date();
    const local = dayjs(now).tz(tz);
    const daysSinceMonday = (local.day() + 6) % 7;
    const midnight = (daysOffset: number) => dayjs.tz(local.add(daysOffset, 'day').format(DAY_FORMAT), tz).toDate();
    const dayStart = (day: string) => dayjs.tz(day, tz).toDate();
    const monthStart = `${local.format('YYYY-MM')}-01`;
    return {
      now,
      week: { from: midnight(-daysSinceMonday), to: midnight(7 - daysSinceMonday), },
      today: { from: midnight(0), to: midnight(1), },
      month: { from: dayStart(monthStart), to: dayStart(dayjs(monthStart).add(1, 'month').format(DAY_FORMAT)), },
      year: { from: dayStart(`${local.year()}-01-01`), to: dayStart(`${local.year() + 1}-01-01`), },
    };
  }
}
