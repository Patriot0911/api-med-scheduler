import { Injectable } from '@nestjs/common';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { IOverviewNextLessonModel } from '../models/overview-stats.model';

@Injectable()
export class StatsMapper {
  lessonToNextLesson({ id, name, date, duration, }: LessonEntity): IOverviewNextLessonModel {
    return { id, name, date, duration, };
  }
}
