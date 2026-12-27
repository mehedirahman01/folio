"""The page for Folio's old address (site/): someone with files in an older Folio there sees the page, and can save everything.
Usage: old-address/check.py FOLDER_WITH_FOLIO_1.10 (a build of it). Not part of "full", because the page is published once and by itself."""
import base64, http.server, os, sys, tempfile, threading, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
OLD, NEW = Path(sys.argv[1]), Path(__file__).resolve().parent / 'site'; SHOTS = os.getenv('FOLIO_SHOTS', tempfile.gettempdir()); now = {'dir': OLD}
CSP = next(l.split(': ', 1)[1] for l in (NEW / '_headers').read_text().splitlines() if 'Content-Security' in l)
class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): del self.headers['If-Modified-Since']; super().do_GET()
    def translate_path(self, path):
        p = now['dir'] / path.split('?')[0].lstrip('/'); p = p / 'index.html' if p.is_dir() else p
        return str(p if p.is_file() or now['dir'] == OLD else NEW / 'index.html')  # Cloudflare Pages shows index.html for unknown addresses when there is no 404.html
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        if now['dir'] == NEW: self.send_header('Content-Security-Policy', CSP)
        else: self.send_header('Cross-Origin-Opener-Policy', 'same-origin'); self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        super().end_headers()
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site); threading.Thread(target=server.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{server.server_port}'
WANT = {'Rechnung März.pdf': b'%PDF-1 one', 'Uni/বাংলা.txt': 'আমার'.encode(), 'Uni/big.bin': bytes(range(256)) * 20000, 'Trash/Uni/old.txt': b'old', 'Unfinished scan/Page 1.jpg': b'\xff\xd8jpg'}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH')); errors = []
    c = browser.new_context(accept_downloads=True); p = c.new_page(); p.goto(URL + '/workspace/'); p.wait_for_function("navigator.serviceWorker.controller||navigator.serviceWorker.ready.then(()=>true)"); p.reload(); p.wait_for_function("!!navigator.serviceWorker.controller")
    p.evaluate("""async want=>{for(const [path,b] of want){const blob=new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))]);
        if(path.startsWith('Unfinished')){await saveMeta('scan-draft',{options:{},pages:[{id:'a',name:'x'}]});await saveMeta('scan-page-a',{blob:new Blob([blob],{type:'image/jpeg'})})}
        else{const r=await storeFile(path.replace('Trash/',''),blob,true);if(path.startsWith('Trash/'))await localManage(new URLSearchParams({action:'trash',path:r.path}))}}}""", [[k, base64.b64encode(v).decode()] for k, v in WANT.items()])
    now['dir'] = NEW; p.wait_for_timeout(500)
    p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); p.wait_for_timeout(2500)
    assert p.evaluate("listStore('files').then(x=>x.length)") == 3 and p.locator('#moved').count() == 0; print('ok  an open old window keeps working')
    p.on('pageerror', lambda e: errors.append(str(e))); p.on('console', lambda m: m.type == 'error' and errors.append(f"{m.text} {m.location}")); p.goto(URL + '/workspace/'); p.get_by_role('heading', name='Folio has moved').wait_for(); p.locator('#files li').nth(4).wait_for(); print('ok  the next visit shows the page with all 5 files')
    p.wait_for_timeout(500); assert p.evaluate("Promise.all([navigator.serviceWorker.getRegistrations(),caches.keys()]).then(([r,c])=>r.length+c.length)") == 0; print('ok  old program files are gone')
    p.get_by_role('button', name='Save all').click(); b = p.get_by_role('button', name='Save the ZIP file'); b.wait_for()
    with p.expect_download() as d: b.click()
    z = zipfile.ZipFile(d.value.path()); assert z.testzip() is None and {n: z.read(n) for n in z.namelist()} == WANT, z.namelist(); print('ok  the ZIP file holds every file unchanged, with folders and Bangla names')
    with p.expect_download() as d: p.get_by_role('button', name='Save Rechnung März.pdf').click()
    assert d.value.suggested_filename == 'Rechnung März.pdf' and Path(d.value.path()).read_bytes() == WANT['Rechnung März.pdf']; p.reload(); p.locator('#files li').nth(4).wait_for(); print('ok  one file; everything is still there afterwards')
    for scheme in 'light', 'dark':
        p.set_viewport_size({'width': 360, 'height': 740}); p.emulate_media(color_scheme=scheme); p.screenshot(path=f'{SHOTS}/moved-{scheme}.png', full_page=True); assert p.evaluate("document.documentElement.scrollWidth") == 360
    f = browser.new_context().new_page(); f.on('pageerror', lambda e: errors.append(str(e))); f.goto(URL + '/merge-pdf.html'); f.get_by_role('link', name='Open the new Folio').wait_for(); f.wait_for_timeout(500); assert f.locator('#left').is_hidden() and f.evaluate("indexedDB.databases().then(x=>x.length)") == 0; f.screenshot(path=f'{SHOTS}/moved-empty.png'); print('ok  without files only the new address is shown, also for old links')
    # A phone that was closed during the change starts with the old worker.
    now['dir'] = OLD; c = browser.new_context(); q = c.new_page(); q.goto(URL + '/workspace/'); q.wait_for_function("navigator.serviceWorker.ready.then(()=>true)"); q.close(); now['dir'] = NEW
    q = c.new_page(); q.goto(URL + '/workspace/'); q.wait_for_timeout(4000); q.close(); q = c.new_page(); q.goto(URL + '/workspace/'); q.get_by_role('heading', name='Folio has moved').wait_for(timeout=10000); print('ok  an installed Folio shows the page at the latest on its second start')
    assert not errors, errors
