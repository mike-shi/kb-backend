import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { DashScopeClient } from './dashscope.client.js';

function createClient(apiKey = 'sk-test'): DashScopeClient {
  const values: Record<string, string> = {
    DASHSCOPE_API_KEY: apiKey,
    DASHSCOPE_BASE_URL: 'https://example.com/v1',
    DASHSCOPE_EMBEDDING_MODEL: 'text-embedding-v3',
    DASHSCOPE_CHAT_MODEL: 'qwen-plus',
  };
  return new DashScopeClient({
    getOrThrow: (key: string) => values[key],
  } as ConfigService);
}

function mockFetch(responses: Array<{ ok?: boolean; status?: number; body: unknown }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let i = 0;
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const res = responses[i++] ?? responses[responses.length - 1];
    return {
      ok: res.ok ?? true,
      status: res.status ?? 200,
      text: async () => JSON.stringify(res.body),
      json: async () => res.body,
    } as Response;
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('DashScopeClient', () => {
  it('未配置 key 时调用报 503', async () => {
    const client = createClient('');
    expect(client.configured).toBe(false);
    await expect(client.embed('x')).rejects.toThrow(ServiceUnavailableException);
  });

  it('embed 返回向量并带 Bearer 认证', async () => {
    const calls = mockFetch([{ body: { data: [{ embedding: [0.1, 0.2] }] } }]);
    const vector = await createClient().embed('你好');
    expect(vector).toEqual([0.1, 0.2]);
    expect(calls[0].url).toBe('https://example.com/v1/embeddings');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({
      model: 'text-embedding-v3', input: '你好',
    });
  });

  it('embedBatch 按 index 排序返回多个向量', async () => {
    mockFetch([{ body: { data: [
      { index: 1, embedding: [0.3] },
      { index: 0, embedding: [0.1, 0.2] },
    ] } }]);
    expect(await createClient().embedBatch(['a', 'b'])).toEqual([[0.1, 0.2], [0.3]]);
  });

  it('chat 返回回答内容', async () => {
    const calls = mockFetch([{ body: { choices: [{ message: { content: '答案' } }] } }]);
    expect(await createClient().chat([{ role: 'user', content: '问题' }])).toBe('答案');
    expect(calls[0].url).toBe('https://example.com/v1/chat/completions');
  });

  it('HTTP 错误与空响应都转成 503', async () => {
    mockFetch([{ ok: false, status: 429, body: { error: 'rate limit' } }]);
    await expect(createClient().embed('x')).rejects.toThrow(ServiceUnavailableException);
    mockFetch([{ body: { data: [] } }]);
    await expect(createClient().embed('x')).rejects.toThrow(ServiceUnavailableException);
  });
});
