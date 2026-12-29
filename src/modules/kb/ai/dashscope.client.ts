import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type Fetch = typeof globalThis.fetch;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** 通义千问 DashScope OpenAI 兼容模式客户端（最小可用：仅 Embedding + Chat） */
@Injectable()
export class DashScopeClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly embeddingModel: string;
  private readonly chatModel: string;

  constructor(config: ConfigService) {
    this.apiKey = config.getOrThrow<string>('DASHSCOPE_API_KEY');
    this.baseUrl = config.getOrThrow<string>('DASHSCOPE_BASE_URL');
    this.embeddingModel = config.getOrThrow<string>('DASHSCOPE_EMBEDDING_MODEL');
    this.chatModel = config.getOrThrow<string>('DASHSCOPE_CHAT_MODEL');
  }

  get configured(): boolean {
    return this.apiKey.length > 0;
  }

  private get fetch(): Fetch {
    const fn = globalThis.fetch;
    if (typeof fn !== 'function') {
      throw new ServiceUnavailableException('当前 Node 版本不支持 fetch');
    }
    return fn;
  }

  /** 单条文本向量化；text-embedding-v3 返回 1024 维 */
  async embed(text: string): Promise<number[]> {
    const body = await this.post<{
      data?: Array<{ embedding?: number[] }>;
      error?: { message?: string };
    }>('/embeddings', {
      model: this.embeddingModel,
      input: text,
    });
    const vector = body.data?.[0]?.embedding;
    if (!vector?.length) {
      throw new ServiceUnavailableException(
        `Embedding 返回为空：${body.error?.message ?? '未知原因'}`,
      );
    }
    return vector;
  }

  /** 批量向量化，减少 HTTP 往返；兼容 v3 的 input 数组形式 */
  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const body = await this.post<{
      data?: Array<{ embedding?: number[]; index?: number }>;
      error?: { message?: string };
    }>('/embeddings', {
      model: this.embeddingModel,
      input: texts,
    });
    const rows = body.data;
    if (!rows?.length) {
      throw new ServiceUnavailableException(
        `Embedding 返回为空：${body.error?.message ?? '未知原因'}`,
      );
    }
    return rows
      .slice()
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((row) => row.embedding ?? []);
  }

  /** 对话补全，返回文本内容 */
  async chat(messages: ChatMessage[], temperature = 0.2): Promise<string> {
    const body = await this.post<{
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    }>('/chat/completions', {
      model: this.chatModel,
      messages,
      temperature,
    });
    const answer = body.choices?.[0]?.message?.content;
    if (!answer) {
      throw new ServiceUnavailableException(
        `LLM 返回为空：${body.error?.message ?? '未知原因'}`,
      );
    }
    return answer;
  }

  private async post<T>(path: string, payload: unknown): Promise<T> {
    if (!this.configured) {
      throw new ServiceUnavailableException(
        '未配置 DASHSCOPE_API_KEY，AI 问答不可用',
      );
    }
    let response: Response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new ServiceUnavailableException(
        `调用通义千问失败：${error instanceof Error ? error.message : '网络错误'}`,
      );
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new ServiceUnavailableException(
        `通义千问返回 ${response.status}：${detail.slice(0, 300)}`,
      );
    }
    return (await response.json()) as T;
  }
}
