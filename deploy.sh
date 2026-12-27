#!/usr/bin/env bash
# Publish the built site to Cloudflare Pages. Needs Node.js 22+ and a free Cloudflare account.
# Usage: ./deploy.sh /path/to/dist-web [project-name]
set -euo pipefail
site=${1:?Usage: ./deploy.sh /path/to/dist-web [project-name]}; name=${2:-foliospace}
[ -f "$site/sw.js" ] && [ -f "$site/_headers" ] || { echo "$site is not a built Folio site"; exit 1; }
w() { npx --yes wrangler@4 "$@"; }
who=$(w whoami 2>&1 || true); if grep -qi "not authenticated" <<<"$who"; then w login; fi
# --force keeps Wrangler from switching a new Pages project to Workers.
projects=$(w pages project list 2>/dev/null || true); grep -qw -- "$name" <<<"$projects" || w pages project create "$name" --production-branch main --force
w pages deploy "$site" --project-name "$name" --branch main --commit-dirty=true
