import { ISemesterItemModel } from './semester-item.model';

export interface ISemesterSaveResultModel {
  semester: ISemesterItemModel;
  attachedCount: number;
};

export interface ISemesterDeleteResultModel {
  semester: ISemesterItemModel;
  detachedCount: number;
};
