#!/usr/bin/env python3
"""The real program in a real window on Linux: opening a file, a second start, and signing in through another browser. Google and the account server are stand-ins.
It shares Safari's engine, but is no substitute for a Mac or Windows. Usage, after prepare.py and "cargo build": xvfb-run -a apps/desktop/window_test.py
Needs what tests/webkit_test.py needs. CHROMIUM_PATH plays the person's own browser."""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse
from playwright.sync_api import sync_playwright
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent.parent / 'tests'))
from desktop_test import pdf
PROGRAM = HERE / 'target/debug/folio-desktop'; T = Path(tempfile.mkdtemp(prefix='folio-window-')); HOME = 'http://127.0.0.1:47815/workspace/'
config = PROGRAM.parent / 'site/cloud-config.json'; before = config.read_bytes(); given = json.loads(before)
opener = T / 'xdg-open'; opener.write_text(f'#!/bin/sh\necho "$1" >> {T}/opened.txt\n'); opener.chmod(0o755)
ROOT = T / 'Folio'; own = T / 'data' / json.loads((HERE / 'tauri.conf.json').read_text())['identifier']; (ROOT / 'Übung').mkdir(parents=True); own.mkdir(parents=True)
(ROOT / 'Übung/বাংলা.txt').write_text('from the folder'); (own / 'folder.json').write_text(json.dumps(str(ROOT)))  # the system's window for choosing can't be pressed here
for name in ('Bill', 'Next'): (T / f'{name}.pdf').write_bytes(bytes(pdf()))
os.environ.update(HOME=str(T), XDG_DATA_HOME=str(T / 'data'), PATH=f"{T}:{os.environ['PATH']}", TAURI_WEBVIEW_AUTOMATION='true', LIBGL_ALWAYS_SOFTWARE='1', no_proxy='127.0.0.1', NO_PROXY='127.0.0.1')
def until(what, test, seconds=30):
    end = time.time() + seconds
    while time.time() < end:
        try:
            if value := test(): return value
        except Exception as e: last = e
        time.sleep(.2)
    raise AssertionError(what + ' ' + str(locals().get('last', '')))
def ok(text): print('ok  ' + text, flush=True)
def opened(): f = T / 'opened.txt'; return f.read_text().split() if f.is_file() else []

config.unlink(); config.write_text(json.dumps({**given, 'google_client_id': 'test.apps'}))  # a new file: the old one may share its place on the disk with the build
o = Options(); o.set_capability('browserName', 'wry'); o.binary_location = str(PROGRAM); o.add_argument(str(T / 'Bill.pdf')); d = None
try:
    d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); d.set_script_timeout(30); js = d.execute_script
    until('the file is not shown', lambda: 'Bill.pdf' in js("return document.querySelector('#document-preview[open]')?.textContent||''")); assert js('return location.pathname') == '/workspace/' and 'folio-window' not in js('return document.cookie'); ok('the program opens the file it was started with, and its key is hidden from the page')
    assert subprocess.run([PROGRAM, 'Next.pdf'], cwd=T, timeout=20).returncode == 0; until('the second file did not arrive', lambda: 'Next.pdf' in js("return document.querySelector('#document-preview[open]')?.textContent||''")); ok('a second start hands its file over and ends')
    js("location.reload()"); until('Folio is gone after a reload', lambda: js("return typeof desktopMenu==='function'&&state.files.filter(f=>f.name.endsWith('.pdf')).length===2")); ok('reloading keeps the window')
    js("authOptions={signup:false,google:true};window.seen=[];const plain=browserConnected;browserConnected=async d=>{if(d.action!=='google-finish'&&d.action!=='drive-complete')return plain(d);seen.push(d);throw Error('The stand-in stops here')};show('account')")
    until('no button for Google', lambda: js("const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Continue with Google');b?.click();return !!b")); address = until('no browser was opened', opened)[-1]; q = parse_qs(urlparse(address).query)
    assert address.startswith('https://accounts.google.com/') and q['redirect_uri'] == [HOME] and js('return location.href') == HOME; ok("Google opens in the person's browser, the window stays")
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-proxy-server']); p = b.new_page()
        p.goto(HOME + '#' + urlencode({'state': 'signin.somebody-elses-answer', 'id_token': 'mallory'})); p.get_by_text('This is the Folio app').wait_for(); assert not js('return seen.length') and p.url == HOME; ok('an answer Folio did not ask for is refused')
        p.goto('about:blank'); p.goto(HOME + '#' + urlencode({'state': q['state'][0], 'id_token': 'nora'})); p.get_by_text('Go back to Folio').wait_for(); assert p.url == HOME and p.evaluate("typeof state==='undefined'"); p.screenshot(path=os.getenv('FOLIO_SHOTS', str(T)) + '/returned.png')
        until('the answer did not reach the window', lambda: js('return seen.length')); assert js('return seen') == [{'action': 'google-finish', 'token': 'nora', 'state': q['state'][0]}]; ok('the right answer reaches the window once, and the browser shows only the small page'); b.close()
    until('the folder did not arrive', lambda: js("return state.files.some(f=>f.path==='Übung/বাংলা.txt')")); js("storeFile('Übung/New.txt',new Blob(['made in Folio']),true)"); new = ROOT / 'Übung/New.txt'; until('the new file is not in the folder', new.is_file); assert new.read_text() == 'made in Folio' and not (ROOT / 'Bill.pdf').exists()
    new.write_text('changed elsewhere'); until('the change did not arrive', lambda: d.execute_async_script("const done=arguments[0];folderSoon(0);setTimeout(async()=>done(await (await localFile('Übung/New.txt')).blob.text()),400)") == 'changed elsewhere')
    js("localManage(new URLSearchParams({action:'trash',path:'Übung/New.txt'}))"); until('the deleted file is not in Folio Trash', (ROOT / 'Folio Trash/New.txt').is_file); assert not new.exists(); ok('the chosen folder and the window match in both directions')
    js("window.open('https://example.com/');const a=document.createElement('a');a.href='https://example.com/x';document.body.append(a);a.click()"); time.sleep(1); assert len(opened()) == 1 and js('return location.href') == HOME; ok('unknown websites open nowhere')
    print('PASS')
except BaseException:
    if d: print('The window shows:', js("return document.body.innerText")[:900], js("return document.querySelector('dialog[open]')?.innerText"))
    raise
finally:
    if d: d.quit()
    config.write_bytes(before)
