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
import {
  DifyFileClient,
  type DifyDownloadedFile,
} from './dify-file.client.js';

/** multipart 上传文件的元信息 */
export interface UploadedFileMeta {
  originalname: string;
  size: number;
  mimetype: string;
  buffer?: Buffer;
}

@Injectable()
export class KbDocumentService {
  constructor(
    private readonly store: KbStore,
    private readonly dify: DifyFileClient,
  ) {}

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

  async addAttachment(
    id: string,
    file: UploadedFileMeta,
    datasetId: string,
    viewer: JwtUser,
  ): Promise<KbAttachment> {
    if (!datasetId) {
      throw new BadRequestException('缺少知识库 ID（datasetId），请由前端传入');
    }
    assertSafeDatasetId(datasetId);
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    if (!doc) throw new NotFoundException('文档不存在');
    if (doc.status !== 'draft' && doc.status !== 'rejected') {
      throw new BadRequestException('仅草稿或被驳回的文档可以添加附件');
    }
    if (!file?.buffer?.length) {
      throw new BadRequestException('未接收到上传文件');
    }

    const name = decodeMultipartFilename(file.originalname);
    const ext = normalizeExt(name);
    if (!(KB_ATTACHMENT_EXTS as readonly string[]).includes(ext)) {
      throw new BadRequestException(`附件格式不支持：${ext || '未知'}`);
    }
    const sizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
    if (sizeMB > KB_MAX_ATTACHMENT_MB) {
      throw new BadRequestException(`单个附件不能超过 ${KB_MAX_ATTACHMENT_MB}MB`);
    }

    const created = await this.dify.createDocument({
      buffer: file.buffer,
      filename: name,
      mimetype: file.mimetype,
      datasetId,
    });

    const attachmentId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const attachment: KbAttachment = {
      id: attachmentId,
      name,
      ext,
      sizeMB: Math.max(sizeMB, 0.01),
      version: 'v1',
      addedAt: formatDateTime(),
      url: `/api/kb/documents/${id}/attachments/${attachmentId}/download`,
      difyFileId: created.document.id,
      difyDatasetId: datasetId,
    };
    if (!this.store.addAttachment(id, attachment)) {
      throw new NotFoundException('文档不存在');
    }
    return attachment;
  }

  /** 无 Dify 签名 URL 时的附件元信息端点 */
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

  /** 通过 Dify 知识库文档下载接口获取附件，受文档归属权限约束；datasetId 可由前端覆盖 */
  async downloadAttachment(
    id: string,
    attachmentId: string,
    viewer: JwtUser,
    datasetId?: string,
  ): Promise<{ file: DifyDownloadedFile; filename: string }> {
    const doc = this.store.getDocument(id, viewer.nickname, viewer.role === 'admin');
    const attachment = doc?.attachments.find((item) => item.id === attachmentId);
    if (!attachment) throw new NotFoundException('附件不存在');
    if (!attachment.difyFileId) {
      throw new BadRequestException('该附件未关联 Dify 知识库文档，无法下载');
    }
    if (datasetId) assertSafeDatasetId(datasetId);
    const targetDatasetId = datasetId || attachment.difyDatasetId;
    if (!targetDatasetId) {
      throw new BadRequestException('缺少知识库 ID（datasetId），请由前端传入');
    }
    const file = await this.dify.downloadDocument(
      targetDatasetId,
      attachment.difyFileId,
    );
    return { file, filename: attachment.name };
  }

  /** 入参只有元信息，id/addedAt 由后端补全；携带 difyFileId 时可下载 */
  private toAttachment(item: AttachmentDto): KbAttachment {
    return {
      id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      ext: normalizeExt(item.ext),
      sizeMB: item.sizeMB,
      version: item.version,
      addedAt: formatDateTime(),
      difyFileId: item.difyFileId,
      difyDatasetId: item.difyDatasetId,
      sourceUrl: item.sourceUrl,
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

/**
 * 还原 multipart/form-data 中被 latin1 解码的中文文件名。
 *
 * busboy（multer 底层）按 latin1 解析 filename，而浏览器以 UTF-8 发送，
 * 因此「附录.pdf」会变成乱码。把字符按 latin1 编回字节，再按 UTF-8 解码即可还原。
 * 已含 CJK/假名/韩文字符（说明已是正确 Unicode）或转码出现替换字符时保持原样。
 */
export function decodeMultipartFilename(name: string): string {
  if ([...name].every((ch) => ch.charCodeAt(0) <= 0x7f)) return name; // 纯 ASCII
  if (/[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/.test(name)) {
    return name; // 已是正确解码的 Unicode
  }
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
}

function assertSafeDatasetId(value: string): void {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new BadRequestException('非法的知识库 ID（datasetId）');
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
