import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../models/error-code.enum';
import { IApiErrorBody, IApiFieldError, TErrorParams } from '../models/api-error.model';

interface IAppExceptionOptions {
  field?: string;
  params?: TErrorParams;
  errors?: IApiFieldError[];
}

/** A business error the client recognizes by `code`; `field` points the error at a request property */
export class AppException extends HttpException {
  constructor(status: HttpStatus, code: ErrorCode, message: string, { field, params, errors, }: IAppExceptionOptions = {}) {
    const body: IApiErrorBody = {
      code,
      message,
      params,
      errors: errors ?? (field ? [{ field, code, message, params, },] : undefined),
    };
    super(body, status);
  }
}

export class AppBadRequestException extends AppException {
  constructor(code: ErrorCode, message: string, options?: IAppExceptionOptions) {
    super(HttpStatus.BAD_REQUEST, code, message, options);
  }
}

export class AppForbiddenException extends AppException {
  constructor(code: ErrorCode, message: string, options?: IAppExceptionOptions) {
    super(HttpStatus.FORBIDDEN, code, message, options);
  }
}

export class AppNotFoundException extends AppException {
  constructor(code: ErrorCode, message: string, options?: IAppExceptionOptions) {
    super(HttpStatus.NOT_FOUND, code, message, options);
  }
}

export class AppConflictException extends AppException {
  constructor(code: ErrorCode, message: string, options?: IAppExceptionOptions) {
    super(HttpStatus.CONFLICT, code, message, options);
  }
}
