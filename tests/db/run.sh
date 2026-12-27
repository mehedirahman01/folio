#!/usr/bin/env bash
# Applies every migration to a throwaway PostgreSQL cluster and runs the access-control tests.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true); [ -n "$bin" ] && PATH="$bin:$PATH"
dir=$(mktemp -d); port=${PGTESTPORT:-54329}; as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
cd /
trap '"${as[@]}" pg_ctl -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${as[@]}" initdb -D "$dir/data" -U postgres -A trust >/dev/null
"${as[@]}" pg_ctl -D "$dir/data" -o "-p $port -k $dir -c listen_addresses=''" -w start >/dev/null
q=(psql -h "$dir" -p "$port" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${q[@]}" -f "$here/supabase_shim.sql"
for m in "$here"/../../supabase/migrations/*.sql; do "${q[@]}" -1 -f "$m"; done
"${q[@]}" -f "${1:-$here/access_test.sql}"
