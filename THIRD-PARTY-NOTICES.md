# Third-party software

Folio's own code is licensed under the GNU AGPL version 3 ([LICENSE](LICENSE)). It is built with the components below, which keep
their own licenses. License texts that come with a component stay with it in the built site.

## In this repository

| Component | Where | License |
|---|---|---|
| [BentoPDF](https://github.com/alam00000/bentopdf) 2.8.12, workers and images | `vendor/bentopdf-2.8.12` | AGPL-3.0, `UPSTREAM-BENTOPDF-LICENSE.txt` |
| [Noto Sans, Noto Naskh Arabic and Noto Sans Bengali](https://notofonts.github.io) | `vendor/noto-fonts` | SIL OFL 1.1, `LICENSE` in each folder |
| [Tesseract language data](https://github.com/tesseract-ocr) for English, German and Bangla | `vendor/tessdata` | Apache-2.0 |
| [scanic and scanic-ml](https://github.com/marquaye/scanic), page finder, using the [DocCornerNet](https://github.com/mapo80/DocCornerNet-CoordClass) architecture | `web/page-finder` | MIT, `LICENSE` and `NOTICE.txt` there |
| [DOMPurify](https://github.com/cure53/DOMPurify) 3.5.2, in place of the version in BentoPDF | `vendor/repaired/dompurify-3.5.2` | Apache-2.0 or MPL-2.0, `LICENSE` there |
| [Papa Parse](https://github.com/mholt/PapaParse) 5.7.1, in place of the version in BentoPDF | `vendor/repaired/papaparse-5.7.1` | MIT, `LICENSE` there |
| [Forge](https://github.com/digitalbazaar/forge) (node-forge) 1.5.0, in place of the version in BentoPDF | `vendor/repaired/node-forge-1.5.0` | BSD-3-Clause or GPL-2.0, `LICENSE` there |
| [es-toolkit](https://github.com/toss/es-toolkit) 1.53.2, four functions, in place of the version in BentoPDF | `vendor/repaired/es-toolkit-1.53.2` | MIT, `LICENSE` there |
| [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) 5.12.1 with the small packages it uses, in place of the version in BentoPDF | `vendor/repaired/fast-xml-parser-5.12.1` | MIT, `LICENSE` there |
| [i18next](https://www.i18next.com) 26.7.2, in place of the version in BentoPDF | `vendor/repaired/i18next-26.7.2` | MIT, `LICENSE` there |
| [RequireJS](https://github.com/requirejs/requirejs) 2.3.8, in place of the version in the ONLYOFFICE editors | `vendor/repaired/requirejs-2.3.8` | MIT, stated in the file |
| [Underscore.js](https://github.com/jashkenas/underscore) 1.13.8, in place of the version in the ONLYOFFICE editors | `vendor/repaired/underscore-1.13.8` | MIT, `LICENSE` there |
| [age-encryption](https://github.com/FiloSottile/typage) 0.4.0 with the [noble](https://paulmillr.com/noble/) libraries (curves, ciphers, hashes, post-quantum) and scure-base, for encrypted sharing | `vendor/repaired/age-encryption-0.4.0` | BSD-3-Clause; MIT, `LICENSE` there |
| [qr](https://github.com/paulmillr/qr) 0.7.2, makes and reads QR codes | `vendor/repaired/qr-0.7.2` | MIT or Apache-2.0, `LICENSE` there |
| Photo matting code | `web/photo` | MIT, `photo-licenses.txt` there |
| Portrait used by a test, NASA | `tests/data` | Public domain |

## Added when the site is built

| Component | License |
|---|---|
| [BentoPDF](https://github.com/alam00000/bentopdf) 2.8.12, with the libraries in its [`package.json`](https://github.com/alam00000/bentopdf/blob/v2.8.12/package.json), among them [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0) and [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) | AGPL-3.0 |
| [CoherentPDF](https://www.coherentpdf.com) | AGPL-3.0 |
| [LibreOffice](https://www.libreoffice.org) as WebAssembly, from [`@matbee/libreoffice-converter`](https://www.npmjs.com/package/@matbee/libreoffice-converter) | MPL-2.0 for LibreOffice; see the package for its own terms |
| [PyMuPDF](https://pymupdf.io), package `@bentopdf/pymupdf-wasm` 0.11.16, with [Pyodide](https://pyodide.org) and Python packages | AGPL-3.0; the parts keep their own licenses |
| [PyMuPDF](https://pymupdf.io) 1.28.2 and [fontTools](https://github.com/fonttools/fonttools) 4.69.1 from PyPI, in place of the versions in that package | AGPL-3.0; MIT |
| [libheif](https://github.com/strukturag/libheif) with libde265, package [`libheif-js`](https://github.com/catdad-experiments/libheif-js) 1.23.7, in place of heic2any | LGPL-3.0, text beside it in the built site |
| [Ghostscript](https://ghostscript.com), package `@bentopdf/gs-wasm` 0.1.1 | AGPL-3.0 |
| [Hyper Compress](https://github.com/alam00000/bentopdf-hyper-compress) 1.0.3, with PDFium and libjpeg-turbo | AGPL-3.0-only; the parts keep their own licenses |
| [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 and its core | Apache-2.0 |
| [ranuts/document](https://github.com/ranuts/document), which contains the [ONLYOFFICE](https://github.com/ONLYOFFICE) editors 9.3 by Ascensio System SIA | AGPL-3.0 with additional terms, see `NOTICE` in the built editor |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.20.1 | MIT |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 0.10.18 and the Face Landmarker model | Apache-2.0 |
| [MODNet](https://github.com/ZHKKKe/MODNet) portrait model | Apache-2.0 |

## Only in the desktop trial

| Component | License |
|---|---|
| [Tauri](https://github.com/tauri-apps/tauri) 2.13 with its dialog plugin and command line tool | MIT or Apache-2.0 |
| [keyring](https://github.com/open-source-cooperative/keyring-rs) 3.6 | MIT or Apache-2.0 |
| The Rust packages they need, with exact versions in `apps/desktop/Cargo.lock`, texts in `apps/desktop/RUST-LICENSES.txt` | each its own, mostly MIT or Apache-2.0 |
| Microsoft's WebView2 installer, inside the Windows installer | Microsoft's own terms |

The license texts of all parts in the built site, including the fonts of the Office editor, are in `OPEN-SOURCE-LICENSES.txt`. `tools/licenses.py` collects them.
Where the source code of each part is whose license asks for it, and what about that isn't proven, is in `ci/sources.toml` and on the site in `SOURCE-CODE.txt`.

ONLYOFFICE, LibreOffice, BentoPDF, Microsoft Word, Excel and PowerPoint, Google Drive and other names are trademarks of their
owners and are used only to describe what Folio works with.
