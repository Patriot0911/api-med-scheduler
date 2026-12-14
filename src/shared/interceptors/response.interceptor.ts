import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { map } from 'rxjs/operators';
import { IGenericDataResponse } from '../models/generic-data.response';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      // files are sent as is
      map((data: unknown): IGenericDataResponse<unknown> | StreamableFile => (data instanceof StreamableFile ? data : {
        status: true,
        data,
      })),
    );
  }
}
