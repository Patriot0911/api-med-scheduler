import { ISemesterItemModel } from 'src/modules/semester/models/semester-item.model';

export interface IOverviewNextLessonModel {
  id: string;
  name: string;
  date: Date;
  duration: number;
};

export interface IOverviewPersonalStatsModel {
  nextLesson: IOverviewNextLessonModel | null;
  weekLessons: number;
  todayLessons: number;
};

export interface IOverviewStatsModel {
  currentSemester: ISemesterItemModel | null;
  semesterLessons: number | null;
  studentGroups: number;
  personal: {
    teaching: IOverviewPersonalStatsModel | null;
    studying: IOverviewPersonalStatsModel | null;
  };
};
