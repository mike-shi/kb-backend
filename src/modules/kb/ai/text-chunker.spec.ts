import type { KbDocument } from '../data/kb-document-mock.data.js';
import { chunkDocument, cosineSimilarity, htmlToParagraphs } from './text-chunker.js';

function doc(overrides: Partial<KbDocument> = {}): KbDocument {
  return {
    id: 'd1', title: '差旅管理办法', category: '制度规范', type: '修改文档',
    status: 'published', clearance: '内部', tags: [], summary: '', owner: '林晓',
    ownerOrg: '空域管理部', updatedAt: '2026-12-01 10:00', baseVersion: 'v1',
    draftVersion: 'v1', publishedVersion: 'v2', bodyHtml: '', attachments: [],
    ...overrides,
  };
}

describe('text-chunker', () => {
  it('HTML 转段落：去标签、还原实体、过滤空行', () => {
    const lines = htmlToParagraphs(
      '<h2>标题</h2><p>第一行 &amp; 第二行</p><p>&nbsp;</p><ul><li>条款</li></ul>',
    );
    expect(lines).toEqual(['标题', '第一行 & 第二行', '条款']);
  });

  it('切块携带权限元数据与版本', () => {
    const chunks = chunkDocument(
      doc({ bodyHtml: '<p>' + '差旅报销标准说明。'.repeat(6) + '</p>' }),
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      docId: 'd1', title: '差旅管理办法', version: 'v2',
      clearance: '内部', owner: '林晓',
    });
    expect(chunks[0].text).toContain('差旅管理办法');
  });

  it('长段落按句号切分，过滤过短片段', () => {
    const long = Array.from({ length: 60 }, (_, i) => `这是第${i}条完整的规定内容，需要说明具体执行标准和责任人。`).join('');
    const chunks = chunkDocument(doc({ bodyHtml: `<p>${long}</p>` }));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.text.length <= 530)).toBe(true);
    expect(chunkDocument(doc({ bodyHtml: '<p>太短</p>' }))).toHaveLength(0);
  });

  it('余弦相似度：同向量为 1，正交为 0，维度不符为 0', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0], [1, 0, 0])).toBe(0);
  });
});
