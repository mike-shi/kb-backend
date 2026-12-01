#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/blog-serve}"
SERVICE_NAME="${SERVICE_NAME:-blog-serve}"

cd "$APP_DIR"

git fetch --all --tags --prune
git pull --ff-only

pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm db:migrate

sudo systemctl restart "$SERVICE_NAME"
sudo systemctl is-active --quiet "$SERVICE_NAME"

for attempt in {1..20}; do
  if curl --fail --silent --show-error http://127.0.0.1:3000/health >/dev/null; then
    echo "Deployment completed: $SERVICE_NAME"
    exit 0
  fi
  sleep 1
done

echo "Health check failed; inspect the service logs." >&2
exit 1
