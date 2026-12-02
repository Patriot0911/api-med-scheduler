import { LessonExportKind } from './lesson-export-kind.enum';
import { ILessonExportParamsModel } from './lesson-export-params.model';

export interface ICreateLessonExportModel {
  kind: LessonExportKind;
  params: ILessonExportParamsModel;
}
