import { Injectable } from '@nestjs/common';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { MeetingEntity } from 'src/modules/meetings/entities/meeting.entity';
import { IOverviewNextLessonModel, IOverviewNextMeetingModel } from '../models/overview-stats.model';

@Injectable()
export class StatsMapper {
  lessonToNextLesson({ id, name, date, duration, }: LessonEntity): IOverviewNextLessonModel {
    return { id, name, date, duration, };
  }

  meetingToNextMeeting({ id, title, date, duration, meetingUrl, }: MeetingEntity): IOverviewNextMeetingModel {
    return { id, title, date, duration, meetingUrl: meetingUrl ?? null, };
  }
}
