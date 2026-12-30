import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtStrategy } from '../user/jwt.strategy.js';
import { TransformInterceptor } from '../../interceptor/transform/transform.interceptor.js';
import { KbDocumentController } from './controllers/document.controller.js';
import { KbNotificationController } from './controllers/notification.controller.js';
import { KbReviewController } from './controllers/review.controller.js';
import { KbStore } from './data/kb-store.js';
import { AdminGuard } from './guards/admin.guard.js';
import { DifyFileClient } from './services/dify-file.client.js';
import { KbDocumentService } from './services/document.service.js';
import { KbNotificationService } from './services/notification.service.js';
import { KbReviewService } from './services/review.service.js';

const TEST_SECRET = 'test-jwt-secret-at-least-32-bytes-long-1234';

describe('KB 第二阶段 HTTP 路由', () => {
  let app: NestExpressApplication;
  let userToken: string;
  let adminToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: TEST_SECRET, signOptions: { expiresIn: '1h' } }),
      ],
      controllers: [
        KbDocumentController,
        KbReviewController,
        KbNotificationController,
      ],
      providers: [
        KbStore,
        AdminGuard,
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) =>
              ({
                JWT_SECRET: TEST_SECRET,
                DIFY_API_BASE_URL: 'https://api.dify.ai/v1',
                DIFY_API_KEY: 'dataset-test-key',
              })[key],
          },
        },
        DifyFileClient,
        KbDocumentService,
        KbReviewService,
        KbNotificationService,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    const jwt = moduleRef.get(JwtService);
    userToken = jwt.sign({ id: 1, mobile: '13000000001', nickname: '林晓', role: 'user' });
    adminToken = jwt.sign({ id: 2, mobile: '13000000002', nickname: '管理员', role: 'admin' });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request.agent(app.getHttpServer());
  const asUser = () => http().set('Authorization', `Bearer ${userToken}`);
  const asAdmin = () => http().set('Authorization', `Bearer ${adminToken}`);

  it('文档接口要求登录', async () => {
    await http().get('/kb/documents').expect(401);
  });

  it('D-11/D-12：列表按归属过滤，stats 不被 :id 路由吞掉', async () => {
    const list = await asUser().get('/kb/documents').expect(200);
    expect(list.body.data).toHaveLength(6);
    expect(list.body).toMatchObject({ code: 200, message: 'success' });

    const stats = await asUser().get('/kb/documents/stats').expect(200);
    expect(stats.body.data).toMatchObject({ pending: 1, published: 2, rejected: 1, draft: 2 });
  });

  it('D-13：无权文档 data 为 null', async () => {
    const res = await asUser().get('/kb/documents/d5').expect(200);
    expect(res.body.data).toBeNull();
  });

  it('R-11/R-12：普通用户 403，管理员可读', async () => {
    await asUser().get('/kb/review/tasks').expect(403);
    await asUser().get('/kb/review/stats').expect(403);

    const tasks = await asAdmin().get('/kb/review/tasks').expect(200);
    expect(tasks.body.data).toHaveLength(4);
    expect(tasks.body.data[0].waiting).toBe('29 小时');

    // 统计卡数字与任务列表真实状态一致，不含原型占位基数
    const stats = await asAdmin().get('/kb/review/stats').expect(200);
    expect(stats.body.data).toEqual({
      pending: 4, processedToday: 0, approvedToday: 0, rejectedToday: 0,
      avgHours: 13.8, overdue: 1,
    });
  });

  it('R-16：驳回原因为空返回 HTTP 200 + 业务码 400', async () => {
    const res = await asAdmin().post('/kb/review/tasks/r4/reject').send({}).expect(200);
    expect(res.body).toEqual({ code: 400, message: '驳回原因不能为空' });
    expect(res.body).not.toHaveProperty('data');
  });

  it('D-14：非法密级被 DTO 校验拦截', async () => {
    await asUser()
      .post('/kb/documents')
      .send({ title: 'X', category: '技术方案', clearance: '绝密', bodyHtml: '<p>x</p>' })
      .expect(400);
  });

  it('D-19：转发到 Dify /v1/files/upload，附件下载转发到 /v1/files/{id}/preview', async () => {
    const boundary = '----kb-upload-boundary';
    const chineseName = '测试附件.pdf';
    const sourceUrl = 'https://upload.dify.ai/files/dify-file-1?sign=test';
    const pdfBytes = Buffer.from('%PDF-1.4 downloaded');
    const fetchSpy = vi.fn(async (url: string) => {
      if (String(url).endsWith('/preview')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/pdf' }),
          arrayBuffer: async () =>
            pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength),
        };
      }
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: 'dify-file-1',
          name: chineseName,
          size: 13,
          extension: 'pdf',
          source_url: sourceUrl,
        }),
      };
    }) as unknown as typeof globalThis.fetch;
    vi.stubGlobal('fetch', fetchSpy);

    // 手动构造 multipart：filename 里直接写 UTF-8 字节，复现浏览器的行为
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="file"; filename="`,
      ),
      Buffer.from(chineseName, 'utf8'),
      Buffer.from('"\r\nContent-Type: application/pdf\r\n\r\n'),
      Buffer.from('%PDF-1.4 test'),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    try {
      const res = await asUser()
        .post('/kb/documents/d3/attachments')
        .set('Content-Type', `multipart/form-data; boundary=${boundary}`)
        .send(body)
        .expect(200);

      expect(res.body.data.name).toBe(chineseName);
      expect(res.body.data.ext).toBe('PDF');
      expect(res.body.data.difyFileId).toBe('dify-file-1');
      expect(res.body.data.sourceUrl).toBe(sourceUrl);
      expect(res.body.data.url).toBe(
        `/api/kb/documents/d3/attachments/${res.body.data.id}/download`,
      );

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = vi.mocked(fetchSpy).mock.calls[0];
      expect(url).toBe('https://api.dify.ai/v1/files/upload');
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer dataset-test-key',
      });
      const form = init?.body as FormData;
      expect((form.get('file') as File).name).toBe(chineseName);
      expect(form.get('user')).toBe('13000000001');

      const dl = await asUser()
        .get(`/kb/documents/d3/attachments/${res.body.data.id}/download`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);

      expect(dl.headers['content-type']).toContain('application/pdf');
      expect(dl.headers['content-disposition']).toContain(
        encodeURIComponent(chineseName),
      );
      expect(dl.body).toEqual(pdfBytes);
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(vi.mocked(fetchSpy).mock.calls[1][0]).toBe(
        'https://api.dify.ai/v1/files/dify-file-1/preview',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('N-11/N-13：通知按归属过滤，全部已读返回更新数量', async () => {
    const notes = await asUser().get('/kb/notifications').expect(200);
    expect(notes.body.data).toHaveLength(4);
    const res = await asUser().patch('/kb/notifications/read-all').expect(200);
    expect(res.body.data).toEqual({ updated: 2 });
  });

  it('R-15：审核通过后文档状态与版本同步更新', async () => {
    await asAdmin().post('/kb/review/tasks/r1/approve').send({ comment: 'OK' }).expect(200);
    const res = await asUser().get('/kb/documents/d1').expect(200);
    expect(res.body.data).toMatchObject({
      status: 'published', baseVersion: 'v4', publishedVersion: 'v4',
    });
  });
});
