import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type Fetch = typeof globalThis.fetch;

export interface DifyUploadInput {
  buffer: Buffer;
  filename: string;
  mimetype: string;
  /** Dify 中的终端用户标识，用于把文件归属到当前登录用户 */
  user: string;
}

export interface DifyUploadedFile {
  id: string;
  name?: string;
  size?: number;
  extension?: string | null;
  mime_type?: string | null;
  /** Dify 签发的短时下载 URL */
  source_url?: string | null;
  preview_url?: string | null;
  created_at?: number;
}

export interface DifyDownloadedFile {
  buffer: Buffer;
  contentType: string;
}

interface DifyErrorBody {
  code?: string;
  message?: string;
}

/** Dify 文件客户端：上传 POST /files/upload，下载 GET /files/{file_id}/preview */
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

  async upload(input: DifyUploadInput): Promise<DifyUploadedFile> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        '未配置 DIFY_API_KEY，文件上传不可用',
      );
    }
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
    form.append('user', input.user);

    let response: Response;
    try {
      response = await this.fetch(`${this.baseUrl}/files/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      throw new BadGatewayException(
        `调用 Dify 上传失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }

    const payload = (await response.json().catch(() => ({}))) as DifyUploadedFile &
      DifyErrorBody;
    if (!response.ok) {
      const detail = [payload.code, payload.message].filter(Boolean).join(': ');
      const reason = detail ? `：${detail.slice(0, 300)}` : '';
      if ([400, 413, 415].includes(response.status)) {
        throw new BadRequestException(`Dify 拒绝上传${reason}`);
      }
      if (response.status === 401 || response.status === 403) {
        throw new BadGatewayException(`Dify 鉴权失败，请检查 DIFY_API_KEY${reason}`);
      }
      throw new BadGatewayException(`Dify 返回 ${response.status}${reason}`);
    }
    if (!payload.id) {
      throw new BadGatewayException('Dify 上传响应缺少文件 id');
    }
    return payload;
  }

  /** 通过 Dify /v1/files/{file_id}/preview 获取文件二进制内容 */
  async download(fileId: string): Promise<DifyDownloadedFile> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        '未配置 DIFY_API_KEY，文件下载不可用',
      );
    }
    if (!/^[A-Za-z0-9_-]+$/.test(fileId)) {
      throw new BadRequestException('非法的 Dify 文件 ID');
    }

    let response: Response;
    try {
      response = await this.fetch(
        `${this.baseUrl}/files/${encodeURIComponent(fileId)}/preview`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: AbortSignal.timeout(120_000),
        },
      );
    } catch (error) {
      throw new BadGatewayException(
        `调用 Dify 文件下载失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as DifyErrorBody;
      const detail = [payload.code, payload.message].filter(Boolean).join(': ');
      const reason = detail ? `：${detail.slice(0, 300)}` : '';
      if (response.status === 404) {
        throw new NotFoundException(`Dify 文件不存在${reason}`);
      }
      if (response.status === 401 || response.status === 403) {
        throw new BadGatewayException(`Dify 鉴权失败，请检查 DIFY_API_KEY${reason}`);
      }
      throw new BadGatewayException(`Dify 返回 ${response.status}${reason}`);
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    return {
      buffer,
      contentType:
        response.headers?.get?.('content-type') || 'application/octet-stream',
    };
  }

  private get fetch(): Fetch {
    const fn = globalThis.fetch;
    if (typeof fn !== 'function') {
      throw new ServiceUnavailableException('当前 Node 版本不支持 fetch');
    }
    return fn;
  }
}
