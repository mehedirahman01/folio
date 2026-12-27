#!/usr/bin/env python3
"""List the outside software inside Folio in ci/bundled-parts.cdx.json (CycloneDX), so that known security holes in it can be looked up.
Run it again when a version changes. Usage: tools/bundled_parts.py"""
import json, re
from pathlib import Path
from download import download
ROOT = Path(__file__).resolve().parent.parent; BENTOPDF = '2.8.12'
# Only used while BentoPDF itself is being built.
BUILD_ONLY = {'@tailwindcss/vite', 'tailwindcss', 'terser', 'vite-plugin-static-copy', '@types/node-forge', '@types/papaparse',
              'archiver'}  # only imported by BentoPDF's scripts/package-dist.js, which zips a release and never runs here
# Replaced in build_pwa.py by newer versions, with everything they bring along.
REPAIRED = {path.rpartition('node_modules/')[2]: entry for path, entry in json.loads((ROOT / 'vendor/repaired/package-lock.json').read_text())['packages'].items() if path and not entry.get('dev') and not entry.get('optional')}
REPLACED = set(json.loads((ROOT / 'vendor/repaired/package.json').read_text())['dependencies'])
packs = re.findall(r"NPM \+ '((?:@[\w-]+/)?[\w.-]+)/-/[\w.-]+?-(\d[\w.]*)\.tgz'", (ROOT / 'tools/fetch_engine.py').read_text() + (ROOT / 'tools/photo_engine.py').read_text())
server = re.findall(r'npm:((?:@[\w-]+/)?[\w-]+)@([\d.]+)"', ''.join(p.read_text() for p in ROOT.glob('supabase/functions/*/index.ts')))
found = {(name, version): 'Folio' for name, version in packs + server}
lock = json.loads(download(f'https://raw.githubusercontent.com/alam00000/bentopdf/v{BENTOPDF}/package-lock.json'))['packages']
todo = [('', n) for n in lock['']['dependencies'] if n not in BUILD_ONLY]; seen = set()
# BentoPDF's vite.config.ts also puts stand-ins for these parts of Node into the pages.
todo += [('node_modules/node-stdlib-browser', n) for n in ('buffer', 'events', 'process', 'stream-browserify', 'string_decoder', 'util', 'browserify-zlib')]
while todo:
    where, name = todo.pop(); at = where
    while (path := (at + '/' if at else '') + 'node_modules/' + name) not in lock and at: at = at.rpartition('/node_modules/')[0] if '/node_modules/' in at else ''
    if path in seen or path not in lock: continue
    seen.add(path); entry = lock[path]; real = entry.get('name', name)
    if real in REPLACED: continue
    found.setdefault((real, entry['version']), f'BentoPDF {BENTOPDF}')
    todo += [(path, n) for n in {**entry.get('dependencies', {}), **entry.get('optionalDependencies', {})}]
for name, entry in REPAIRED.items(): found[name, entry['version']] = 'vendor/repaired'
parts = [{'type': 'library', 'name': n, 'version': v, 'purl': f"pkg:npm/{n.replace('@', '%40', 1) if n.startswith('@') else n}@{v}", 'description': 'through ' + why} for (n, v), why in sorted(found.items())]
(ROOT / 'ci/bundled-parts.cdx.json').write_text(json.dumps({'bomFormat': 'CycloneDX', 'specVersion': '1.5', 'version': 1, 'components': parts}, indent=1) + '\n')
print(len(parts), 'parts,', len(packs), 'fetched by Folio,', len(set(server)), 'in the server functions')
