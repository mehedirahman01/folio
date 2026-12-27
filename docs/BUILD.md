# Building Folio

`build_pwa.py` turns this repository and the parts below into one folder of static files. All parts except the engine are optional.
`--out` must be a new folder. Files over 20 MB are split, because static hosts limit file sizes; the service worker joins them again.

The quick way needs Python 3 and Node.js 22 or newer, and downloads about 550 MB once:

    tools/setup.sh         # test packages and all parts, into parts/
    tools/dev.sh           # build into dist-web and open it at http://127.0.0.1:8788/workspace/

`tools/fetch_parts.py` takes the Office editor and the apps ready-made from the published site and checks every file against
`tools/parts.sha256`. The table shows how to get each part by itself.

| Part | How to get it | Option |
|---|---|---|
| Engine: BentoPDF 2.8.12, LibreOffice, text recognition, advanced PDF tools | `python3 tools/fetch_engine.py engine` | `--engine engine` |
| Photo engine: background removal and face finder | `python3 tools/photo_engine.py photo-engine` | `--photo-engine photo-engine` |
| Office editor | see below | `--office-editor office-editor` |
| Windows and Android apps | see below | `--apps apps-out` |
| Accounts, transfers and Drive | [LAUNCH.md](LAUNCH.md), step 2 | `--cloud-config cloud-config.json` |

The two download scripts use fixed versions and stop if a checksum differs.

## Office editor

Build [ranuts/document](https://github.com/ranuts/document) with its own instructions. Folio uses commit
`5baad74592a170ed0fef7ac6dbbfc3b7d9d5a07c`. Then run:

    python3 tools/office_editor.py /path/to/document office-editor

The script removes the original site's visitor statistics and external addresses, and leaves out parts Folio does not use. It stops
if the upstream files have changed in a way it does not know. It lists its changes in `office-editor/FOLIO-CHANGES.txt`.

After a change to the Office editor or the apps, publish the site first, then write their new checksums to `tools/parts.sha256`.

## Windows and Android apps

Both are small programs that open the published site in its own window, so they update with the site.
`tools/build_apps.sh` lists what it needs at the top.

For your own site, change the address in `apps/windows/main.go` and in three files under `apps/android`: `AndroidManifest.xml`,
`res/values/values.xml` and `src/dev/folio/workspace/StartActivity.java`. Use your own package name and signing key, and put the
key's SHA-256 fingerprint in `apps/android/fingerprint.txt`. Android installs updates only if they are signed with the same key,
so keep the key safe and never commit it.

## Tests

The tests need the packages in `requirements-dev.txt`. Run them against `wrangler pages dev`, which behaves like
Cloudflare Pages; `serve_pwa.py` does not reproduce its redirects.

    npx wrangler pages dev dist-web --port 8788
    export FOLIO_URL=http://127.0.0.1:8788             # CHROMIUM_PATH=... if Playwright's own Chromium is not installed
    python tests/smoke.py
    python tests/office_smoke.py
    python tests/launch_test.py                        # all sections, or name some: launch_test.py sync cloud
    python tests/security_test.py folio                # hostile files; also: headers, and pages 1/4 to pages 4/4
    python tests/office_guard_test.py page
    python tests/office_editor_test.py                 # needs the Office editor
    python tests/photo_test.py                         # needs the photo engine
    xvfb-run python tests/webkit_test.py               # WebKitGTK on Ubuntu
    node tests/drive_test.mjs                          # the Drive connection
    tests/db/run.sh                                    # database access rules, needs PostgreSQL

The tests use stand-ins for Supabase and Google and need no account.
