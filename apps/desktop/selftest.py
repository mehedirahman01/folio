#!/usr/bin/env python3
"""Starts the installed app twice, lets it try itself, and writes down what worked. Usage: apps/desktop/selftest.py PROGRAM
The second start shows whether files and the key survive a restart. Used on GitHub's machines; the results also go into the summary of the run."""
import json, os, platform, subprocess, sys, tempfile, time
from pathlib import Path

folder, good = Path(tempfile.mkdtemp(prefix='folio-trial-')), True
lines = [f'## {platform.system()} {platform.mac_ver()[0] or platform.version()}, {platform.machine()}', '', '| Check | Result | Seconds | Note |', '|---|---|---|---|']
for start in ('first', 'second'):
    began = time.time()
    try: code = subprocess.run([sys.argv[1]], env={**os.environ, 'FOLIO_TRIAL_TEST': str(folder)}, timeout=660).returncode
    except subprocess.TimeoutExpired: code = 'did not end'
    file = folder / f'{start}.json'
    if not file.is_file(): good = False; lines.append(f'| {start} start | **failed**, ended with {code} | {time.time() - began:.0f} | |'); break
    result = json.loads(file.read_text(encoding='utf-8')); lines.append(f"| {start} start | window open after {result['started']} ms | {time.time() - began:.0f} | {result['browser']} |")
    for name, c in result['checks'].items():
        good &= c['ok']; note = str(c.get('note') or '').replace('|', '/').replace('\n', ' ')[:300]; lines.append(f"| {name} | {'passed' if c['ok'] else '**failed**'} | {c['seconds']} | {note} |")
steps = folder / 'steps.txt'; lines += ['', '```', steps.read_text(encoding='utf-8').strip() if steps.is_file() else 'The page never answered.', '```', '']
text = '\n'.join(lines); sys.stdout.reconfigure(encoding='utf-8'); print(text)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out: out.write(text)
sys.exit(not good)
