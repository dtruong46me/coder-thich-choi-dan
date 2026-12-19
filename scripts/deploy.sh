#!/usr/bin/env bash
# Example deploy for a single Linux server (see docs/DEPLOY.md).
# Expects .env.local with production values next to package.json.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci
npm run db:migrate          # apply new migrations to DATABASE_URL
npm run db:seed             # no-op once the database has posts
npm run build               # builds apps/web and apps/admin

echo
echo "Built. Start the apps (keep them running with pm2/systemd):"
echo "  npm run start:web     # :3000"
echo "  npm run start:admin   # :3001"
