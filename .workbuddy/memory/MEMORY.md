# blog-serve 项目长期笔记

博客后端 API，NestJS 12 + TypeScript 6（ESM）+ TypeORM + MySQL，pnpm 管理，部署在阿里云 ECS + RDS（Nginx 反代）。

## 硬性技术约定
- ESM 项目：相对导入一律带 `.js` 后缀；无 `__dirname`，用 `import.meta.dirname`。
- 测试用 Vitest（非 Jest）：mock 用 `vi.fn()`；单测 `*.spec.ts` 与源码同目录，e2e 在 `test/*.e2e-spec.ts`。
- 校验用 class-validator + ValidationPipe（whitelist + transform）；DTO 配 `@ApiProperty` 供 Swagger。
- Lint 用 oxlint：`npm run lint`；格式化 prettier。
- 生产可观测性走 `@nestjs/observe`，未设置 `OBSERVE_APP_KEY` 时不上报。用户未 link 时按 AGENTS.md 提示运行 `npx @nestjs/observe link`。

## 运行时结构
- `src/main.ts`：ConsoleLogger(json，脱敏 password/authorization)、Swagger 挂 `swagger-doc`（SWAGGER_ENABLED 控制）、keepAlive 65s。
- `src/app.module.ts`：ConfigModule + ObserveModule + TypeOrmModule(mysql) + Article/User/Tag/Health/Kb 模块。
- `src/app.setup.ts`：全局 ValidationPipe、TransformInterceptor、CORS（逗号分隔）、trust proxy、禁用 x-powered-by。
- `src/config/environment.ts`：JWT_SECRET ≥32 字节必填；生产环境强制 DB_SYNCHRONIZE=false、CORS 禁用 `*`、DB 信息必填。
- 全局响应包装 `{ code: 200, data, message: 'success' }`；`/health`、`/ready` 不包装（Observe 与探针忽略）。
- `/health` 存活、`/ready` 用 Terminus ping 数据库（1.5s 超时）。

## 业务模块
- article：`GET /article/list|info`、`POST /article/create|edit|remove`（写操作 JWT 守卫）。软删除 `isDelete`、`@VersionColumn` 乐观锁；Article↔Tag 多对多（`article_tag`）；编辑在事务内处理标签，tagIds 不传=保持、空数组=清空。
- tag：`POST /tag/create`（JWT，name 唯一 409）、`GET /tag/list`（带未删除文章计数）、`GET /tag/:id/articles`（分页）。
- user：手机号注册/登录，JWT Bearer 8h。密码 PBKDF2-SHA256 210000/32 字节，兼容旧 sha1/10000/16 并在登录成功后升级；`password`/`salt` 列 `select:false`，登录用 QueryBuilder 显式 addSelect；登录失败统一错误（假盐+计时安全比较）。手机号唯一索引 `UQ_user_mobile`。
- kb：已按 `deploy/kb-mock-api.md` 契约完整实现。数据源 `data/kb-mock.data.ts`（从前端 my-lower 原型迁移）+ `data/kb-store.ts`（可注入、内存写状态、HMAC 下载短签）；services 按页面分组，controllers 在 `controllers/`。检索过滤/排序/高亮/空状态/计数在服务端；目录树按 parentId 构建；写接口（收藏/授权/组织同步/导入/模拟/下载）带 JWT 守卫并留痕。26 个新增用例含 `kb.http.spec.ts` 集成测试。
- app.controller/service：仅 Hello World 示例。

## KB 契约要点（deploy/kb-mock-api.md）
- 前端原型 Angular（my-lower 仓库），`base href="/"`，`environment.prod.ts` 的 `baseUrl='/api'`，后端地址 `http://47.114.102.203`；后端未开放 CORS，生产需同域代理。
- 真实 HTTP 仅认证两个：`POST /user/login`、`/user/register`，对应本项目 user 模块。其余 20 个建议端点在 `/api/kb/*`。
- 权限铁律：服务端鉴权、检索/预览/导出结果过滤、高密级与跨公司访问走审批、操作留痕、媒体 URL 短时签发。

## Nginx 同域代理（2026-12-01 新增）
- `deploy/nginx-github-pages-proxy.conf` + `deploy/README-github-pages-proxy.md`。
- 场景：前端在 `https://mike-shi.github.io`，后端本机 3000，后端无 CORS → nginx 同域入口：`/` 反代 GitHub Pages，`/api/` 反代本机并剥掉前缀，`/health|/ready` 走本机。
- 关键点：`proxy_pass http://127.0.0.1:3000/;` 尾斜杠剥掉 `/api/`，否则后端 404；反代 GitHub Pages 必须设 `Host mike-shi.github.io` + `proxy_ssl_server_name on` + `proxy_ssl_name`（共享 IP 的 SNI）；Angular history 深链接需 GitHub Pages 仓库放 `404.html`（复制 index.html）或改 hash 路由；后端生产 CORS_ORIGINS 要加新域名（不能 `*`）。

## 部署与状态
- `.github/workflows/deploy.yml`：push/PR master → verify(pnpm install/test/build)；非 PR → rsync 排除 .env/.git/node_modules/dist 到 ECS，再 `deploy/deploy.sh`（SKIP_GIT_PULL=true）。
- `deploy/`：systemd unit、nginx 配置、README（阿里云 ECS + RDS，certbot TLS）。
- 当前无 `.env` 文件；`.env.example` 是生产模板。
- 分支 `fix/rsync-deployment`；KB 实现与 nginx 代理配置均未提交。
- `npm run lint` 的 `--type-aware` 在本机报 `Cannot find module '@oxlint-tsgolint/win32-x64/tsgolint.exe'`（pnpm 依赖缺失，环境问题）；用 `npx oxlint src/` 可正常检查。
