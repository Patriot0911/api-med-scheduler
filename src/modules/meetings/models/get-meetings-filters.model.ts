import { IPaginationFilters } from 'src/shared/models/pagination-filters.model';

export interface IGetMyMeetingsFiltersModel {
  from: string;
  to: string;
};

export interface IGetMeetingsFiltersModel extends IPaginationFilters {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
};

export interface IGetAdminMeetingsFiltersModel extends IGetMeetingsFiltersModel {
  departmentIds?: string[];
};
