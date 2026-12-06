import { BadRequestException, NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';
import {
  decodeMultipartFilename,
  KbDocumentService,
  type UploadedFileMeta,
} from './document.service.js';

const lin: JwtUser = { id: 1, mobile: '13000000001', nickname: '林晓', role: 'user' };
const zhou: JwtUser = { id: 2, mobile: '13000000002', nickname: '周敏', role: 'user' };
const admin: JwtUser = { id: 3, mobile: '13000000003', nickname: '管理员', role: 'admin' };

describe('KbDocumentService', () => {
  let store: KbStore;
  let service: KbDocumentService;

  beforeEach(() => {
    store = new KbStore();
    service = new KbDocumentService(store);
  });

  it('列表按归属过滤，并支持状态/关键字/分类筛选', () => {
    expect(service.list(lin, {})).toHaveLength(6);
    expect(service.list(lin, { status: 'pending' }).map((doc) => doc.id)).toEqual(['d1']);
    expect(service.list(lin, { q: '无人机' }).map((doc) => doc.id)).toEqual(['d2']);
    expect(service.list(lin, { category: '技术方案' }).map((doc) => doc.id)).toEqual(['d3', 'd7']);
    expect(service.list(zhou, {})).toHaveLength(1);
    expect(service.list(admin, {})).toHaveLength(8);
  });

  it('详情对无权用户返回 null', () => {
    expect(service.detail('d1', lin)?.id).toBe('d1');
    expect(service.detail('d5', lin)).toBeNull();
    expect(service.detail('d5', admin)?.id).toBe('d5');
  });

  it('创建草稿时补全附件 id/addedAt，非法格式被拒绝', () => {
    const doc = service.create(
      {
        title: '新文档', category: '技术方案', clearance: '内部', bodyHtml: '<p>正文</p>',
        attachments: [{ name: '附录.pdf', ext: 'PDF', sizeMB: 1, version: 'v1' }],
      },
      lin,
    );
    expect(doc.status).toBe('draft');
    expect(doc.attachments[0].id).toMatch(/^a-/);
    expect(doc.attachments[0].addedAt).toBeTruthy();

    expect(() =>
      service.create(
        {
          title: '坏文档', category: '技术方案', clearance: '内部', bodyHtml: '<p>正文</p>',
          attachments: [{ name: '木马.exe', ext: 'EXE', sizeMB: 1, version: 'v1' }],
        },
        lin,
      ),
    ).toThrow(BadRequestException);
  });

  it('只有草稿/驳回文档可编辑，且不能编辑他人文档', () => {
    expect(() => service.update('d2', { title: '改标题' }, lin)).toThrow(BadRequestException);
    expect(() => service.update('d4', { title: '改标题' }, lin)).not.toThrow();
    expect(() => service.update('d5', { title: '改标题' }, lin)).toThrow(NotFoundException);
  });

  it('提交与撤回的状态前置校验', () => {
    expect(() => service.submit('d1', { changeReason: '理由' }, lin)).toThrow(BadRequestException);
    expect(() => service.withdraw('d3', lin)).toThrow(BadRequestException);
    expect(() => service.submit('d3', { changeReason: '理由' }, lin)).not.toThrow();
    expect(() => service.withdraw('d1', lin)).not.toThrow();
  });

  it('附件上传校验格式/大小，返回可访问 URL 且与 id 一致', () => {
    const file: UploadedFileMeta = {
      originalname: '附录.pdf', size: 2 * 1024 * 1024, mimetype: 'application/pdf',
    };
    const attachment = service.addAttachment('d3', file, lin);
    expect(attachment.ext).toBe('PDF');
    expect(attachment.url).toBe(`/api/kb/documents/d3/attachments/${attachment.id}`);
    expect(service.getAttachment('d3', attachment.id, lin).id).toBe(attachment.id);

    expect(() =>
      service.addAttachment('d3', { ...file, originalname: 'bad.exe' }, lin),
    ).toThrow(BadRequestException);
    expect(() =>
      service.addAttachment('d3', { ...file, size: 101 * 1024 * 1024 }, lin),
    ).toThrow(BadRequestException);
    expect(() => service.removeAttachment('d3', attachment.id, lin)).not.toThrow();
    expect(() => service.removeAttachment('d3', attachment.id, lin)).toThrow(NotFoundException);
  });

  it('multipart 中文文件名按 latin1 解码后能还原', () => {
    // 模拟 busboy：把 UTF-8 字节按 latin1 解读
    const garbled = Buffer.from('附录说明.pdf', 'utf8').toString('latin1');
    expect(garbled).not.toBe('附录说明.pdf');
    expect(decodeMultipartFilename(garbled)).toBe('附录说明.pdf');

    // 已是正确 Unicode 的文件名不能被二次转码
    expect(decodeMultipartFilename('附录说明.pdf')).toBe('附录说明.pdf');
    expect(decodeMultipartFilename('report.pdf')).toBe('report.pdf');

    // Service 上传时使用的是还原后的名字
    const attachment = service.addAttachment(
      'd3',
      { originalname: garbled, size: 1024, mimetype: 'application/pdf' },
      lin,
    );
    expect(attachment.name).toBe('附录说明.pdf');
  });

  it('版本记录对无权用户返回 404', () => {
    expect(service.versions('d1', lin)[0].version).toBe('v4');
    expect(() => service.versions('d5', lin)).toThrow(NotFoundException);
  });
});
