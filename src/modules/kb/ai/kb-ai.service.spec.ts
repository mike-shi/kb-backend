import { ConfigService } from '@nestjs/config';
import { KbAiService } from './kb-ai.service.js';
import { DashScopeClient } from './dashscope.client.js';
import { VectorIndexService } from './vector-index.service.js';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';

const lin: JwtUser = { id: 1, mobile: '13000000001', nickname: '林晓', role: 'user' };

function setup() {
  const store = new KbStore();
  const values: Record<string, string> = {
    DASHSCOPE_API_KEY: 'sk-test',
    DASHSCOPE_BASE_URL: 'https://example.com/v1',
    DASHSCOPE_EMBEDDING_MODEL: 'text-embedding-v3',
    DASHSCOPE_CHAT_MODEL: 'qwen-plus',
  };
  const dashscope = new DashScopeClient({ getOrThrow: (k: string) => values[k] } as ConfigService);
  const index = new VectorIndexService(store, dashscope);
  return { store, dashscope, index, service: new KbAiService(dashscope, index) };
}

describe('KbAiService', () => {
  it('无可见资料时直接返回兜底答案，不调用 LLM', async () => {
    const { service, dashscope } = setup();
    vi.spyOn(dashscope, 'embed').mockResolvedValue([1, 0]);
    vi.spyOn(dashscope, 'embedBatch').mockResolvedValue([[1, 0]]);
    const chat = vi.spyOn(dashscope, 'chat');

    const result = await service.ask(
      { question: '问题' },
      { ...lin, nickname: '查无此人' },
    );
    expect(result.answer).toContain('无法回答');
    expect(result.references).toEqual([]);
    expect(chat).not.toHaveBeenCalled();
  });

  it('组装资料时要求仅据资料回答并标注引用', async () => {
    const { service, dashscope, index } = setup();
    vi.spyOn(dashscope, 'embed').mockResolvedValue([1, 0]);
    vi.spyOn(index, 'rebuild').mockResolvedValue(1);
    vi.spyOn(index, 'search').mockResolvedValue([{
      chunkId: 'd1:0', docId: 'd1', title: '差旅办法', version: 'v2',
      clearance: '内部', owner: '林晓', text: '差旅报销标准说明', score: 0.9,
    }]);
    const chat = vi.spyOn(dashscope, 'chat').mockResolvedValue('报销标准见 [1]。');

    const result = await service.ask({ question: '差旅标准？' }, lin);
    expect(result.answer).toBe('报销标准见 [1]。');
    expect(result.references[0]).toMatchObject({
      index: 1, docId: 'd1', title: '差旅办法', version: 'v2',
    });
    const [messages] = chat.mock.calls[0];
    expect(messages[0].content).toContain('仅依据');
    expect(messages[0].content).toContain('[数字]');
    expect(messages[1].content).toContain('【资料】');
    expect(messages[1].content).toContain('差旅报销标准说明');
  });

  it('空白问题返回兜底答案', async () => {
    const { service } = setup();
    const result = await service.ask({ question: '   ' }, lin);
    expect(result.references).toEqual([]);
  });

  it('reindex 返回块数', async () => {
    const { service, dashscope } = setup();
    vi.spyOn(dashscope, 'embedBatch').mockResolvedValue([[1, 0]]);
    expect((await service.reindex()).chunks).toBeGreaterThan(0);
  });
});
