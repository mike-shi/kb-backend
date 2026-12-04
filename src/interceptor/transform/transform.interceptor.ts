import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { BizError } from './biz-error.js';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<{ path?: string }>();
    if (request.path === '/health' || request.path === '/ready') {
      return next.handle();
    }

    return next.handle().pipe(
      map((data) => {
        if (data instanceof BizError) {
          return { code: data.code, message: data.message };
        }
        return {
          code: 200,
          data,
          message: 'success',
        };
      }),
    );
  }
}
