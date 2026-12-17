import { IEditMaterialModel } from './edit-material.model';
import { IMaterialLinkModel } from './material-link.model';

export interface ICreateMaterialModel extends IEditMaterialModel {
  link?: IMaterialLinkModel | null;
};
