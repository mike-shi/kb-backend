import { ConfigService } from '@nestjs/config';
import { DashScopeClient } from './dashscope.client.js';
import { VectorIndexService } from './vector-index.service.js';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';

const lin: JwtUser = { id: 1, mobile: '13000000001', nickname: '林晓', role: 'user' };
const zhou: JwtUser = { id: 2, mobile: '13000000002', nickname: '周敏', role: 'user' };
const admin: JwtUser = { id: 3, mobile: '13000000003', nickname: '管理员', role: 'admin' };

describe('VectorIndexService', () => {
  let store: KbStore;
  let dashscope: DashScopeClient;
  let index: VectorIndexService;

  beforeEach(() => {
    store = new KbStore();
    const values: Record<string, string> = {
      DASHSCOPE_API_KEY: 'sk-test',
      DASHSCOPE_BASE_URL: 'https://example.com/v1',
      DASHSCOPE_EMBEDDING_MODEL: 'text-embedding-v3',
      DASHSCOPE_CHAT_MODEL: 'qwen-plus',
    };
    dashscope = new DashScopeClient({ getOrThrow: (k: string) => values[k] } as ConfigService);
    vi.spyOn(dashscope, 'embedBatch').mockResolvedValue(
      Array.from({ length: 50 }, () => [1, 0]),
    );
    index = new VectorIndexService(store, dashscope);
  });

  it('只索引已发布文档', async () => {
    const count = await index.rebuild();
    const published = store.getDocuments('__admin__', true).filter((d) => d.status === 'published');
    expect(count).toBeGreaterThan(0);
    expect(published.length).toBeGreaterThan(0);
    expect(dashscope.embedBatch).toHaveBeenCalledTimes(1);
  });

  it('检索结果只含当前用户可见的文档', async () => {
    await index.rebuild();
    const linHits = await index.search([1, 0], lin, 10);
    const zhouHits = await index.search([1, 0], zhou, 10);
    const adminHits = await index.search([1, 0], admin, 10);

    expect(linHits.every((hit) => hit.owner === '林晓')).toBe(true);
    expect(zhouHits.every((hit) => hit.owner === '周敏')).toBe(true);
    expect(linHits.length).toBeGreaterThan(0);
    // 管理员可见范围是所有已发布文档，应覆盖普通用户的命中
    const linIds = new Set(linHits.map((hit) => hit.chunkId));
    expect(adminHits.some((hit) => linIds.has(hit.chunkId))).toBe(true);
  });

  it('重复 rebuild 不重复请求 embedding', async () => {
    await index.rebuild();
    const count = await index.rebuild();
    expect(count).toBe(index.size);
    expect(dashscope.embedBatch).toHaveBeenCalledTimes(1);
  });

  it('无权用户返回空结果', async () => {
    await index.rebuild();
    const hits = await index.search([1, 0], {
      ...lin, nickname: '查无此人',
    }, 3);
    expect(hits).toEqual([]);
  });
});
