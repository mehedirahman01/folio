#!/usr/bin/env python3
"""Quick checks for every push, about a minute. Runs on Linux. The browser tests are in run_tests.py.
  tools/check.py                 all of them side by side
  tools/check.py secrets code    only these
  tools/check.py --accept-types  remember the present remarks of the type check as known
Needs: the packages in requirements-dev.txt, `npm ci --prefix ci`, Node.js 22 or newer, and PostgreSQL for "database"."""
import ast, collections, fnmatch, hashlib, io, json, os, re, subprocess, sys, tarfile, tempfile, time, tomllib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from desktop_parts import CONTROL, outdated
from download import download
import licenses, sources
ROOT = Path(__file__).resolve().parent.parent; CI = ROOT / 'ci'; KNOWN = CI / 'known-type-remarks.txt'
TOOLS = Path(os.getenv('FOLIO_TOOLS', Path.home() / '.cache/folio-tools'))
RELEASES = 'https://github.com/'
PROGRAMS = {
    'gitleaks': (RELEASES + 'gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz', '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'),
    'osv-scanner': (RELEASES + 'google/osv-scanner/releases/download/v2.8.1/osv-scanner_linux_amd64', '57f5f728d1d2e5fe74c38e9e900d3ce707316b206360cfc3a798eb997d183b1f')}
# The same rules as in folio-publish, so a forbidden file is found on the first push and not on the day of a release.
FORBIDDEN = ['.env', '.env.*', 'cloud-config.json', '*.keystore', '*.jks', '*.p12', '*.pfx', '*.pem', 'password.txt', 'client_secret*.json', 'id_rsa*', 'id_ed25519*', '.netrc', '.npmrc', 'service-account*.json']
# What the type check says about ordinary JavaScript objects, which grow new properties all the time.
GUESSES = {'TS2322', 'TS2339', 'TS2353', 'TS2739', 'TS2741'}
PACKAGES = {'PIL': 'pillow', 'docx': 'python-docx', 'pptx': 'python-pptx'}  # where the package has another name than its import
SERIOUS = 7.0  # CVSS: 7 and more is high or critical

class Failed(Exception): pass
def program(name):
    address, sha = PROGRAMS[name]; target = TOOLS / f'{name}-{sha[:12]}'
    if not target.is_file():
        data = download(address)
        if hashlib.sha256(data).hexdigest() != sha: raise Failed(f'{address} has changed: the checksum is wrong')
        if address.endswith('.tar.gz'): data = tarfile.open(fileobj=io.BytesIO(data)).extractfile(name).read()
        TOOLS.mkdir(parents=True, exist_ok=True); unfinished = target.with_suffix('.part'); unfinished.write_bytes(data); unfinished.chmod(0o755); unfinished.rename(target)
    return str(target)
def call(*command, fine=(0,)):
    r = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT); text = r.stdout.decode(errors='replace').strip()
    if r.returncode not in fine: raise Failed(text or f'{command[0]} ended with {r.returncode}')
    return text

def files():
    listed = [e.split('\t', 1) for e in call('git', 'ls-files', '-s', '-z').split('\0') if e]
    bad = [f'{name}: this kind of file must not be in the repository' for _, name in listed if any(fnmatch.fnmatch(name.rsplit('/', 1)[-1].lower(), p) for p in FORBIDDEN)]
    bad += [f'{name}: only ordinary files can be published, not links' for head, name in listed if head[:6] not in ('100644', '100755')]
    config = json.loads((ROOT / 'cloud-config.production.json').read_text()) if (ROOT / 'cloud-config.production.json').is_file() else {}
    bad += [f'cloud-config.production.json: "{k}" looks like a secret' for k, v in config.items() if re.search('secret|service|private', k, re.I) or re.search(r'sb_secret_|GOCSPX-|service_role', str(v))]
    if outdated(): bad.append('ci/desktop-parts.cdx.json does not fit apps/desktop/Cargo.lock. Run tools/desktop_parts.py.')
    bad += [f'{n}: nobody has looked at this license. Jim decides whether it may go into Folio, see ci/licenses.toml' for n in licenses.unknown()] + [f'{n}: not in OPEN-SOURCE-LICENSES.txt. Run tools/licenses.py.' for n in licenses.lost()] + sources.missing()
    if bad: raise Failed('\n'.join(bad))
    return f'{len(listed)} files'
def secrets():
    if call('git', 'rev-parse', '--is-shallow-repository') == 'true': raise Failed('The history is not complete here, so it cannot be searched')
    # The report never shows a found secret, only where it is.
    options = ('--config', str(CI / 'gitleaks.toml'), '--gitleaks-ignore-path', str(CI / 'gitleaks-harmless.txt'), '--redact', '--no-banner', '--verbose', '--no-color')
    call(program('gitleaks'), 'git', *options, '.'); return f"{call('git', 'rev-list', '--count', 'HEAD')} commits searched"
def code():
    call('ci/node_modules/.bin/eslint', '--config', 'ci/eslint.config.mjs', 'web/*.js', 'pwa/*.js', 'web/photo/*.js')
    call(sys.executable, '-m', 'ruff', 'check', '--config', 'ci/ruff.toml', '--no-cache', '--output-format', 'concise', '.')
    # A test that needs an unlisted package passes on a computer that happens to have it and fails in the public repository.
    listed = {re.split('[=<>~ ]', l)[0].lower() for l in (ROOT / 'requirements-dev.txt').read_text().splitlines() if l and l[0] != '#'}; bad = set()
    for file in (ROOT / 'tests').glob('*.py'):
        for n in ast.walk(ast.parse(file.read_text())):
            for name in [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module] if isinstance(n, ast.ImportFrom) and not n.level else []:
                top = name.split('.')[0]
                if top not in sys.stdlib_module_names and not (ROOT / 'tests' / f'{top}.py').is_file() and PACKAGES.get(top, top) not in listed: bad.add(f'tests/{file.name}: {top} is not in requirements-dev.txt')
    if bad: raise Failed('\n'.join(sorted(bad)))
    return 'no mistakes'
def types(accept=False):
    text = call('ci/node_modules/.bin/tsc', '-p', 'ci/tsconfig.json', '--pretty', 'false', fine=(0, 1, 2)); found = collections.Counter(); where = {}
    for file, line, kind, says in re.findall(r'^((?:web|pwa)/[^(\n]+)\((\d+),\d+\): error (TS\d+): (.*)$', text, re.M):
        if kind not in GUESSES: found[f'{file} {kind} {says}'] += 1; where[f'{file} {kind} {says}'] = line
    if 'error TS' in text and not re.search(r'^(web|pwa)/', text, re.M): raise Failed(text)
    if accept: KNOWN.write_text(''.join(f'{r}\n' for r in sorted(found.elements()))); return f'{found.total()} remarks remembered'
    new = found - collections.Counter(KNOWN.read_text().splitlines())
    if new: raise Failed('New remarks. If they are wrong, run tools/check.py --accept-types and say why in the commit.\n' + '\n'.join(f'line {where[r]}: {r}' for r in new))
    return f'{found.total()} known remarks, nothing new'
def docs():
    # The notes and their check stay in the private repository.
    return call(sys.executable, 'docs/internal/tools/status.py', 'check') if (ROOT / 'docs/internal/tools/status.py').is_file() else 'no notes here'
def drive(): call('node', 'tests/drive_test.mjs'); call('node', 'tests/link_test.mjs'); return 'passed'
def database(): call('bash', 'tests/db/run.sh'); return 'passed'
def holes():
    """Known security holes in the software Folio is made of and tested with."""
    file = ROOT / 'docs/internal/accepted-holes.toml'; exceptions = {e['id']: e for e in tomllib.loads(file.read_text() if file.is_file() else '').get('accepted', [])}; today = time.strftime('%Y-%m-%d')
    with tempfile.TemporaryDirectory() as folder:
        report = Path(folder) / 'report.json'; control = Path(folder) / 'control.cdx.json'; control.write_text(json.dumps({'bomFormat': 'CycloneDX', 'specVersion': '1.5', 'version': 1, 'components': [CONTROL]}))
        said = call(program('osv-scanner'), 'scan', 'source', '--format', 'json', '--output-file', str(report), '-L', 'ci/bundled-parts.cdx.json', '-L', 'ci/desktop-parts.cdx.json', '-L', str(control), '-L', 'ci/package-lock.json', '-L', 'requirements-dev.txt', '-L', 'apps/desktop/package-lock.json', fine=(0, 1))
        if not report.is_file(): raise Failed(said)
        results = json.loads(report.read_text() or '{}').get('results') or []
    serious, small, accepted = [], [], []; packages = [p for r in results for p in r['packages']]; is_control = lambda p: (p['package']['name'], p['package']['version']) == (CONTROL['name'], CONTROL['version'])
    if not any(is_control(p) and p.get('vulnerabilities') for p in packages): raise Failed('The known hole in the control part was not found, so this check says nothing about the Rust parts')
    for package in (p for p in packages if not is_control(p)):
        about = {v['id']: v for v in package.get('vulnerabilities', [])}
        for group in package.get('groups', []):
            ids = {*group['ids'], *group.get('aliases', [])}; score = group.get('max_severity') or ''
            text = f"{package['package']['name']} {package['package']['version']}: {', '.join(sorted(ids))}, weight {score or 'unknown'}"
            first = next((about[i] for i in group['ids'] if i in about), {})
            fixed = sorted({e['fixed'] for hit in first.get('affected', []) if hit['package']['name'] == package['package']['name'] for r in hit.get('ranges', []) for e in r['events'] if 'fixed' in e})
            text += f", {first.get('summary', 'no summary')} ({'fixed in ' + ', '.join(fixed) if fixed else 'no fixed version'})"
            part = f"{package['package']['name']}@{package['package']['version']}"; allowed = next((exceptions[i] for i in ids if i in exceptions and exceptions[i]['part'] == part), None)  # another version has to be looked at again
            if allowed and allowed['until'] >= today: accepted.append(f"{text}, accepted until {allowed['until']}: {allowed['reason']}")
            elif score and float(score) < SERIOUS: small.append(text)
            else: serious.append(text + (', the exception has run out' if allowed else ''))
    lists = ''.join(f'\n{title}:\n  ' + '\n  '.join(sorted(l)) for title, l in (('Accepted', accepted), ('Smaller', small)) if l)
    if serious: raise Failed('Serious:\n  ' + '\n  '.join(sorted(serious)) + lists)
    return f'no open serious hole, {len(small)} smaller, {len(accepted)} accepted' + lists

CHECKS = {'files': files, 'docs': docs, 'secrets': secrets, 'code': code, 'types': types, 'drive': drive, 'database': database, 'holes': holes}
def run(name):
    start = time.time()
    try: good, text = True, CHECKS[name]()
    except Failed as e: good, text = False, str(e)
    except Exception as e: good, text = False, f'{type(e).__name__}: {e}'
    except SystemExit as e: good, text = False, str(e)
    return name, good, text, time.time() - start
if __name__ == '__main__':
    if sys.argv[1:] == ['--accept-types']: print(types(accept=True)); sys.exit()
    chosen = sys.argv[1:] or list(CHECKS)
    if unknown := [c for c in chosen if c not in CHECKS]: sys.exit(f'Unknown: {", ".join(unknown)}\n{__doc__}')
    with ThreadPoolExecutor(4) as pool: results = list(pool.map(run, chosen))
    for name, good, text, seconds in results: print(f"{'passed' if good else 'FAILED'}  {name}  {seconds:.0f} s  {text}\n")
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as f:
            for name, good, text, _ in results: head, _, rest = text.partition('\n'); f.write(f"**{name}: {'passed' if good else 'FAILED'}** {head[:300]}\n\n" + (f'```\n{rest[:20000]}\n```\n\n' if rest else ''))
    sys.exit(not all(r[1] for r in results))
