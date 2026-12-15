import { ErrorCode } from './error-code.enum';

export type TErrorParams = Record<string, string | number>;

export interface IApiFieldError {
  field: string;
  code: ErrorCode;
  message: string;
  params?: TErrorParams;
}

export interface IApiErrorBody {
  code: ErrorCode;
  message: string;
  params?: TErrorParams;
  errors?: IApiFieldError[];
}

export interface IApiErrorResponse extends IApiErrorBody {
  status: false;
  statusCode: number;
}
