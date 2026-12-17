import { IPaginationFilters } from 'src/shared/models/pagination-filters.model';

export interface IGetDisciplinesFiltersModel extends IPaginationFilters {
  search?: string;
};

export interface IGetAdminDisciplinesFiltersModel extends IGetDisciplinesFiltersModel {
  departmentIds?: string[];
};
