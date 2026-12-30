# Folio verification record

Newest version first.

## Added in v1.21.1

- Chromium phone viewport, blank Word, Excel and PowerPoint. Verified the PC ribbon stays covered until Folio hides it.
- Existing desktop new-document and slow-phone editor tests passed.
- Real iPhone confirmation remains pending.


## Added in v1.21, Office on phones with five buttons

| Test | What was tried | Result |
|---|---|---|
| `reading_test.py editor`, Chromium with an iPhone's name and touch | One tap on Edit, then the file can be written in | Pass |
| `office_editor_test.py`, Chromium at 360 px by touch | The five buttons in Word, Excel and PowerPoint, the search under More, comments, tracked changes, paper, charts, notes and transitions, each checked in the saved file | Pass |
| `webkit_office_test.py`, WebKitGTK | The five buttons, writing and saving in all three | Pass |
| By eye at 390 px in Chromium, light and dark | The Office bar and its panels, the page Extra tools | Looked right |

Not tried on a real iPhone.

## Added in v1.20, opening documents and the floating bar

| Test | What was tried | Result |
|---|---|---|
| `reading_test.py`, Chromium with an iPhone's name and touch | Opening, scrolling, page overview, two fingers, double tap, pulling down, swiping from the left edge, catching on the way, turning the phone, Office files, "Reduce motion" | Pass |
| `launch_test.py preview` | An unsaved result can be read, saved and shared; a chosen file that is only looked at has no buttons for saving | Pass |
| `webkit_office_test.py` and by eye in WebKitGTK | Word, Excel and PowerPoint open; PDFs open, scroll and close | Pass |
| `office_guard_test.py thread` | A helper thread of LibreOffice's engine breaks on purpose: the converter starts again and the file is right | Pass |
| `office_guard_test.py start`, `slowstart`, `trial`, `unknown`, `unreadable` | The converter breaks or loads too slowly while starting, hangs on its trial file, or reports something unknown: it starts again. A document that can't be read is said to be so at once | Pass |
| Repeated conversions in Chromium on a busy computer | 146 Word, Excel and PowerPoint files, five browsers at once | All converted, 17 after a restart |
| By eye at 390 px in Chromium, light and dark | Home, files, reading, page number, panels, Word, photo, text, account | Looked right |

Not tried by the developer: a real iPhone or Android phone, above all the left edge, two fingers and how smooth it is. Simulated touch says nothing about that.

## Added in v1.19.1, a security repair

| Test | What was tried | Result |
|---|---|---|
| `repaired_test.py base64`, Chromium | The certificate library refuses text with a misplaced "=" (CVE-2026-161164) | Pass |
| `repaired_test.py signing`, `chain`, `certificates` with node-forge 1.5.0 | Signing with a P12 and a PEM file, checking signatures, a forged chain | Pass |
| `launch_test.py hold` | The finger is lifted over an entry of the menu while the file's picture is drawn anew: nothing is pressed | Pass |

Not tried: a certificate from a real authority; the holding on an iPhone.

## Added in v1.19, licenses, rules and origin

| Test | What was tried | Result |
|---|---|---|
| `launch_test.py origin`, Chromium at 360 px | Licenses, source code and the Office editor's origin are one tap away, and the texts are on the site, with what isn't proven | Pass |
| `office_editor_test.py word` and `launch_test.py origin`, and by eye in Word and Excel, light and dark | ONLYOFFICE's logo is in the editor's header, in the phone's panels and on the Office page | Pass |
| `launch_test.py sealed`, the settings file fails to load once after opening | The person stays signed in and can send; before the repair every action said "Sign in first" | Pass |
| Office tests with the other converter (x2t 9.3.0), Chromium and WebKitGTK | Word, Excel and PowerPoint open, change and save | Pass |
| `launch_test.py hold`, Chromium with touch at 360 px, and a mouse | Holding a file opens only its menu on Home and in Files, back closes it, a tap still opens the file, scrolling opens nothing. Not tried on an iPhone | Pass |
| `launch_test.py back` in Chromium, `webkit_back_test.py` in WebKitGTK | Going back with changes in Edit PDF: the open file stays while Folio asks, after "Stay", and a second time. The version before lost it in Chromium, not in WebKitGTK | Pass |
| `tests/db/run.sh` | A link stopped by its number no longer opens | Pass |

Not tried: an iPhone, a real report by a stranger. The tests check that texts and links are there, not that they satisfy the law.

## Added in v1.18, changing text in pictures

| Test | What was tried | Result |
|---|---|---|
| `picture_text_test.py edit`, Chromium | A made-up bill as a picture: white page on a computer, tinted page on a phone of 360 px, a page turned by 90 degrees, a photo with shadow, grain and blur. Three lines changed in each; the result is read again: new words there, old words gone, the rest of the page the same | Pass |
| `picture_text_test.py stay` | Leaving with changes asks; a line put back; Bangla letters; a PDF with real text opens as before | Pass |
| Opening Change text 48 times in a row in Chromium, after the first release try of 1.18 stopped at `picture_text_test.py stay` on GitHub | The browser reported a page fade that was cut off 8 times in 20 openings before the repair, never in 48 after it | Pass |
| Page edges, 100 made-up photos that were not used while building (75 with a hard shadow, about 30 with an open book, five kinds of desk) | All four corners within 2 % of the photo: 90 of 100, before 57. All 25 without a shadow. The misses are mostly open books with a shadow | Measured |
| One real photo of a workbook page with a hard shadow (rebuilt from a screenshot, not in the repository) | Edges right, before they followed the shadow; its lines that ran downhill become straight | Pass |
| `launch_test.py scan` | Hard shadow on a dark and a light desk, an open book, bent lines, straight lines left alone (added in 1.18) | Pass |
| `launch_test.py swipe`, Chromium with an iPhone's name and touch | The page follows the finger, a short swipe changes nothing, a full one goes back once, also from an open file; an unsaved result asks; a tap at the edge presses the button there; nothing is left over (added in 1.18) | Pass |
| `launch_test.py reports` and `tests/db/run.sh` | Another account gets no entry and no reports, in the page and in the database; text from strangers stays text; mark, note, filter, search, delete after a question; nothing kept on the device (added in 1.18) | Pass, with stand-ins; not on the live database |

Not tried: an iPhone, real scans and photos by a person, long documents, handwriting.

## Added in v1.17.4, colour tools keep the text

| Test | What was tried | Result |
|---|---|---|
| `keep_text_test.py`, Chromium | All five tools with a made-up PDF: four directions, text in five kinds of colour, a picture, a repeated piece, a filled in field, a link. Text, links, size and direction stay; greyscale and inverted match the colours calculated from the original | Pass |
| `keep_text_test.py workflow`, the four colour steps of the Workflow builder alone and one after the other | Text, page size and direction stay (added in 1.18) | Pass |
| The same, a scan for Text colour | Is coloured as a picture | Pass |
| `launch_test.py results`, Chromium as a phone | Choosing a file from Folio shows the file until the tool is ready, never an empty page; after saving and after downloading the result stays with next steps; Done leads to the home screen; an unsaved result still asks; three results at once keep their order (they were swapped in some runs before) | Pass |
| Results of greyscale, inverted, text and adjusted colours drawn by a second program (Poppler), two pages each, looked at by eye | Same picture | Pass |

Not tried: how an iPhone, Acrobat or a printer shows greyscale and inverted pages.

## Added in v1.17.3, swiping back

| Test | What was tried | Result |
|---|---|---|
| `launch_test.py back`, Chromium as a phone | Back from a file, two folders, Files, a tool, a tool with a page of its own; an unsaved result and changes in Edit PDF; a panel closed by its button; forward; a list scrolled down stays where it was in every picture drawn after going back (the version before jumped to the top) | Pass |
| `office_editor_test.py overlap` | Letters typed while an automatic save was held back, then Back or Save: all in the file (the version before lost them) | Pass |
| `webkit_back_test.py`, WebKitGTK | The same steps in Safari's engine, each begun by a tap | Pass |

All 89 tests, 9 at a time on 4 cores: 82 passed. The other 7 failed while memory had run out; 4 at a time all 7 passed. One had a fixed wait of 1.5 seconds, which is gone.

Jim tried the swipe on an iPhone: it goes back one step, to the same place. Not tried: Android's back button on a real phone.

## Added in v1.17.2, removing unfinished work

| Test | What was tried | Result |
|---|---|---|
| `launch_test.py unfinished`, Chromium as a phone, 360 px | Removing a tool's work and a scan on Home, Undo, a row whose file is gone, nothing left behind after a restart | Pass |
| `launch_test.py phone`, Chromium as a phone, 360 px | Back from the page list of a scan to Home, right after taking the photo; the scan is kept and listed | Pass |
| `webkit_office_test.py`, WebKitGTK, six at once on a busy machine | Word and PowerPoint kept the computer's screen in 5 of 6 runs before the repair, also after 150 seconds (this stopped the public tests of 1.17.2 once), in none of 6 after it. The test now waits up to 150 seconds for the screen instead of 60, because a busy machine needs up to 55 | Pass |
| `office_editor_test.py slow`, Chromium as a phone | The editor takes commands only after 100 tries; before the repair Folio gave up after 60 | Pass |

Not tried: Safari and a real iPhone.

## Added in v1.17.1, opening a file

| Test | What was tried | Result |
|---|---|---|
| `launch_test.py opening`, Chromium as a phone | Every frame while a file opens, twice: the page never becomes transparent again after the movement. The repair was also looked at frame by frame | Pass |
| `office_editor_test.py deck`, eight times, four at once | Duplicating a shape failed in 4 of 8 runs before (and stopped the public tests), in none after the repair | Pass |

Not tried: Safari and a real iPhone.

## Added in v1.17, one file, drafts and the iPhone's keyboard bar

| Test | What was tried | Result |
|---|---|---|
| `office_editor_test.py onefile`, Chromium as a phone | One file after any number of saves, "Undo changes", "Earlier versions" with the original, moving a file with its versions, versions dropped after 30 days. New documents: only looked, closed the question, discarded before and after a draft was kept, named on Save and on leaving, a name that is taken | Pass |
| `office_editor_test.py focus`, Chromium that calls itself an iPhone | The editor's hidden text field has no focus while reading in Word, while moving around in Excel, and on a slide until text is tapped; it gets it for writing | Pass |
| `office_editor_test.py turn`, `western` | The page in Word is dark while editing; old presentations with Chinese layout names show them in English | Pass |
| `webkit_storage_test.py`, Safari's engine (WebKitGTK) | A file with two earlier versions, replaced three times, is whole after a restart | Pass |

Not tried: a real iPhone. The bar with the arrows and the flickering keyboard only exist there; the test only shows that their cause, the focus, is gone.

## Added in v1.16.1, files that turned into one byte

| Test | What was tried | Result |
|---|---|---|
| `webkit_storage_test.py`, Safari's engine (WebKitGTK), normal profile, three starts | The old check damages files after a restart (reproduced). With the repair, 12 stored, 6 replaced and one moved file are whole after a restart, also with old leftovers present. Without the clean-up the same test fails | Pass |
| `launch_test.py damaged`, Chromium with a stand-in for Drive | Damaged here, damaged in Drive already, damaged and renamed, damaged without any good version, a text that really is one letter | Pass |
| `office_editor_test.py broken`, Chromium as a phone | The editor hands back one byte once and twice, opening damaged files | Pass |

Not tried: a real iPhone, and earlier versions in the real Google Drive.

## Added in v1.16, encrypted sharing

All of it on Linux against a stand-in for the server, except the database rules, which ran in a real PostgreSQL 16.

| Test | What was tried | Result |
|---|---|---|
| `launch_test.py sealed`, Chromium | Wrong recipient, changed, cut and exchanged packages, foreign, missing and copied signatures, added and exchanged keys, several devices, confirming and removing them, usernames with a new owner, interrupted upload, 25 MB and one byte more, harmful file names, keys after a reload | Pass |
| The same test | A search of everything sent to the server, its records, storage and addresses for names, contents, fingerprints and secret keys | None found |
| `launch_test.py links`, Chromium at 360 px | Links with and without password, wrong and shortened keys, used up, revoked and changed ones, the key in the address bar, storage, caches and reports, comparing codes by photo and by number, every warning | Pass |
| `webkit_sealed_test.py`, Safari's engine (WebKitGTK) | Keys, sending, receiving, a cut file, codes, links with a password, keys after opening Folio again | Pass |
| `tests/db/run.sh` | Old transfers refused, device keys cannot be swapped, limits, expiry, revoking, visitors and other accounts | Pass |
| `link_test.mjs` | Server functions for links, cleanup and deleting an account | Pass |

25 MB there and back took about 8 seconds in the test, nearly all of it for handing the file through the stand-in.
Not tried: a real iPhone or Android phone, the real server, two real people comparing codes, Firefox. No independent expert has checked it.

## Added in v1.15

- Phone screens of the Office editor, `tests/office_editor_test.py`, Chromium on Linux with a phone's size and touch: twelve sections open or create Word,
  Excel and PowerPoint files, edit them only with the new buttons, save, and read the result with python-docx, openpyxl and python-pptx. Also: a file
  edited this way becomes a PDF in Folio, 360 × 700 and 740 × 360, dark mode, a simulated iPhone keyboard.
- `tests/webkit_office_test.py`, WebKitGTK on Linux: open, format, type, insert, save and read one file of each kind.
- Not tried: a real iPhone, a real Android phone, their keyboards, very large files. List for that: `docs/internal/PHONE-OFFICE-TEST.md`.
- Known: sorting a table whose first row misses a heading can leave the first line of data in place; the engine takes it for headings.

## Added in v1.14.1

- Edit PDF, Chromium on Linux: changing the mode without a change asks nothing; typed text and a drawn box are both in the file after changing the mode twice.
- Not tried: Safari and a real iPhone.

## Added in v1.14

- All 66 tests of `tools/run_tests.py full` passed on Linux (Chromium and WebKitGTK) with the new engines, one build, no repeats.
- PyMuPDF 1.28.2 against 1.26.3 in about 24 functions: same results, or only another file size.
- Four real iPhone and Nokia photos up to 3992 × 2992 open in Chromium; damaged ones give an error. One Nokia photo lies on its side, as before.
- The page for the old address: with a real 1.10 before it, files, Trash and an unfinished scan can be saved, also as one ZIP file. Chromium only.
- Not tried: a real iPhone.

## Security repairs in 1.13

`tests/repaired_test.py`, run in Chromium against 1.12's engine and against the repaired build:

| Attack | Before | After |
|---|---|---|
| A signer whose certificate was issued by an ordinary certificate (CVE-2026-119190) | "Valid Signature", "Trusted" | "Not in trust chain" |
| CSV with 1.5 million quoted lines, 6 MB (CVE-2026-127056) | stopped after 20 s | 0.4 s |
| 12 KB of broken PEM text (CVE-2026-118779) | 0.9 s, and rising steeply with the size | 1 ms |
| P12 key from zero rounds (CVE-2026-118782) | a known key, whatever the password | refused |
| 200 bit strings inside each other (CVE-2026-119191) | all opened | only the first level |
| Text template inside a cleaned page (CVE-2026-144292) | survives | removed |

Normal use still works: CSV to PDF with umlauts and Bangla, signing with a P12 and a PEM file, a wrong password, checking a signature, a changed
file, a real chain of three certificates. Not tried: certificates from real issuers.

es-toolkit (CVE-2026-144776): its faulty function was never in the site. The old es-toolkit is gone all the same; 17 kinds of diagrams look the
same as before.

- A table prepared to freeze the Office editor (CVE-2024-22363, its own SheetJS 0.20.1): stopped after 20 s before, 50 ms now.
- `tests/update_test.py` with the real 1.12 as the older version, in Chromium: after opening Folio again or opening a tool, only files of the new
  version are used and stored; the offline download renews itself and works without internet. Not tried: Safari and a real iPhone.
- Edit PDF, WebKit: tapping Download before the file was open failed in most tries ("Document ... not found"), after the repair 24 of 24 worked. The
  failure on GitHub showed the same message on the page; that it had this cause is very likely, not proven.

Checked with Chromium and with WebKitGTK (Safari's engine) on Linux, on the finished build served by `wrangler pages dev`:

- `tests/launch_test.py` (all sections, including the new `everyday`), `smoke.py`, `office_smoke.py`, `webkit_test.py`, `drive_test.mjs`.
- `tests/office_editor_test.py`: type, save, reopen, new files and offline use for Word, Excel and PowerPoint; the original stays unchanged; no request leaves the site.
- `tests/photo_test.py`: a tilted snapshot becomes a level, centred photo in the right size; every size, both print sheets, file size limits, background colours, outline brush, editing, offline use.
- Android app: builds, signature schemes v1 to v3 valid. Its calls match the public Custom Tabs interface.

Not tested: a real iPhone, a real Android phone and a real Windows PC. `Folio.exe` has unit tests only. The face check is a guide and does not replace the office.


## Added in v1.13

- `office_editor_test.py sheetbar`, `slidebar`: what the short toolbar does is in the saved file. `keyboard`: a simulated iPhone keyboard that lies over the page; the editor covers the screen, the cursor stays visible, the full menus make room. `western`: no Chinese in new files, in three languages. `offline` also starts a new document.
- Reported by Jim on a real iPhone in 1.12. Not checked: the fix on a real iPhone.

## Added in v1.12

- `launch_test.py` has new sections: `unfinished` (work kept, continued, cleared, no passwords stored), `convert` (all kinds into one PDF, Bangla, CSV, from PDF) and `choose` (the same way to add files everywhere). `cloud` covers the new-file number and message.
- `office_editor_test.py toolbar`: formatting from the short phone toolbar is in the saved file, 360 px wide; all menus stay reachable; computers keep the usual menus.
- Background removal was compared on 25 composites with leaves and 9 real photos: wrong pixels fell from 5.8 to 2.6 and from 1.3 to 0.6 per thousand. It takes about 1.3 seconds longer. Something that touches the head can still remain; the brush removes it.
- Not checked: XPS, MOBI, PSD, email and CBR files (no samples); the number on the app icon; the toolbar with a real phone keyboard; any real iPhone, Android phone or Windows PC.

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
- New look in red with serif titles, a floating menu and one main button per screen. Colors are at the top of `web/style.css`.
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
