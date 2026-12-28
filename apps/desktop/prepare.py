#!/usr/bin/env python3
"""Turns a finished web build into the files inside the desktop app. Usage: apps/desktop/prepare.py [dist-web]
Large engine files come back in one piece, and what only a website needs is left out: service worker, downloads, server settings."""
import json, os, shutil, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; WEB = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent.parent / 'dist-web').resolve(); SITE = HERE / 'site'
OUT = {'sw.js', '_headers', '_redirects', 'manifest.webmanifest', 'folio-source.zip'}

def rules(text):
    """Cloudflare's _headers as a list, most special address first. A line "! Name" takes a header away again."""
    found, start = {}, ''
    for line in text.splitlines():
        if line and not line[0].isspace(): start = line.strip(); found[start] = {}
        elif line.strip() and not line.strip().startswith('!'): name, value = line.strip().split(':', 1); found[start][name] = value.strip()
    every = found.pop('/*'); out = [[p.removesuffix('*'), {**every, **h}] for p, h in found.items() if p.endswith('/*') and p != '/downloads/*'] + [['/', every]]
    for _, h in out:
        # The same servers as on the website. The window talks to the native part through ipc:.
        parts = [d.split() for d in h['Content-Security-Policy'].split(';') if d.strip()]
        for d in parts:
            if d[0] == 'connect-src': d += ['ipc:', 'http://ipc.localhost']
        h['Content-Security-Policy'] = '; '.join(' '.join(d) for d in parts)
    return [[p, list(h.items())] for p, h in out]

def place(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    try: os.link(source, target)
    except OSError: shutil.copy2(source, target)

catalog = json.loads((WEB / 'pwa-catalog.json').read_text())
if SITE.exists(): shutil.rmtree(SITE)
pieces = {p for c in catalog['chunks'].values() for p in c['parts']}
for f in WEB.rglob('*'):
    name = f.relative_to(WEB).as_posix()
    if f.is_file() and '/' + name not in pieces and name not in OUT and not name.startswith(('downloads/', '.well-known/')): place(f, SITE / name)
for name, c in catalog['chunks'].items():
    with (SITE / name[1:]).open('wb') as out:
        for p in c['parts']: out.write((WEB / p[1:]).read_bytes())
    if (SITE / name[1:]).stat().st_size != c['bytes']: sys.exit(f'{name} is not complete')
start = SITE / 'workspace/index.html'; html = start.read_text(); start.unlink()
if html.count('</body>') != 1: sys.exit('The start page is not as expected')
start.write_text(html.replace('</body>', '<script src="/workspace/desktop.js" defer></script><script src="/workspace/folder.js" defer></script></body>'))
for name in ('desktop.js', 'folder.js', 'returned.html', 'returned.css', 'returned.js', 'selftest.js'): shutil.copy2(HERE / name, SITE / 'workspace' / name)
shutil.copy2(HERE / 'RUST-LICENSES.txt', SITE)
(SITE / 'headers.json').write_text(json.dumps(rules((WEB / '_headers').read_text())))
files = [f for f in SITE.rglob('*') if f.is_file()]; print(len(files), 'files,', sum(f.stat().st_size for f in files) // 2**20, 'MB')
