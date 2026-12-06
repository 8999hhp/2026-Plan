#!/usr/bin/env bash
# 本地预览：启动一个静态服务器（比 file:// 双击更接近线上环境）
# 用法：bash scripts/serve.sh [端口]   默认 8000
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-8000}"
if command -v python3 >/dev/null 2>&1; then PY=python3; else PY=python; fi

echo "PROJETOS 2026 本地预览"
echo "  首页   http://localhost:${PORT}/"
echo "  季度页 http://localhost:${PORT}/q1/  …  /q4/"
echo "  Ctrl+C 停止"
echo

exec "$PY" -m http.server "$PORT" --bind 127.0.0.1
