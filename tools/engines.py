#!/usr/bin/env python3
"""Compare the engines in a finished build with ci/engines.toml and ci/engine-files.sha256. build_pwa.py does this at the end of every build.
It stops when an engine or a library file has changed, when a program file belongs to nothing in the list, and when a library
that Folio has repaired turns up a second time, as an older copy did in the Office editor.
Usage: tools/engines.py [OUT]           compare
       tools/engines.py --write [OUT]   remember the present files, after looking at why they changed"""
import collections, fnmatch, hashlib, re, sys, tomllib
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; LIST = ROOT / 'ci/engine-files.sha256'
PARTS = tomllib.loads((ROOT / 'ci/engines.toml').read_text())['part']
PROGRAM = {'.js', '.mjs', '.wasm', '.whl', '.onnx', '.task', '.data', '.mem', '.zip', '.gz', '.bin', '.so', '.exe', '.jar'}
BINARY = PROGRAM - {'.js', '.mjs', '.bin'}  # nothing of this kind may be there without an entry
OWN = ('folio-source.zip', 'downloads/*')  # made by Folio itself, new with every version
# Text that only this library contains, and the files where it belongs.
ONLY_IN = {
    'DOMPurify': (b'SAFE_FOR_TEMPLATES', 'assets/purify.es-*.js'), 'Papa Parse': (b'BAD_DELIMITERS', 'assets/csv-to-pdf-*.js'), 'node-forge': (b'KeyTripleDES-CBC', 'assets/lib-*.js'),
    'fast-xml-parser': (b'stopNodes', 'assets/fast-xml-parser-*.js'), 'i18next': (b'getFixedT', 'assets/i18n*.js'), 'SheetJS': (b'sheet_to_json', 'assets/xlsx-*.js', 'office-editor/libs/sheetjs/xlsx.full.min.js')}
# es-toolkit has no such text. build_pwa.py removes its known copies and stops if they aren't where they were.

def read(out):
    """Each program file of the build with its content; files split for the host count as one."""
    pieces = collections.defaultdict(list)
    for f in sorted(out.rglob('*')):
        name = re.sub(r'\.part\d{3}$', '', f.relative_to(out).as_posix())
        if f.is_file() and Path(name).suffix in PROGRAM and not any(fnmatch.fnmatch(name, o) for o in OWN): pieces[name].append(f)
    return pieces
def belongs(name): return [p['name'] for p in PARTS if any(fnmatch.fnmatchcase(name, g.replace('**', '*')) for g in p['files'])]
def check(out, write=False):
    pieces = read(out); wrong = []; found = {}; places = collections.defaultdict(list)
    for name, files in pieces.items():
        data = b''.join(f.read_bytes() for f in files)
        if belongs(name): found[name] = hashlib.sha256(data).hexdigest()
        elif Path(name).suffix in BINARY: wrong.append(f'{name}: belongs to nothing in ci/engines.toml')
        for library, (text, *allowed) in ONLY_IN.items():
            if name.endswith(('.js', '.mjs')) and text in data:
                places[library].append(name)
                if not any(fnmatch.fnmatchcase(name, a) for a in allowed): wrong.append(f'{name}: another copy of {library}, which Folio repairs elsewhere')
    wrong += [f'{library}: not found any more, so nobody would notice a second copy' for library in ONLY_IN if library not in places]
    wrong += [f"{p['name']}: no file {g}" for p in PARTS for g in p['files'] if not any(fnmatch.fnmatchcase(n, g.replace('**', '*')) for n in found)]
    if write: LIST.write_text(''.join(f'{sha}  {name}\n' for name, sha in sorted(found.items())))
    else:
        known = {name: sha for sha, name in (line.split('  ', 1) for line in LIST.read_text().splitlines())}
        wrong += [f"{n}: {'new' if n not in known else 'missing' if n not in found else 'changed'}" for n in sorted(known.keys() | found.keys()) if known.get(n) != found.get(n)]
    if wrong: raise SystemExit('The engines are not the ones on the list:\n  ' + '\n  '.join(wrong[:40]) + (f'\n  and {len(wrong) - 40} more' if len(wrong) > 40 else '') + '\nIf this is meant, correct ci/engines.toml, then run tools/engines.py --write and tools/bundled_parts.py.')
    return f'{len(found)} files of {len(PARTS)} engines and libraries as listed'
if __name__ == '__main__':
    rest = [a for a in sys.argv[1:] if a != '--write']
    if len(rest) > 1 or any(a.startswith('-') for a in rest): raise SystemExit(__doc__)
    print(check(Path(rest[0] if rest else ROOT / 'dist-web').resolve(), '--write' in sys.argv))
