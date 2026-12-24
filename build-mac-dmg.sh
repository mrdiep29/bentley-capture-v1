#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=== [1/2] Dang cai dat thu vien Node.js cho Bentley Capture V1 ==="
npm install

echo "=== [2/2] Dang dong goi file .dmg (macOS Intel x64) ==="
npm run build:mac

echo "=== HOAN TAT! File .dmg nam trong thu muc dist/ ==="
open dist
