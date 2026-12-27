#!/usr/bin/env bash
# What Cloudflare Pages runs for a preview of each branch: Folio without accounts, sync and transfers,
# so that trying something out never touches real data. Output: dist-web.
set -euo pipefail
cd "$(dirname "$0")/.."; parts=${FOLIO_PARTS:-/tmp/folio-parts}
python3 tools/fetch_parts.py "$parts"
python3 build_pwa.py --engine "$parts/engine" --office-editor "$parts/office-editor" --photo-engine "$parts/photo-engine" --apps "$parts/apps" \
  --label "preview: ${CF_PAGES_BRANCH:-local} $(printf %.7s "${CF_PAGES_COMMIT_SHA:-}")" --out dist-web
