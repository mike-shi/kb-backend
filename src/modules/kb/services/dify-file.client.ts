import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type Fetch = typeof globalThis.fetch;

export interface DifyDatasetUploadInput {
  buffer: Buffer;
  filename: string;
  mimetype: string;
  /** 目标知识库 ID，由前端传入 */
  datasetId: string;
}

export interface DifyDatasetDocument {
  id: string;
  name?: string;
  indexing_status?: string;
  data_source_info?: { upload_file_id?: string };
}

export interface DifyCreateDocumentResult {
  document: DifyDatasetDocument;
  batch?: string;
}

export interface DifyDownloadedFile {
  buffer: Buffer;
  contentType: string;
}

interface DifyErrorBody {
  code?: string;
  message?: string;
}

/** Dify 知识库文件客户端：上传 POST /datasets/{id}/document/create-by-file，下载 GET /datasets/{id}/documents/{docId}/download */
@Injectable()
export class DifyFileClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.apiKey = config.getOrThrow<string>('DIFY_API_KEY');
    this.baseUrl = config
      .getOrThrow<string>('DIFY_API_BASE_URL')
      .replace(/\/+$/, '');
  }

  get configured(): boolean {
    return this.apiKey.length > 0;
  }

  /** 上传文件并在指定知识库中创建文档，返回 Dify 文档 ID 与索引批次 */
  async createDocument(
    input: DifyDatasetUploadInput,
  ): Promise<DifyCreateDocumentResult> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        '未配置 DIFY_API_KEY，知识库上传不可用',
      );
    }
    if (!input.datasetId) {
      throw new BadRequestException('缺少知识库 ID（datasetId），请由前端传入');
    }
    const datasetId = input.datasetId;
    assertSafeId(datasetId, '知识库 ID');
    if (/[/\\]/.test(input.filename)) {
      throw new BadRequestException('文件名不能包含 / 或 \\');
    }

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(input.buffer)], {
        type: input.mimetype || 'application/octet-stream',
      }),
      input.filename,
    );
    // data 为 JSON 字符串；不指定 indexing_technique，继承知识库已有配置
    form.append('data', JSON.stringify({ process_rule: { mode: 'automatic' } }));

    let response: Response;
    try {
      response = await this.fetch(
        `${this.baseUrl}/datasets/${encodeURIComponent(datasetId)}/document/create-by-file`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.apiKey}` },
          body: form,
          signal: AbortSignal.timeout(120_000),
        },
      );
    } catch (error) {
      throw new BadGatewayException(
        `调用 Dify 上传失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }

    const payload = (await response.json().catch(() => ({}))) as
      & DifyCreateDocumentResult
      & DifyErrorBody;
    if (!response.ok) {
      this.throwUpstreamError(response.status, payload, '上传', 'Dify 拒绝上传');
    }
    if (!payload.document?.id) {
      throw new BadGatewayException('Dify 上传响应缺少 document.id');
    }
    return payload;
  }

  /** 获取知识库文档原始文件的签名 URL，再代理下载二进制内容 */
  async downloadDocument(
    datasetId: string,
    documentId: string,
  ): Promise<DifyDownloadedFile> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        '未配置 DIFY_API_KEY，知识库下载不可用',
      );
    }
    if (!datasetId) {
      throw new BadRequestException('缺少知识库 ID（datasetId），请由前端传入');
    }
    assertSafeId(datasetId, '知识库 ID');
    assertSafeId(documentId, '文档 ID');

    let response: Response;
    try {
      response = await this.fetch(
        `${this.baseUrl}/datasets/${encodeURIComponent(datasetId)}/documents/${encodeURIComponent(documentId)}/download`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: AbortSignal.timeout(60_000),
        },
      );
    } catch (error) {
      throw new BadGatewayException(
        `调用 Dify 获取下载地址失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as DifyErrorBody;
      this.throwUpstreamError(response.status, payload, '下载', 'Dify 拒绝下载');
    }

    const { url } = (await response.json().catch(() => ({}))) as { url?: string };
    if (!url || !/^https?:\/\//i.test(url)) {
      throw new BadGatewayException('Dify 下载响应缺少有效的签名 URL');
    }

    let fileResponse: Response;
    try {
      // 签名 URL 自带鉴权参数，不要附带 API Key
      fileResponse = await this.fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      throw new BadGatewayException(
        `下载 Dify 原始文件失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }
    if (!fileResponse.ok) {
      throw new BadGatewayException(
        `Dify 原始文件下载返回 ${fileResponse.status}`,
      );
    }

    const buffer = Buffer.from(await fileResponse.arrayBuffer());
    return {
      buffer,
      contentType:
        (fileResponse.headers as Headers | undefined)?.get('content-type') ||
        'application/octet-stream',
    };
  }

  private throwUpstreamError(
    status: number,
    payload: DifyErrorBody,
    action: string,
    fallback: string,
  ): never {
    const detail = [payload.code, payload.message].filter(Boolean).join(': ');
    const reason = detail ? `：${detail.slice(0, 300)}` : '';
    if (status === 404) {
      const hint =
        action === '上传'
          ? '请检查前端传入的 datasetId 是否属于当前 DIFY_API_KEY'
          : '请检查前端传入的 datasetId 与 fileId 是否存在';
      throw new NotFoundException(`Dify ${action}资源不存在：${hint}${reason}`);
    }
    if ([400, 413, 415].includes(status)) {
      throw new BadRequestException(`${fallback}${reason}`);
    }
    if (status === 401 || status === 403) {
      throw new BadGatewayException(`Dify 鉴权失败，请检查 DIFY_API_KEY${reason}`);
    }
    throw new BadGatewayException(`Dify ${action}返回 ${status}${reason}`);
  }

  private get fetch(): Fetch {
    const fn = globalThis.fetch;
    if (typeof fn !== 'function') {
      throw new ServiceUnavailableException('当前 Node 版本不支持 fetch');
    }
    return fn;
  }
}

function assertSafeId(value: string, label: string): void {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new BadRequestException(`非法的 ${label}`);
  }
}
