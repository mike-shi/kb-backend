import { KbStore } from './kb-store.js';

describe('KbStore', () => {
  let store: KbStore;

  beforeEach(() => {
    store = new KbStore();
  });

  it('keeps grants isolated between instances', () => {
    store.addGrant({
      name: '测试授权', sub: '', type: 'org', typeLabel: '组织', icon: '',
      avatarCls: 'object-org', actions: ['查看'], clearance: '公开',
      clearanceCls: '', inherit: '不继承', expiry: '长期有效',
      status: '生效中', statusCls: 'tag-success',
    });

    expect(store.getGrants().some((grant) => grant.name === '测试授权')).toBe(true);
    expect(new KbStore().getGrants().some((grant) => grant.name === '测试授权')).toBe(false);
  });

  it('toggles favorites per user', () => {
    expect(store.toggleFavorite('1', 'r1')).toBe(true);
    expect(store.toggleFavorite('1', 'r1')).toBe(false);
    expect(store.getFavorites('1')).toEqual([]);
    expect(store.isFavorite('2', 'r1')).toBe(false);
  });

  it('finds a Dify file by title within viewer permission', () => {
    store.addAttachment('d1', {
      id: 'a-dify', name: '空域分类附录A.pdf', ext: 'PDF', sizeMB: 1,
      version: 'v1', addedAt: '2026-12-04 09:10', difyFileId: 'dify-file-1',
    });

    expect(store.findDifyFileByTitle('空域分类附录A.pdf', '林晓', false)).toEqual({
      fileId: 'dify-file-1', name: '空域分类附录A.pdf',
    });
    expect(store.findDifyFileByTitle('空域分类附录A.pdf', '周敏', false)).toBeNull();
    expect(store.findDifyFileByTitle('空域分类附录A.pdf', '周敏', true)).toEqual({
      fileId: 'dify-file-1', name: '空域分类附录A.pdf',
    });
  });

  it('records an audit log on organization sync', () => {
    const result = store.syncOrg('陈予安');

    expect(result.synced).toBe(7);
    expect(store.getAuditLogs()[0]).toMatchObject({
      operator: '陈予安', type: '组织同步', result: '成功',
    });
  });
});
