import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtStrategy } from '../../user/jwt.strategy.js';
import { TransformInterceptor } from '../../../interceptor/transform/transform.interceptor.js';
import { KbStore } from '../data/kb-store.js';
import { AdminGuard } from '../guards/admin.guard.js';

import { KbAiController } from './kb-ai.controller.js';
import { KbAiService } from './kb-ai.service.js';
import { DashScopeClient } from './dashscope.client.js';
import { VectorIndexService } from './vector-index.service.js';

const TEST_SECRET = 'test-jwt-secret-at-least-32-bytes-long-1234';

describe('KB AI 问答 HTTP 路由', () => {
  let app: NestExpressApplication;
  let userToken: string;
  let adminToken: string;
  const chat = vi.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: TEST_SECRET, signOptions: { expiresIn: '1h' } })],
      controllers: [KbAiController],
      providers: [
        KbStore, AdminGuard, JwtStrategy, KbAiService, VectorIndexService,
        { provide: ConfigService, useValue: { getOrThrow: (key: string) => ({
          JWT_SECRET: TEST_SECRET,
          DASHSCOPE_API_KEY: 'sk-test',
          DASHSCOPE_BASE_URL: 'https://example.com/v1',
          DASHSCOPE_EMBEDDING_MODEL: 'text-embedding-v3',
          DASHSCOPE_CHAT_MODEL: 'qwen-plus',
        })[key] } },
        { provide: DashScopeClient, useValue: {
          configured: true,
          embed: vi.fn().mockResolvedValue([1, 0]),
          embedBatch: vi.fn().mockResolvedValue([[1, 0]]),
          chat: chat.mockResolvedValue('答案 [1]'),
        } },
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

  afterAll(async () => app.close());

  const http = () => request.agent(app.getHttpServer());
  const asUser = () => http().set('Authorization', `Bearer ${userToken}`);
  const asAdmin = () => http().set('Authorization', `Bearer ${adminToken}`);

  it('问答接口要求登录', async () => {
    await http().post('/kb/ai/ask').send({ question: '你好' }).expect(401);
  });

  it('ask 返回包装后的答案与引用', async () => {
    const res = await asUser().post('/kb/ai/ask').send({ question: '差旅标准？' }).expect(200);
    expect(res.body).toMatchObject({ code: 200, message: 'success' });
    expect(res.body.data.answer).toBe('答案 [1]');
    expect(res.body.data.references[0]).toMatchObject({ index: 1, docId: expect.any(String) });
  });

  it('问题为空被 DTO 校验拦截', async () => {
    await asUser().post('/kb/ai/ask').send({ question: '' }).expect(400);
  });

  it('reindex 普通用户 403，管理员可用', async () => {
    await asUser().post('/kb/ai/reindex').expect(403);
    const res = await asAdmin().post('/kb/ai/reindex').expect(200);
    expect(res.body.data.chunks).toBeGreaterThan(0);
  });
});
