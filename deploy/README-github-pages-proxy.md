# 同域代理：GitHub Pages 前端 + 本机 NestJS 后端

前端托管在 `https://mike-shi.github.io`，后端跑在本机 `127.0.0.1:3000`。
后端没有开放 CORS，浏览器直接从 github.io 跨域请求 `/api` 会被拦截。
解决办法：用本机 nginx 做统一入口，前端和 API 都在同一个域名下。

```
浏览器
  │  https://your-domain.com/            ─┐
  │  https://your-domain.com/api/user/…  ─┤ 同域，无 CORS
  ▼
ECS nginx
  ├─ /             → https://mike-shi.github.io   （前端页面）
  ├─ /api/…        → http://127.0.0.1:3000/…      （剥掉 /api 前缀）
  └─ /health,/ready→ http://127.0.0.1:3000         （探针）
```

## 路径映射为什么这样写

前端 `environment.prod.ts` 里 `baseUrl: '/api'`，登录请求是 `POST /api/user/login`。
后端 `UserController` 是 `@Controller('user')` + `@Post('login')`，实际路由是 `/user/login`，**没有** `/api` 前缀。

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3000/;   # 末尾这个 / 是关键
}
```

- `proxy_pass` 带尾斜杠 → nginx 用 `/` 替换掉匹配到的 `/api/`，得到 `/user/login`。
- 如果写成 `proxy_pass http://127.0.0.1:3000;`（无尾斜杠）→ 后端收到 `/api/user/login`，404。

## 部署步骤

1. 把域名 `your-domain.com` 的 A 记录指向 ECS 公网 IP，确认 80/443 已放行。

2. 放置配置并替换占位域名：

   ```bash
   sudo cp deploy/nginx-github-pages-proxy.conf /etc/nginx/sites-available/kb-proxy
   sudo sed -i 's/your-domain.com/你的域名/g' /etc/nginx/sites-available/kb-proxy
   sudo ln -sf /etc/nginx/sites-available/kb-proxy /etc/nginx/sites-enabled/kb-proxy
   ```

   首次申请证书前，配置文件里的证书路径还不存在，nginx 会启动失败。
   先临时注解掉 443 server 块，只保留 80 端口配置，让 `nginx -t` 通过并 reload。

3. 签发证书：

   ```bash
   sudo mkdir -p /var/www/certbot
   sudo certbot certonly --webroot -w /var/www/certbot -d 你的域名
   ```

4. 恢复 443 server 块，检查并重载：

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

5. certbot 会自动配置续期。若用 webroot 方式，确认 systemd timer 或 cron 在续期后 reload nginx。

## 三个关键坑

### 1. GitHub Pages 必须带正确的 Host 和 SNI

GitHub Pages 是 HTTPS、多站点共享 IP。反代时必须：

```nginx
proxy_pass https://mike-shi.github.io;
proxy_set_header Host mike-shi.github.io;
proxy_ssl_server_name on;
proxy_ssl_name mike-shi.github.io;
```

`Host` 让 GitHub 知道要服务哪个仓库站点，`proxy_ssl_server_name` 让 TLS 握手带上 SNI 拿到正确证书。
两者缺一，通常会拿到 GitHub 的 404 页面或证书错误。

### 2. Angular 深链接刷新 404

Angular 用 HTML5 history 路由（`base href="/"`）。访问 `/kb/home` 时请求打到 GitHub Pages，
它找不到对应文件会返回 404。两种解法：

- **推荐**：在 GitHub Pages 仓库放一个 `404.html`，内容复制 `index.html`。
  GitHub Pages 遇到未知路径会返回它，Angular 路由即可接管。
- 或把前端路由改成 hash 模式（`useHash: true`），URL 变成 `/#/kb/home`，
  服务端永远只收到 `/`，但地址栏不好看。

### 3. 后端 CORS_ORIGINS 要加上新域名

即使走同域代理，也建议把域名加进后端 `.env`：

```
CORS_ORIGINS=https://你的域名
```

production 下 `CORS_ORIGINS` 不能是 `*`，否则 `validateEnvironment` 会拒绝启动。

## 验证

```bash
# 前端页面
curl -I https://你的域名/

# API 是否剥掉了 /api 前缀（应返回 JWT 或 401，而不是 nginx 404）
curl -i -X POST https://你的域名/api/user/login \
  -H 'Content-Type: application/json' \
  -d '{"mobile":"13049153466","password":"123456"}'

# 探针
curl https://你的域名/health
curl https://你的域名/ready

# Swagger（若 SWAGGER_ENABLED=true）
curl -I https://你的域名/swagger-doc
```

判断 `/api` 映射是否正确的快速方法：看错误来自谁。
如果返回 NestJS 的 `{"message":...}` 说明代理到了后端；如果是 nginx 的 404 HTML，说明前缀没剥掉。

## 与现有 nginx-blog-serve.conf 的关系

`nginx-blog-serve.conf` 是纯 API 入口（`api.example.com`），`location /` 全部转给后端。
本文件是同域入口，两个 server 块分别服务前端和 API。按实际域名二选一，或分别放在不同 server_name 下。
