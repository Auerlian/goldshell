#!/bin/sh
# Deploys the static site to Cloudflare Pages (direct upload).
# Copies only public website files into dist/ so .env, tests, docs and server code are never uploaded.
set -eu
cd "$(dirname "$0")/.."
PROJECT="${PAGES_PROJECT:-goldshell}"
rm -rf dist && mkdir dist
cp -R index.html confirm.html privacy.html manifest.webmanifest icon.svg sw.js _headers css js vendor assets dist/
npx --yes wrangler@4 pages deploy dist --project-name "$PROJECT" --branch main --commit-hash "$(git rev-parse HEAD)" --commit-message "$(git log -1 --format=%s | cut -c1-200)" --commit-dirty=true
