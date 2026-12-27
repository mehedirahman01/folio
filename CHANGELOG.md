# Changelog

## 1.11

- New address: https://foliospace.pages.dev. The Windows and Android apps open it as well.
- Google sign-in and the Drive connection go through Folio's own address.
- A username is chosen right after signing up. It can be changed later; the old one stays reserved for 90 days.
- Switch account, and a choice when signing out: keep the synced files here or remove them from this device.
- Sync remembers its setting for the account, so it stays on after signing out and in, and on other devices.
- "Which files sync" can be changed at any time in Account.
- Report a problem or suggest something, from Home, every tool and Account. Works without an account and offline.
- Fix: changing to "Only the ones I choose" no longer removes files from Drive that are already there.
- Stricter page rules: code hidden in documents or file names cannot run, and Folio can only contact its own account server, Google Drive and the temporary link service.
- A short welcome page at the site's address, and app icons in Folio's red.
- Folio can be built from public downloads alone (`tools/fetch_engine.py`), with new project documentation.

## 1.10

- Two-way sync with Google Drive: edits, new names, moves and deletions reach every device. Deleted files go to the trash on both sides.
- Each file or folder can be synced, kept only on this device, or kept only in Drive.
- Sync state and progress in Files and Account.
- Removed: picking up files from the hidden Drive area used until 1.6.

## 1.9

- New design with documents as paper, a floating menu and one main button per screen.
- Results open inside Folio first; lists keep their place after going back.
- A stalled Office converter is restarted by itself.
- Fixes: a stuck zoom in the Office editor on iPhone, and an empty page after opening Drive.

## 1.8

- Full Word, Excel and PowerPoint editor, search, a share page, photo tools and official photos.
- Portable Windows program and Android app.

## 1.7

- Page finder and shadow removal for scans, sharp previews, a visible Drive folder, better support for Excel files.

## 1.5 and 1.6

- Google sign-in, account deletion, privacy page, share links from your own Drive.

## 1.4

- Previews in every tool, Edit PDF among the main tools, scanner with several pages and text recognition in three languages.

## 1.3

- First published web version: works offline on Cloudflare Pages, with Drive connection and private transfers.
