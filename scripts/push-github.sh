#!/usr/bin/env bash
# 配置 GitHub 远程仓库并推送（首次或换仓库地址时执行）
# 用法：
#   bash scripts/push-github.sh git@github.com:<用户名>/projetos-2026.git
#   bash scripts/push-github.sh https://github.com/<用户名>/projetos-2026.git
# 认证方式见 docs/GIT-GITHUB.md
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -lt 1 ]; then
  echo "用法: bash scripts/push-github.sh <GitHub 仓库地址>" >&2
  exit 1
fi

REMOTE="$1"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"

if git remote get-url origin >/dev/null 2>&1; then
  echo "origin 已存在，更新为: $REMOTE"
  git remote set-url origin "$REMOTE"
else
  echo "添加 origin: $REMOTE"
  git remote add origin "$REMOTE"
fi

echo "推送分支: $BRANCH"
git push -u origin "$BRANCH"

# 一并推送版本标签（没有标签时也无副作用）
git push origin --tags || true

echo
echo "✓ 已推送到 $REMOTE"
echo "  之后每次改动: git add -A && git commit -m '说明' && git push"
