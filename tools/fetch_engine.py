#!/usr/bin/env python3
"""Collect the PDF engine for build_pwa.py --engine: BentoPDF 2.8.12 plus the text recognition and advanced PDF packs.
Everything comes from pinned, checked public downloads (about 215 MB).
Usage: tools/fetch_engine.py OUT"""
import hashlib, io, struct, sys, tarfile, zipfile
from pathlib import Path, PurePosixPath
from download import download
BENTOPDF = ('https://github.com/alam00000/bentopdf/releases/download/v2.8.12/dist-simple-2.8.12.zip', '6a8dde12dde0feb834a2bcd3d8d2f63eeda784fa3644b20a8b904a0d43c67334')
NPM = 'https://registry.npmjs.org/'
# url: (sha256, folder in OUT, which files of the package to keep)
PYPI = 'https://files.pythonhosted.org/packages/'
OLD_WHEELS = ('assets/pymupdf-1.', 'assets/fonttools-')  # replaced by the ones in WHEELS
# Newer versions of two Python packages, for the security repairs in MuPDF and fontTools. build_pwa.py writes their names into the loader.
WHEELS = {
 PYPI + '58/8c/d897dcd32a25b58186c968b15ce4324ca029e9d96460de12325314e390be/pymupdf-1.28.2-cp313-abi3-pyemscripten_2025_0_wasm32.whl': '2e1b574c0fd2cb238021033fd3c0f9c4388816638df064e4bfb56d9d81736dc8',
 PYPI + '43/ef/3575cacafe63d7d78b639e815bb3637cd0a66c6365efc5aed636a92cdb12/fonttools-4.69.1-py3-none-any.whl': '20e9dfac71694d9eeae48bb53c877bdf43b914794d69a769940728a1929cc835',
}
# ONLYOFFICE's converter. The one that came with the Office editor names no version and matches no published build, so nobody could find its source.
X2T = ('https://github.com/cryptpad/onlyoffice-x2t-wasm/releases/download/v9.3.0%2B0/x2t.zip', 'c209894d10d96fe1c4912e21fe518dca1bcdc0b4bc40778b4e6886e7227ef001')
PACKS = {
 NPM + '@bentopdf/gs-wasm/-/gs-wasm-0.1.1.tgz': ('b6f60fa98798d422f9eee421134c158bb8840fb705b6f3e1a29bf1f9dcd983f3', 'folio-advanced/gs', lambda n: True),
 NPM + '@bentopdf/pymupdf-wasm/-/pymupdf-wasm-0.11.16.tgz': ('cd093f8824761031cae51a5f4f7b47e34030e7a000e09030b7871a11a52e73a0', 'folio-advanced/pymupdf', lambda n: not n.startswith(OLD_WHEELS)),
 NPM + 'tesseract.js-core/-/tesseract.js-core-7.0.0.tgz': ('ba584355515eaff877552022853c0e71f2cb70466e759d1d6940484929718ee0', 'folio-ocr/core', lambda n: n.startswith('tesseract-core') and n.endswith(('.js', '.wasm')) or n == 'LICENSE'),
 NPM + 'libheif-js/-/libheif-js-1.23.7.tgz': ('58c805ba246597339c3d2bc11a3d76884d1c6bb0d483dbb996d003204d763d1a', 'folio-heic', lambda n: n in ('libheif-wasm/libheif.js', 'libheif-wasm/libheif.wasm', 'libheif-wasm/LICENSE')),
 NPM + 'tesseract.js/-/tesseract.js-7.0.0.tgz': ('9a93bf51c3387f945d10a24bf8b3a4bf2e45c7c7161b8242aafbaf9d3c4b606a', 'folio-ocr', lambda n: n in ('dist/worker.min.js', 'dist/worker.min.js.LICENSE.txt')),
}
if len(sys.argv) != 2: raise SystemExit(__doc__)
out = Path(sys.argv[1]).resolve()
if out.exists(): raise SystemExit('Choose a new folder: ' + str(out))
def get(url, sha):
    print('Downloading', url.rsplit('/', 1)[1], flush=True)
    data = download(url); found = hashlib.sha256(data).hexdigest()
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
for url, sha in WHEELS.items(): save('folio-advanced/pymupdf/assets/' + url.rsplit('/', 1)[1], get(url, sha).read())
archive = get(*X2T)
with zipfile.ZipFile(archive) as z:
    save('folio-x2t/x2t.js', z.read('x2t.js')); info = z.getinfo('x2t.wasm')
    # Repacked without compressing again, which would give other bytes on every computer.
    archive.seek(info.header_offset + 26); lengths = struct.unpack('<HH', archive.read(4)); archive.seek(sum(lengths), 1)
    if info.compress_type != zipfile.ZIP_DEFLATED: raise SystemExit('x2t.zip is packed in another way than expected')
    save('folio-x2t/x2t.wasm.gz', b'\x1f\x8b\x08' + bytes(6) + b'\xff' + archive.read(info.compress_size) + struct.pack('<II', info.CRC, info.file_size))
# The language files are in vendor/tessdata; build_pwa.py puts them here.
(out / 'folio-ocr/lang').mkdir()
print('Engine MiB:', round(sum(f.stat().st_size for f in out.rglob('*') if f.is_file()) / 2**20, 1))
