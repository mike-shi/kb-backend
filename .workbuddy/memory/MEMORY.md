# blog-serve 项目长期笔记

## 硬性技术约定（必须遵守）
- ESM 项目：相对导入一律带 `.js` 后缀；无 `__dirname`，用 `import.meta.dirname`。
- 测试用 Vitest（非 Jest）：mock 用 `vi.fn()`；单测 `*.spec.ts` 与源码同目录，e2e 在 `test/*.e2e-spec.ts`（`npm test` / `npm run test:e2e`）。
- 校验用 class-validator + ValidationPipe（whitelist + transform）；DTO 配 `@ApiProperty` 供 Swagger。
- Lint 用 oxlint：`npm run lint`；格式化 prettier。
- 生产可观测性走 `@nestjs/observe`，`createObserveModule()` 从 `app.module.ts` 导出；未设置 `OBSERVE_APP_KEY` 时不上报。用户未 link 时按 AGENTS.md 提示其运行 `npx @nestjs/observe link`。

## 运行时结构
- `src/main.ts`：NestFactory 创建应用（ConsoleLogger json、脱敏 password/authorization），Swagger 挂在 `swagger-doc`（受 SWAGGER_ENABLED 控制），keepAlive 65s，监听 PORT/HOST。
- `src/app.module.ts`：ConfigModule(global, validateEnvironment) + ObserveModule + TypeOrmModule.forRootAsync(mysql) + Article/User/Tag/Health/Kb 模块。
- `src/app.setup.ts`：全局 ValidationPipe、TransformInterceptor、CORS（CORS_ORIGINS 逗号分隔）、trust proxy、禁用 x-powered-by。
- `src/config/environment.ts`：环境变量校验。JWT_SECRET ≥32 字节必填；生产环境强制 DB_SYNCHRONIZE=false、CORS 禁用 `*`、DB 连接信息必填。
- 全局响应包装 `TransformInterceptor`：`{ code: 200, data, message: 'success' }`，但 `/health` 与 `/ready` 不包装（Observe 与探针也忽略这两个路径）。
- 健康检查：`/health` 存活、`/ready` 用 Terminus ping 数据库（1.5s 超时）。

## 业务模块
- article：`GET /article/list`（分页，默认 page=1 pageSize=10，仅未删除、按 id 倒序）、`GET /article/info?id=`（含标签）、`POST /article/create|edit|remove`（JWT 守卫）。软删除 `isDelete`，`@VersionColumn` 乐观锁。Article↔Tag 多对多，中间表 `article_tag`。编辑在事务内更新字段与标签关系；tagIds 不传=保持、传空数组=清空。
- tag：`POST /tag/create`（JWT，唯一 name，冲突 409）、`GET /tag/list`（带未删除文章计数）、`GET /tag/:id/articles`（分页）。Swagger 装饰器完整。
- user：手机号注册/登录，JWT（`@nestjs/jwt` + passport-jwt，Bearer，过期 8h）。密码 PBKDF2-SHA256 210000 次/32 字节，兼容旧 sha1/10000/16 并在登录成功后自动升级；`password`/`salt` 列 `select:false`，登录查询用 QueryBuilder 显式 addSelect；登录失败统一错误（假盐+计时安全比较防时序攻击）。手机号唯一索引 `UQ_user_mobile`。
- kb：**已按 `deploy/kb-mock-api.md` 契约完整实现**（原空壳 controller/service 已删除）。数据源在 `data/kb-mock.data.ts`（从前端 my-lower 原型迁移）+ `data/kb-store.ts`（可注入、内存写状态、下载凭证 HMAC 短签）；services 按页面分组（home/search/directory/preview/permission/organization），controllers 在 `controllers/` 下。检索过滤/排序/高亮/空状态/计数在服务端；目录树按 parentId 构建；写接口（收藏/授权/组织同步/导入/模拟/下载）带 JWT 守卫并留痕。测试 `*.spec.ts` 共 26 个新增用例，含 `kb.http.spec.ts` 集成测试。
- app.controller/service：仅示例 Hello World，可忽略。

## 部署
- `.github/workflows/deploy.yml`：push/PR master → verify(pnpm install --frozen-lockfile、pnpm test、pnpm build)；非 PR → rsync 排除 .env/.git/node_modules/dist 到 ECS，再 `deploy/deploy.sh`（SKIP_GIT_PULL=true）。
- `deploy/`：systemd unit + nginx 配置 + README（阿里云 ECS + RDS，certbot TLS）。
- 当前无 `.env` 文件；`.env.example` 是生产模板（占位值，JWT_SECRET 需 ≥32 字节）。

## KB 模块接口契约（deploy/kb-mock-api.md）
- `deploy/kb-mock-api.md`：集团知识中心 Mock 接口文档 v1.0（2026-12-01）。描述的是 Angular 前端原型（`src/app/kb/data/kb-mock.data.ts` + `kb-auth.service.ts`，不在本仓库）的 22 个接口契约，是本项目 kb 模块正式实现的蓝图。
- 真实 HTTP 仅认证两个：`POST /user/login`、`POST /user/register`，对应本项目 user 模块；后端地址 `http://47.114.102.203`，前端经 `/api` 同域代理（后端未开放 CORS）。
- 其余 20 个为前端本地 mock 常量，建议端点统一在 `/api/kb/*`：home（recommendations / latest / quick-queries / quick-links）、search（results / facets）、directory（nodes / items / filters）、preview（meta / related，正文待补 `/content`）、permission（scopes / grants / grant-filters / rule-dimensions / rules / roles / matrix / approvals / audit-logs）、organization（nodes / members / metrics）。
- 响应包装 `{code:200, message:'success', data}`；错误两种格式（业务码 HTTP 200 / NestJS 默认 4xx）前端均兼容。
- 权限铁律：服务端鉴权、检索/预览/导出结果过滤、高密级与跨公司访问走审批、操作留痕、媒体 URL 短时签发。
- 原型以 toast / 本地 Set 占位的场景需补接口：收藏、授权增删改、下载导出、组织同步、权限模拟器、预览正文。

## KB 第二阶段契约（D:/work/my-lower/docs/kb-document-mock-api.md）
- 文档上传/编辑/审核/通知，18 个端点：D-11~D-20 文档、R-11~R-16 审核、N-11~N-13 通知。数据源来自前端 `my-lower/src/app/kb/data/kb-document-mock.{data,service}.ts`。
- 用户明确决策：①管理员用 User 表 `role` 字段（非环境变量/白名单）；②普通用户按 JWT `nickname === document.owner` 隔离；③附件只存元信息 + 模拟 URL，不落盘；④原型阶段**不做 XSS 净化**（代码留 TODO，上线前必须补）。
- 实现：`data/kb-document-mock.data.ts`（完整迁移类型与常量）、`data/document-diff.ts`（块级 LCS diff + 差异文本转义）、`data/kb-store.ts` 扩展状态机（提交/撤回/通过/驳回/版本/附件/通知，通知已读按用户隔离）、`dto/{document,review,notification}.dto.ts`、`services/{document,review,notification}.service.ts`、`controllers/{document,review,notification}.controller.ts`、`guards/admin.guard.ts`。
- 用户角色链路：User entity `role`（默认 user）+ migration `1764806400000-AddUserRole.ts` + JWT 签发/解析带 role + `AdminGuard`（非 admin 403）。生产需执行 `npm run db:migrate`。
- 业务错误码：`interceptor/transform/biz-error.ts` 的 `BizError` 由 TransformInterceptor 识别，返回 HTTP 200 `{code:400,message}`（R-16 驳回原因为空）。所有 POST 写接口加 `@HttpCode(200)`。
- 状态机：仅 draft/rejected 可编辑提交；pending 可撤回（删除 pending 任务）；通过时任务 approved + 文档 published + 版本上线 + 通知；驳回时写入 rejectReason + 通知。原型无历史正文存储，已发布文档的 diff 基线用 `MOCK_ONLINE_HTML`。
- 验证：`npm test` 100/100 通过（新增 42 个用例，含 8 个 HTTP 集成：JWT 守卫、管理员 403、业务码、DTO 校验、状态流转）；build 通过；`npx oxlint src/` 0 warnings。

## 状态
- 分支 `fix/rsync-deployment`；KB 第一、二阶段实现均未提交（工作区有改动 + 未跟踪文件）。
- `npm run lint` 的 `--type-aware` 在本机报 `Cannot find module '@oxlint-tsgolint/win32-x64/tsgolint.exe'`（pnpm 依赖缺失，环境问题非代码问题）；用 `npx oxlint src/` 不带 type-aware 可正常检查。

