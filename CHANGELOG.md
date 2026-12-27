# Changelog

## 1.16

- Files you send to another Folio user are now end-to-end encrypted: on your device, separately for each of the other person's devices. Folio's server stores a package that it cannot open. It no longer sees the file's name, type or contents, only who sends to whom, when, and roughly how much.
- Compare codes: by QR code or number, you and another person can make sure that nobody has slipped in between. After that, a device that nobody confirmed stops sending to them.
- Folio says so when a person uses a new device, and when a new device joins your own account. Under Account you can confirm your devices or remove one.
- Temporary links are encrypted and stay with Folio instead of TempFile.org. The key is part of the link. You choose how long a link works and how often it can be opened, can add a password, and can revoke it. Making one needs an account, opening one does not.
- If encryption is not possible, nothing is sent. Google Drive links are now labelled: Google can open those files.
- Folio has to be updated on both sides. Files sent with an older version have to be sent again.

## 1.15

- Word, Excel and PowerPoint have their own screens on phones, made for a thumb. The computer version stays as it was.
- Word opens files for reading: the lines fit the screen, with contents, search and larger letters. "Edit" starts writing. The file keeps its paper size.
- Word on phones: styles, line spacing, lists, tables, pictures, shapes, links, page numbers, search and replace.
- Excel on phones: sheets as tabs, keys for formulas, all functions with search, number formats, cell colours, rows and columns, sorting and filters. The keyboard only opens when you want to type.
- PowerPoint on phones: a strip with all slides, add, move, duplicate or skip slides, layouts, text boxes, pictures, shapes and tables.
- All three follow dark mode and use the screen when the phone is turned. "All menus" still shows everything.

## 1.14.1

- Fix: in Edit PDF, changing from "Mark up" to "Change text" warned about lost changes although nothing had been changed. Now nothing is asked, and changes you did make are taken along, in both directions.

## 1.14

- Security: newer versions of the PDF engine behind PDF to Word, Markdown, Deskew and other advanced tools (MuPDF 1.28.2), of the reader for iPhone photos (libheif 1.23.7), and of two parts of the Office editor.
- A damaged iPhone photo can no longer hold up the page, because photos are read in the background.

## 1.13

- Excel and PowerPoint have the short toolbar on phones too, with sum, wrap text and add slide.
- Fix: with an iPhone's keyboard open, Folio's own page showed below the editor. The editor now covers the whole screen.
- While writing on a phone the short toolbar replaces the full menus; they return when the keyboard closes.
- Fix: new Word and PowerPoint files started with a Chinese font and Chinese names inside. They now start with Calibri, left-aligned.
- Security: "Validate signature" called a forged signer trusted if an ordinary certificate had been used to issue another one in a certain way. Now it says "Not in trust chain".
- Security: a manipulated CSV or certificate file could freeze the tool that opened it. Six libraries are now newer than in BentoPDF 2.8.12: DOMPurify 3.5.2, Papa Parse 5.7.1, node-forge 1.4.5, es-toolkit 1.53.2, fast-xml-parser 5.12.1 and i18next 26.7.2. The Office editor reads tables with SheetJS 0.20.3.
- Folio that stays open for days looks for a new version by itself. The offline download renews itself after an update.
- Fix: a quick tap on Download in Edit PDF failed while the file was still being opened.
- Fix: letters written as numbers in XML files (&#252;) came out as text in XML to PDF.

## 1.12

- One "Convert to PDF" for nearly every file, also several kinds at once, joined into one PDF if you like. "Convert from PDF" makes Word, Excel, pictures or text. The old names still work in search.
- One way to add files, the same in every tool: from Folio, from the device, or with the camera. The Import button at the top and "Import scanned PDF" are gone.
- Unfinished work is kept on the device: "Continue where you left off" or start new. A tool is empty again after a finished result.
- Undo, redo and reset in the photo editor, the scanner and page lists. The outline brush has a size, zoom and a coloured overlay.
- Removing a photo's background leaves less of trees and other things behind the person, and no green edge.
- A number on Share and a short message when someone has sent you a file.
- Word on a phone: a short toolbar and text large enough to read. "All menus" brings back the rest.
- Google is the only way to sign in; the hidden email form is removed.
- Fix: Bangla in Word, Excel and text files became empty boxes in the PDF.
- Fix: CSV files never finished converting.
- Not offered for conversion any more: Pages, Visio, Publisher, Works and WordPerfect files, because they failed or never finished. Folio says how to save them in another format.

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
