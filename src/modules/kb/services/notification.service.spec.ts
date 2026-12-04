import { NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';
import { KbNotificationService } from './notification.service.js';

const lin: JwtUser = { id: 1, mobile: '13000000001', nickname: '林晓', role: 'user' };
const zhou: JwtUser = { id: 2, mobile: '13000000002', nickname: '周敏', role: 'user' };
const admin: JwtUser = { id: 3, mobile: '13000000003', nickname: '管理员', role: 'admin' };

describe('KbNotificationService', () => {
  let store: KbStore;
  let service: KbNotificationService;

  beforeEach(() => {
    store = new KbStore();
    service = new KbNotificationService(store);
  });

  it('按归属过滤，类型/未读筛选，未读优先', () => {
    expect(service.list(lin, {}).map((note) => note.id)).toEqual(['n2', 'n1', 'n3', 'n4']);
    expect(service.list(zhou, {}).map((note) => note.id)).toEqual(['n4']);
    expect(service.list(admin, {})).toHaveLength(4);
    expect(service.list(lin, { type: 'system' }).map((note) => note.id)).toEqual(['n4']);
    expect(service.list(lin, { unreadOnly: true }).map((note) => note.id)).toEqual(['n2', 'n1']);
  });

  it('单条已读只能操作本人可见的通知', () => {
    expect(service.markRead('n1', lin).unread).toBe(false);
    expect(() => service.markRead('n1', zhou)).toThrow(NotFoundException);
    expect(service.markRead('n4', zhou).unread).toBe(false);
  });

  it('全部已读返回本人在更新数量', () => {
    expect(service.markAllRead(lin)).toEqual({ updated: 2 });
    expect(service.list(lin, { unreadOnly: true })).toEqual([]);
    // 已读状态按用户隔离：林晓已读不影响管理员的未读计数
    expect(service.markAllRead(admin)).toEqual({ updated: 2 });
  });
});
