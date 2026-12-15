import { ISemesterItemModel } from './semester-item.model';

export interface ISemesterListItemModel extends ISemesterItemModel {
  lessonsCount: number;
};
