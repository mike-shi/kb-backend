import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { TransformInterceptor } from '../../interceptor/transform/transform.interceptor.js';
import { KbDirectoryController } from './controllers/directory.controller.js';
import { KbHomeController } from './controllers/home.controller.js';
import { KbPermissionController } from './controllers/permission.controller.js';
import { KbSearchController } from './controllers/search.controller.js';
import { KbStore } from './data/kb-store.js';
import { KbDirectoryService } from './services/directory.service.js';
import { KbHomeService } from './services/home.service.js';
import { KbPermissionService } from './services/permission.service.js';
import { KbSearchService } from './services/search.service.js';

describe('KB HTTP routes', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        KbHomeController,
        KbSearchController,
        KbDirectoryController,
        KbPermissionController,
      ],
      providers: [
        KbStore, KbHomeService, KbSearchService,
        KbDirectoryService, KbPermissionService,
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('wraps a home response in the global envelope', async () => {
    const res = await http().get('/kb/home/quick-queries').expect(200);
    expect(res.body).toMatchObject({
      code: 200, message: 'success',
      data: ['差旅费报销标准', '安全生产责任制', '设备检修规程'],
    });
  });

  it('accepts a single facet value and filters server-side', async () => {
    const res = await http().get('/kb/search/results?kind=制度').expect(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items).toHaveLength(1);
  });

  it('accepts repeated facet values', async () => {
    const res = await http()
      .get('/kb/search/results?kind=制度&kind=手册')
      .expect(200);
    expect(res.body.data.items).toHaveLength(3);
  });

  it('rejects an invalid sort with 400', async () => {
    await http().get('/kb/search/results?sort=invalid').expect(400);
  });

  it('serves the permission matrix and audit log', async () => {
    const roles = await http().get('/kb/permission/roles').expect(200);
    expect(roles.body.data).toHaveLength(6);

    const logs = await http().get('/kb/permission/audit-logs').expect(200);
    expect(logs.body.data[0].type).toBe('新增授权');
  });

  it('returns 404 for an unknown directory node', async () => {
    await http().get('/kb/directory/items?nodeId=missing').expect(404);
  });
});
