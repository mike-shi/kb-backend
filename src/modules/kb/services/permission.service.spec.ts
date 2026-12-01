import { NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import { KbPermissionService } from './permission.service.js';
import { KbOrganizationService } from './organization.service.js';
import type { CreateGrantDto } from '../dto/write.dto.js';

describe('KbPermissionService', () => {
  let store: KbStore;
  let service: KbPermissionService;

  beforeEach(() => {
    store = new KbStore();
    service = new KbPermissionService(store);
  });

  it('filters grants by type and keyword', () => {
    expect(service.grants({ type: 'org' }).map((item) => item.name)).toEqual(['安全监督部']);
    expect(service.grants({ q: '林书禾' }).map((item) => item.type)).toEqual(['user']);
    expect(service.grants({})).toHaveLength(5);
  });

  it('rejects an unknown scope', () => {
    expect(() => service.grants({ scopeId: 'NOT-EXIST' })).toThrow(NotFoundException);
  });

  it('creates and removes a grant with an audit trail', () => {
    const dto: CreateGrantDto = {
      name: '测试角色', type: 'role', actions: ['查看', '预览'], clearance: '内部',
    };

    const created = service.createGrant(dto, '陈予安');
    expect(created.name).toBe('测试角色');
    expect(service.grants({})).toHaveLength(6);
    expect(store.getAuditLogs()[0].type).toBe('新增授权');

    expect(service.removeGrant({ name: '测试角色' }, '陈予安')).toEqual({ name: '测试角色' });
    expect(service.grants({})).toHaveLength(5);
    expect(store.getAuditLogs()[0].type).toBe('收回授权');
  });

  it('rejects a duplicate grant', () => {
    expect(() =>
      service.createGrant({
        name: '安全监督部', type: 'org', actions: ['查看'], clearance: '内部',
      }, '陈予安'),
    ).toThrow(NotFoundException);
  });

  it('does not leak content for users without a grant', () => {
    const result = service.simulate({ user: '陌生人', title: '秘密文档' });

    expect(result.allowed).toBe(false);
    expect(result.matchedGrant).toBeNull();
    expect(result.actions).toEqual([]);
  });

  it('simulates an allowed user', () => {
    const result = service.simulate({ user: '林书禾', title: '差旅费用报销标准' });

    expect(result.allowed).toBe(true);
    expect(result.matchedGrant).toBe('林书禾');
    expect(result.actions).toContain('检索');
  });
});

describe('KbOrganizationService', () => {
  let store: KbStore;
  let service: KbOrganizationService;

  beforeEach(() => {
    store = new KbStore();
    service = new KbOrganizationService(store);
  });

  it('paginates and keyword-filters members', () => {
    const result = service.members({ page: 1, pageSize: 2 });

    expect(result.items).toHaveLength(2);
    expect(result.total).toBe(5);

    const filtered = service.members({ q: '林书禾' });
    expect(filtered.items.map((item) => item.name)).toEqual(['林书禾']);
  });

  it('updates a node and records the edit', () => {
    expect(service.update('ZNE-1020', { leader: '张伟' }, '陈予安')).toEqual({ code: 'ZNE-1020' });
    expect(service.nodes().find((node) => node.code === 'ZNE-1020')?.leader).toBe('张伟');
    expect(store.getAuditLogs()[0].type).toBe('组织编辑');
  });

  it('rejects an unknown node', () => {
    expect(() => service.update('MISSING', { leader: '张伟' }, '陈予安')).toThrow(NotFoundException);
  });

  it('imports members and records the import', () => {
    const result = service.import({
      members: [{ name: '张伟', dept: '安全监督部' } as never],
    } as never, '陈予安');

    expect(result.imported).toBe(1);
    expect(service.members({}).total).toBe(6);
    expect(store.getAuditLogs()[0].type).toBe('成员导入');
  });
});
