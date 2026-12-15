import { Injectable } from '@nestjs/common';
import { SemesterEntity } from '../entities/semester.entity';
import { ISemesterItemModel } from '../models/semester-item.model';
import { ISemesterListItemModel } from '../models/semester-list-item.model';
import { ISemesterDictionaryItem } from '../models/semester-dictionary-item.model';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { ISemesterLessonShortModel } from '../models/semester-preview.model';

@Injectable()
export class SemestersMapper {
  entityToDictionaryItem(entity: SemesterEntity): ISemesterDictionaryItem {
    return this.entityToItem(entity);
  }

  entityToListItem(entity: SemesterEntity, lessonsCount: number): ISemesterListItemModel {
    return { ...this.entityToItem(entity), lessonsCount, };
  }

  entityToItem(entity: SemesterEntity): ISemesterItemModel {
    const { dateFrom, dateTo, name, id, } = entity;
    return {
      id, name, dateFrom, dateTo,
    };
  }

  lessonToShort(lesson: LessonEntity): ISemesterLessonShortModel {
    const { id, name, date, duration, semesterId, lessonGroup, studentGroupLessons, } = lesson;
    return {
      id, name, date, duration,
      semesterId: semesterId ?? null,
      lessonGroupName: lessonGroup?.name ?? null,
      studentGroups: (studentGroupLessons ?? [])
        .map((studentGroupLesson) => ({ id: studentGroupLesson.studentGroupId, name: studentGroupLesson.studentGroup?.name ?? '', }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
