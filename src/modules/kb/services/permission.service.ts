import { Injectable, NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import {
  GRANT_FILTERS,
  GRANT_SCOPES,
  MATRIX_ROLES,
  MATRIX_ROWS,
  PERMISSION_RULES,
  RULE_DIMENSIONS,
  type GrantItem,
} from '../data/kb-mock.data.js';
import type { GrantQueryDto } from '../dto/query.dto.js';
import type { CreateGrantDto, RemoveGrantDto, SimulateDto } from '../dto/write.dto.js';

export interface SimulationResult {
  user: string;
  title: string;
  allowed: boolean;
  reason: string;
  matchedGrant: string | null;
  actions: string[];
}

@Injectable()
export class KbPermissionService {
  constructor(private readonly store: KbStore) {}

  scopes() {
    return GRANT_SCOPES;
  }

  grantFilters() {
    return GRANT_FILTERS;
  }

  ruleDimensions() {
    return RULE_DIMENSIONS;
  }

  rules() {
    return PERMISSION_RULES;
  }

  roles() {
    return MATRIX_ROLES;
  }

  matrix() {
    return MATRIX_ROWS;
  }

  grants(query: GrantQueryDto): GrantItem[] {
    let items = this.store.getGrants();
    if (query.scopeId && !GRANT_SCOPES.some((scope) => scope.code === query.scopeId)) {
      throw new NotFoundException('知识空间不存在');
    }
    if (query.type && query.type !== 'all') {
      items = items.filter((item) => item.type === query.type);
    }
    if (query.q?.trim()) {
      const keyword = query.q.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(keyword) ||
          item.sub.toLowerCase().includes(keyword),
      );
    }
    return items;
  }

  createGrant(dto: CreateGrantDto, operator: string): GrantItem {
    const labels: Record<string, string> = {
      org: '组织', role: '角色', user: '个人',
      team: '虚拟团队', tag: '标签', app: '应用',
    };
    const grant: GrantItem = {
      name: dto.name,
      sub: dto.sub ?? '',
      type: dto.type,
      typeLabel: dto.typeLabel ?? labels[dto.type] ?? dto.type,
      icon: dto.icon ?? '',
      avatarCls: dto.avatarCls ?? `object-${dto.type}`,
      actions: [...dto.actions],
      clearance: dto.clearance,
      clearanceCls: dto.clearance === '公开' ? '' : 'tag-warning',
      inherit: dto.inherit ?? '不继承',
      expiry: dto.expiry ?? '长期有效',
      status: '生效中',
      statusCls: 'tag-success',
    };
    if (this.store.getGrants().some((item) => item.name === grant.name)) {
      throw new NotFoundException('同名授权已存在');
    }
    this.store.addGrant(grant);
    this.store.addAuditLog({
      time: clock(),
      operator,
      type: '新增授权',
      object: grant.name,
      summary: `授予 ${grant.actions.join('、')}，密级 ${grant.clearance}`,
      result: '成功',
    });
    return grant;
  }

  removeGrant(dto: RemoveGrantDto, operator: string): { name: string } {
    if (!this.store.removeGrant(dto.name)) {
      throw new NotFoundException('授权不存在');
    }
    this.store.addAuditLog({
      time: clock(), operator, type: '收回授权',
      object: dto.name, summary: '移除全部授权，权限即时生效', result: '成功',
    });
    return { name: dto.name };
  }

  approvals() {
    return this.store.getApprovals();
  }

  auditLogs() {
    return this.store.getAuditLogs();
  }

  /** 权限模拟器：按原型数据做最小权限判断，不泄露无权内容 */
  simulate(dto: SimulateDto): SimulationResult {
    const userGrant = this.store
      .getGrants()
      .find((grant) => grant.name === dto.user || grant.name.includes(dto.user));

    if (!userGrant) {
      return {
        user: dto.user, title: dto.title, allowed: false,
        reason: '未找到该用户的授权记录，按最小权限原则拒绝',
        matchedGrant: null, actions: [],
      };
    }

    const allowed = userGrant.actions.includes('查看') || userGrant.actions.includes('预览');
    return {
      user: dto.user,
      title: dto.title,
      allowed,
      reason: allowed
        ? `命中授权对象「${userGrant.name}」，密级 ${userGrant.clearance}`
        : '授权对象未被授予查看或预览能力',
      matchedGrant: userGrant.name,
      actions: allowed ? [...userGrant.actions] : [],
    };
  }
}

function clock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
