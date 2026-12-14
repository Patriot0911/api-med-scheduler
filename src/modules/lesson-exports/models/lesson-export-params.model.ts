import { ILessonsFiltersModel } from 'src/modules/lesson/models/lessons/lessons-filters.model';
import { LessonExportColumn } from './lesson-export-column.enum';
import { TExportLocale } from './export-locale.model';

export interface ILessonExportParamsModel extends ILessonsFiltersModel {
  dateFrom: string;
  dateTo: string;
  columns?: LessonExportColumn[];
  tz?: string;
  locale?: TExportLocale;
}

export type TNormalizedLessonExportParams = ILessonExportParamsModel & Required<Pick<ILessonExportParamsModel, 'columns' | 'tz' | 'locale'>>;
