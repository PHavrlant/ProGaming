#!/usr/bin/env sh
set -e
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then npm ci; fi
echo 'Open http://localhost:3000 in your browser.'
exec npm start
