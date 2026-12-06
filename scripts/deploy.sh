#!/usr/bin/env bash
# 在【云主机】上执行：拉取最新版本并重载 nginx
# 用法：
#   sudo bash scripts/deploy.sh                    # Debian/Ubuntu（www-data）
#   sudo WEB_USER=nginx bash scripts/deploy.sh    # CentOS/RHEL（nginx）
# 前提：仓库已 clone 到 /var/www/projetos-2026，nginx 配置已加载
set -euo pipefail

ROOT="${DEPLOY_ROOT:-/var/www/projetos-2026}"
WEB_USER="${WEB_USER:-www-data}"

cd "$ROOT"

echo "→ git pull"
git pull --ff-only

echo "→ 修正文件权限"
chown -R "${WEB_USER}:${WEB_USER}" "$ROOT"
find "$ROOT" -type d -exec chmod 755 {} \;
find "$ROOT" -type f -exec chmod 644 {} \;

# chown 后 .git 属主可能变成 www-data，root 再执行 git 会触发
# Git 2.35+ 的 "dubious ownership" 保护，登记为安全目录即可
git config --global --add safe.directory "$ROOT" || true

echo "→ 检查 nginx 配置"
nginx -t

echo "→ 重载 nginx"
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet nginx; then
  systemctl reload nginx
else
  nginx -s reload
fi

echo "✓ 发布完成: $ROOT"
echo "  静态资源有缓存，改样式后浏览器按 Ctrl+F5 强刷一次"
