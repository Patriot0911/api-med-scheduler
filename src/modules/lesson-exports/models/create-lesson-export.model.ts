import { LessonExportKind } from './lesson-export-kind.enum';
import { LessonExportScope } from './lesson-export-scope.enum';
import { ILessonExportParamsModel } from './lesson-export-params.model';

export interface ICreateAdminLessonExportModel {
  kind: LessonExportKind;
  params: ILessonExportParamsModel;
}

export interface ICreateLessonExportModel extends ICreateAdminLessonExportModel {
  scope: LessonExportScope;
}
