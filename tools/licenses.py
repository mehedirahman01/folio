#!/usr/bin/env python3
"""Collect the license texts of all outside software inside Folio in OPEN-SOURCE-LICENSES.txt, which goes into the built site. The parts come from
ci/bundled-parts.cdx.json, the texts from the packages themselves (checked against their checksums) and, for engines, from the sources named below.
Run it after tools/bundled_parts.py. Usage: tools/licenses.py [--check: only say, without network, whether every part is in the file]"""
import hashlib, io, json, re, sys, tarfile, tomllib, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote
from desktop_parts import MIT
from download import download
ROOT = Path(__file__).resolve().parent.parent; LIST = ROOT / 'ci/bundled-parts.cdx.json'; TEXTS = ROOT / 'OPEN-SOURCE-LICENSES.txt'
FONTS = ROOT / 'ci/office-fonts.json'; KNOWN = tomllib.loads((ROOT / 'ci/licenses.toml').read_text()); BENTOPDF = re.search(r'/releases/download/v([\d.]+)/', (ROOT / 'tools/fetch_engine.py').read_text())[1]
NAMES = re.compile(r'(un)?licen[sc]e|copying|copyright|notice|ofl', re.I); CODE = ('.js', '.ts', '.json', '.py', '.mjs', '.cjs', '.map')
PLAIN = {'ISC': """ISC License

Copyright (c) {}

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN
CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
""", 'MIT': MIT}
TEXT = 'https://raw.githubusercontent.com/spdx/license-list-data/main/text/'
label = lambda p: f"{p['name']} {p['version']}"; terms = lambda p: ' and '.join(l['license']['name'] for l in p['licenses'])

def members(data):
    """Reads the archive in memory; nothing from it is written to disk or run."""
    if data[:2] == b'PK':
        with zipfile.ZipFile(io.BytesIO(data)) as z: return {n: z.read(n) for n in z.namelist() if NAMES.match(n.rpartition('/')[2]) and not n.endswith(('/', *CODE))}
    with tarfile.open(fileobj=io.BytesIO(data)) as t: return {m.name: t.extractfile(m).read() for m in t if m.isfile() and NAMES.match(m.name.rpartition('/')[2]) and not m.name.endswith(CODE)}

def package(p):
    kind, _, rest = p['purl'].removeprefix('pkg:').partition('/'); name = unquote(rest).rpartition('@')[0]
    if kind == 'pypi':
        files = json.loads(download(f"https://pypi.org/pypi/{p['name']}/{p['version']}/json"))['urls']
        f = min(files, key=lambda f: (f['packagetype'] != 'bdist_wheel', f['size'])); data = download(f['url']); right = hashlib.sha256(data).hexdigest() == f['digests']['sha256']
    else:
        url = p['externalReferences'][0]['url'] if p.get('externalReferences') else f"https://registry.npmjs.org/{name}/-/{name.rpartition('/')[2]}-{p['version']}.tgz"; data = download(url if url.startswith('http') else f'https://raw.githubusercontent.com/alam00000/bentopdf/v{BENTOPDF}/' + url.removeprefix('file:'))
        sums = {h['content'] for h in p.get('hashes', []) if h['alg'] == 'SHA-512'}; right = not sums or hashlib.sha512(data).hexdigest() in sums
    if not right: raise SystemExit(label(p) + ': wrong checksum')
    return members(data)

def texts(p):
    """All license files of a part. The nearest to the top comes first; copies of the same text count once."""
    known = KNOWN.get(p['name'], {}); found = {} if known.get('only') or 'purl' not in p else package(p)
    found = [found[n].decode('utf-8', 'replace') for n in sorted(found, key=lambda n: (n.count('/'), n))]
    found += [download(u).decode('utf-8', 'replace') for u in known.get('texts', [])]
    if known.get('holder'): found.append(PLAIN[known.get('license', 'MIT')].format(known['holder']))
    return found

def fonts():
    """The fonts' own notices, then each full license once."""
    about, words, need = KNOWN['fonts'], '', {}
    for f in json.loads(FONTS.read_text()):
        said = ' '.join((f['copyright'], f['notice'], f['address'])).lower(); kind = about['named'].get(f['name'], next((k for w, k in about['kinds'] if w in said), None)); source = about['source'].get(f['name'])
        if kind is None: raise SystemExit(f"{f['name']}: unknown font license. Look at it, then add it to ci/licenses.toml or leave the font out in tools/office_fonts.py")
        if 'GPL' in kind and not source: raise SystemExit(f"{f['name']}: a GPL font needs the address of its source in ci/licenses.toml")
        if kind: need.setdefault(kind, []).append(f['name'])
        words += f"\n{f['name']}: {kind or 'own terms, see below'}\n" + ''.join(f'  {t}\n' for t in (f['copyright'], f['notice'], f['address'], source and 'Source: ' + source) if t)
    return f"\n{'=' * 80}\nFONTS OF THE OFFICE EDITOR\n{words}" + ''.join(f"\n{'=' * 80}\nFor the fonts: {', '.join(sorted(set(who)))}\n\n{download(TEXT + kind + '.txt').decode().strip()}\n" for kind, who in sorted(need.items()))

def collect(listed):
    with ThreadPoolExecutor(16) as pool: got = list(pool.map(texts, listed))
    missing = [f'{label(p)} ({terms(p)})' for p, t in zip(listed, got) if not t]
    if missing: raise SystemExit(f'{len(missing)} parts without a license text. Add them to ci/licenses.toml:\n' + '\n'.join(missing))
    same = {}
    for p, found in zip(listed, got):
        for t in found: same.setdefault(' '.join(t.split()), (t.replace('\r\n', '\n').replace('\f', '\n').strip(), []))[1].append(label(p))
    return ('Folio contains the open-source software listed here. Its licenses follow the list. Folio itself is under the GNU AGPL version 3.\n\n'
            + ''.join(f'{label(p)}: {terms(p)}\n' for p in listed) + ''.join(f"\n{'=' * 80}\nFor: {', '.join(sorted(set(who)))}\n\n{t}\n" for t, who in same.values()) + fonts())

def unknown():
    """Parts of the site and the desktop apps whose license nobody has looked at."""
    return [f'{label(p)}: {l["license"]["name"]}' for file in (LIST, ROOT / 'ci/desktop-parts.cdx.json') for p in json.loads(file.read_text())['components'] for l in p['licenses'] if l['license']['name'] not in KNOWN['accepted']]
def lost():
    """Parts and fonts that are not in the license file."""
    words = TEXTS.read_text() if TEXTS.is_file() else ''; head = set(words.partition('=' * 80)[0].splitlines()); under = {n for line in re.findall(r'^For: (.*)$', words, re.M) for n in line.split(', ')}
    return [label(p) for p in json.loads(LIST.read_text())['components'] if f'{label(p)}: {terms(p)}' not in head or label(p) not in under] + [f['name'] for f in json.loads(FONTS.read_text()) if f"\n{f['name']}: " not in words]

if __name__ == '__main__':
    listed = json.loads(LIST.read_text())['components']
    if new := unknown(): raise SystemExit('Licenses nobody has looked at. Jim decides whether they may go into Folio, see ci/licenses.toml:\n' + '\n'.join(new))
    if '--check' in sys.argv:
        if gone := lost(): raise SystemExit('OPEN-SOURCE-LICENSES.txt is not up to date. Run tools/licenses.py. Missing: ' + ', '.join(gone[:20]))
    else: TEXTS.write_text(collect(listed))
    print(len(listed), 'parts with license texts')
