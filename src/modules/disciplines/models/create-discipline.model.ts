import { IEditDisciplineModel } from './edit-discipline.model';

export interface ICreateDisciplineModel extends IEditDisciplineModel {
  teacherIds?: string[];
};

export interface ICreateAdminDisciplineModel extends ICreateDisciplineModel {
  departmentId: string;
};
