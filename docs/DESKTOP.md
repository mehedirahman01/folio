# Desktop app for Mac and Windows (trial)

A test, not a finished app. It answers one question: do Folio's editors and the LibreOffice converter run inside an app on real Macs and Windows computers?

## How it works

- [Tauri 2](https://tauri.app) opens the system's own web view: WebKit on a Mac, Edge WebView2 on Windows. All of Folio's files and engines are inside the app
  (about 600 MB unpacked). It doesn't open the website and needs no internet.
- `apps/desktop/src/site.rs` hands those files to the window at `http://127.0.0.1:47815`. macOS gives a page the shared memory that LibreOffice needs only at such an
  address. The server lists its files once at the start and can hand out nothing else, answers only its own name, and is reachable only from the same computer.
- Files come in and go out through the system's own open and save windows.

## Security

- The window may call eight named commands (`capabilities/main.json`) and nothing else: no shell, no general access to files. A second window or another page may call none.
- The app reads only files that a person picked, and writes only where a person said so. Names are cleaned, and a file is replaced only after the new one is complete.
- The page rules (CSP) of the website apply. In the trial the page can reach no other website at all.
- Other programs of the same person on the same computer can read the program files on that address, which are public anyway, but no documents.
- `FOLIO_TRIAL_TEST` switches on the self-test. The finished app won't have it.

## Building

On a Mac or Windows computer with Rust, Node.js and Python:

    tools/dev.sh build && python3 apps/desktop/prepare.py
    cd apps/desktop && npm ci && npx tauri build

`ci/public-workflows/desktop-trial.yml` does the same on GitHub's free machines for the public repository, installs the result on macOS 26, macOS 15 (Apple Silicon and Intel)
and Windows, and runs the self-test twice. It holds no secret and publishes nothing.

## Warnings when opening it

The trial is not signed by a paid Apple or Microsoft certificate, so both systems warn:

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
- The server on 127.0.0.1 with its headers, the eight commands and the self-test are kept for the finished app; the test commands and `FOLIO_TRIAL_TEST` go.

Order from here: the slow first Word to PDF on Intel; accounts, sync and sharing; signed updates;
opening files by double click and menus; installers as part of a release; download links on the home page and in the settings.

Done since the trial: known holes are looked up for the Rust parts in both apps (`tools/desktop_parts.py`), and their license texts are packed into the app.

## Not there yet

Accounts, sync and sharing, updates, opening files by double click, and menus.
