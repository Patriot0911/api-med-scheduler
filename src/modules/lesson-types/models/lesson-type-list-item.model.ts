import { ILessonTypeItemModel } from './lesson-type-item.model';

export interface ILessonTypeListItemModel extends ILessonTypeItemModel {
  lessonsCount: number;
};
