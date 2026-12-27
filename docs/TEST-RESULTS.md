# Folio verification record

Newest version first.

Checked with Chromium and with WebKitGTK (Safari's engine) on Linux, on the finished build served by `wrangler pages dev`:

- `tests/launch_test.py` (all sections, including the new `everyday`), `smoke.py`, `office_smoke.py`, `webkit_test.py`, `drive_test.mjs`.
- `tests/office_editor_test.py`: type, save, reopen, new files and offline use for Word, Excel and PowerPoint; the original stays unchanged; no request leaves the site.
- `tests/photo_test.py`: a tilted snapshot becomes a level, centred photo in the right size; every size, both print sheets, file size limits, background colours, outline brush, editing, offline use.
- Android app: builds, signature schemes v1 to v3 valid. Its calls match the public Custom Tabs interface.

Not tested: a real iPhone, a real Android phone and a real Windows PC. `Folio.exe` has unit tests only. The face check is a guide and does not replace the office.


## Added in v1.11

- Direct Google sign-in, required username, Switch account, sync that survives signing out, "Which files sync", and reports.
- `launch_test.py cloud`, `sync` and the new `report` cover these against stand-ins for Google and Supabase; `tests/db/run.sh` checks who may read and write what in the database.
- `security_test.py` feeds hostile files to every tool page and opens them in Folio: nothing in them ran. A review of the database rules and server functions found no way to read other people's data. This is the developer's own check, not an independent audit.
- Known limits: the engine's signature library (node-forge 1.4.0) has published flaws, so "Validate signature" is a guide and no proof; "Timestamp PDF" cannot reach outside timestamp servers.
- Fix found while testing: "Only the ones I choose" removed files from Drive that were already synced.
- Not checked here: real Google sign-in with several accounts, two real devices.

## Added in v1.10

- Two-way sync with Google Drive (`pwa/sync.js`, `web/sync-view.js`): edits, new names, moves and deletions reach every device; deleted files go to the trash on both sides; edits on two devices are both kept.
- Each file or folder can be synced, only on this device, or only in Drive. Turning sync on asks for all files or chosen ones.
- Files and Account show the state and the progress; "Offline & install" shows the real state of the Drive backup.
- `launch_test.py sync` runs several simulated devices against one stand-in for Drive: full Drive, full device, slow list, cleared browser, interrupted upload, second account, many deletions, a big Drive on a new device, and the change from 1.9.
- Removed: picking up files from the hidden Drive area used until 1.6.
- Not checked: a real Google Drive with two real devices, a full real Drive.

## Added in v1.9
- New look in red with serif titles, a floating menu and one main button per screen. Colors are at the top of `web/style.css`; the look is in `web/look.css`.
- First pages as pictures (`web/covers.js`, database `folio-covers`), new Home, Files, Tools, More tools and Share (`web/pages.js`, `web/connected.js`).
- One pattern in Folio's own tools: choose, adjust below the page, result in the same place. Bundled tools keep their inside, with Folio's colors and a result panel from below.
- Lists return to where they were after Back. Files open and close with a movement where the browser supports it.
- `web/office-guard.js`: the LibreOffice converter sometimes stalls (seen in 1.8.1 and 1.9 in Chromium, cause unknown). Folio now restarts it and repeats the document, up to three tries, then shows a message. `office_guard_test.py convert|init|page|always|crash`; unprovoked stalls recovered as well.
- 1.8.1 was never published by itself; its fixes are part of this version.
- Not checked: a real iPhone, Android phone or Windows PC.

## Added in v1.8.1

- `launch_test.py results`: a bundled tool shows its result inside Folio and downloads nothing until asked; several results are all kept; leaving with an unsaved result asks first.
- `launch_test.py cloud`: the Drive folder is a normal link, without an empty page in between.
- `office_editor_test.py phone`: no text field below 16 px in the editor, the page scale is fixed while it is open, and typing is saved by itself.
- Chromium does not zoom in on small fields as iPhones do, so the zoom fix itself still needs a check on a real iPhone.

---

## Folio v1.7 verification record

Run against the built site on `wrangler pages dev`, which reproduces Cloudflare Pages redirects.

| Suite | Covers | Result |
|---|---|---|
| tests/smoke.py | Import, merge, rotate, trash, Office edit, scan, offline reload | Pass |
| tests/office_smoke.py | Word, Excel and PowerPoint to PDF, offline | Pass |
| tests/launch_test.py | Repeat visits, offline pages, updates, phone photo rotation, non-Latin text, trash; scanner: page edges on dark and light desks, turned and cut-off pages, an empty photo, shadow removal, filters, corners, order, rotation, drafts after a reload, searchable text in English, German and Bangla; new tool options read back from the finished files; Google sign-in, account deletion, sync and transfers against stand-ins; previews; Edit PDF in both modes, forms and other editors at phone and desktop size; look of the tool pages | Pass |
| tests/launch_test.py phone, excel | iPhone-size layout, sharp previews, lined paper with a hard shadow; Excel files from three kinds of programs, locked and broken files, edited copies | Pass |
| tests/webkit_test.py | Repeat visits, photos, seven PDF tools, saving, Edit PDF and Edit text, in WebKitGTK | Pass |
| tests/drive_test.mjs | Drive link hijack, reuse, expiry, origins, token isolation | Pass |
| tests/db/run.sh | Access rules, quotas and device limits on PostgreSQL 16 | Pass |

Checked on the live Supabase project: function code and rules match the tested migrations; a third account and a signed-out
visitor cannot see, upload to or receive someone else's transfer; the cleanup function runs with the right secret and refuses others.
Text recognition was tested on generated photos of printed text, not on handwriting or old documents.
Page finding was compared on 99 photos (15 real, 84 generated): 89 good results, 3 confident but wrong.
Not tested: sync into the visible Drive folder with a real account; a transfer between two real accounts; physical iPhone, iPad, Android, Mac or Windows;
Safari itself; a real camera; quick-share links; text recognition and Office conversion on a phone.

## Known limits

- Edit PDF: Chinese, Japanese and Korean text without embedded fonts is not drawn (those fonts add about 145 MB).
- The 115 tool pages were opened, but not each run with a file; only the tools named above were run.
