# 博客与知识库后端部署运行手册

> 最后更新：2026-12-08  
> 适用范围：NestJS 后端、Nginx、阿里云 ECS/RDS、GitHub Actions

## 1. 部署目标

本文档记录博客与知识库后端从本地代码到阿里云生产环境的完整部署流程，包括：

- 阿里云 ECS、RDS、VPC 和安全组准备
- Ubuntu 上的 Node.js、pnpm、Nginx、systemd 安装
- MySQL 数据库、应用账号和 TypeORM migration
- 生产环境变量与敏感信息管理
- GitHub Actions 自动化测试、审批和部署
- 公网健康检查、接口验收和常见故障排查
- Vue 3 前端连接 API 时的跨域与 HTTPS 注意事项

本文档不保存数据库密码、JWT 密钥、SSH 私钥或其他生产凭据。

## 2. 生产架构

```text
Vue 3 前端
    |
    | HTTPS（需要 API 域名）
    v
Nginx（ECS :80/:443）
    |
    | http://127.0.0.1:3000
    v
NestJS（systemd: blog-serve）
    |
    | MySQL :3306，内网
    v
阿里云 RDS MySQL
```

代码发布链路：

```text
功能分支
  -> Pull Request
  -> GitHub Actions: Test and build
  -> 合并 master
  -> production 环境审批
  -> rsync 同步 CI 验证过的代码
  -> ECS 安装依赖、测试、构建
  -> 执行 TypeORM migration
  -> 重启 systemd 服务
  -> /health 验收
```

ECS 不负责从 GitHub 拉取代码，避免 ECS 到 GitHub 的网络不稳定影响发布。

## 3. 云资源规划

### 3.1 ECS

推荐配置：

- 地域：与 RDS 相同
- 操作系统：Ubuntu 22.04 或 24.04 LTS
- CPU/内存：至少 2 vCPU / 2 GB
- 系统盘：40 GB ESSD 以上
- 固定公网 IP：建议绑定弹性公网 IP

安全组入方向：

| 端口 | 来源 | 用途 |
| --- | --- | --- |
| 22 | 管理员固定公网 IP/32 | SSH 运维 |
| 80 | 0.0.0.0/0 | HTTP 和证书验证 |
| 443 | 0.0.0.0/0 | HTTPS |

不要向公网开放：

- NestJS `3000`
- MySQL `3306`

### 3.2 RDS MySQL

推荐配置：

- 类型：阿里云 RDS MySQL
- 版本：MySQL 8.0
- 地域：与 ECS 相同
- 网络：同一 VPC
- 地址：内网地址
- 字符集：`utf8mb4`
- 排序规则：`utf8mb4_unicode_ci`
- 自动备份：开启

RDS 白名单只允许 ECS 私网地址，例如：

```text
<ECS_PRIVATE_IP>/32
```

应用数据库和账号：

```text
数据库：blog_serve
应用账号：blog_app
```

应用账号需要具备该数据库的迁移权限，因为部署流程会创建和升级表结构。

## 4. 应用生产化配置

生产配置来自服务器 `/var/www/blog-serve/.env`，权限必须为 `600`。

配置项结构：

```dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=3000

DB_HOST=<RDS_PRIVATE_HOST>
DB_PORT=3306
DB_USERNAME=<DATABASE_USER>
DB_PASSWORD=<DATABASE_PASSWORD>
DB_DATABASE=blog_serve
DB_SYNCHRONIZE=false

JWT_SECRET=<AT_LEAST_32_RANDOM_BYTES>
JWT_EXPIRES_IN=8h

CORS_ORIGINS=<FRONTEND_ORIGINS_COMMA_SEPARATED>
TRUST_PROXY_HOPS=1
SWAGGER_ENABLED=true

OBSERVE_APP_KEY=
OBSERVE_APP_SECRET=
```

关键约束：

- 生产环境禁止 `DB_SYNCHRONIZE=true`
- `JWT_SECRET` 不得少于 32 字节
- CORS 不得使用 `*`
- 密钥不得提交到 Git
- 不在日志或文档中记录数据库密码和 JWT 密钥

应用启动时会校验环境变量，缺少必要配置会直接停止启动。

## 5. ECS 首次初始化

### 5.1 安装系统依赖

```bash
sudo apt update
sudo apt install -y git nginx curl ca-certificates gnupg mysql-client
```

安装 Node.js 24：

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
```

安装 pnpm：

```bash
sudo corepack enable
sudo corepack prepare pnpm@12.23.0 --activate
```

检查版本：

```bash
node --version
pnpm --version
nginx -v
mysql --version
```

### 5.2 创建应用用户和目录

```bash
sudo useradd --create-home --shell /bin/bash blog
sudo mkdir -p /var/www/blog-serve
sudo chown -R blog:blog /var/www/blog-serve
```

应用代码被同步到：

```text
/var/www/blog-serve
```

## 6. 数据库初始化

### 6.1 创建数据库

```sql
CREATE DATABASE IF NOT EXISTS blog_serve
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

创建应用账号并授权：

```sql
CREATE USER IF NOT EXISTS 'blog_app'@'%' IDENTIFIED BY '<STRONG_PASSWORD>';
GRANT ALL PRIVILEGES ON blog_serve.* TO 'blog_app'@'%';
FLUSH PRIVILEGES;
```

正式环境长期运行时可进一步拆分：

- 迁移账号：拥有 DDL 权限
- 应用账号：只拥有业务数据读写权限

### 6.2 执行 migration

项目使用 TypeORM migration，不使用自动同步表结构。

```bash
cd /var/www/blog-serve
sudo -u blog -H pnpm install --frozen-lockfile
sudo -u blog -H pnpm build
sudo -u blog -H pnpm db:migrate
```

当前初始化 migration 会创建：

- `user`
- `article`
- `tag`
- `article_tag`
- 必要的唯一索引和外键

每个新版本发布前，数据库 migration 必须保持向后兼容，避免应用回滚后无法读取数据库。

## 7. systemd 服务

服务文件：

```text
deploy/blog-serve.service
```

部署到服务器：

```bash
sudo install -m 644 deploy/blog-serve.service \
  /etc/systemd/system/blog-serve.service
sudo systemctl daemon-reload
sudo systemctl enable --now blog-serve
```

服务关键配置：

- 运行用户：`blog`
- 工作目录：`/var/www/blog-serve`
- 监听地址：`127.0.0.1:3000`
- 启动命令：`node --env-file=.env dist/main.js`
- 退出信号：`SIGTERM`
- 异常退出后自动重启

查看状态和日志：

```bash
sudo systemctl status blog-serve
sudo journalctl -u blog-serve -f --no-pager
```

## 8. Nginx 反向代理

模板文件：

```text
deploy/nginx-blog-serve.conf
```

安装并启用：

```bash
sudo sed 's/api.example.com/_/' deploy/nginx-blog-serve.conf \
  | sudo tee /etc/nginx/sites-available/blog-serve

sudo ln -sf /etc/nginx/sites-available/blog-serve \
  /etc/nginx/sites-enabled/blog-serve

sudo nginx -t
sudo systemctl reload nginx
```

Nginx 将公网请求转发到：

```text
http://127.0.0.1:3000
```

后端本身只绑定回环地址，公网不能直接访问 `3000`。

## 9. GitHub Actions 自动部署

工作流文件：

```text
.github/workflows/deploy.yml
```

触发条件：

- 推送到 `master`
- 针对 `master` 的 Pull Request
- 手工执行 `workflow_dispatch`

### 9.1 CI 阶段

`Test and build` 任务执行：

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm build
```

PR 中只执行验证，不部署。

### 9.2 部署阶段

部署任务依赖 `production` 环境，并需要审批。

流程：

1. Checkout 与 CI 相同的提交
2. 配置 SSH 私钥和固定 host key
3. 使用 `rsync` 同步代码到 ECS
4. 排除 `.env`、`.git`、`node_modules`、`dist` 和日志
5. 在 ECS 执行 `deploy/deploy.sh`

同步时保留以下内容：

- 生产 `.env`
- ECS 本地 Git 元数据
- 依赖缓存和已有构建产物

### 9.3 必需的 GitHub Environment Secrets

在 GitHub `Settings -> Environments -> production -> Secrets` 中配置：

| Secret | 说明 |
| --- | --- |
| `ECS_HOST` | ECS 公网地址 |
| `ECS_USER` | SSH 用户 |
| `ECS_SSH_PORT` | SSH 端口 |
| `ECS_SSH_PRIVATE_KEY` | 部署专用 SSH 私钥 |
| `ECS_KNOWN_HOSTS` | ECS SSH host key |

私钥只能存入 GitHub 加密 Secret，不得提交到仓库。

### 9.4 发布脚本

脚本文件：

```text
deploy/deploy.sh
```

自动发布时使用：

```bash
SKIP_GIT_PULL=true bash deploy/deploy.sh
```

脚本执行：

1. 以 `blog` 用户安装锁定依赖
2. 运行测试
3. 生产构建
4. 执行数据库 migration
5. 重启 `blog-serve`
6. 最多等待 20 秒请求 `/health`
7. 健康检查失败时返回非零退出码

即使通过 root 登录，代码、依赖和构建产物也始终由 `blog` 用户处理，避免 root 属主文件。

## 10. 分支和生产环境保护

`master` 分支保护规则：

- 必须通过 `Test and build`
- 禁止强制推送
- 禁止删除分支
- 管理员同样受保护规则约束

`production` 环境规则：

- 仅允许受保护分支部署
- 配置部署审批人
- 每次生产部署等待人工批准

日常修改必须通过 Pull Request 合并，不能直接推送 `master`。

## 11. 日常发布流程

```bash
git switch master
git pull --ff-only
git switch -c feature/my-change

# 修改和测试
git add .
git commit -m "feat: my change"
git push -u origin feature/my-change
```

然后：

1. 创建 Pull Request
2. 等待 `Test and build` 通过
3. 合并 PR
4. 在 GitHub Actions 中批准 `production` 部署
5. 等待部署任务成功

## 12. 上线验收

服务器内部：

```bash
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/ready
```

公网：

```bash
curl -fsS http://<ECS_PUBLIC_IP>/health
curl -fsS http://<ECS_PUBLIC_IP>/ready
curl -fsS http://<ECS_PUBLIC_IP>/
```

接口文档：

```text
http://<ECS_PUBLIC_IP>/swagger-doc
```

期望结果：

- `/health` 返回进程正常
- `/ready` 返回数据库 `up`
- Nginx 返回 NestJS 根接口
- Swagger 页面可以打开

建议的业务验收：

1. 注册用户
2. 登录获取 JWT
3. 创建标签
4. 创建带标签文章
5. 查询文章详情并确认标签
6. 按标签搜索文章

验收完成后清理测试数据。

## 13. 常见故障

### 13.1 SSH 端口超时

检查：

- ECS 安全组是否开放 `22`
- 授权来源是否包含当前公网 IP
- Ubuntu 内是否运行 SSH

```bash
sudo systemctl status ssh
sudo ss -lntp | grep ':22'
sudo ufw status verbose
```

### 13.2 RDS 端口不通

检查：

- ECS 和 RDS 是否在同一 VPC
- RDS 白名单是否包含 ECS 私网 IP
- 是否使用内网地址和正确端口

```bash
nc -vz <RDS_PRIVATE_HOST> 3306
```

### 13.3 RDS 返回 Access denied

表示网络已经连通，但账号、密码、来源主机或授权不正确。

检查：

- 数据库账号密码
- 账号是否允许 ECS 来源登录
- 数据库是否存在
- 账号是否有该数据库权限

不要通过反复重试猜测密码，避免账号被锁定。

### 13.4 服务 active 但 3000 没有监听

```bash
sudo systemctl status blog-serve --no-pager -l
sudo journalctl -u blog-serve -n 100 --no-pager
sudo ss -lntp | grep ':3000'
```

常见原因：

- 环境变量缺失
- 数据库连接失败
- 端口被占用
- 构建产物缺失

### 13.5 Nginx 返回 502

```bash
sudo systemctl status nginx
sudo nginx -t
curl -v http://127.0.0.1:3000/health
sudo tail -n 100 /var/log/nginx/error.log
```

502 通常表示后端未监听或启动失败。

### 13.6 GitHub Actions 报 Git dubious ownership

服务器 Git 操作必须使用仓库属主 `blog`：

```bash
sudo -u blog -H git status
```

不要以 root 直接操作由 `blog` 拥有的 Git 仓库。

### 13.7 ECS 无法稳定访问 GitHub

当前发布方案由 GitHub Actions 检出代码并通过 `rsync` 上传，不依赖 ECS 主动 Git pull。

如果手工在 ECS 上更新仓库，建议：

```bash
sudo -u blog -H git -c http.version=HTTP/1.1 pull --ff-only
```

如果网络持续失败，使用自动部署流程，避免在服务器上强行覆盖 Git 工作区。

### 13.8 前端请求 `mike-shi.github.io/api/...` 返回 405

GitHub Pages 只能托管静态文件，不能反向代理 NestJS。

错误模式：

```text
https://<user>.github.io/api/user/login
```

该请求由 GitHub Pages/Varnish 处理，不会到达后端。

正确做法：

1. 为后端配置独立 HTTPS 域名，例如 `api.example.com`
2. Vue 3 使用：

```dotenv
VITE_API_BASE_URL=https://api.example.com
```

3. Axios 统一使用环境变量：

```typescript
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});
```

4. 后端允许 GitHub Pages 来源：

```dotenv
CORS_ORIGINS=https://<user>.github.io
```

如果前端使用 `/api` 前缀，需要在 Nginx 中单独配置：

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3000/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

注意：HTTPS 页面不能请求纯 HTTP API，浏览器会阻止 Mixed Content。

## 14. HTTPS 与 API 域名

生产前端使用 HTTPS 时，后端也必须使用 HTTPS。

基本步骤：

1. 添加 API 域名 A 记录，指向 ECS 公网 IP
2. 将 Nginx `server_name` 改为 API 域名
3. 安装 Certbot
4. 申请并自动续期证书

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.example.com
sudo certbot renew --dry-run
```

更新 CORS：

```dotenv
CORS_ORIGINS=https://<frontend-domain>
```

重启服务：

```bash
sudo systemctl restart blog-serve
```

## 15. 回滚

当前流水线不会自动回滚代码或数据库。

建议：

- 每次发布使用 Git tag
- migration 保持向后兼容
- 发布前备份数据库
- 出现异常时在 GitHub Actions 重新部署上一个稳定 tag 对应的代码

手工回滚思路：

1. 回退到上一个稳定代码版本
2. 重新安装锁定依赖
3. 重新构建
4. 不自动回滚已经执行的数据 migration
5. 重启服务并检查 `/health` 和 `/ready`

## 16. 安全清单

- [ ] 生产 `.env` 权限为 `600`
- [ ] SSH 不长期对 `0.0.0.0/0` 开放
- [ ] 部署使用独立 SSH 密钥
- [ ] 数据库不使用 root 作为应用账号
- [ ] RDS 白名单只允许 ECS 私网地址
- [ ] 生产不允许 `DB_SYNCHRONIZE=true`
- [ ] JWT 密钥至少 32 字节
- [ ] CORS 不允许通配符
- [ ] 前端使用 HTTPS API
- [ ] Swagger 根据实际需要设置访问限制
- [ ] RDS 自动备份已开启
- [ ] ECS 定期创建快照
- [ ] GitHub `master` 开启分支保护
- [ ] GitHub `production` 环境开启审批

## 17. 常用运维命令

```bash
# 应用状态
sudo systemctl status blog-serve

# 应用日志
sudo journalctl -u blog-serve -f --no-pager

# 重启应用
sudo systemctl restart blog-serve

# Nginx 配置检查
sudo nginx -t

# 重载 Nginx
sudo systemctl reload nginx

# 健康检查
curl -fsS http://127.0.0.1:3000/health

# 数据库 readiness
curl -fsS http://127.0.0.1:3000/ready

# 执行数据库迁移
cd /var/www/blog-serve
sudo -u blog -H pnpm build
sudo -u blog -H pnpm db:migrate

# 手工执行发布脚本
cd /var/www/blog-serve
SKIP_GIT_PULL=true bash deploy/deploy.sh
```

## 18. 当前待办

- 配置正式 API 域名
- 完成 DNS 解析和 HTTPS 证书
- 将前端 `VITE_API_BASE_URL` 指向 HTTPS API
- 将 `CORS_ORIGINS` 更新为正式前端域名
- 将 SSH 来源收窄到固定运维 IP
- 轮换曾通过聊天传递的数据库密码
- 为 Swagger 增加访问控制
- 为生产发布增加自动回滚策略
- 根据实际需要启用 NestJS Observe
