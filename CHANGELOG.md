# Changelog

## 1.21.1

Blank Office documents on phones wait for Folio’s controls before showing the page.

- Word, Excel and PowerPoint keep the desktop ribbon covered while the phone controls load.
- If the phone controls cannot start, the full editor is available by choice after 20 seconds.

## 1.21

Word, Excel and PowerPoint on phones have one bar with five buttons, and nothing is hidden in the menus of a computer.

- Phones: Edit opens a Word file for writing at once. Before, it asked for a second tap.
- Extra tools has one style of words, sizes and buttons.
- Phones: Word, Excel and PowerPoint have five buttons with words. The first and the last always stay, the three between them follow what you touch. The menus of a computer are gone there.
- Phones: More finds every tool by its name or by another word, and shows the ones used last first.
- Phones, all three: comments with answers. Word: tracked changes, paper, margins, columns, top and bottom of the page, footnotes and a list of contents. Excel: charts, size of cells and the page for printing. PowerPoint: notes, background, transitions and slide numbers.

## 1.20

Documents open out of their picture, and one floating bar holds the menu and the tools of a file.

- Phones: a touched paper grows into the open document and goes back to its place when it is closed. It can be pulled down, pushed aside from the left edge, and caught on the way.
- The pages of a PDF lie below each other and scroll, on computers too. On phones two fingers or a double tap make them larger, and the page number opens an overview of all pages.
- Phones: one floating bar shows the menu, the tools of the open file or the page number, and its panels grow out of it. Under Account the bars can be made solid.
- The menu on phones has four entries, Home, Files, Tools and Shared, and Scan. Account is the round button at the top.
- Word, Excel and PowerPoint files on phones keep their picture in place until the editor is ready.
- Text follows the size chosen on the device.
- Questions appear in Folio's own panels, in plain words.
- Extra tools say how much space their download takes.
- Turning Office files into PDF starts more reliably: the converter is tried first and started again if it hangs or breaks.
- Encrypted sharing no longer calls a browser too old when making a key fails once by chance.

## 1.19.1

A security repair for certificates and PDF signatures.

- The library that reads certificates (node-forge, now 1.5.0) accepted certificates whose text had been changed in a certain way. It refuses them now.
- After holding a file to open its menu, lifting the finger could press an entry of that menu.

## 1.19

Folio shows its licenses, rules and origin more clearly, and shared files can be reported.

- Press a file on Home or in Files and hold it to open its menu. On a computer the right mouse button does the same. The button with the dots stays.
- Going back while a PDF is open in Edit PDF no longer throws away the changes before Folio has asked. This happened in Chrome and browsers like it.
- One moment without internet while Folio opens no longer leaves you signed out until it is opened again.
- "Report this file" for encrypted links and files sent to you, and a page with the rules for sharing.
- "About Folio" names the people behind Folio and BentoPDF, the missing warranty and the licenses of all parts, collected in one file.
- The privacy page names what was missing: the key for Google Drive, settings in the browser, how long logs are kept and who reads reports.
- Pages that BentoPDF wrote about itself are no longer part of the site.
- The Office page and the editor show the logo of ONLYOFFICE, which the editor comes from.
- Fonts with unclear or unsuitable licenses are gone from the Office editor. Documents that name one of them are shown with a similar font.
- The converter for Office files comes from a published build, so its source can be found.

## 1.18

Change text now works in scans and other PDFs whose pages are only pictures.

- Folio says when a page is a picture, reads it on the device, and a tap on a line opens it. The new words take the place, size, colour and kind of letters of the old ones. The rest of the page stays as it was.
- Font, size, bold and colour can be changed, and a line can be put back. The result is a new file next to the original.
- It works best with clear, printed pages. The fonts are similar, not the same. Handwriting is not read.
- Scanner: the edge of a hard shadow is no longer taken for the edge of the page, and one page of an open book is found up to the fold.
- Scanner: lines that bend or run downhill because the page isn't flat become straight. "Straighten the lines" switches this off for a page.
- Pages, panels and steps move smoothly: going on slides the next page in, going back slides it away, panels slide down when they close. "Reduce motion" on the device switches this off.
- Opening one tool after the other no longer sets off a page fade that gets cut off halfway.
- iPhone: when swiping back, the page follows the finger and the one before lies under it.
- Reports and ideas that people send can be read and sorted inside Folio by the person who runs it, on a page only that account gets. The privacy page says so.
- The Workflow builder keeps the text as well in Greyscale, Invert Colors, Adjust Colors and Scanner Effect.

## 1.17.4

Greyscale, inverted colours, text colour, adjusted colours and the scanner look no longer take the text out of a PDF.

- Before, these tools turned every page into a picture: nothing could be searched, copied or edited any more. Greyscale also doubled the page size.
- Greyscale, inverted colours and text colour keep the letters sharp and the file small.
- Adjusted colours and the scanner look still draw a picture, with the original text under it, so search and copy work.
- Filled in fields and stamps become a fixed part of the page. Links still work.
- After saving, sharing or downloading a result, Folio shows it with what can be done next, "Done" for the home screen and "Use this tool again". Before, an empty tool page was left.
- Choosing a file opens the tool in one calm movement: the file stays in sight until the tool is ready.
- Several results at once stay in their order.

## 1.17.3

Swiping back on an iPhone and the back button on Android go one step back inside Folio.

- Panels, tools, open files, folders and pages close one after the other. Before, a swipe did nothing, reached an old page or left Folio.
- An unsaved result and a new document still ask first. Leaving Edit PDF with changes that were not exported asks too, also with the Back button.
- After going back the page is where it was. Before, a long list could jump to the top.
- Office editor: what you type while an automatic save is still running is no longer lost when you go back, save or share right after it.
- Tool pages get Folio's name and look on slow devices as well, where a text of BentoPDF could stay before.

## 1.17.2

Unfinished work can be removed from the home page.

- Each row under "Unfinished" has a small x. Undo brings the work back. Before, a row could only be opened, and it stayed for a day.
- Word, Excel and PowerPoint on a slow phone: the simple phone screen always appears. If a file took longer than 15 seconds to load, the small buttons of the computer version stayed.
- The page list of a scan has a Back button on phones and computers. Before, a phone showed no way out of an unfinished scan.

## 1.17.1

- Opening a file is one smooth movement. Before, the page behind shone through for a moment, and the page faded in a second time.
- PowerPoint on phones: "Duplicate" for a picture or shape always works. It went through the clipboard, which sometimes answered too late.
- On phones there is no longer a coloured ring around the Back button when a file opens.
- The quick look at Word and PowerPoint files says in plain words what it shows.

## 1.17

- An Office file stays one file. Saving no longer makes copies ending in "-edited". The original and the version before your last changes stay on the device for 30 days: More, "Earlier versions". Only old formats such as .doc or .xls still get one new file beside them, because the editor cannot write them.
- A new document is a draft until you save it once: Folio asks for a name, or throws it away. If you only looked, nothing is kept and nothing is asked.
- After that, and for all existing files, Folio saves automatically and says so. "Save" is only there while something is not saved. On leaving a changed file, "Undo changes" takes everything back.
- On the iPhone, the bar with the arrows and the tick no longer covers Folio's buttons while you read, and the keyboard in Excel opens only when you edit a cell.
- Word stays dark in dark mode, also while writing.
- After Save you can go on typing at once. Presentations made with Folio 1.12 or older show their slide layouts in English instead of Chinese.

## 1.16.1

- Fix, important on iPhone, iPad and Safari on the Mac: a file could turn into a single byte after Folio was opened again. Folio 1.3 to 1.16 caused this with a small storage check at every start, and the first file saved afterwards could be hit. The cause is gone, and leftovers of it are cleared once.
- Damaged files are recognised. Sync never sends them to Google Drive and fetches the good version from there, also an earlier one that Google still keeps (usually for 30 days). Without sync or a shared copy a damaged file cannot be recovered.
- The Office editor checks each file before it replaces the last good one, and does not open a damaged file.
- The blue frame around the recent files on Home no longer appears on phones.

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
