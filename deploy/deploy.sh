#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/blog-serve}"
APP_USER="${APP_USER:-blog}"
SERVICE_NAME="${SERVICE_NAME:-blog-serve}"
APP_PORT="${APP_PORT:-3000}"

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

dump_logs() {
  if command -v journalctl >/dev/null 2>&1; then
    journalctl -u "$SERVICE_NAME" -n 60 --no-pager || true
  fi
}

port_in_use() {
  command -v ss >/dev/null 2>&1 || return 1
  ss -lntH "sport = :$APP_PORT" 2>/dev/null | grep -q .
}

# Stop first and wait for the port to be released: a plain restart can race
# with the old process still holding the port and make the new one hit EADDRINUSE.
systemctl_cmd stop "$SERVICE_NAME"
for attempt in {1..15}; do
  if ! port_in_use; then
    break
  fi
  sleep 1
done
if port_in_use; then
  echo "Port $APP_PORT is still in use after stopping $SERVICE_NAME." >&2
  dump_logs
  exit 1
fi

systemctl_cmd start "$SERVICE_NAME"
if ! systemctl_cmd is-active --quiet "$SERVICE_NAME"; then
  echo "Service $SERVICE_NAME is not active." >&2
  dump_logs
  exit 1
fi

for attempt in {1..20}; do
  if curl --fail --silent --show-error "http://127.0.0.1:${APP_PORT}/health" >/dev/null; then
    echo "Deployment completed: $SERVICE_NAME"
    exit 0
  fi
  sleep 1
done

echo "Health check failed; service logs:" >&2
dump_logs
exit 1
