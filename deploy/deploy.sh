#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/blog-serve}"
APP_USER="${APP_USER:-blog}"
SERVICE_NAME="${SERVICE_NAME:-blog-serve}"

cd "$APP_DIR"

if [ "$(id -u)" -eq 0 ]; then
  run_as_app() {
    sudo -u "$APP_USER" -H "$@"
  }
  systemctl_cmd() {
    systemctl "$@"
  }
else
  run_as_app() {
    "$@"
  }
  systemctl_cmd() {
    sudo systemctl "$@"
  }
fi

if [ "${SKIP_GIT_PULL:-false}" != "true" ]; then
  run_as_app git fetch --all --tags --prune
  run_as_app git pull --ff-only
fi

run_as_app pnpm install --frozen-lockfile
run_as_app pnpm test
run_as_app pnpm build
run_as_app pnpm db:migrate

systemctl_cmd restart "$SERVICE_NAME"
systemctl_cmd is-active --quiet "$SERVICE_NAME"

for attempt in {1..20}; do
  if curl --fail --silent --show-error http://127.0.0.1:3000/health >/dev/null; then
    echo "Deployment completed: $SERVICE_NAME"
    exit 0
  fi
  sleep 1
done

echo "Health check failed; inspect the service logs." >&2
exit 1
