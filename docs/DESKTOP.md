# Desktop app for Mac and Windows

Not finished and not offered yet. A first trial showed that Folio's editors and the LibreOffice converter run inside an app on real Macs and Windows computers; the first version is being built on it.

## How it works

- [Tauri 2](https://tauri.app) opens the system's own web view: WebKit on a Mac, Edge WebView2 on Windows. All of Folio's files and engines are inside the app
  (about 600 MB unpacked). It doesn't open the website and needs no internet.
- `apps/desktop/src/site.rs` hands those files to the window at `http://127.0.0.1:47815`. macOS gives a page the shared memory that LibreOffice needs only at such an
  address. The server lists its files once at the start and can hand out nothing else, answers only its own name, and is reachable only from the same computer.
- Files come in through the system's open window, a double click or "Open with". Folio keeps its own copy, and saving also changes the original (`apps/desktop/src/files.rs`). If another program changed it
  meanwhile, Folio asks first. A second start of Folio hands its files to the window that is already open.
- Folio is offered for PDF, Word, Excel, PowerPoint and pictures, but doesn't make itself the default app (`Info.plist`, `windows-files.nsh`).
- Signing in opens the normal browser, because Google refuses it inside an app. The browser gets a small page that hands the answer to the app, never Folio itself, and the app takes only the answer it waits for.
- **Folio folder:** a person can choose a folder where all documents also lie as ordinary files (`src/folder.rs`, `folder.js`). Changes go both ways. What is changed on both sides is kept twice, what is
  deleted goes into a trash on the other side, and a folder that can't be reached changes nothing. At most 2000 files.
- **Printing:** the pages of a PDF, a picture or an Office file go to the system's print window as pictures of about 200 dots per inch.
- Closing asks the page first: an open document is saved, and an unsaved result asks.

## Security

- The window may call only the commands named in `capabilities/main.json`: no shell, no general access to files. A second window or another page may call none.
- The app reads only files that a person picked or opened with Folio, or that lie in the chosen folder, and writes only there and where a person said so. Links inside the folder are not followed, and nothing in it is ever deleted, only moved to "Folio Trash". The page gets a number for each file, never its path. Names are cleaned, and a file is replaced only after the new one is complete.
- The page rules (CSP) of the website apply. The page can reach the same servers as on the website, for accounts, Drive and sharing.
- Other programs of the same person on the same computer can read the program files on that address, which are public anyway, but no documents.
- `FOLIO_SELF_TEST` switches on the self-test and its three extra commands. It stays in the finished app, so that exactly the file people download is the one that was tested. Only someone who can already start programs as this person can set it.

## Building

On a Mac or Windows computer with Rust, Node.js and Python:

    tools/dev.sh build && python3 apps/desktop/prepare.py
    python3 apps/desktop/build_app.py            # the installer, in apps/desktop/out
    python3 apps/desktop/try_app.py apps/desktop/out    # installs it and lets it try itself; replaces an installed Folio

`ci/public-workflows/desktop-trial.yml` does the same on GitHub's free machines for the public repository, installs the result on macOS 26, macOS 15 (Apple Silicon and Intel)
and Windows, and runs the self-test: two starts, then a file opened the way a double click does. It holds no secret and publishes nothing.

## Warnings when opening it

The app is not signed by a paid Apple or Microsoft certificate, so both systems warn:

- **Mac:** "Apple could not verify…". Try to open it once, then System Settings, Privacy & Security, "Open Anyway".
- **Windows:** SmartScreen says "Windows protected your PC". More info, then "Run anyway". Company computers may refuse completely.

Only do this for a file whose checksum matches the one in the summary of the run that built it.

## Where it stands (2026-12-28)

- **Windows Server 2025: everything passed**, in two starts: window, shared memory, only its own files, 20 MB in and out, Word (open, type, save), Word and Excel to PDF, merging,
  saving to the computer, encrypted sharing, key store, files and key after a restart. First start 7.9 s, second 0.9 s. Installer 304 MB. Not tried: a normal Windows 11 computer.
- **Mac: everything passed**, the same checks in two starts, on macOS 26 and 15 (Apple Silicon) and macOS 15 (Intel). One app for both kinds, 372 MB.
  First start 3.7 to 6.5 s, second 1.2 to 4.1 s. **Slow on Intel:** the first Word to PDF took 176 s, against 6 to 9 s on Apple Silicon. The cause is not known yet;
  one possibility is that `office-guard.js` restarted a stuck converter. The self-test now writes down each start of the converter, so the next trial run shows it.
  Not tried: a normal Mac, and the warning macOS shows for an app without notarization.

Order from here: the slow first Word to PDF on Intel; accounts, sync and sharing; signed updates;
opening files by double click and menus; installers as part of a release; download links on the home page and in the settings.

Done since the trial: known holes are looked up for the Rust parts in both apps (`tools/desktop_parts.py`), and their license texts are packed into the app.

## Not there yet

Updates. Everything since the trial (opening by double click, saving back, menus, closing, signing in, printing, the Folio folder) was tried in a window on Linux and in Chromium with a stand-in, not yet on a Mac or Windows computer.
