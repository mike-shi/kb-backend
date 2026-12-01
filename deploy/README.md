# Production deployment

These files target a single Alibaba Cloud ECS instance running the NestJS
application behind Nginx, with MySQL provided by Alibaba Cloud RDS.

1. Copy `blog-serve.service` to `/etc/systemd/system/blog-serve.service`.
2. Copy `nginx-blog-serve.conf` to
   `/etc/nginx/sites-available/blog-serve`, replace `api.example.com`, and
   enable the site.
3. Create `/var/www/blog-serve/.env` from the repository's `.env.example`
   and replace every placeholder with production values.
4. Run `sudo systemctl daemon-reload && sudo systemctl enable --now blog-serve`.
5. Run `sudo nginx -t && sudo systemctl reload nginx`.
6. Issue the TLS certificate with
   `sudo certbot --nginx -d api.example.com`.

After the initial setup, releases can run `bash deploy/deploy.sh` from the
application directory. The script fetches the current branch, installs locked
dependencies, runs tests, builds the application, restarts systemd, and checks
the liveness endpoint.

Do not copy a developer `.env` to production. Use a production-only database
password, JWT secret, CORS origin, and Observe key pair.
