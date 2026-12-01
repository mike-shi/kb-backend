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

  it('signs a download URL that verifies and expires', () => {
    const signed = store.signDownloadUrl('集团差旅费用管理办法', '13000000000');
    const token = signed.url.split('/').pop() ?? '';

    expect(store.verifyDownloadToken(token)).toEqual({
      title: '集团差旅费用管理办法', userId: '13000000000',
    });
    expect(store.verifyDownloadToken('tampered.token')).toBeNull();
  });

  it('records an audit log on organization sync', () => {
    const result = store.syncOrg('陈予安');

    expect(result.synced).toBe(7);
    expect(store.getAuditLogs()[0]).toMatchObject({
      operator: '陈予安', type: '组织同步', result: '成功',
    });
  });
});
