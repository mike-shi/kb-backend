import { Injectable, NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import type { KbNotification } from '../data/kb-document-mock.data.js';
import type { NotificationQueryDto } from '../dto/notification.dto.js';
import type { JwtUser } from '../guards/admin.guard.js';

@Injectable()
export class KbNotificationService {
  constructor(private readonly store: KbStore) {}

  /** N-11 按当前用户归属过滤，未读优先、时间倒序（排序在 store 完成） */
  list(viewer: JwtUser, query: NotificationQueryDto): KbNotification[] {
    let notes = this.store.getNotifications(viewer.nickname, viewer.role === 'admin');
    if (query.type) {
      notes = notes.filter((note) => note.type === query.type);
    }
    if (query.unreadOnly) {
      notes = notes.filter((note) => note.unread);
    }
    return notes;
  }

  markRead(id: string, viewer: JwtUser): KbNotification {
    const note = this.store.markNoteRead(id, viewer.nickname, viewer.role === 'admin');
    if (!note) throw new NotFoundException('通知不存在');
    return note;
  }

  markAllRead(viewer: JwtUser): { updated: number } {
    return { updated: this.store.markAllRead(viewer.nickname, viewer.role === 'admin') };
  }
}
