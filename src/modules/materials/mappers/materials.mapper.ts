import { Injectable } from '@nestjs/common';
import { MaterialEntity } from '../entities/material.entity';
import { MaterialDisciplineEntity } from '../entities/material-discipline.entity';
import { MaterialLessonEntity } from '../entities/material-lesson.entity';
import { MeetingMaterialEntity } from 'src/modules/meetings/entities/meeting-material.entity';
import {
  IMaterialDisciplineLinkModel,
  IMaterialItemModel,
  IMaterialLessonLinkModel,
  IMaterialLinksModel,
  IMaterialMeetingLinkModel,
} from '../models/material-item.model';

@Injectable()
export class MaterialsMapper {
  entityToItem(entity: MaterialEntity, links: IMaterialLinksModel, hiddenLinksCount: number): IMaterialItemModel {
    const { id, title, url, description, createdByTeacherId, createdByTeacher, createdAt, updatedAt, } = entity;
    return {
      id,
      title,
      url,
      description: description ?? null,
      createdByTeacherId: createdByTeacherId ?? null,
      createdByTeacherName: createdByTeacher?.user?.fullName ?? null,
      createdAt,
      updatedAt,
      canEdit: true,
      links,
      hiddenLinksCount,
    };
  }

  disciplineToLink({ disciplineId, discipline, }: MaterialDisciplineEntity): IMaterialDisciplineLinkModel {
    return {
      id: disciplineId,
      name: discipline?.name ?? '',
      departmentName: discipline?.department?.name ?? '',
      canUnlink: true,
    };
  }

  lessonToLink({ lessonId, lesson, }: MaterialLessonEntity): IMaterialLessonLinkModel {
    return {
      id: lessonId,
      date: lesson?.date ?? null,
      lessonTypeName: lesson?.lessonType?.name ?? '',
      disciplineName: lesson?.discipline?.name ?? null,
      lessonGroupName: lesson?.lessonGroup?.name ?? null,
      canUnlink: true,
    };
  }

  meetingToLink({ meetingId, meeting, }: MeetingMaterialEntity): IMaterialMeetingLinkModel {
    return {
      id: meetingId,
      title: meeting?.title ?? '',
      date: meeting.date,
      canUnlink: true,
    };
  }
}
