#!/usr/bin/env python3
"""Builds the installer for the computer it runs on, after prepare.py. Usage: apps/desktop/build_app.py. The result is in apps/desktop/out, named and with checksums.
It signs nothing and needs no secret. The Mac also gets Folio.app packed for later updates; Windows updates with the installer itself."""
import hashlib, json, os, re, shutil, subprocess, sys, tarfile
from pathlib import Path
HERE = Path(__file__).resolve().parent; OUT = HERE / 'out'; MAC = sys.platform == 'darwin'; UNIVERSAL = 'universal-apple-darwin'

def version():
    """The website's number with three parts, as the systems want it: 1.20 becomes 1.20.0."""
    text = (HERE.parent.parent / 'web/feedback.js').read_text(encoding='utf-8'); parts = re.search(r"FOLIO_VERSION='(\d+(?:\.\d+){1,2})'", text)[1].split('.')
    return '.'.join((parts + ['0'])[:3])

if __name__ == '__main__':
    run = lambda *c: subprocess.run([shutil.which(c[0]) or c[0], *c[1:]], cwd=HERE, check=True); number = version(); config = OUT / 'version.json'
    shutil.rmtree(OUT, ignore_errors=True); OUT.mkdir(); config.write_text(json.dumps({'version': number}))
    run('npm', 'ci', '--ignore-scripts'); options = ['--target', UNIVERSAL, '--bundles', 'app,dmg'] if MAC else ['--bundles', 'nsis']
    if MAC: run('rustup', 'target', 'add', 'x86_64-apple-darwin', 'aarch64-apple-darwin')
    run('npx', '--no-install', 'tauri', 'build', '--config', str(config), *options, '--', '--locked'); config.unlink()
    made = HERE / 'target' / (UNIVERSAL if MAC else '') / 'release/bundle'
    if MAC:
        shutil.copy2(next((made / 'dmg').glob('*.dmg')), OUT / f'Folio-{number}-mac.dmg')
        with tarfile.open(OUT / f'Folio-{number}-mac-update.tar.gz', 'w:gz') as pack: pack.add(made / 'macos/Folio.app', 'Folio.app')
    else: shutil.copy2(next((made / 'nsis').glob('*.exe')), OUT / f'Folio-{number}-windows.exe')
    lines = []
    for file in sorted(OUT.iterdir()):
        with open(file, 'rb') as f: lines.append(f"{hashlib.file_digest(f, 'sha256').hexdigest()}  {file.name}")
        print(lines[-1], f'{file.stat().st_size / 1e6:.0f} MB', flush=True)
    (OUT / f"SHA256SUMS-{'mac' if MAC else 'windows'}.txt").write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out: out.write('```\n' + '\n'.join(lines) + '\n```\n')
