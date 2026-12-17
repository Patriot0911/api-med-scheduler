import { MaterialLinkType } from './material-link-type.enum';

export interface IMaterialLinkModel {
  type: MaterialLinkType;
  targetId: string;
};
