import { IDisciplineTeacherModel } from './discipline-teacher.model';

export interface IDisciplineItemModel {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  // null: created in the admin panel, or the author was deleted
  createdByTeacherId: string | null;
  createdByTeacherName: string | null;
  teachers: IDisciplineTeacherModel[];
  lessonsCount: number;
  materialsCount: number;
  canEdit: boolean;
};
