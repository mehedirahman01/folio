"""An installed Folio gets the files of a new version and keeps none of the old ones, above all not the repaired libraries.
Usage: update_test.py [reopened open_tab]. Works on dist-web with its own small server, which plays an older version first.
FOLIO_OLD names the folder of a real older build to use instead."""
import hashlib, http.server, json, os, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright
NEW = Path(__file__).resolve().parent.parent / 'dist-web'; REAL = Path(os.environ['FOLIO_OLD']).resolve() if os.getenv('FOLIO_OLD') else None
REPAIRED = ['lib-*.js', 'purify.es-B*.js', 'csv-to-pdf-B*.js', 'validate-signature-pdf-B*.js', 'chunk-7S6XSTFO-*.js']
FILES = ['/' + f.relative_to(NEW).as_posix() for p in REPAIRED for f in (NEW / 'assets').glob(p)]; assert len(FILES) == 5, FILES
class Site(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm'}
    def log_message(self, *a): pass
    def do_GET(self):
        path = self.path.split('?')[0]; path += 'index.html' if path.endswith('/') else ''; f = (REAL if REAL and self.server.old else NEW) / path.lstrip('/')
        if path == '/cloud-config.json': data = b'{}'
        elif f.is_file(): data = f.read_bytes()
        else: self.send_error(404); return
        if self.server.old and not REAL:
            if path in ('/sw.js', '/pwa-catalog.json'): core = json.loads((NEW / 'pwa-catalog.json').read_text()); data = data.replace(core['version'].encode(), b'v0-older').replace(core['packs']['core']['hash'].encode(), b'0ld0ld0ld0ld')
            elif path in FILES: data += b'\\n/* older */'
        self.send_response(200); self.send_header('Content-Type', self.guess_type(path)); self.send_header('Content-Length', str(len(data))); self.send_header('Cache-Control', 'public, max-age=0, must-revalidate')
        for k, v in (('Cross-Origin-Opener-Policy', 'same-origin'), ('Cross-Origin-Embedder-Policy', 'require-corp'), ('Cross-Origin-Resource-Policy', 'same-origin')): self.send_header(k, v)
        self.end_headers(); self.wfile.write(data)
sha = lambda data: hashlib.sha256(data).hexdigest()
CACHED = """async()=>{const r={};for(const n of await caches.keys())if(n.startsWith('folio-'))for(const q of await(await caches.open(n)).keys()){const b=await(await(await caches.open(n)).match(q)).arrayBuffer();
  r[n+' '+new URL(q.url).pathname]=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}return r}"""
LOADED = "async f=>{const o=[];for(const x of f)o.push([...new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(x)).arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''));return o}"
def installed(browser):
    """A Folio of the older version, with everything downloaded for offline use."""
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site); server.old = True; threading.Thread(target=server.serve_forever, daemon=True).start()
    c = browser.new_context(); p = c.new_page(); p.goto(f'http://127.0.0.1:{server.server_port}/workspace/'); p.wait_for_function('navigator.serviceWorker.controller', timeout=30000)
    p.evaluate("installBrowserPack('core',()=>{})"); before = p.evaluate(LOADED, FILES); now = [sha((NEW / f[1:]).read_bytes()) for f in FILES]; assert not set(before) & set(now), 'the older version already has the repaired files'
    server.old = False; return server, c, p, now
def check(p, now, how):
    want, end = ['folio-shell-' + json.loads((NEW / 'pwa-catalog.json').read_text())['version']], time.time() + 20
    while (have := p.evaluate("caches.keys().then(k=>k.filter(n=>n.startsWith('folio-shell-')))")) != want: assert time.time() < end, ('the new version did not take over', have); time.sleep(.5)
    assert p.evaluate(LOADED, FILES) == now, 'old files are still used'
    wrong = [k for k, v in p.evaluate(CACHED).items() if (f := NEW / k.split(' ', 1)[1].lstrip('/')).is_file() and sha(f.read_bytes()) != v]; assert not wrong, ('old files are still stored', wrong[:5]); print('   only new files are used and stored', how)
def reopened(browser):
    server, c, p, now = installed(browser); q = c.new_page(); p.close(); q.goto(f'http://127.0.0.1:{server.server_port}/workspace/'); check(q, now, 'after opening Folio again')
    q.reload(); q.wait_for_function("typeof installBrowserPack==='function'"); end = time.time() + 60
    while not q.evaluate("packState('core').then(r=>r.installed)"): assert time.time() < end, 'the offline package was not renewed'; time.sleep(1)
    check(q, now, 'after the offline package was renewed'); c.set_offline(True); r = c.new_page(); r.goto(f'http://127.0.0.1:{server.server_port}/workspace/'); assert r.evaluate(LOADED, FILES) == now; print('   works offline with the new files'); c.close(); server.shutdown()
def open_tab(browser):
    """Phones keep an app open for days. Opening a tool makes the browser look for a new version, and so does coming back after an hour."""
    for how, act in [('after opening a tool', "()=>{const f=document.createElement('iframe');f.src='/csv-to-pdf.html';document.body.append(f)}"), ('after coming back', "()=>{const n=Date.now;Date.now=()=>n()+4e6;document.dispatchEvent(new Event('visibilitychange'))}")]:
        if REAL and 'back' in how: continue  # versions up to 1.13 only look when something is opened
        server, c, p, now = installed(browser); p.evaluate(act); check(p, now, how); c.close(); server.shutdown()
if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        for name in sys.argv[1:] or ['reopened', 'open_tab']: start = time.time(); globals()[name](browser); print('PASS', name, '%.0fs' % (time.time() - start), flush=True)
        browser.close()
