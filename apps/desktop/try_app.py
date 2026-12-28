#!/usr/bin/env python3
"""Installs what build_app.py made, as a person would, and lets the installed app try itself (selftest.py). Usage: apps/desktop/try_app.py FOLDER
For GitHub's machines: it replaces an installed Folio. One second try, because the converter sometimes stalls on a busy machine; the first result stays in the report."""
import hashlib, os, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent; FOLDER = Path(sys.argv[1]).resolve(); MAC = sys.platform == 'darwin'

def checked(ending):
    """The file must be the one whose checksum was written down when it was built."""
    file = next(FOLDER.glob('*' + ending)); sums = dict(reversed(line.split('  ')) for f in FOLDER.glob('SHA256SUMS-*.txt') for line in f.read_text(encoding='utf-8').splitlines())
    with open(file, 'rb') as f: assert hashlib.file_digest(f, 'sha256').hexdigest() == sums[file.name], file.name + ' was changed after it was built'
    return file

if __name__ == '__main__':
    run = lambda *c: subprocess.run([str(x) for x in c], check=True)
    if MAC:
        run('hdiutil', 'attach', '-nobrowse', '-readonly', '-mountpoint', '/tmp/folio', checked('.dmg')); run('rm', '-rf', '/Applications/Folio.app'); run('cp', '-R', '/tmp/folio/Folio.app', '/Applications/'); run('hdiutil', 'detach', '/tmp/folio')
        run('codesign', '--verify', '--deep', '--strict', '/Applications/Folio.app'); run('lipo', '-info', *Path('/Applications/Folio.app/Contents/MacOS').iterdir())
        if subprocess.run(['spctl', '-a', '-vv', '/Applications/Folio.app']).returncode: print('As expected: Apple has not checked this app, so macOS warns people who download it.')
        program = next(Path('/Applications/Folio.app/Contents/MacOS').iterdir())
    else:
        run(checked('.exe'), '/S'); program = next(p for p in (Path(os.environ['LOCALAPPDATA']) / 'Folio').glob('*.exe') if not p.name.startswith('unins'))
    for turn in (1, 2):
        print(f'Try {turn}', flush=True); code = subprocess.run([sys.executable, HERE / 'selftest.py', program]).returncode
        if not code: break
    sys.exit(code)
