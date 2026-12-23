#!/bin/bash
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v node >/dev/null || { echo "Node.js가 없습니다. https://nodejs.org 에서 설치한 뒤 다시 실행해 주세요."; read -r; exit; }
node start.mjs
read -r
