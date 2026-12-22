#!/bin/sh
set -e

# Docker named volumes often mount as root:root even when the image directory
# was chowned. Fix the SQLite data directory before dropping privileges.
DATA_DIR="$(dirname "${DATABASE_PATH:-/app/data/app.db}")"
mkdir -p "$DATA_DIR"
chown -R nextjs:nodejs "$DATA_DIR"
chmod 755 "$DATA_DIR"

exec su-exec nextjs:nodejs node server.js
