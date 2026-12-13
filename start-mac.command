#!/bin/bash
cd "$(dirname "$0")"
export PORT=${PORT:-3000}
if ! command -v node >/dev/null 2>&1; then
  echo ""; echo "  [!] May chua cai Node.js. Tai ban LTS tai https://nodejs.org"; echo ""
  open https://nodejs.org 2>/dev/null || xdg-open https://nodejs.org 2>/dev/null
  read -n 1 -s -r -p "Nhan phim bat ky de dong..."; exit 1
fi
( sleep 2; open "http://localhost:$PORT/admin" 2>/dev/null || xdg-open "http://localhost:$PORT/admin" 2>/dev/null ) &
node --no-warnings server/server.js
