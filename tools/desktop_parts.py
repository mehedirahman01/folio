#!/usr/bin/env python3
"""List the Rust parts inside the desktop apps for Windows and Mac in ci/desktop-parts.cdx.json (CycloneDX) with checksums and licenses, so that
known security holes in them can be looked up, and collect their license texts in apps/desktop/RUST-LICENSES.txt, which goes into the apps. Cargo.lock also names parts for Linux and phones, which are in no app of Folio.
Run it again when apps/desktop/Cargo.toml or Cargo.lock changes. Needs Rust. Usage: tools/desktop_parts.py [--check: only say whether the file is up to date]"""
import hashlib, json, os, re, subprocess, sys, tomllib
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; APP = ROOT / 'apps/desktop'; LIST = ROOT / 'ci/desktop-parts.cdx.json'; TEXTS = APP / 'RUST-LICENSES.txt'
# An old part with a known hole, in no app of Folio. If a check doesn't find it, it can't read Rust parts, and "nothing found" would mean nothing.
CONTROL = {'type': 'library', 'name': 'time', 'version': '0.1.42', 'purl': 'pkg:cargo/time@0.1.42'}
SYSTEMS = {'x86_64-pc-windows-msvc': 'Windows', 'aarch64-apple-darwin': 'Mac', 'x86_64-apple-darwin': 'Mac'}

def state(): return {f'folio:{n}': hashlib.sha256((APP / n).read_bytes()).hexdigest() for n in ('Cargo.toml', 'Cargo.lock')}
def outdated():
    """Works without Rust: whether the list was made from exactly the present files."""
    return {p['name']: p['value'] for p in json.loads(LIST.read_text())['metadata']['properties']} != state() if LIST.is_file() else True

def parts():
    sums = {(p['name'], p['version']): p['checksum'] for p in tomllib.loads((APP / 'Cargo.lock').read_text())['package'] if 'checksum' in p}; found = {}
    for target, system in SYSTEMS.items():
        # Parts that only help to build count too: they run on the computer that makes the installers.
        lines = subprocess.run(['cargo', 'tree', '--locked', '--target', target, '--edges', 'normal,build', '--prefix', 'none', '--no-dedupe', '--format', '{p}\t{l}'], cwd=APP, check=True, stdout=subprocess.PIPE, text=True).stdout.splitlines()
        for part, license in (l.split('\t') for l in lines if l):
            name, version = part.split()[:2]
            if name != 'folio-desktop': found.setdefault((name, version[1:]), (license, set()))[1].add(system)
    return [{'type': 'library', 'name': name, 'version': version, 'description': 'desktop app for ' + ' and '.join(sorted(systems)), 'hashes': [{'alg': 'SHA-256', 'content': sums[name, version]}],
             'licenses': [{'license': {'name': license or 'not stated'}}], 'purl': f'pkg:cargo/{name}@{version}'} for (name, version), (license, systems) in sorted(found.items())]

# These packages forgot to include the text; it is in a package of the same project or has the same license without an own name in it.
SAME = {'alloc-stdlib': 'alloc-no-stdlib', 'selectors': 'cssparser', 'tauri-plugin': 'tauri'}
MIT = """MIT License

Copyright (c) {}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
"""
def licenses(listed):
    store = Path(os.getenv('CARGO_HOME', Path.home() / '.cargo')) / 'registry/src'; folder = lambda p: next(store.glob(f"*/{p['name']}-{p['version']}")); by_name = {p['name']: p for p in listed}; texts = {}
    own = lambda p: sorted(f for f in folder(p).iterdir() if f.is_file() and re.match('licen[sc]e|copying|copyright|notice|unlicense', f.name, re.I))
    for p in listed:
        found = [f.read_text(errors='replace') for f in own(p) or own(by_name[SAME.get(p['name'], p['name'])])]
        if not found:
            if 'MIT' not in p['licenses'][0]['license']['name']: raise SystemExit(f"{p['name']}: no license text found")
            about = tomllib.loads((folder(p) / 'Cargo.toml').read_text())['package']; found = [MIT.format(', '.join(about.get('authors') or [f"the authors of {p['name']}"]))]
        for t in found: texts.setdefault(' '.join(t.split()), (t.replace('\r\n', '\n').strip(), []))[1].append(f"{p['name']} {p['version']}")
    head = 'The desktop apps of Folio contain these parts written in Rust, or were built with them. Source of each: https://crates.io/crates/NAME/VERSION\n\n' + ''.join(f"{p['name']} {p['version']}: {p['licenses'][0]['license']['name']}\n" for p in listed)
    return head + ''.join(f"\n{'=' * 80}\nFor: {', '.join(sorted(set(who)))}\n\n{t}\n" for t, who in texts.values())

if __name__ == '__main__':
    listed = parts(); words = licenses(listed); text = json.dumps({'bomFormat': 'CycloneDX', 'specVersion': '1.5', 'version': 1, 'metadata': {'properties': [{'name': n, 'value': v} for n, v in state().items()]}, 'components': listed}, indent=1) + '\n'
    if '--check' in sys.argv:
        if not LIST.is_file() or text != LIST.read_text() or not TEXTS.is_file() or words != TEXTS.read_text(): raise SystemExit('ci/desktop-parts.cdx.json or RUST-LICENSES.txt is not up to date. Run tools/desktop_parts.py.')
    else: LIST.write_text(text); TEXTS.write_text(words)
    print(len(listed), 'parts. License not stated:', ', '.join(p['name'] for p in listed if p['licenses'][0]['license']['name'] == 'not stated') or 'none')
