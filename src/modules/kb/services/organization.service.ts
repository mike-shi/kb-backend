import { Injectable, NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import type { GrantQueryDto, PaginationDto } from '../dto/query.dto.js';
import type {
  ImportMembersDto,
  SimulateDto,
  UpdateOrgDto,
} from '../dto/write.dto.js';

@Injectable()
export class KbOrganizationService {
  constructor(private readonly store: KbStore) {}

  nodes() {
    return this.store.getOrgNodes();
  }

  metrics() {
    return this.store.getOrgMetrics();
  }

  members(query: GrantQueryDto & PaginationDto) {
    let items = this.store.getOrgMembers();
    if (query.q?.trim()) {
      const keyword = query.q.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(keyword) ||
          item.dept.toLowerCase().includes(keyword) ||
          item.role.toLowerCase().includes(keyword),
      );
    }
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      total: items.length,
      page,
      pageSize,
    };
  }

  sync(operator: string) {
    return this.store.syncOrg(operator);
  }

  update(code: string, dto: UpdateOrgDto, operator: string) {
    if (!this.store.updateOrgNode(code, dto)) {
      throw new NotFoundException('组织节点不存在');
    }
    this.store.addAuditLog({
      time: clock(), operator, type: '组织编辑', object: code,
      summary: '更新组织负责人或成员数', result: '成功',
    });
    return { code };
  }

  import(dto: ImportMembersDto, operator: string) {
    const members = dto.members.map((item) => ({
      avatar: item.name.charAt(0),
      name: item.name,
      dept: item.dept ?? '',
      position: item.position ?? '',
      role: item.role ?? '',
      status: '已同步',
      statusCls: 'tag-success',
    }));
    const count = this.store.importMembers(members, operator);
    return { imported: count };
  }

  /** 组织维度的权限模拟：复用权限中心的模拟逻辑 */
  simulate(_dto: SimulateDto) {
    return { supported: false, message: '请使用 /kb/permission/simulate' };
  }
}

function clock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
