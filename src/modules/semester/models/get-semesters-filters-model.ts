import { IPaginationFilters } from 'src/shared/models/pagination-filters.model';

/** dateFrom / dateTo — semesters that intersect the interval */
export interface IGetSemestersFiltersModel extends IPaginationFilters {
  dateTo?: string;
  dateFrom?: string;
  search?: string;
};
