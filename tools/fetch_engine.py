#!/usr/bin/env python3
"""Collect the PDF engine for build_pwa.py --engine: BentoPDF 2.8.12 plus the text recognition and advanced PDF packs.
Everything comes from pinned, checked public downloads (about 215 MB).
Usage: tools/fetch_engine.py OUT"""
import hashlib, io, sys, tarfile, urllib.request, zipfile
from pathlib import Path, PurePosixPath
BENTOPDF = ('https://github.com/alam00000/bentopdf/releases/download/v2.8.12/dist-simple-2.8.12.zip', '6a8dde12dde0feb834a2bcd3d8d2f63eeda784fa3644b20a8b904a0d43c67334')
NPM = 'https://registry.npmjs.org/'
# url: (sha256, folder in OUT, which files of the package to keep)
PACKS = {
 NPM + '@bentopdf/gs-wasm/-/gs-wasm-0.1.1.tgz': ('b6f60fa98798d422f9eee421134c158bb8840fb705b6f3e1a29bf1f9dcd983f3', 'folio-advanced/gs', lambda n: True),
 NPM + '@bentopdf/pymupdf-wasm/-/pymupdf-wasm-0.11.16.tgz': ('cd093f8824761031cae51a5f4f7b47e34030e7a000e09030b7871a11a52e73a0', 'folio-advanced/pymupdf', lambda n: True),
 NPM + 'tesseract.js-core/-/tesseract.js-core-7.0.0.tgz': ('ba584355515eaff877552022853c0e71f2cb70466e759d1d6940484929718ee0', 'folio-ocr/core', lambda n: n.startswith('tesseract-core') and n.endswith(('.js', '.wasm')) or n == 'LICENSE'),
 NPM + 'tesseract.js/-/tesseract.js-7.0.0.tgz': ('9a93bf51c3387f945d10a24bf8b3a4bf2e45c7c7161b8242aafbaf9d3c4b606a', 'folio-ocr', lambda n: n in ('dist/worker.min.js', 'dist/worker.min.js.LICENSE.txt')),
}
if len(sys.argv) != 2: raise SystemExit(__doc__)
out = Path(sys.argv[1]).resolve()
if out.exists(): raise SystemExit('Choose a new folder: ' + str(out))
def get(url, sha):
    print('Downloading', url.rsplit('/', 1)[1], flush=True)
    data = urllib.request.urlopen(url, timeout=300).read(); found = hashlib.sha256(data).hexdigest()
    if found != sha: raise SystemExit(f'{url}: checksum {found} is not the expected one')
    return io.BytesIO(data)
def save(name, data):
    target = (out / name).resolve()
    if not target.is_relative_to(out): raise SystemExit('Unsafe path: ' + name)
    target.parent.mkdir(parents=True, exist_ok=True); target.write_bytes(data)
with zipfile.ZipFile(get(*BENTOPDF)) as z:
    for info in z.infolist():
        if not info.is_dir(): save(info.filename, z.read(info))
for url, (sha, folder, keep) in PACKS.items():
    with tarfile.open(fileobj=get(url, sha)) as tar:
        for member in tar:
            name = PurePosixPath(*PurePosixPath(member.name).parts[1:]).as_posix()
            if member.isfile() and keep(name): save(folder + '/' + name.removeprefix('dist/' if folder == 'folio-ocr' else ''), tar.extractfile(member).read())
# The language files are in vendor/tessdata; build_pwa.py puts them here.
(out / 'folio-ocr/lang').mkdir()
print('Engine MiB:', round(sum(f.stat().st_size for f in out.rglob('*') if f.is_file()) / 2**20, 1))
