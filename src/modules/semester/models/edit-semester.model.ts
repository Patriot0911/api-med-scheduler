import { IAttachLessonsModel } from './attach-lessons.model';
import { ISemesterPeriodModel } from './semester-period.model';

export interface IEditSemesterModel extends ISemesterPeriodModel {
  name: string;
  attachLessons?: IAttachLessonsModel;
};
