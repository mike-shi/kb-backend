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
}

function clone<T>(value: T): T {
  return Array.isArray(value) ? (value.map((item) => ({ ...item })) as T) : value;
}

function formatClock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
