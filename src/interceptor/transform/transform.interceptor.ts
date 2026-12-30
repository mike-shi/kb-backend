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
    const http = context.switchToHttp();
    const request = http.getRequest<{ path?: string }>();
    if (request.path === '/health' || request.path === '/ready') {
      return next.handle();
    }

    // 文件下载等端点通过 @Res() 直接写出响应，不再包装为统一 JSON
    const response =
      typeof http.getResponse === 'function'
        ? http.getResponse<{ headersSent?: boolean }>()
        : undefined;

    return next.handle().pipe(
      map((data) => {
        if (response?.headersSent) return data;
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
