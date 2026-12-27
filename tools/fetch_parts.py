#!/usr/bin/env python3
"""Collect every large part of Folio that is not in the repository. Run it again at any time: finished parts are kept.
Usage: tools/fetch_parts.py [PARTS]   (default: parts/)
  engine         public downloads, see fetch_engine.py
  photo-engine   public downloads, see photo_engine.py
  office-editor  the finished build, from the published site (building it takes long, see docs/BUILD.md)
  apps           Folio.exe and the signed Folio.apk, from the published site
Files from the site are checked against tools/parts.sha256. A file listed twice may be either: as it was, and as a repair in
build_pwa.py leaves it. So this works before and after the repair is published. FOLIO_PARTS_SITE names another site that has them."""
import hashlib, os, shutil, subprocess, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from download import download
TOOLS = Path(__file__).resolve().parent
SITE = os.getenv('FOLIO_PARTS_SITE', 'https://foliospace.pages.dev').rstrip('/')
CHUNK, WHOLE = 8 * 1024 * 1024, 20 * 1024 * 1024  # build_pwa.py publishes larger files in pieces of 8 MiB
WHERE = {'office-editor': 'office-editor', 'apps': 'downloads'}

def get(path): return download(SITE + '/' + urllib.parse.quote(path))

def from_site(part, out):
    """All or nothing: the folder gets its name only when every file is there and right."""
    listed = [line.split('  ', 2) for line in (TOOLS / 'parts.sha256').read_text().splitlines() if line]
    wanted = {}
    for sha, size, name in listed:
        if name.startswith(part + '/'): wanted.setdefault(name.split('/', 1)[1], {})[sha] = int(size)
    unfinished = out.with_name(out.name + '.part')
    def one(entry):
        name, right = entry; size = max(right.values()); target = unfinished / name
        if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() in right: return
        address = WHERE[part] + '/' + name
        data = get(address) if size <= WHOLE else b''.join(get(f'{address}.part{i:03d}') for i in range(-(-size // CHUNK)))
        found = hashlib.sha256(data).hexdigest()
        if found not in right: raise SystemExit(f'{address}: checksum {found} is not the expected one')
        target.parent.mkdir(parents=True, exist_ok=True); target.write_bytes(data)
    with ThreadPoolExecutor(16) as pool: list(pool.map(one, wanted.items()))
    unfinished.rename(out)

def recipe(script): return hashlib.sha256((TOOLS / script).read_bytes()).hexdigest()
def from_script(script, out):
    unfinished = out.with_name(out.name + '.part'); shutil.rmtree(unfinished, ignore_errors=True)
    subprocess.run([sys.executable, TOOLS / script, unfinished], check=True); shutil.rmtree(out, ignore_errors=True); unfinished.rename(out)
    out.with_name(out.name + '.recipe').write_text(recipe(script))
def ready(out, script=None):
    """An engine folder counts only if the present script made it, so a repaired engine reaches every computer."""
    made = out.with_name(out.name + '.recipe'); return out.is_dir() and (not script or made.is_file() and made.read_text() == recipe(script))

if __name__ == '__main__':
    parts = Path(sys.argv[1] if len(sys.argv) > 1 else 'parts'); parts.mkdir(parents=True, exist_ok=True)
    jobs = {'engine': lambda o: from_script('fetch_engine.py', o), 'photo-engine': lambda o: from_script('photo_engine.py', o),
            'office-editor': lambda o: from_site('office-editor', o), 'apps': lambda o: from_site('apps', o)}
    missing = {name: job for name, job in jobs.items() if not ready(parts / name, {'engine': 'fetch_engine.py', 'photo-engine': 'photo_engine.py'}.get(name))}
    with ThreadPoolExecutor(4) as pool:
        for done in [pool.submit(job, parts / name) for name, job in missing.items()]: done.result()
    print('Parts ready in', parts, '- downloaded:', ', '.join(missing) or 'nothing')
