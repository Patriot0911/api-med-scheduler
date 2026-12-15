export interface ISemesterPeriodModel {
  dateFrom: string;
  dateTo: string;
};

export interface ISemesterPeriodItemModel extends ISemesterPeriodModel {
  id: string;
};

export interface IEditSemesterPeriodsModel {
  items: ISemesterPeriodItemModel[];
};
