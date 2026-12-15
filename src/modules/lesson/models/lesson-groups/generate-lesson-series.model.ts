import { TSemesterMode } from 'src/modules/semester/models/semester-mode.model';

export interface IGenerateLessonSeriesModel {
  baseLessonId: string;
  intervalDays?: number;
  repeatCount?: number;
  dates?: Date[];
  semesterMode?: TSemesterMode;
};
