#!/usr/bin/env python3
"""Starts the installed app three times, lets it try itself, and writes down what worked. Usage: apps/desktop/selftest.py PROGRAM
The second start shows whether files, the folder and the key survive a restart, the third opens a file the way the system does. Used on GitHub's machines; the results also go into the summary of the run."""
import json, os, platform, subprocess, sys, tempfile, time
from pathlib import Path

PROGRAM = Path(sys.argv[1]).resolve(); folder, good = Path(tempfile.mkdtemp(prefix='folio-self-test-')), True; chosen = folder / 'Folio'
(chosen / 'Übung').mkdir(parents=True); (chosen / 'Übung/বাংলা.txt').write_text('from the folder', encoding='utf-8'); given = folder / 'Geöffnet বাংলা.pdf'; given.write_bytes(b'%PDF-1.4\n%%EOF\n')
ENV = {**os.environ, 'FOLIO_SELF_TEST': str(folder)}

def opened():
    """As if someone had double-clicked: through what the installation told the system."""
    if sys.platform == 'darwin': return ['open', '-W', '--env', 'FOLIO_SELF_TEST=' + str(folder), '-a', str(PROGRAM.parents[2]), str(given)]
    if sys.platform == 'win32':
        import winreg
        read = lambda key, name: winreg.QueryValueEx(winreg.OpenKey(winreg.HKEY_CURRENT_USER, 'Software\\Classes\\' + key), name)[0]
        read('.pdf\\OpenWithProgids', 'Folio.Document'); read('.docx\\OpenWithProgids', 'Folio.Document'); return read('Folio.Document\\shell\\open\\command', '').replace('%1', str(given))
    return [str(PROGRAM), str(given)]

lines = [f'## {platform.system()} {platform.mac_ver()[0] or platform.version()}, {platform.machine()}', '', '| Check | Result | Seconds | Note |', '|---|---|---|---|']
for start in ('first', 'second', 'opened'):
    began = time.time()
    if start == 'second': (chosen / 'Later.txt').write_text('while Folio was closed', encoding='utf-8')
    try: code = subprocess.run(opened() if start == 'opened' else [str(PROGRAM)], env=ENV, timeout=960).returncode
    except subprocess.TimeoutExpired: code = 'did not end'
    file = folder / f'{start}.json'
    if not file.is_file(): good = False; lines.append(f'| {start} start | **failed**, ended with {code} | {time.time() - began:.0f} | |'); break
    result = json.loads(file.read_text(encoding='utf-8')); lines.append(f"| {start} start | window open after {result['started']} ms | {time.time() - began:.0f} | {result['browser']} |")
    for name, c in result['checks'].items():
        good &= c['ok']; note = str(c.get('note') or '').replace('|', '/').replace('\n', ' ')[:300]; lines.append(f"| {name} | {'passed' if c['ok'] else '**failed**'} | {c['seconds']} | {note} |")
for name, text in (('Folio/Übung/Neu.txt', 'made in Folio'), ('Folio/Folio Trash/Weg.txt', 'deleted in Folio')):
    file = folder / name; right = file.is_file() and file.read_text(encoding='utf-8') == text; good &= right; lines.append(f"| {name} on the computer | {'passed' if right else '**failed**'} | | |")
steps = folder / 'steps.txt'; lines += ['', '```', steps.read_text(encoding='utf-8').strip() if steps.is_file() else 'The page never answered.', '```', '']
text = '\n'.join(lines); sys.stdout.reconfigure(encoding='utf-8'); print(text)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out: out.write(text)
sys.exit(not good)
