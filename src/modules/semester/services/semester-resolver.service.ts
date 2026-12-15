import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { SemesterEntity } from '../entities/semester.entity';

dayjs.extend(utc);
dayjs.extend(timezone);

/** The calendar day of a moment in the schedule time zone (SCHEDULE_TZ) and the semester covering it */
@Injectable()
export class SemesterResolver {
  readonly tz: string;

  constructor(
    @InjectRepository(SemesterEntity)
    private semestersRepository: Repository<SemesterEntity>,
    configService: ConfigService,
  ) {
    this.tz = configService.getOrThrow<string>('schedule.tz');
  }

  toDay(date: Date): string {
    return dayjs(date).tz(this.tz).format('YYYY-MM-DD');
  }

  today(): string {
    return this.toDay(new Date());
  }

  /** SQL for the schedule day of a timestamptz column; binds `:scheduleTz` */
  dayExpression(column: string): string {
    return `(${column} AT TIME ZONE :scheduleTz)::date`;
  }

  /** The semester id covering the day of each date, or null; one query for all dates */
  async resolve(dates: Date[]): Promise<(string | null)[]> {
    if (dates.length === 0) {
      return [];
    }
    const days = dates.map((date) => this.toDay(date));
    const sortedDays = [...days,].sort();
    const semesters = await this.semestersRepository
      .createQueryBuilder('sem')
      .where('sem.dateTo >= :firstDay AND sem.dateFrom <= :lastDay', { firstDay: sortedDays[0], lastDay: sortedDays[sortedDays.length - 1], })
      .getMany();
    return days.map((day) => semesters.find((semester) => semester.dateFrom <= day && day <= semester.dateTo)?.id ?? null);
  }
}
