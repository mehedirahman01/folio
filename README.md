# Folio

Folio is a free document workspace that runs in the browser. It edits, converts, scans and organizes documents on your own
device, works offline after the first visit, and can be installed on a phone or computer like an app.

**Open it: https://foliospace.pages.dev**

![Folio on a phone: home, files, tools and dark mode](docs/images/phone.jpg)
![The Files page on a computer](docs/images/desktop.jpg)

## What it does

- **PDF tools:** edit text and pages, merge, split, compress, sign, protect, fill in forms, compare, and more than 100 others.
- **Word, Excel and PowerPoint:** open, edit, create and convert files with a full editor.
- **Scanning:** turns photos into clean pages. It finds the edges, flattens the page, removes shadows and makes the text
  searchable in English, German and Bangla.
- **Official photos:** European biometric, Indian visa, Bangladesh passport and custom sizes, with a new background and print sheets.
- **Files:** folders, search, favorites and a trash.
- **Sync with your own Google Drive (optional):** edits, new names, moves and deletions reach all your devices. Each file or
  folder can be synced, kept only on this device, or kept only in Drive.
- **Sharing (optional):** end-to-end encrypted to another Folio user, an encrypted link that expires, or an ordinary link from your own Drive.

## Privacy

Documents are processed and stored in your own browser, and no account is needed. There are no ads and no analytics.
A file leaves your device only when you turn on Drive sync or share it. Transfers between users and Folio's own
links are encrypted on the sender's device in the [age](https://age-encryption.org) format and opened on the recipient's, so the
server cannot read them. It does see who sends to whom, when, and roughly how much. **Google Drive links and Drive sync are not
end-to-end encrypted:** Google can open those files. As with every web app, whoever can change the site's code could read files
before they are encrypted, and the server could present a wrong key before two people have compared codes.
Folio has had no independent security audit.

## Install it

- **iPhone and iPad:** open the address in Safari, tap Share, then Add to Home Screen.
- **Mac:** Safari > File > Add to Dock, or the install icon in Chrome.
- **Windows:** the install icon in Edge or Chrome, or the portable `Folio.exe` from "Offline & install".
- **Android:** the browser's install prompt, or the APK from "Offline & install".

For use without a connection, open "Offline & install" and download the parts you need.

## Build it yourself

You need Python 3.10 or newer, and Node.js 22 or newer for the local server and for publishing.

```sh
python3 tools/fetch_engine.py engine              # BentoPDF 2.8.12, text recognition, advanced PDF tools (about 215 MB)
python3 build_pwa.py --engine engine --out dist-web
npx wrangler pages dev dist-web --port 8788       # then open http://127.0.0.1:8788/workspace/
```

This gives you a working site without accounts, the Office editor, the photo background tools and the ready-made apps.
[docs/BUILD.md](docs/BUILD.md) explains how to add them, and [docs/LAUNCH.md](docs/LAUNCH.md) how to put your own copy
online with accounts and Drive sync. Free plans were enough for this at the time of writing.

## How it is put together

| Folder | Contents |
|---|---|
| `web/` | The app: plain HTML, CSS and JavaScript, no framework |
| `pwa/` | Storage in IndexedDB, offline support, accounts and Drive sync |
| `supabase/` | Database rules and server functions for accounts, transfers and the Drive connection |
| `apps/` | The small Windows and Android programs that open Folio in its own window |
| `tools/` | Scripts that collect or build the larger parts |
| `vendor/` | Unmodified third-party files needed for the build |
| `tests/` | Browser, database and function tests |
| `docs/` | Building, publishing and test results |

## Report a problem or suggest something

Use "Report" inside Folio. It works without an account and shows what is sent along. Your files are never included.

## Status and limits

Folio is tested automatically in Chromium and in WebKitGTK, which is close to Safari. Testing on real iPhones, Android phones
and Windows PCs is still thin, and sync has not yet been checked with two real devices.

- Sync runs while Folio is open. Files over 50 MB are not synced.
- Browsers can remove stored files when space runs out. Keep a backup or turn on sync.
- Office conversion and text recognition need a lot of memory and can fail on older phones.
- The photo check is a guide. The office that accepts the photo decides.

Details are in [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md), and changes in [CHANGELOG.md](CHANGELOG.md).

## License and credits

Folio is licensed under the [GNU AGPL, version 3](LICENSE). If you run a changed version for other people, you have to offer
them its source code. Every built site carries its own source as `/folio-source.zip`.

Folio stands on the work of others, above all [BentoPDF](https://github.com/alam00000/bentopdf) for the PDF tools,
[ONLYOFFICE](https://github.com/ONLYOFFICE) by way of [ranuts/document](https://github.com/ranuts/document) for Office editing,
and [LibreOffice](https://www.libreoffice.org) for conversion. The full list is in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Folio is an independent project and is not endorsed by any of them.
