/**
 * 业务错误码：契约约定部分错误用 HTTP 200 + { code, message } 返回
 * （例如驳回原因为空），由 TransformInterceptor 识别后跳过成功包装。
 */
export class BizError {
  constructor(
    readonly code: number,
    readonly message: string,
  ) {}
}
