#!/usr/bin/env bash
# Prepare a computer or cloud session for working on Folio. Safe to run again.
#   tools/setup.sh          Python packages for the tests, and the large parts
#   tools/setup.sh system   also the Ubuntu packages for the Safari-engine and database tests (needs root)
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -d docs/internal/tools/git-hooks ] || git config core.hooksPath docs/internal/tools/git-hooks  # the check before each push
python3 -m pip install -q -r requirements-dev.txt 2>/dev/null || python3 -m pip install -q --break-system-packages -r requirements-dev.txt &
python3 tools/fetch_parts.py "${FOLIO_PARTS:-parts}" &
if [ "${1:-}" = system ]; then (apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq webkit2gtk-driver xvfb postgresql >/dev/null) & fi
failed=0; for job in $(jobs -p); do wait "$job" || failed=1; done; exit $failed
