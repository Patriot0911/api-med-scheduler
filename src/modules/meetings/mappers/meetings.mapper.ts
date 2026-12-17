import { Injectable } from '@nestjs/common';
import { MeetingEntity } from '../entities/meeting.entity';
import { MeetingDepartmentEntity } from '../entities/meeting-department.entity';
import { MeetingTeacherEntity } from '../entities/meeting-teacher.entity';
import { MeetingMaterialEntity } from '../entities/meeting-material.entity';
import { IMeetingItemModel, IMeetingMaterialRefModel, IMeetingRefModel } from '../models/meeting-item.model';
import { IMeetingListItemModel } from '../models/meeting-list-item.model';

export interface IMeetingParticipantsModel {
  departments: IMeetingRefModel[];
  teachers: IMeetingRefModel[];
  materials: IMeetingMaterialRefModel[];
}

@Injectable()
export class MeetingsMapper {
  entityToItem(entity: MeetingEntity, { departments, teachers, materials, }: IMeetingParticipantsModel): IMeetingItemModel {
    const { id, title, date, duration, meetingUrl, notes, createdByTeacherId, createdByTeacher, } = entity;
    return {
      id,
      title,
      date,
      duration,
      meetingUrl: meetingUrl ?? null,
      notes: notes ?? null,
      createdByTeacherId: createdByTeacherId ?? null,
      createdByTeacherName: createdByTeacher?.user?.fullName ?? null,
      departments,
      teachers,
      materials,
      canEdit: true,
    };
  }

  entityToListItem(entity: MeetingEntity, participants: IMeetingParticipantsModel): IMeetingListItemModel {
    return this.entityToItem(entity, participants);
  }

  departmentToRef({ departmentId, department, }: MeetingDepartmentEntity): IMeetingRefModel {
    return { id: departmentId, name: department?.name ?? '', };
  }

  teacherToRef({ teacherId, teacher, }: MeetingTeacherEntity): IMeetingRefModel {
    return { id: teacherId, name: teacher?.user?.fullName ?? '', };
  }

  materialToRef({ materialId, material, }: MeetingMaterialEntity): IMeetingMaterialRefModel {
    return {
      id: materialId,
      title: material?.title ?? '',
      disciplineId: material?.disciplineId ?? '',
      disciplineName: material?.discipline?.name ?? '',
      departmentName: material?.discipline?.department?.name ?? '',
    };
  }
}
