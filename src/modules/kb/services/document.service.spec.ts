import { BadGatewayException, BadRequestException, NotFoundException } from '@nestjs/common';
import { KbStore } from '../data/kb-store.js';
import type { JwtUser } from '../guards/admin.guard.js';
import type {
  DifyCreateDocumentResult,
  DifyDownloadedFile,
  DifyFileClient,
} from './dify-file.client.js';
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
  let dify: {
    createDocument: ReturnType<typeof vi.fn>;
    downloadDocument: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    store = new KbStore();
    dify = {
      createDocument: vi.fn(async (): Promise<DifyCreateDocumentResult> => ({
        document: { id: 'dify-doc-1', name: '附录.pdf', indexing_status: 'indexing' },
        batch: 'batch-1',
      })),
      downloadDocument: vi.fn(async (): Promise<DifyDownloadedFile> => ({
        buffer: Buffer.from('%PDF-1.4 from dify'),
        contentType: 'application/pdf',
      })),
    };
    service = new KbDocumentService(store, dify as unknown as DifyFileClient);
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

  it('附件上传校验格式/大小，转发 Dify 并返回可访问 URL', async () => {
    const file: UploadedFileMeta = {
      originalname: '附录.pdf', size: 2 * 1024 * 1024, mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    };
    const attachment = await service.addAttachment('d3', file, 'dataset-1', lin);
    expect(attachment.ext).toBe('PDF');
    expect(attachment.difyFileId).toBe('dify-doc-1');
    expect(attachment.difyDatasetId).toBe('dataset-1');
    expect(attachment.url).toBe(`/api/kb/documents/d3/attachments/${attachment.id}/download`);
    expect(dify.createDocument).toHaveBeenCalledWith({
      buffer: file.buffer,
      filename: '附录.pdf',
      mimetype: 'application/pdf',
      datasetId: 'dataset-1',
    });
    expect(service.getAttachment('d3', attachment.id, lin).id).toBe(attachment.id);

    await expect(
      service.addAttachment('d3', file, '', lin),
    ).rejects.toThrow(/缺少知识库 ID/);
    await expect(
      service.addAttachment('d3', file, '../bad', lin),
    ).rejects.toThrow(/非法的知识库 ID/);
    await expect(
      service.addAttachment('d3', { ...file, originalname: 'bad.exe' }, 'dataset-1', lin),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.addAttachment('d3', { ...file, size: 101 * 1024 * 1024 }, 'dataset-1', lin),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.addAttachment('d3', { ...file, buffer: undefined }, 'dataset-1', lin),
    ).rejects.toThrow(BadRequestException);
    expect(() => service.removeAttachment('d3', attachment.id, lin)).not.toThrow();
    expect(() => service.removeAttachment('d3', attachment.id, lin)).toThrow(NotFoundException);
  });

  it('上传后下载走同域固定端点并代理 Dify 知识库文档，Dify 失败时不写入文档', async () => {
    dify.createDocument.mockResolvedValueOnce({
      document: { id: 'dify-doc-2', name: '附录.pdf', indexing_status: 'indexing' },
      batch: 'batch-2',
    });
    const ok = await service.addAttachment(
      'd3',
      { originalname: '附录.pdf', size: 1024, mimetype: 'application/pdf', buffer: Buffer.from('x') },
      'dataset-1',
      lin,
    );
    expect(ok.difyFileId).toBe('dify-doc-2');
    expect(ok.url).toBe(`/api/kb/documents/d3/attachments/${ok.id}/download`);

    const downloaded = await service.downloadAttachment('d3', ok.id, lin);
    expect(dify.downloadDocument).toHaveBeenCalledWith('dataset-1', 'dify-doc-2');
    expect(downloaded.filename).toBe('附录.pdf');
    expect(downloaded.file.contentType).toBe('application/pdf');

    // 前端可通过查询参数覆盖下载所用的知识库 ID
    await service.downloadAttachment('d3', ok.id, lin, 'dataset-override');
    expect(dify.downloadDocument).toHaveBeenLastCalledWith('dataset-override', 'dify-doc-2');

    await expect(service.downloadAttachment('d3', ok.id, zhou)).rejects.toThrow(NotFoundException);
    await expect(service.downloadAttachment('d1', 'a1', lin)).rejects.toThrow(BadRequestException);

    const before = service.detail('d3', lin)!.attachments.length;
    dify.createDocument.mockRejectedValueOnce(new BadGatewayException('Dify 返回 413'));
    await expect(
      service.addAttachment(
        'd3',
        { originalname: '附录.pdf', size: 1024, mimetype: 'application/pdf', buffer: Buffer.from('x') },
        'dataset-1',
        lin,
      ),
    ).rejects.toThrow(BadGatewayException);
    expect(service.detail('d3', lin)!.attachments.length).toBe(before);
  });

  it('创建草稿携带 difyFileId 的附件可下载，未关联 Dify 或缺少 datasetId 报 400', async () => {
    const doc = service.create(
      {
        title: '带附件文档', category: '技术方案', clearance: '内部', bodyHtml: '<p>x</p>',
        attachments: [
          {
            name: '附录.pdf', ext: 'PDF', sizeMB: 1, version: 'v1',
            difyFileId: 'dify-file-9', difyDatasetId: 'dataset-9',
          },
          { name: '无库附件.pdf', ext: 'PDF', sizeMB: 1, version: 'v1', difyFileId: 'dify-file-10' },
          { name: '仅元信息.pdf', ext: 'PDF', sizeMB: 1, version: 'v1' },
        ],
      },
      lin,
    );
    const [linked, noDataset, unlinked] = doc.attachments;
    expect(linked.url).toBe(
      `/api/kb/documents/${doc.id}/attachments/${linked.id}/download`,
    );
    const downloaded = await service.downloadAttachment(doc.id, linked.id, lin);
    expect(dify.downloadDocument).toHaveBeenCalledWith('dataset-9', 'dify-file-9');
    expect(downloaded.filename).toBe('附录.pdf');

    await expect(service.downloadAttachment(doc.id, noDataset.id, lin))
      .rejects.toThrow(/缺少知识库 ID/);
    await service.downloadAttachment(doc.id, noDataset.id, lin, 'dataset-passed');
    expect(dify.downloadDocument).toHaveBeenLastCalledWith('dataset-passed', 'dify-file-10');

    await expect(service.downloadAttachment(doc.id, unlinked.id, lin)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('multipart 中文文件名按 latin1 解码后能还原并正确转发 Dify', async () => {
    // 模拟 busboy：把 UTF-8 字节按 latin1 解读
    const garbled = Buffer.from('附录说明.pdf', 'utf8').toString('latin1');
    expect(garbled).not.toBe('附录说明.pdf');
    expect(decodeMultipartFilename(garbled)).toBe('附录说明.pdf');

    // 已是正确 Unicode 的文件名不能被二次转码
    expect(decodeMultipartFilename('附录说明.pdf')).toBe('附录说明.pdf');
    expect(decodeMultipartFilename('report.pdf')).toBe('report.pdf');

    const attachment = await service.addAttachment(
      'd3',
      { originalname: garbled, size: 1024, mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
      'dataset-1',
      lin,
    );
    expect(attachment.name).toBe('附录说明.pdf');
    expect(dify.createDocument.mock.calls.at(-1)?.[0].filename).toBe('附录说明.pdf');
  });

  it('版本记录对无权用户返回 404', () => {
    expect(service.versions('d1', lin)[0].version).toBe('v4');
    expect(() => service.versions('d5', lin)).toThrow(NotFoundException);
  });
});
