import { IPaginationFilters } from 'src/shared/models/pagination-filters.model';

export interface IGetLessonTypesFiltersModel extends IPaginationFilters {
  search?: string;
};
