#!/usr/bin/env bash
# Build Folio and open it locally, the same way on a Mac and in the cloud.
#   tools/dev.sh build [OUT]     build into OUT (default dist-web), replacing an earlier build there
#   tools/dev.sh serve [PORT]    serve dist-web like Cloudflare Pages does (default port 8788)
#   tools/dev.sh                 both
# The large parts are kept in FOLIO_PARTS (default parts/). Without a cloud-config.json of your own the build uses
# tests/stand-in-config.json: everything on the device works, signing in needs the stand-ins of the tests.
set -euo pipefail
cd "$(dirname "$0")/.."; parts=${FOLIO_PARTS:-parts}
build() {
  local out=${1:-dist-web} config=tests/stand-in-config.json
  python3 tools/fetch_parts.py "$parts"
  if [ -e "$out" ]; then [ -f "$out/pwa-catalog.json" ] || { echo "$out is not an earlier build, so it is left alone"; exit 1; }; rm -rf "$out"; fi
  if [ -f cloud-config.json ]; then config=cloud-config.json; fi
  python3 build_pwa.py --engine "$parts/engine" --office-editor "$parts/office-editor" --photo-engine "$parts/photo-engine" --apps "$parts/apps" --cloud-config "$config" --out "$out"
}
serve() { echo "http://127.0.0.1:${1:-8788}/workspace/"; CI=1 WRANGLER_SEND_METRICS=false npx --yes wrangler@4.177.0 pages dev dist-web --port "${1:-8788}" --ip 127.0.0.1; }
case ${1:-both} in build) build "${2:-}";; serve) serve "${2:-}";; both) build; serve;; *) sed -n 2,7p "$0"; exit 1;; esac
