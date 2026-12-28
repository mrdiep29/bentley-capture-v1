#!/bin/bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "LOI: May Mac chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai."
  exit 1
fi

echo "=== [1/3] Dang cai dat thu vien Node.js cho Bentley Capture V1 ==="
npm install

echo "=== [2/3] Dang dong goi file .dmg Universal (Intel x64 + Apple Silicon arm64) ==="
rm -rf dist/mac* dist/*.dmg dist/*.blockmap
npm run build:mac

echo "=== [3/3] Kiem tra kien truc binary (can thay ca x86_64 va arm64) ==="
APP_BIN=$(find dist -path "*/Contents/MacOS/Bentley Capture V1" | head -n 1 || true)
if [ -n "$APP_BIN" ] && command -v lipo >/dev/null 2>&1; then
  echo "Binary: $APP_BIN"
  lipo -archs "$APP_BIN" || true
fi

echo "=== HOAN TAT! File .dmg nam trong thu muc dist/ ==="
ls -lh dist/*.dmg
open dist
