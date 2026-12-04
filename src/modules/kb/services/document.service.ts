import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  KB_ATTACHMENT_EXTS,
  KB_MAX_ATTACHMENT_MB,
  type AttachmentDto,
  type CreateDocumentDto,
  type DocumentQueryDto,
  type SubmitDocumentDto,
  type UpdateDocumentDto,
} from '../dto/document.dto.js';
import { KbStore } from '../data/kb-store.js';
import type {
  KbAttachment,
  KbDocument,
  KbSubmitDto,
  KbVersionEvent,
} from '../data/kb-document-mock.data.js';
import type { JwtUser } from '../guards/admin.guard.js';

/** multipart 上传文件的元信息（原型阶段不读取二进制内容） */
export interface UploadedFileMeta {
  originalname: string;
  size: number;
  mimetype: string;
  buffer?: Buffer;
}

@Injectable()
export class KbDocumentService {
  constructor(private readonly store: KbStore) {}

  list(viewer: JwtUser, query: DocumentQueryDto): KbDocument[] {
    let docs = this.store.getDocuments(viewer.nickname, viewer.role === 'admin');
    if (query.status) {
      docs = docs.filter((doc) => doc.status === query.status);
    }
    if (query.q) {
      const keyword = query.q.trim().toLowerCase();
      docs = docs.filter((doc) => doc.title.toLowerCase().includes(keyword));
    }
    if (query.category) {
      docs = docs.filter((doc) => doc.category === query.category);
    }
    return docs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  stats(viewer: JwtUser) {
    return this.store.getDocumentStats(viewer.nickname, viewer.role === 'admin');
  }

  /** 契约 D-13：不存在（含无权访问）返回 null，避免泄露文档存在性 */
  detail(id: string, viewer: JwtUser): KbDocument | null {
    return this.store.getDocument(id, viewer.nickname, viewer.role === 'admin') ?? null;
  }

  create(dto: CreateDocumentDto, viewer: JwtUser): KbDocument {
    this.validateAttachments(dto.attachments ?? []);
    const input: KbSubmitDto = {
      ...dto,
      attachments: dto.attachments?.map((item) => this.toAttachment(item)),
    };
    return this.store.createDraft(input, viewer.nickname);
  }

  update(id: string, dto: UpdateDocumentDto, viewer: JwtUser): KbDocument {
    this.requireEditable(id, viewer, '编辑');
    if (dto.attachments) this.validateAttachments(dto.attachments);
    const patch: Partial<KbSubmitDto> = {
      title: dto.title,
      category: dto.category,
      clearance: dto.clearance,
      tags: dto.tags,
      summary: dto.summary,
      bodyHtml: dto.bodyHtml,
      changeReason: dto.changeReason,
      attachments: dto.attachments?.map((item) => this.toAttachment(item)),
    };
    const updated = this.store.updateDraft(id, patch);
    if (!updated) throw new NotFoundException('文档不存在');
    return updated;
  }

  submit(id: string, dto: SubmitDocumentDto, viewer: JwtUser) {
    this.requireEditable(id, viewer, '提交审核');
    const result = this.store.submitDocument(id, dto.changeReason);
    if (!result) throw new NotFoundException('文档不存在');
    return result;
  }

  withdraw(id: string, viewer: JwtUser): { id: string; status: 'draft' } {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    if (doc.status !== 'pending') {
      throw new BadRequestException('只有待审核的文档可以撤回');
    }
    if (!this.store.withdrawDocument(id)) throw new NotFoundException('文档不存在');
    return { id, status: 'draft' };
  }

  versions(id: string, viewer: JwtUser): KbVersionEvent[] {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    return this.store.getVersions(id);
  }

  addAttachment(id: string, file: UploadedFileMeta, viewer: JwtUser): KbAttachment {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    if (doc.status !== 'draft' && doc.status !== 'rejected') {
      throw new BadRequestException('仅草稿或被驳回的文档可以添加附件');
    }

    const ext = normalizeExt(file.originalname);
    if (!(KB_ATTACHMENT_EXTS as readonly string[]).includes(ext)) {
      throw new BadRequestException(`附件格式不支持：${ext || '未知'}`);
    }
    const sizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
    if (sizeMB > KB_MAX_ATTACHMENT_MB) {
      throw new BadRequestException(`单个附件不能超过 ${KB_MAX_ATTACHMENT_MB}MB`);
    }

    const attachmentId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const attachment: KbAttachment = {
      id: attachmentId,
      name: file.originalname,
      ext,
      sizeMB: Math.max(sizeMB, 0.01),
      version: 'v1',
      addedAt: formatDateTime(),
      url: `/api/kb/documents/${id}/attachments/${attachmentId}`,
    };
    if (!this.store.addAttachment(id, attachment)) {
      throw new NotFoundException('文档不存在');
    }
    return attachment;
  }

  /** 原型阶段附件只存元信息，该端点让模拟 URL 可访问 */
  getAttachment(id: string, attachmentId: string, viewer: JwtUser): KbAttachment {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    const attachment = doc?.attachments.find((item) => item.id === attachmentId);
    if (!attachment) throw new NotFoundException('附件不存在');
    return attachment;
  }

  removeAttachment(id: string, attachmentId: string, viewer: JwtUser): { removed: true } {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    if (!this.store.removeAttachment(id, attachmentId)) {
      throw new NotFoundException('附件不存在');
    }
    return { removed: true };
  }

  private requireEditable(id: string, viewer: JwtUser, action: string): KbDocument {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    if (doc.status !== 'draft' && doc.status !== 'rejected') {
      throw new BadRequestException(`只有草稿或被驳回的文档可以${action}`);
    }
    return doc;
  }

  /** 入参只有元信息，id/addedAt 由后端补全 */
  private toAttachment(item: AttachmentDto): KbAttachment {
    return {
      id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      ext: normalizeExt(item.ext),
      sizeMB: item.sizeMB,
      version: item.version,
      addedAt: formatDateTime(),
    };
  }

  private validateAttachments(attachments: AttachmentDto[]): void {
    for (const item of attachments) {
      const ext = normalizeExt(item.ext);
      if (!(KB_ATTACHMENT_EXTS as readonly string[]).includes(ext)) {
        throw new BadRequestException(`附件格式不支持：${ext || '未知'}`);
      }
      if (item.sizeMB > KB_MAX_ATTACHMENT_MB) {
        throw new BadRequestException(`单个附件不能超过 ${KB_MAX_ATTACHMENT_MB}MB`);
      }
    }
  }
}

function normalizeExt(value: string): string {
  const raw = value.includes('.') ? (value.split('.').pop() ?? '') : value;
  return raw.toUpperCase();
}

function formatDateTime(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
