#!/usr/bin/env bash
set -euo pipefail

DOMAIN="${1:-}"
EXTRA_DOMAINS=("${@:2}")
APP_DIR=/opt/dacopo
DATA_DIR=/var/lib/dacopo
PORT=3000
PM_PORT=3001
PM_DOMAIN="${PM_DOMAIN:-duan.${DOMAIN#www.}}"

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33m[Lưu ý] %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m[Lỗi] %s\033[0m\n' "$*" >&2; exit 1; }

[ -n "$DOMAIN" ] || die "Thiếu tên miền. Ví dụ: sudo bash dacopo/deploy/cai-dat-vps.sh quanly.tencongty.vn"
for d in "$DOMAIN" "$PM_DOMAIN" "${EXTRA_DOMAINS[@]}"; do
  [[ "$d" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "Tên miền không hợp lệ: $d"
done
[ "$(id -u)" = 0 ] || die "Hãy chạy bằng quyền quản trị: sudo bash $0 $DOMAIN"
command -v apt-get >/dev/null || die "Script này dành cho Ubuntu / Debian."

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$SRC_DIR/server/server.js" ] || die "Không tìm thấy server/server.js trong $SRC_DIR"

export DEBIAN_FRONTEND=noninteractive

node_ok() { command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(".").map(Number); if (a<22||(a===22&&b<13)) process.exit(1); require("node:sqlite")' 2>/dev/null; }
if node_ok; then
  say "Node.js $(node -v) đã có sẵn"
else
  say "Cài Node.js (LTS)"
  apt-get update -y
  apt-get install -y curl ca-certificates gnupg
  curl -fsSL https://deb.nodesource.com/setup_lts.x | bash -
  apt-get install -y nodejs
  node_ok || die "Cài Node.js chưa thành công (cần Node 22.13 trở lên)."
fi
NODE_BIN="$(command -v node)"

if command -v caddy >/dev/null; then
  say "Caddy đã có sẵn"
else
  say "Cài Caddy (máy chủ web, tự cấp HTTPS)"
  apt-get update -y
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

id dacopo >/dev/null 2>&1 || useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin dacopo

say "Chép mã DACOPO vào $APP_DIR"
mkdir -p "$APP_DIR"
if [ "$SRC_DIR" != "$APP_DIR" ]; then
  find "$APP_DIR" -mindepth 1 -maxdepth 1 ! -name data ! -name .env -exec rm -rf {} +
  (cd "$SRC_DIR" && tar --exclude='./data' --exclude='./node_modules' --exclude='./.env' --exclude='./.git' --exclude='./docs' -cf - .) | (cd "$APP_DIR" && tar -xf -)
  if [ -f "$SRC_DIR/.env" ]; then
    if [ ! -f "$APP_DIR/.env" ]; then
      say "Chép tệp cấu hình .env lên máy chủ"
      cp "$SRC_DIR/.env" "$APP_DIR/.env"
    elif ! cmp -s "$SRC_DIR/.env" "$APP_DIR/.env"; then
      warn "Giữ nguyên $APP_DIR/.env đang có trên máy chủ (KHÔNG chép đè bằng .env trong gói). Muốn đổi cấu hình: nano $APP_DIR/.env rồi systemctl restart dacopo"
    fi
  fi
fi
chown -R root:root "$APP_DIR"
if [ -f "$APP_DIR/.env" ]; then chown root:dacopo "$APP_DIR/.env"; chmod 640 "$APP_DIR/.env"; fi

mkdir -p "$DATA_DIR"
if [ -f "$DATA_DIR/dacopo.db" ]; then
  say "Giữ nguyên dữ liệu đang có trên máy chủ ($DATA_DIR)"
  if [ -f "$SRC_DIR/data/dacopo.db" ] && [ "$SRC_DIR/data" != "$DATA_DIR" ]; then
    warn "Thư mục data đi kèm gói này KHÔNG được chép đè (máy chủ đã có dữ liệu)."
  fi
elif [ -f "$SRC_DIR/data/dacopo.db" ]; then
  say "Chuyển dữ liệu từ $SRC_DIR/data sang $DATA_DIR (lần đầu)"
  cp -a "$SRC_DIR/data/." "$DATA_DIR/"
else
  warn "Không có dữ liệu cũ – DACOPO sẽ tạo dữ liệu mới (tài khoản admin / admin123, nhớ đổi mật khẩu ngay)."
fi
chown -R dacopo:dacopo "$DATA_DIR"
chmod 750 "$DATA_DIR"

say "Tạo dịch vụ dacopo"
cat > /etc/systemd/system/dacopo.service <<UNIT
[Unit]
Description=DACOPO - quan ly phong cho thue
After=network-online.target
Wants=network-online.target

[Service]
User=dacopo
Group=dacopo
WorkingDirectory=$APP_DIR
Environment=PORT=$PORT
Environment=PM_PORT=$PM_PORT
Environment=SITE_URL=https://$DOMAIN
Environment=PM_URL=https://$PM_DOMAIN
Environment=HOST=127.0.0.1
Environment=DACOPO_DATA=$DATA_DIR
Environment=TRUST_PROXY=1
ExecStart=$NODE_BIN --no-warnings $APP_DIR/server/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ReadWritePaths=$DATA_DIR

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable dacopo >/dev/null
systemctl restart dacopo

say "Cấu hình https://$DOMAIN và https://$PM_DOMAIN"
CADDYFILE=/etc/caddy/Caddyfile
NEW_CADDY="$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:$PORT
}

$PM_DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:$PM_PORT
}"
for d in "${EXTRA_DOMAINS[@]}"; do
  NEW_CADDY="$NEW_CADDY

$d {
	redir https://$DOMAIN{uri} permanent
}"
done
if [ -f "$CADDYFILE" ] && [ "$(cat "$CADDYFILE")" != "$NEW_CADDY" ]; then
  cp "$CADDYFILE" "$CADDYFILE.bak-$(date +%Y%m%d-%H%M%S)"
fi
printf '%s\n' "$NEW_CADDY" > "$CADDYFILE"
systemctl enable caddy >/dev/null
systemctl reload caddy 2>/dev/null || systemctl restart caddy

if [ "${NO_FIREWALL:-0}" != "1" ]; then
  say "Bật tường lửa máy chủ (ufw + fail2ban)"
  apt-get install -y ufw fail2ban >/dev/null
  SSH_PORTS=$(ss -tlnpH 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]}' | sort -u)
  [ -z "$SSH_PORTS" ] && SSH_PORTS=22
  for p in $SSH_PORTS; do ufw allow "$p/tcp" >/dev/null; done
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
  ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null
  ufw --force enable >/dev/null
  mkdir -p /etc/fail2ban/filter.d /etc/fail2ban/jail.d
  cat > /etc/fail2ban/filter.d/dacopo.conf <<'F2B'
[Definition]
failregex = \[DACOPO-SEC\] ban ip=<HOST>
ignoreregex =
F2B
  cat > /etc/fail2ban/jail.d/dacopo.local <<F2B
[sshd]
enabled  = true
backend  = systemd
port     = $(echo $SSH_PORTS | tr ' ' ',')
maxretry = 5
findtime = 10m
bantime  = 1h

[dacopo]
enabled  = true
backend  = systemd
journalmatch = _SYSTEMD_UNIT=dacopo.service
filter   = dacopo
port     = http,https
maxretry = 1
findtime = 1h
bantime  = 1h
F2B
  systemctl enable fail2ban >/dev/null 2>&1
  systemctl restart fail2ban || echo "   (fail2ban chưa khởi động được – xem: journalctl -u fail2ban -n 30)"
fi

ok=0
for _ in $(seq 1 20); do
  if curl -fsS --max-time 5 "http://127.0.0.1:$PORT/api/site" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
[ "$ok" = 1 ] || die "DACOPO chưa chạy được. Xem lỗi bằng lệnh: journalctl -u dacopo -n 50"

MY_IP="$(curl -fsS4 --max-time 8 https://api.ipify.org 2>/dev/null || true)"
for d in "$DOMAIN" "$PM_DOMAIN" "${EXTRA_DOMAINS[@]}"; do
  DNS_IP="$( (getent ahostsv4 "$d" 2>/dev/null || true) | awk 'NR==1{print $1}')"
  if [ -n "$MY_IP" ] && [ "$DNS_IP" != "$MY_IP" ]; then
    warn "Tên miền $d đang trỏ tới '${DNS_IP:-chưa có}', còn máy chủ này là $MY_IP.
  Vào trang quản lý tên miền, tạo bản ghi A: $d -> $MY_IP. Sau khi trỏ đúng (5–30 phút),
  HTTPS sẽ tự được cấp, không cần chạy lại script."
  fi
done

say "XONG! DACOPO đang chạy."
echo "   Trang khách hàng : https://$DOMAIN"
echo "   Trang Admin      : https://$DOMAIN/admin"
echo "   Quản lý dự án    : https://$PM_DOMAIN   (web riêng – nhớ tạo bản ghi A cho tên miền này)"
echo "   Trang nhân viên sale: https://$DOMAIN/sale"
echo "   Dữ liệu          : $DATA_DIR (sao lưu tự động mỗi ngày trong $DATA_DIR/backups)"
echo "   Xem nhật ký      : journalctl -u dacopo -f"
