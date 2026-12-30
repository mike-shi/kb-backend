import { BizError } from './biz-error.js';
import { TransformInterceptor } from './transform.interceptor.js';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';

describe('TransformInterceptor', () => {
  it('should be defined', () => {
    expect(new TransformInterceptor()).toBeDefined();
  });

  it('wraps normal API responses', async () => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ path: '/article/list' }),
      }),
    } as ExecutionContext;
    const next: CallHandler = { handle: () => of([{ id: 1 }]) };

    await expect(
      firstValueFrom(interceptor.intercept(context, next)),
    ).resolves.toEqual({
      code: 200,
      data: [{ id: 1 }],
      message: 'success',
    });
  });

  it('returns business error codes without the success envelope', async () => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ path: '/kb/review/tasks/r1/reject' }),
      }),
    } as ExecutionContext;
    const next: CallHandler = {
      handle: () => of(new BizError(400, '驳回原因不能为空')),
    };

    await expect(
      firstValueFrom(interceptor.intercept(context, next)),
    ).resolves.toEqual({ code: 400, message: '驳回原因不能为空' });
  });

  it('leaves file download responses unwrapped', async () => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ path: '/kb/preview/download' }),
        getResponse: () => ({ headersSent: true }),
      }),
    } as ExecutionContext;
    const next: CallHandler = { handle: () => of(undefined) };

    await expect(
      firstValueFrom(interceptor.intercept(context, next)),
    ).resolves.toBeUndefined();
  });

  it('leaves health responses unwrapped', async () => {
    const interceptor = new TransformInterceptor();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ path: '/ready' }),
      }),
    } as ExecutionContext;
    const next: CallHandler = { handle: () => of({ status: 'ok' }) };

    await expect(
      firstValueFrom(interceptor.intercept(context, next)),
    ).resolves.toEqual({ status: 'ok' });
  });
});
