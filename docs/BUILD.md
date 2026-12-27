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

After a change to the Office editor or the apps, add a second line with the new checksum and size of each changed file to
`tools/parts.sha256`. Both the old and the new file count until the change is published; then the old line can go.
`libs/sheetjs/xlsx.full.min.js` is missing there on purpose: `build_pwa.py` makes it from BentoPDF's newer copy.

## Windows and Android apps

Both are small programs that open the published site in its own window, so they update with the site.
`tools/build_apps.sh` lists what it needs at the top.

For your own site, change the address in `apps/windows/main.go` and in three files under `apps/android`: `AndroidManifest.xml`,
`res/values/values.xml` and `src/dev/folio/workspace/StartActivity.java`. Use your own package name and signing key, and put the
key's SHA-256 fingerprint in `apps/android/fingerprint.txt`. Android installs updates only if they are signed with the same key,
so keep the key safe and never commit it.

## Tests

    tools/run_tests.py critical                      # what must always work, about a minute
    tools/run_tests.py full                          # everything; full 1/4 to full 4/4 are equal shares
    tools/run_tests.py only scan "photo_test undo"   # by name; "list" shows all names
    tools/check.py                                   # mistakes in the code, secrets, database rules, Drive connection, known security holes

`run_tests.py` needs a build in `dist-web` and the packages in `requirements-dev.txt`, and starts its own server with `wrangler pages dev`,
which behaves like Cloudflare Pages. Output and pictures are in `test-results`. Set `CHROMIUM_PATH` if Playwright's own Chromium is not
installed. The Safari-engine test needs Ubuntu with `webkit2gtk-driver` and `xvfb`. `check.py` runs on Linux and needs Node.js,
`npm ci --prefix ci` and PostgreSQL. A new test file or section is found by itself.

The tests use stand-ins for Supabase and Google and need no account.
