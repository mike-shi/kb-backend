import { NotFoundException } from '@nestjs/common';
import { KbDirectoryService } from './directory.service.js';

describe('KbDirectoryService', () => {
  const service = new KbDirectoryService();

  it('builds the directory tree from parentId', () => {
    const { tree, total } = service.tree();

    expect(total).toBe(16);
    expect(tree.map((node) => node.id)).toEqual(['root']);
    const root = tree[0];
    expect(root.children.map((node) => node.id)).toEqual([
      'zhengdu', 'biaozhun', 'liucheng', 'jingyan',
    ]);
    expect(root.children[0].children[0].id).toBe('anquan');
    expect(root.children[0].children[0].children[0].id).toBe('yingji');
  });

  it('leaves leaf nodes with an empty children array', () => {
    const { tree } = service.tree();
    const leaf = tree[0].children[0].children[0].children[0].children[0];

    expect(leaf.id).toBe('yingji-zonghe');
    expect(leaf.children).toEqual([]);
  });

  it('returns all items when no kind filter is given', () => {
    expect(service.items({})).toHaveLength(5);
    expect(service.items({ kind: '全部' })).toHaveLength(5);
  });

  it('filters items by kind', () => {
    const items = service.items({ kind: '制度' });

    expect(items.map((item) => item.id)).toEqual(['d1', 'd2']);
  });

  it('rejects an unknown nodeId', () => {
    expect(() => service.items({ nodeId: 'missing' })).toThrow(NotFoundException);
  });
});
