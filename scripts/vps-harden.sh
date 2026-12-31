#!/bin/bash
# =============================================================================
# VPS HARDENING SCRIPT — DOCKER LOG ROTATION, LOCALHOST PORT BINDING & UFW
# Idempotent setup for Ubuntu/Debian VPS (4 GB RAM / 30 GB NVMe):
# 1. Configure /etc/docker/daemon.json log rotation (max-size=10m, max-file=3)
# 2. Bind internal ports (5433, 6379, 9092, 9000, 9001, 8080, 8085, ...)
#    to 127.0.0.1 in .env so Docker NAT cannot bypass UFW
# 3. Configure UFW firewall allowing ONLY SSH (22 / custom VPS_SSH_PORT),
#    HTTP (80), and HTTPS (443) from Internet
# =============================================================================

set -euo pipefail

ENV_FILE="${ENV_FILE:-/root/rkp_project/.env}"
SSH_PORT="${VPS_SSH_PORT:-22}"
DAEMON_JSON="/etc/docker/daemon.json"

echo "==> [1/3] Cau hinh Docker log rotation (max-size: 10m, max-file: 3)..."
mkdir -p /etc/docker
DOCKER_CHANGED=0

if command -v python3 >/dev/null 2>&1; then
  PY_STATUS=$(python3 - "$DAEMON_JSON" <<'PYEOF'
import json
import os
import sys

path = sys.argv[1]
cfg = {}
if os.path.exists(path):
    raw = open(path, "r", encoding="utf-8").read().strip()
    if raw:
        try:
            cfg = json.loads(raw)
        except Exception:
            cfg = {}

if not isinstance(cfg, dict):
    cfg = {}

updated = dict(cfg)
updated["log-driver"] = "json-file"
opts = dict(updated.get("log-opts") or {})
opts["max-size"] = "10m"
opts["max-file"] = "3"
updated["log-opts"] = opts

if updated == cfg and os.path.exists(path):
    print("UNCHANGED")
else:
    tmp_path = path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(updated, f, indent=2)
        f.write("\n")
    os.replace(tmp_path, path)
    print("UPDATED")
PYEOF
)
  if [ "$PY_STATUS" = "UPDATED" ]; then
    DOCKER_CHANGED=1
  fi
else
  if [ ! -f "$DAEMON_JSON" ] || ! grep -q '"max-size"[[:space:]]*:[[:space:]]*"10m"' "$DAEMON_JSON"; then
    cat > "$DAEMON_JSON" <<'JSONEOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
JSONEOF
    DOCKER_CHANGED=1
  fi
fi

if [ "$DOCKER_CHANGED" -eq 1 ]; then
  echo "==> Khoi dong lai Docker daemon de ap dung daemon.json moi..."
  systemctl restart docker
  for i in 1 2 3 4 5 6 7 8 9 10; do
    if docker info >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
else
  echo "==> /etc/docker/daemon.json da dat chuan (max-size=10m, max-file=3)."
fi

echo "==> [2/3] Khoa bind IP noi bo ve 127.0.0.1 trong $ENV_FILE..."
mkdir -p "$(dirname "$ENV_FILE")"
touch "$ENV_FILE"
if grep -q '^DOCKER_BIND_IP=' "$ENV_FILE"; then
  sed -i 's/^DOCKER_BIND_IP=.*/DOCKER_BIND_IP=127.0.0.1/' "$ENV_FILE"
else
  printf '\nDOCKER_BIND_IP=127.0.0.1\n' >> "$ENV_FILE"
fi

echo "==> [3/3] Cau hinh Firewall UFW (chi mo 22, 80, 443; dong port noi bo)..."
if ! command -v ufw >/dev/null 2>&1; then
  apt-get update -qq && apt-get install -y -qq ufw
fi

ufw default deny incoming
ufw default allow outgoing

# Luon giu cong SSH truoc khi bat UFW
ufw allow 22/tcp comment 'SSH'
if [[ "$SSH_PORT" =~ ^[0-9]+$ ]] && [ "$SSH_PORT" != "22" ]; then
  ufw allow "${SSH_PORT}/tcp" comment 'Custom SSH'
fi

# Chi mo cong Web/HTTPS ra Internet
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'

# Xoa rule allow cu (neu tung mo thu cong) va chan tuong minh cac port noi bo
for port in 5433 6379 9092 8080 8085 8089 9000 9001 1025 8025; do
  ufw --force delete allow "${port}" >/dev/null 2>&1 || true
  ufw --force delete allow "${port}/tcp" >/dev/null 2>&1 || true
  ufw deny "${port}/tcp" comment 'Internal service blocked' >/dev/null 2>&1 || true
done

ufw --force enable
ufw reload || true
ufw status verbose
