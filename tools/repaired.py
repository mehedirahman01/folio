#!/usr/bin/env python3
"""The libraries that replace older ones inside BentoPDF: vendor/repaired holds the finished files, its package-lock.json their versions and checksums.
Usage: tools/repaired.py          build them again from npm and compare, so nobody has to trust the files in the repository
       tools/repaired.py --write  after changing a version in vendor/repaired/package.json (then: npm install --package-lock-only there)"""
import filecmp, json, shutil, subprocess, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent.parent / 'vendor/repaired'
READY = {'dompurify': 'dist/purify.es.mjs', 'papaparse': 'papaparse.min.js', 'node-forge': 'dist/forge.min.js', 'requirejs': 'require.js', 'underscore': 'underscore-umd-min.js'}  # used as they come
MADE = {  # only what BentoPDF calls, in one file
    'es-toolkit': 'export { clone, isEmpty, memoize, merge } from "es-toolkit/compat";',
    'fast-xml-parser': 'export { XMLParser } from "fast-xml-parser";',
    'i18next': 'export { default } from "i18next";'}
def make(out):
    with tempfile.TemporaryDirectory() as t:
        t = Path(t); [shutil.copy2(HERE / f, t / f) for f in ('package.json', 'package-lock.json')]
        subprocess.run(['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--silent'], cwd=t, check=True); modules = t / 'node_modules'
        for name, version in json.loads((t / 'package.json').read_text())['dependencies'].items():
            folder = out / f'{name}-{version}'; folder.mkdir(parents=True); own = modules / name / 'LICENSE'
            if own.is_file(): shutil.copy2(own, folder / 'LICENSE')  # RequireJS states its MIT license in the file itself
            if name in READY: shutil.copy2(modules / name / READY[name], folder); continue
            (t / 'entry.mjs').write_text(MADE[name])
            subprocess.run(['node', 'node_modules/esbuild/bin/esbuild', 'entry.mjs', '--bundle', '--format=esm', '--target=es2022', '--log-level=warning', f'--outfile={folder.resolve()}/{name}.mjs'], cwd=t, check=True)
            others = sorted(p for p in modules.glob('**/LICENSE*') if name == 'fast-xml-parser' and p.relative_to(modules).parts[0] not in ('esbuild', '@esbuild', *READY, *MADE))
            if others: (folder / 'LICENSE').write_text((folder / 'LICENSE').read_text() + ''.join(f'\n\n---- {p.parent.name} ----\n\n{p.read_text()}' for p in others))
def files(root): return {f.relative_to(root) for f in root.glob('*/*')}
if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as t:
        new = Path(t) / 'new'; new.mkdir(); make(new)
        if sys.argv[1:] == ['--write']:
            for folder in HERE.iterdir():
                if folder.is_dir(): shutil.rmtree(folder)
            shutil.copytree(new, HERE, dirs_exist_ok=True); print('Written:', ', '.join(sorted(p.name for p in new.iterdir()))); sys.exit()
        differ = sorted(map(str, files(new) ^ files(HERE))) + [str(f) for f in sorted(files(new) & files(HERE)) if not filecmp.cmp(new / f, HERE / f, shallow=False)]
        if differ: sys.exit('Not what npm and the build give: ' + ', '.join(differ))
        print('All', len(files(new)), 'files in vendor/repaired are what npm and the build give')
