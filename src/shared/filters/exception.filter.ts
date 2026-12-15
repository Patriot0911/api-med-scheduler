import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { ErrorCode } from '../models/error-code.enum';
import { IApiErrorBody, IApiErrorResponse } from '../models/api-error.model';

type TErrorResult = IApiErrorBody & { statusCode: number };

const STATUS_CODES: Partial<Record<HttpStatus, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BadRequest,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.Unauthorized,
  [HttpStatus.FORBIDDEN]: ErrorCode.Forbidden,
  [HttpStatus.NOT_FOUND]: ErrorCode.NotFound,
  [HttpStatus.CONFLICT]: ErrorCode.Conflict,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.TooManyRequests,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.ServiceUnavailable,
};

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';
const PG_INVALID_TEXT_REPRESENTATION = '22P02';

const SERVER_ERROR_STATUS: number = HttpStatus.INTERNAL_SERVER_ERROR;

const isErrorCode = (value: unknown): value is ErrorCode => Object.values(ErrorCode).includes(value as ErrorCode);

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    // a streamed body (file download) failed midway: the status is already sent, only cut the connection
    if (response.headersSent) {
      this.logger.error('Response failed after headers were sent', exception instanceof Error ? exception.stack : String(exception));
      response.destroy();
      return;
    }

    const { statusCode, ...body } = this.toResponse(exception);
    if (statusCode >= SERVER_ERROR_STATUS) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    const payload: IApiErrorResponse = { status: false, statusCode, ...body, };
    response.status(statusCode).json(payload);
  }

  private toResponse(exception: unknown): TErrorResult {
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }
    // findOneOrFail: its message lists the query, so it is not passed to the client
    if (exception instanceof EntityNotFoundError) {
      return { statusCode: HttpStatus.NOT_FOUND, code: ErrorCode.NotFound, message: 'Not found', };
    }
    // a safety net: services check uniqueness and references themselves; the database text is never sent
    if (exception instanceof QueryFailedError) {
      const pgCode = (exception.driverError as { code?: string } | undefined)?.code;
      if (pgCode === PG_UNIQUE_VIOLATION || pgCode === PG_FOREIGN_KEY_VIOLATION) {
        return { statusCode: HttpStatus.CONFLICT, code: ErrorCode.Conflict, message: 'The data conflicts with existing records', };
      }
      if (pgCode === PG_INVALID_TEXT_REPRESENTATION) {
        return { statusCode: HttpStatus.BAD_REQUEST, code: ErrorCode.BadRequest, message: 'Invalid request parameter', };
      }
    }
    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.InternalError, message: 'Internal server error', };
  }

  private fromHttpException(exception: HttpException): TErrorResult {
    const statusCode = exception.getStatus();
    const body = exception.getResponse();
    const fallbackCode = STATUS_CODES[statusCode as HttpStatus]
      ?? (statusCode >= SERVER_ERROR_STATUS ? ErrorCode.InternalError : ErrorCode.BadRequest);

    if (typeof body !== 'object' || body === null) {
      return { statusCode, code: fallbackCode, message: typeof body === 'string' ? body : exception.message, };
    }

    const { code, message, params, errors, } = body as Omit<Partial<IApiErrorBody>, 'code' | 'message'> & { code?: unknown; message?: unknown };
    return {
      statusCode,
      code: isErrorCode(code) ? code : fallbackCode,
      message: Array.isArray(message) ? message.join('; ') : (typeof message === 'string' && message) || exception.message,
      params,
      errors,
    };
  }
}
