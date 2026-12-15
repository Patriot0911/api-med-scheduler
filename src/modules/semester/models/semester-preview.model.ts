import { ISemesterItemModel } from './semester-item.model';
import { ISemesterPeriodModel } from './semester-period.model';

export interface ISemesterPreviewRequestModel extends ISemesterPeriodModel {
  semesterId?: string;
};

export interface ISemesterLessonShortModel {
  id: string;
  name: string;
  date: Date;
  duration: number;
  lessonGroupName: string | null;
  studentGroups: { id: string; name: string }[];
  semesterId: string | null;
};

export interface ILessonsSampleModel {
  items: ISemesterLessonShortModel[];
  count: number;
};

export interface ISemesterPreviewModel {
  overlaps: ISemesterItemModel[];
  lessonsOutside: ILessonsSampleModel;
  unassignedInside: ILessonsSampleModel;
};
