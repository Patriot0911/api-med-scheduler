import { Injectable } from '@nestjs/common';
import { DisciplineEntity } from '../entities/discipline.entity';
import { DisciplineTeacherEntity } from '../entities/discipline-teacher.entity';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineDictionaryItem } from '../models/discipline-dictionary-item.model';
import { IDisciplineTeacherModel } from '../models/discipline-teacher.model';

@Injectable()
export class DisciplinesMapper {
  entityToItem(entity: DisciplineEntity, teachers: IDisciplineTeacherModel[], lessonsCount: number): IDisciplineItemModel {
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
      canEdit: true,
    };
  }

  entityToListItem(entity: DisciplineEntity, teachers: IDisciplineTeacherModel[], lessonsCount: number): IDisciplineListItemModel {
    return this.entityToItem(entity, teachers, lessonsCount);
  }

  entityToDictionaryItem(entity: DisciplineEntity): IDisciplineDictionaryItem {
    const { id, name, departmentId, department, } = entity;
    return { id, name, departmentId, departmentName: department?.name ?? '', };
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
