import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import {
  AUDIT_LOGS,
  APPROVAL_ITEMS,
  GRANT_ITEMS,
  ORG_MEMBERS,
  ORG_METRICS,
  ORG_NODES,
  type AuditLog,
  type ApprovalItem,
  type GrantItem,
  type Member,
  type Metric,
  type OrgNode,
} from './kb-mock.data.js';
import { buildDiffHtml } from './document-diff.js';
import {
  MOCK_DOCUMENTS,
  MOCK_NOTIFICATIONS,
  MOCK_REVIEW_CHECKLIST,
  MOCK_REVIEW_TASKS,
  MOCK_ONLINE_HTML,
  type KbAttachment,
  type KbDocument,
  type KbDocumentStats,
  type KbNotification,
  type KbReviewCheck,
  type KbReviewStats,
  type KbReviewTask,
  type KbSubmitDto,
  type KbVersionEvent,
} from './kb-document-mock.data.js';

/**
 * KB 原型数据源。
 * 所有读接口的数据来自 kb-mock.data.ts，写接口的状态保存在进程内存中。
 * 这是第一阶段原型的实现；正式接入数据库时只需替换本 provider，Service 层无需改动。
 */
@Injectable()
export class KbStore {
  private readonly grants: GrantItem[] = clone(GRANT_ITEMS);
  private readonly auditLogs: AuditLog[] = clone(AUDIT_LOGS);
  private readonly approvals: ApprovalItem[] = clone(APPROVAL_ITEMS);
  private readonly orgNodes: OrgNode[] = clone(ORG_NODES);
  private readonly orgMembers: Member[] = clone(ORG_MEMBERS);
  private readonly orgMetrics: Metric[] = clone(ORG_METRICS);
  private readonly favorites = new Map<string, Set<string>>();

  /** 第二阶段：文档 / 审核任务 / 通知，状态保存在进程内存 */
  private readonly documents: KbDocument[] = structuredClone(MOCK_DOCUMENTS);
  private readonly reviewTasks: KbReviewTask[] = structuredClone(MOCK_REVIEW_TASKS);
  private readonly notifications: KbNotification[] = structuredClone(MOCK_NOTIFICATIONS);
  /** 已读状态按用户隔离，避免一个人的「全部已读」影响他人 */
  private readonly noteReadBy = new Map<string, Set<string>>();
  private readonly initialReadNotes = new Set(
    MOCK_NOTIFICATIONS.filter((note) => !note.unread).map((note) => note.id),
  );

  /** 下载凭证签名密钥，进程重启即失效，符合短时签发要求 */
  private readonly downloadSecret = crypto.randomBytes(32);

  getGrants(): GrantItem[] {
    return clone(this.grants);
  }

  addGrant(grant: GrantItem): void {
    this.grants.unshift(grant);
  }

  /** 按授权对象名称收回授权，返回是否命中 */
  removeGrant(name: string): boolean {
    const index = this.grants.findIndex((grant) => grant.name === name);
    if (index < 0) return false;
    this.grants.splice(index, 1);
    return true;
  }

  getAuditLogs(): AuditLog[] {
    return clone(this.auditLogs);
  }

  addAuditLog(log: AuditLog): void {
    this.auditLogs.unshift(log);
  }

  getApprovals(): ApprovalItem[] {
    return clone(this.approvals);
  }

  getOrgNodes(): OrgNode[] {
    return clone(this.orgNodes);
  }

  getOrgMembers(): Member[] {
    return clone(this.orgMembers);
  }

  getOrgMetrics(): Metric[] {
    return clone(this.orgMetrics);
  }

  syncOrg(operator: string): { synced: number; time: string } {
    let synced = 0;
    for (const node of this.orgNodes) {
      if (node.code === 'VIRTUAL') continue;
      node.leader = node.leader || '待分配';
      synced += 1;
    }
    for (const member of this.orgMembers) {
      member.status = '已同步';
      member.statusCls = 'tag-success';
    }
    const time = formatClock();
    this.addAuditLog({
      time, operator, type: '组织同步', object: '集团组织架构',
      summary: `同步 ${synced} 个组织节点、${this.orgMembers.length} 名成员`, result: '成功',
    });
    return { synced, time };
  }

  updateOrgNode(code: string, changes: Partial<Pick<OrgNode, 'leader' | 'count'>>): boolean {
    const node = this.orgNodes.find((item) => item.code === code);
    if (!node) return false;
    if (changes.leader !== undefined) node.leader = changes.leader;
    if (changes.count !== undefined) node.count = changes.count;
    return true;
  }

  importMembers(members: Member[], operator: string): number {
    this.orgMembers.push(...clone(members));
    this.addAuditLog({
      time: formatClock(), operator, type: '成员导入', object: '组织成员',
      summary: `导入 ${members.length} 名成员`, result: '成功',
    });
    return members.length;
  }

  getFavorites(userId: string): string[] {
    return [...(this.favorites.get(userId) ?? [])];
  }

  isFavorite(userId: string, id: string): boolean {
    return this.favorites.get(userId)?.has(id) ?? false;
  }

  /** 切换收藏状态，返回切换后是否已收藏 */
  toggleFavorite(userId: string, id: string): boolean {
    let set = this.favorites.get(userId);
    if (!set) {
      set = new Set<string>();
      this.favorites.set(userId, set);
    }
    if (set.has(id)) {
      set.delete(id);
      return false;
    }
    set.add(id);
    return true;
  }

  /** 生成短时签发的下载凭证，URL 在 5 分钟内有效 */
  signDownloadUrl(title: string, userId: string): { url: string; expiresAt: number; filename: string } {
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const payload = Buffer.from(JSON.stringify({ title, userId, expiresAt })).toString('base64url');
    const signature = crypto
      .createHmac('sha256', this.downloadSecret)
      .update(payload)
      .digest('base64url');
    return {
      url: `/api/kb/preview/download/${payload}.${signature}`,
      expiresAt,
      filename: `${title}.pdf`,
    };
  }

  /** 校验下载凭证，过期或签名不符返回 null */
  verifyDownloadToken(token: string): { title: string; userId: string } | null {
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return null;
    const expected = crypto
      .createHmac('sha256', this.downloadSecret)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        title: string; userId: string; expiresAt: number;
      };
      if (Date.now() > data.expiresAt) return null;
      return { title: data.title, userId: data.userId };
    } catch {
      return null;
    }
  }

  // -------------------------------------------------------------------------
  // 第二阶段：文档 / 审核 / 通知状态机
  // -------------------------------------------------------------------------

  getDocuments(viewer: string, isAdmin: boolean): KbDocument[] {
    return structuredClone(
      this.documents.filter((doc) => this.canView(doc.owner, viewer, isAdmin)),
    );
  }

  getDocument(id: string, viewer: string, isAdmin: boolean): KbDocument | undefined {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc || !this.canView(doc.owner, viewer, isAdmin)) return undefined;
    return structuredClone(doc);
  }

  getDocumentStats(viewer: string, isAdmin: boolean): KbDocumentStats {
    const docs = this.documents.filter((doc) => this.canView(doc.owner, viewer, isAdmin));
    const pendingOverdue = this.reviewTasks.filter(
      (task) =>
        task.status === 'pending' &&
        this.isOverdue(task) &&
        (isAdmin || task.submitter === viewer),
    ).length;
    return {
      pending: docs.filter((doc) => doc.status === 'pending').length,
      published: docs.filter((doc) => doc.status === 'published').length,
      rejected: docs.filter((doc) => doc.status === 'rejected').length,
      draft: docs.filter((doc) => doc.status === 'draft').length,
      pendingOverdue,
    };
  }

  createDraft(dto: KbSubmitDto, owner: string, ownerOrg = '空域管理部'): KbDocument {
    const doc: KbDocument = {
      id: makeId('doc'),
      title: dto.title,
      category: dto.category,
      type: '新增文档',
      status: 'draft',
      clearance: dto.clearance,
      tags: dto.tags ?? [],
      summary: dto.summary ?? '',
      owner,
      ownerOrg,
      updatedAt: formatDateTime(),
      baseVersion: 'v1',
      draftVersion: 'v1',
      // TODO(原型): 正式上线前必须对 bodyHtml 做服务端 XSS 净化，当前按产品确认原样保存。
      bodyHtml: dto.bodyHtml || '<p>（正文待补充）</p>',
      attachments: structuredClone(dto.attachments ?? []),
      changeReason: dto.changeReason,
    };
    this.documents.unshift(doc);
    return structuredClone(doc);
  }

  updateDraft(id: string, patch: Partial<KbSubmitDto>): KbDocument | undefined {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return undefined;
    const editable: readonly (keyof KbSubmitDto)[] = [
      'title', 'category', 'clearance', 'tags', 'summary', 'bodyHtml', 'attachments', 'changeReason',
    ];
    for (const key of editable) {
      if (patch[key] !== undefined) {
        (doc as unknown as Record<string, unknown>)[key] = structuredClone(patch[key]);
      }
    }
    doc.updatedAt = formatDateTime();
    return structuredClone(doc);
  }

  submitDocument(
    id: string,
    changeReason: string,
  ): { id: string; status: 'pending'; submittedAt: string; taskId: string } | undefined {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return undefined;

    const isNew = doc.status === 'draft' && !doc.publishedVersion;
    const versionTo = isNew ? doc.draftVersion : nextVersion(doc.baseVersion);
    const time = formatDateTime();
    doc.status = 'pending';
    doc.type = isNew ? '新增文档' : '修改文档';
    doc.submittedAt = time;
    doc.updatedAt = time;
    doc.draftVersion = versionTo;
    doc.changeReason = changeReason;
    doc.rejectReason = undefined;

    // 原型没有历史正文存储：已发布文档用模拟线上版本，新文档视为无线上版本。
    const onlineHtml = doc.publishedVersion ? MOCK_ONLINE_HTML : '<p>（暂无线上版本）</p>';
    let taskId: string;
    const existing = this.reviewTasks.find(
      (task) => task.docId === id && task.status === 'pending',
    );
    if (existing) {
      taskId = existing.id;
      existing.title = doc.title;
      existing.submitter = doc.owner;
      existing.submitterOrg = doc.ownerOrg;
      existing.type = doc.type;
      existing.versionFrom = isNew ? '—' : doc.baseVersion;
      existing.versionTo = versionTo;
      existing.submittedAt = time;
      existing.waiting = '刚刚';
      existing.changeReason = changeReason;
      existing.onlineHtml = onlineHtml;
      existing.diffHtml = buildDiffHtml(onlineHtml, doc.bodyHtml);
      existing.checklist = MOCK_REVIEW_CHECKLIST.map((label) => ({ label, checked: false }));
    } else {
      taskId = makeId('task');
      this.reviewTasks.unshift({
        id: taskId,
        docId: id,
        title: doc.title,
        submitter: doc.owner,
        submitterOrg: doc.ownerOrg,
        type: doc.type,
        versionFrom: isNew ? '—' : doc.baseVersion,
        versionTo,
        submittedAt: time,
        waiting: '刚刚',
        status: 'pending',
        changeReason,
        checklist: MOCK_REVIEW_CHECKLIST.map((label) => ({ label, checked: false })),
        onlineHtml,
        diffHtml: buildDiffHtml(onlineHtml, doc.bodyHtml),
      });
    }

    this.addNote(
      'review', 'clock', 'info', '审核申请已提交',
      `《${doc.title}》已进入管理员审核队列。`, id, doc.owner,
    );
    return { id: doc.id, status: 'pending', submittedAt: time, taskId };
  }

  withdrawDocument(id: string): boolean {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return false;
    doc.status = 'draft';
    doc.submittedAt = undefined;
    this.removePendingTask(id);
    return true;
  }

  getVersions(id: string): KbVersionEvent[] {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return [];
    return [
      {
        version: doc.draftVersion,
        label: doc.status === 'draft' ? '草稿' : '提交版本',
        time: doc.submittedAt || doc.updatedAt,
        operator: doc.owner,
        status: doc.status,
      },
      {
        version: doc.baseVersion,
        label: '线上版本',
        time: doc.updatedAt,
        operator: '知识库管理员',
        status: doc.publishedVersion ? 'published' : 'archived',
      },
    ];
  }

  addAttachment(id: string, attachment: KbAttachment): boolean {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return false;
    doc.attachments.push(structuredClone(attachment));
    doc.updatedAt = formatDateTime();
    return true;
  }

  removeAttachment(id: string, attachmentId: string): boolean {
    const doc = this.documents.find((item) => item.id === id);
    if (!doc) return false;
    if (!doc.attachments.some((item) => item.id === attachmentId)) return false;
    doc.attachments = doc.attachments.filter((item) => item.id !== attachmentId);
    doc.updatedAt = formatDateTime();
    return true;
  }

  getReviewTasks(): KbReviewTask[] {
    return structuredClone(this.reviewTasks);
  }

  getReviewTask(id: string): KbReviewTask | undefined {
    const task = this.reviewTasks.find((item) => item.id === id);
    return task ? structuredClone(task) : undefined;
  }

  /** R-12 统计卡：全部字段按当前审核任务列表真实计算，与 /review/tasks 保持一致 */
  getReviewStats(): KbReviewStats {
    const pending = this.reviewTasks.filter((task) => task.status === 'pending');
    const processed = this.reviewTasks.filter((task) => task.status !== 'pending');
    const waitingHours = this.reviewTasks
      .map((task) => Number(task.waiting.match(/(\d+)\s*小时/)?.[1] ?? 0))
      .filter((hours) => hours > 0);
    return {
      pending: pending.length,
      processedToday: processed.length,
      approvedToday: this.reviewTasks.filter((task) => task.status === 'approved').length,
      rejectedToday: this.reviewTasks.filter((task) => task.status === 'rejected').length,
      avgHours: waitingHours.length
        ? Math.round((waitingHours.reduce((sum, h) => sum + h, 0) / waitingHours.length) * 10) / 10
        : 0,
      overdue: pending.filter((task) => this.isOverdue(task)).length,
    };
  }

  toggleCheck(taskId: string, index: number): KbReviewCheck[] | undefined {
    const task = this.reviewTasks.find((item) => item.id === taskId);
    if (!task || index < 0 || index >= task.checklist.length) return undefined;
    task.checklist[index].checked = !task.checklist[index].checked;
    return structuredClone(task.checklist);
  }

  /** 通过审核：任务 approved、文档 published、通知提交人，三步在同一内存写中完成 */
  approveTask(id: string, comment: string): KbReviewTask | undefined {
    const task = this.reviewTasks.find((item) => item.id === id);
    if (!task) return undefined;
    task.status = 'approved';
    task.comment = comment;
    const doc = this.documents.find((item) => item.id === task.docId);
    if (doc) {
      doc.status = 'published';
      doc.baseVersion = task.versionTo;
      doc.publishedVersion = task.versionTo;
      doc.draftVersion = task.versionTo;
      doc.updatedAt = formatDateTime();
    }
    this.addNote(
      'review', 'check', 'success', '文档审核通过',
      `《${task.title}》已发布，读者现在可以看到最新版本。`, task.docId, task.submitter,
    );
    return structuredClone(task);
  }

  rejectTask(id: string, reason: string): KbReviewTask | undefined {
    const task = this.reviewTasks.find((item) => item.id === id);
    if (!task) return undefined;
    task.status = 'rejected';
    task.comment = reason;
    const doc = this.documents.find((item) => item.id === task.docId);
    if (doc) {
      doc.status = 'rejected';
      doc.rejectReason = reason;
      doc.updatedAt = formatDateTime();
    }
    this.addNote(
      'review', 'x', 'danger', '申请已驳回',
      `《${task.title}》：${reason}`, task.docId, task.submitter,
    );
    return structuredClone(task);
  }

  getNotifications(viewer: string, isAdmin: boolean): KbNotification[] {
    return this.notifications
      .filter((note) => this.canReadNote(note, viewer, isAdmin))
      .sort((a, b) => {
        const aUnread = this.isUnread(a, viewer);
        const bUnread = this.isUnread(b, viewer);
        if (aUnread !== bUnread) return aUnread ? -1 : 1;
        return b.time.localeCompare(a.time);
      })
      .map((note) => ({
        ...structuredClone(note),
        unread: this.isUnread(note, viewer),
      }));
  }

  markNoteRead(id: string, viewer: string, isAdmin: boolean): KbNotification | undefined {
    const note = this.notifications.find(
      (item) => item.id === id && this.canReadNote(item, viewer, isAdmin),
    );
    if (!note) return undefined;
    this.setRead(id, viewer);
    return { ...structuredClone(note), unread: false };
  }

  markAllRead(viewer: string, isAdmin: boolean): number {
    let updated = 0;
    for (const note of this.notifications) {
      if (this.canReadNote(note, viewer, isAdmin) && this.isUnread(note, viewer)) {
        this.setRead(note.id, viewer);
        updated += 1;
      }
    }
    return updated;
  }

  private canReadNote(note: KbNotification, viewer: string, isAdmin: boolean): boolean {
    return isAdmin || !note.toUser || note.toUser === viewer;
  }

  private isUnread(note: KbNotification, viewer: string): boolean {
    return (
      !this.initialReadNotes.has(note.id) &&
      !(this.noteReadBy.get(note.id)?.has(viewer) ?? false)
    );
  }

  private setRead(id: string, viewer: string): void {
    let readers = this.noteReadBy.get(id);
    if (!readers) {
      readers = new Set<string>();
      this.noteReadBy.set(id, readers);
    }
    readers.add(viewer);
  }

  private canView(owner: string, viewer: string, isAdmin: boolean): boolean {
    return isAdmin || owner === viewer;
  }

  private removePendingTask(docId: string): void {
    for (let i = this.reviewTasks.length - 1; i >= 0; i -= 1) {
      if (this.reviewTasks[i].docId === docId && this.reviewTasks[i].status === 'pending') {
        this.reviewTasks.splice(i, 1);
      }
    }
  }

  /** 原型用 waiting 字符串记录等待时长；超过 24 小时视为超时 */
  private isOverdue(task: KbReviewTask): boolean {
    const hours = Number(task.waiting.match(/(\d+)\s*小时/)?.[1] ?? 0);
    return hours >= 24;
  }

  private addNote(
    type: KbNotification['type'],
    icon: string,
    kind: KbNotification['kind'],
    title: string,
    desc: string,
    docId?: string,
    toUser?: string,
  ): void {
    this.notifications.unshift({
      id: makeId('note'),
      type,
      icon,
      kind,
      title,
      desc,
      time: '刚刚',
      unread: true,
      docId,
      toUser,
    });
  }
}

function clone<T>(value: T): T {
  return Array.isArray(value) ? (value.map((item) => ({ ...item })) as T) : value;
}

function formatClock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** 进程内唯一 ID，带随机后缀避免同一毫秒内重复 */
function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatDateTime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function nextVersion(current: string): string {
  const num = Number((current.match(/\d+/g) || ['0']).pop());
  return `v${Number.isFinite(num) ? num + 1 : 1}`;
}
