#!/usr/bin/env python3
"""List the outside software inside Folio in ci/bundled-parts.cdx.json (CycloneDX) with versions, sources, licenses and checksums, so that
known security holes in it can be looked up. The packages come from package lists, the engines from ci/engines.toml.
Run it again when a version changes. Usage: tools/bundled_parts.py [--check: only say whether the file is up to date]"""
import base64, fnmatch, hashlib, json, re, sys, tomllib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from download import download
ROOT = Path(__file__).resolve().parent.parent; BENTOPDF = re.search(r'/releases/download/v([\d.]+)/', (ROOT / 'tools/fetch_engine.py').read_text())[1]
# Only used while BentoPDF itself is being built.
BUILD_ONLY = {'@tailwindcss/vite', 'tailwindcss', 'terser', 'vite-plugin-static-copy', '@types/node-forge', '@types/papaparse',
              'archiver'}  # only imported by BentoPDF's scripts/package-dist.js, which zips a release and never runs here
# Replaced in build_pwa.py by newer versions, with everything they bring along.
REPAIRED = {path.rpartition('node_modules/')[2]: entry for path, entry in json.loads((ROOT / 'vendor/repaired/package-lock.json').read_text())['packages'].items() if path and not entry.get('dev') and not entry.get('optional')}
REPLACED = set(json.loads((ROOT / 'vendor/repaired/package.json').read_text())['dependencies']) | {'heic2any',  # vendor/heic
    'elkjs', '@mermaid-js/layout-elk'}  # left out in build_pwa.py because of its license
packs = re.findall(r"NPM \+ '((?:@[\w-]+/)?[\w.-]+)/-/[\w.-]+?-(\d[\w.]*)\.tgz'", (ROOT / 'tools/fetch_engine.py').read_text() + (ROOT / 'tools/photo_engine.py').read_text())
server = re.findall(r'npm:((?:@[\w-]+/)?[\w-]+)@([\d.]+)"', ''.join(p.read_text() for p in ROOT.glob('supabase/functions/*/index.ts')))
found = {(name, version): 'Folio' for name, version in packs + server}
lock = json.loads(download(f'https://raw.githubusercontent.com/alam00000/bentopdf/v{BENTOPDF}/package-lock.json'))['packages']
about = {(e.get('name', p.rpartition('node_modules/')[2]), e['version']): e for p, e in [*lock.items(), *REPAIRED.items()] if p and 'version' in e}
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
def npm(key):
    (name, version), why = key, found[key]; entry = about.get(key, {})
    if not entry.get('integrity') or not entry.get('license'):
        info = json.loads(download(f"https://registry.npmjs.org/{name.replace('/', '%2f')}/{version}")); entry = {'integrity': info['dist']['integrity'], 'resolved': info['dist']['tarball'], 'license': info.get('license'), **{k: v for k, v in entry.items() if v}}
    license = entry.get('license') or LICENSES.get(name, 'not stated'); kind, _, code = entry['integrity'].split()[0].partition('-')
    return {'type': 'library', 'name': name, 'version': version, 'description': 'through ' + why, 'hashes': [{'alg': kind.upper().replace('SHA', 'SHA-'), 'content': base64.b64decode(code).hex()}],
            'licenses': [{'license': {'name': license if isinstance(license, str) else license.get('type', str(license))}}], 'purl': f"pkg:npm/{name.replace('@', '%40', 1) if name.startswith('@') else name}@{version}",
            'externalReferences': [{'type': 'distribution', 'url': entry['resolved']}]}
LICENSES = {'blob': 'MIT', 'khroma': 'MIT', 'png-js': 'MIT'}  # missing in their package.json, read in the package itself
with ThreadPoolExecutor(12) as pool: parts = list(pool.map(npm, sorted(found)))
files = [line.split('  ', 1) for line in (ROOT / 'ci/engine-files.sha256').read_text().splitlines()]
engines = tomllib.loads((ROOT / 'ci/engines.toml').read_text())['part']
for e in engines:
    own = [(name, sha) for sha, name in files if any(fnmatch.fnmatchcase(name, g.replace('**', '*')) for g in e['files'])]
    part = {'type': 'library', 'name': e['name'], 'version': e['version'], 'description': '. '.join(filter(None, ('in ' + e['inside'] if 'inside' in e else '', 'version from: ' + e['known'], e.get('note'))))}
    # One file: its own checksum. Several: the checksum of the lines about them in ci/engine-files.sha256.
    part['hashes'] = [{'alg': 'SHA-256', 'content': own[0][1] if len(own) == 1 else hashlib.sha256(''.join(f'{sha}  {name}\n' for name, sha in own).encode()).hexdigest()}]
    part['licenses'] = [{'license': {'name': e['license']}}]
    if 'cpe' in e: part['cpe'] = f"cpe:2.3:a:{e['cpe']}:{e['version']}:*:*:*:*:*:*:*"
    if 'purl' in e: part['purl'] = e['purl']
    part['properties'] = [{'name': 'folio:source', 'value': e['source']}, {'name': 'folio:files', 'value': ', '.join(e['files']) + f' ({len(own)} program files)'}]
    parts.append(part)
file = ROOT / 'ci/bundled-parts.cdx.json'; text = json.dumps({'bomFormat': 'CycloneDX', 'specVersion': '1.5', 'version': 1, 'components': parts}, indent=1) + '\n'
if '--check' in sys.argv:
    if text != file.read_text(): raise SystemExit('ci/bundled-parts.cdx.json is not up to date. Run tools/bundled_parts.py.')
else: file.write_text(text)
unclear = [p['name'] for p in parts if p['version'] == 'unknown' or p['licenses'][0]['license']['name'] == 'not stated']
print(len(found), 'packages,', len(packs), 'of them fetched by Folio and', len(set(server)), 'in the server functions,', len(engines), 'engines. Version or license not known:', ', '.join(unclear) or 'none')
