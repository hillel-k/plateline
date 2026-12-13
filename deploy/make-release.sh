#!/usr/bin/env bash
# Build the app and refresh deploy/site, then pack the deploy folder.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd packages/web && npm run build)
rm -rf deploy/site && mkdir deploy/site && cp -r packages/web/dist/* deploy/site/
tar -czf plateline-deploy.tar.gz -C deploy --exclude=.env .
echo "Wrote plateline-deploy.tar.gz"
