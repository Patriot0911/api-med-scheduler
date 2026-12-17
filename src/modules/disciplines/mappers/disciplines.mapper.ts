import { Injectable } from '@nestjs/common';
import { DisciplineEntity } from '../entities/discipline.entity';
import { DisciplineTeacherEntity } from '../entities/discipline-teacher.entity';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineDictionaryItem } from '../models/discipline-dictionary-item.model';
import { IDisciplineTeacherModel } from '../models/discipline-teacher.model';
import { IMyDisciplineItemModel } from '../models/my-discipline-item.model';
import { DisciplineMaterialEntity } from '../entities/discipline-material.entity';
import { IMaterialItemModel } from '../models/material-item.model';
import { IMeetingApprovalModel } from 'src/modules/meetings/models/meeting-approval.model';

@Injectable()
export class DisciplinesMapper {
  entityToItem(
    entity: DisciplineEntity,
    teachers: IDisciplineTeacherModel[],
    lessonsCount: number,
    materialsCount: number,
  ): IDisciplineItemModel {
    const { id, name, departmentId, department, createdByTeacherId, createdByTeacher, } = entity;
    return {
      id,
      name,
      departmentId,
      departmentName: department?.name ?? '',
      createdByTeacherId: createdByTeacherId ?? null,
      createdByTeacherName: createdByTeacher?.user?.fullName ?? null,
      teachers,
      lessonsCount,
      materialsCount,
      canEdit: true,
    };
  }

  entityToListItem(
    entity: DisciplineEntity,
    teachers: IDisciplineTeacherModel[],
    lessonsCount: number,
    materialsCount: number,
  ): IDisciplineListItemModel {
    return this.entityToItem(entity, teachers, lessonsCount, materialsCount);
  }

  entityToDictionaryItem(entity: DisciplineEntity): IDisciplineDictionaryItem {
    const { id, name, departmentId, department, } = entity;
    return { id, name, departmentId, departmentName: department?.name ?? '', };
  }

  entityToMyItem(entity: DisciplineEntity, materialsCount: number): IMyDisciplineItemModel {
    return { ...this.entityToDictionaryItem(entity), materialsCount, };
  }

  materialToItem(entity: DisciplineMaterialEntity, approvedAt: IMeetingApprovalModel | null): IMaterialItemModel {
    const { id, disciplineId, title, url, description, createdByTeacherId, createdByTeacher, createdAt, updatedAt, } = entity;
    return {
      id,
      disciplineId,
      title,
      url,
      description: description ?? null,
      createdByTeacherId: createdByTeacherId ?? null,
      createdByTeacherName: createdByTeacher?.user?.fullName ?? null,
      createdAt,
      updatedAt,
      approvedAt,
      canEdit: true,
    };
  }

  disciplineTeacherToModel({ teacher, teacherId, }: DisciplineTeacherEntity): IDisciplineTeacherModel {
    return {
      id: teacherId,
      name: teacher?.user?.fullName ?? '',
      departmentId: teacher?.departmentId ?? null,
      departmentName: teacher?.department?.name ?? null,
    };
  }
}
