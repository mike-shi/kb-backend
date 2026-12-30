import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { TransformInterceptor } from '../../interceptor/transform/transform.interceptor.js';
import { KbPreviewController } from './controllers/preview.controller.js';
import { KbStore } from './data/kb-store.js';
import { JwtStrategy } from '../user/jwt.strategy.js';
import { DifyFileClient } from './services/dify-file.client.js';
import { KbPreviewService } from './services/preview.service.js';

const TEST_SECRET = 'test-jwt-secret-at-least-32-bytes-long-1234';
const PDF_BYTES = Buffer.from('%PDF-1.4 from dify preview');

function stubPreviewFetch() {
  const fetchSpy = vi.fn(async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/pdf' }),
    arrayBuffer: async () =>
      PDF_BYTES.buffer.slice(PDF_BYTES.byteOffset, PDF_BYTES.byteOffset + PDF_BYTES.byteLength),
  })) as unknown as typeof globalThis.fetch;
  vi.stubGlobal('fetch', fetchSpy);
  return fetchSpy;
}

describe('POST /kb/preview/download 走 Dify 文件预览接口', () => {
  let app: NestExpressApplication;
  let token: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: TEST_SECRET, signOptions: { expiresIn: '1h' } }),
      ],
      controllers: [KbPreviewController],
      providers: [
        KbStore,
        JwtStrategy,
        DifyFileClient,
        KbPreviewService,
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
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    token = moduleRef.get(JwtService).sign({
      id: 1, mobile: '13000000001', nickname: '林晓', role: 'user',
    });
  });

  afterAll(async () => {
    await app.close();
    vi.unstubAllGlobals();
  });

  const http = () => request.agent(app.getHttpServer());
  const asUser = () => http().set('Authorization', `Bearer ${token}`);
  const binaryParser = (response: any, callback: any) => {
    const chunks: Buffer[] = [];
    response.on('data', (chunk: Buffer) => chunks.push(chunk));
    response.on('end', () => callback(null, Buffer.concat(chunks)));
  };

  it('下载接口要求登录', async () => {
    await http().post('/kb/preview/download').send({ fileId: 'dify-file-1' }).expect(401);
  });

  it('按 fileId 代理 Dify /v1/files/{file_id}/preview 并返回文件二进制流', async () => {
    const fetchSpy = stubPreviewFetch();
    try {
      const res = await asUser()
        .post('/kb/preview/download')
        .send({ fileId: 'dify-file-1', title: '附录说明.pdf' })
        .buffer(true)
        .parse(binaryParser)
        .expect(200);

      expect(res.body).toEqual(PDF_BYTES);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain(
        encodeURIComponent('附录说明.pdf'),
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = vi.mocked(fetchSpy).mock.calls[0];
      expect(url).toBe('https://api.dify.ai/v1/files/dify-file-1/preview');
      expect(init?.headers).toMatchObject({
        Authorization: 'Bearer dataset-test-key',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('仅传 title 时按已上传附件查找 Dify fileId，未知标题报 400', async () => {
    const store = app.get(KbStore);
    store.addAttachment('d3', {
      id: 'a-1', name: '附录说明.pdf', ext: 'PDF', sizeMB: 1,
      version: 'v1', addedAt: '2026-12-30 10:00', difyFileId: 'dify-file-2',
    });
    const fetchSpy = stubPreviewFetch();
    try {
      const res = await asUser()
        .post('/kb/preview/download')
        .send({ title: '附录说明.pdf' })
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(res.body).toEqual(PDF_BYTES);
      expect(vi.mocked(fetchSpy).mock.calls[0][0]).toBe(
        'https://api.dify.ai/v1/files/dify-file-2/preview',
      );

      const missing = await asUser()
        .post('/kb/preview/download')
        .send({ title: '未上传的文件.pdf' })
        .expect(400);
      expect(missing.body.message).toBe(
        '未找到该知识对应的 Dify 文件，请传入 fileId 或先上传文件',
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
