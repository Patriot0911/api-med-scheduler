import { LessonVisibility } from 'src/modules/lesson/models/lesson-visibility.enum';

/** A lesson flattened for a file: names instead of references */
export interface ILessonExportRowModel {
  id: string;
  date: Date;
  duration: number;
  name: string;
  note: string | null;
  visibility: LessonVisibility;
  lessonTypeName: string;
  disciplineName: string | null;
  lessonGroupName: string | null;
  teacherNames: string[];
  studentGroupNames: string[];
  departmentNames: string[];
}
