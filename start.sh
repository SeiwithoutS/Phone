#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if ! command -v node >/dev/null; then
  printf '%s\n' 'Sticker Studio cần Node.js 22 trở lên. Trên Termux, chạy pkg install nodejs-lts.' >&2
  exit 1
fi

exec node studio/server.mjs
