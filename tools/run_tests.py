#!/usr/bin/env python3
"""Run Folio's tests side by side against a build in dist-web, the same way here and on GitHub.
  tools/run_tests.py critical       what must work before code leaves the private repository
  tools/run_tests.py full [2/4]     everything, or one of four equal shares
  tools/run_tests.py only scan "photo_test undo"    every test whose name contains one of these
  tools/run_tests.py list           what "full" consists of
Sections are read from the test files, so a new one is included by itself. A failed test is never repeated to make it pass.
JOBS sets how many run at once (default: one per processor core), PORT the local address (default 8790)."""
import ast, os, re, shutil, signal, socket, subprocess, sys, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; TESTS = ROOT / 'tests'; PORT = os.getenv('PORT', '8790'); JOBS = int(os.getenv('JOBS', os.cpu_count() or 2))
WRANGLER = 'wrangler@4.177.0'
HELPERS = {'world', 'installed'}  # looks like a test section but only sets the scene
OTHER = {'patient': [], 'smoke': [''], 'office_smoke': [''], 'webkit_test': [''], 'webkit_sealed_test': [''], 'webkit_back_test': [''], 'webkit_storage_test': [''], 'webkit_office_test': ['docx', 'xlsx', 'pptx'], 'office_guard_test': ['convert', 'init', 'page', 'always', 'crash', 'start', 'slowstart', 'unknown', 'unreadable', 'trial', 'thread'],
         'security_test': ['folio', 'headers', *(f'pages {n}/4' for n in range(1, 5))]}
CRITICAL = ['smoke', 'launch_test sync', 'launch_test damaged', 'launch_test cloud', 'launch_test sealed', 'launch_test unfinished', 'launch_test everyday', 'launch_test pages', 'security_test headers', 'office_editor_test offline']
SECONDS = {'office_guard_test': 75, 'office_smoke': 60, 'webkit_test': 40, 'webkit_office_test': 30, 'launch_test': 25, 'photo_test': 20, 'office_editor_test export': 60, 'office_editor_test keyboard': 60, 'office_editor_test turn': 60, 'office_editor_test': 30, 'security_test pages': 90}  # rough, only to share the work evenly

def everything():
    found = []
    for file in sorted(TESTS.glob('*.py')):
        if file.stem in OTHER: found += [f'{file.stem} {part}'.strip() for part in OTHER[file.stem]]; continue
        sections = [n.name for n in ast.parse(file.read_text()).body if isinstance(n, ast.FunctionDef) and len(n.args.args) == 1 and n.args.args[0].arg in ('browser', 'pw')]
        listed = re.search(r"sys\.argv\[1:\] or (\[[^\]]*\])", file.read_text())
        if not sections or not listed: sys.exit(f'tests/{file.name}: no sections found. Add it to OTHER in tools/run_tests.py.')
        found += [f'{file.stem} {name}' for name in sorted({*sections, *ast.literal_eval(listed[1])} - HELPERS)]
    return found
def weight(test): return next((s for name, s in SECONDS.items() if test.startswith(name)), 20)
def share(tests, part, parts):
    piles = [[] for _ in range(parts)]
    for test in sorted(tests, key=lambda t: (-weight(t), t)): min(piles, key=lambda p: sum(map(weight, p))).append(test)
    return piles[part - 1]

def run(test):
    name, *args = test.split(); start = time.time(); command = [sys.executable, str(TESTS / 'patient.py'), str(TESTS / f'{name}.py'), *args]
    if name.startswith('webkit'): command = ['xvfb-run', '-a', *command]
    env = {**os.environ, 'FOLIO_URL': f'http://127.0.0.1:{PORT}', 'PYTHONUNBUFFERED': '1', 'no_proxy': '127.0.0.1', 'NO_PROXY': '127.0.0.1'}
    shots = ROOT / 'test-results' / re.sub(r'\W+', '-', test); shots.mkdir(parents=True, exist_ok=True); env['FOLIO_SHOTS'] = str(shots)
    try: r = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=900); output, good = r.stdout.decode(errors='replace'), r.returncode == 0
    except subprocess.TimeoutExpired as e: output, good = (e.stdout or b'').decode(errors='replace') + '\nStopped after 15 minutes', False
    (shots / 'output.txt').write_text(output); seconds = time.time() - start
    with printing: print(f"{'passed' if good else 'FAILED'}  {test}  {seconds:.0f} s", flush=True); good or print('    ' + '\n    '.join(output.splitlines()[-40:]), flush=True)
    return test, good, seconds
printing = threading.Lock()

def main():
    kind, part = sys.argv[1] if len(sys.argv) > 1 else '', sys.argv[2] if len(sys.argv) > 2 else '1/1'; every = everything()
    if kind == 'list': print('\n'.join(every)); return
    if kind == 'only': tests = [t for t in every if any(w in t for w in sys.argv[2:])]; part = '1/1'; tests or sys.exit('No test has such a name')
    elif kind not in ('critical', 'full') or not re.fullmatch(r'[1-9]/[1-9]', part): sys.exit(__doc__)
    if missing := [t for t in CRITICAL if t not in every]: sys.exit('These critical tests no longer exist: ' + ', '.join(missing))
    if kind != 'only': tests = CRITICAL if kind == 'critical' else share(every, *map(int, part.split('/')))
    if not (ROOT / 'dist-web/pwa-catalog.json').is_file(): sys.exit('Build first: tools/dev.sh build')
    with socket.socket() as line:  # a forgotten server there would be tested instead of this build
        if line.connect_ex(('127.0.0.1', int(PORT))) == 0: sys.exit(f'Something already answers on port {PORT}. Stop it, or set PORT to another one.')
    shutil.rmtree(ROOT / 'test-results', ignore_errors=True); (ROOT / 'test-results').mkdir()
    server = subprocess.Popen(['npx', '--yes', WRANGLER, 'pages', 'dev', 'dist-web', '--port', PORT, '--ip', '127.0.0.1'], cwd=ROOT, stdin=subprocess.DEVNULL, start_new_session=True,
                              env={**os.environ, 'CI': '1', 'WRANGLER_SEND_METRICS': 'false'}, stdout=(ROOT / 'test-results/server.txt').open('w'), stderr=subprocess.STDOUT)
    try:
        for _ in range(120):
            try:
                if 'require-corp' == urllib.request.urlopen(f'http://127.0.0.1:{PORT}/workspace/', timeout=5).headers.get('Cross-Origin-Embedder-Policy'): break
            except OSError: pass
            if server.poll() is not None: sys.exit('The local server did not start:\n' + (ROOT / 'test-results/server.txt').read_text())
            time.sleep(1)
        else: sys.exit('The local server did not answer in time')
        with ThreadPoolExecutor(JOBS) as pool: results = list(pool.map(run, sorted(tests, key=lambda t: -weight(t))))
    finally: os.killpg(server.pid, signal.SIGTERM)
    failed = [t for t, good, _ in results if not good]; title = f'{len(results) - len(failed)} of {len(results)} tests passed ({kind}{"" if part == "1/1" else " " + part})'
    if os.getenv('GITHUB_STEP_SUMMARY'):
        Path(os.environ['GITHUB_STEP_SUMMARY']).open('a').write(f'### {title}\n\n| Test | Result | Seconds |\n|---|---|---|\n' + ''.join(f"| {t} | {'passed' if g else '**failed**'} | {s:.0f} |\n" for t, g, s in sorted(results, key=lambda r: r[1])))
    commit = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True).stdout.strip(); (ROOT / 'test-results/result.txt').write_text(f'{title}\n{commit}\n')
    print(title); sys.exit(bool(failed))
if __name__ == '__main__': main()
