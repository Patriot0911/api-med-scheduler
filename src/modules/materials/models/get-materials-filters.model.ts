import { IPaginationFilters } from 'src/shared/models/pagination-filters.model';
import { MaterialLinkType } from './material-link-type.enum';
import { MaterialScope } from './material-scope.enum';

export interface IMaterialsFiltersModel extends IPaginationFilters {
  search?: string;
  disciplineIds?: string[];
  unlinked?: boolean;
};

export interface IGetMaterialsFiltersModel extends IMaterialsFiltersModel {
  scope?: MaterialScope;
  notLinkedToType?: MaterialLinkType;
  notLinkedToId?: string;
};

export interface IGetAdminMaterialsFiltersModel extends IMaterialsFiltersModel {
  authorIds?: string[];
  departmentIds?: string[];
  withoutAuthor?: boolean;
};
