#!/usr/bin/env python3
"""Do stored files survive a restart of Safari's engine? WebDriver only offers private windows, where files are kept differently,
so this starts the engine's small browser with a normal profile, three times, and lets a page report back.
Needs xvfb and WebKitGTK's MiniBrowser, like the other webkit tests."""
import glob, http.server, json, os, queue, subprocess, tempfile, threading
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; said = queue.Queue()
PAGE = r"""<script>const cloudEnabled=false,cloudSession=null,touched=()=>{},cloudFile=async()=>null</script><script src="/storage.js"></script><script>
const step=location.search.slice(1),say=x=>originalFetch('/said',{method:'POST',body:JSON.stringify(x)}),bytes=n=>new Blob([new Uint8Array(n)]);
/* What Folio 1.3 to 1.16 did at every start. */
const oldCheck=()=>bareTx(['meta'],'readwrite',async t=>{const m=t.objectStore('meta');await reqResult(m.put(new Blob(['x']),'old-check'));await reqResult(m.delete('old-check'))});
const add=(path,n)=>bareTx(['files'],'readwrite',t=>reqResult(t.objectStore('files').add({path,blob:bytes(n),modified:1})));
const seen=async()=>Object.fromEntries(await Promise.all((await listStore('files')).map(async f=>[f.path,[(await f.blob.arrayBuffer()).byteLength,await isDamaged(f)]])));
(async()=>{
 if(step==='old'){await blobsWork;await add('early.bin',4999);for(let i=0;i<6;i++){await oldCheck();await add('old'+i+'.bin',5000+i)}for(let i=5;i>2;i--){await oldCheck();await bareTx(['files'],'readwrite',t=>reqResult(t.objectStore('files').delete('old'+i+'.bin')))}await oldCheck();
  await bareTx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').delete('blobs-swept')));return say({blobs:true})}
 const before=await seen();
 if(step==='new'){for(let i=0;i<12;i++)await storeFile('new'+i+'.bin',bytes(6000+i));for(let i=0;i<12;i+=2)await replaceFile('new'+i+'.bin',bytes(7000+i));await localManage(new URLSearchParams({action:'move',path:'new1.bin',dest:'moved.bin'}));await storeFile('kept.bin',bytes(8000));for(const n of [8001,8002,8003])await replaceFile('kept.bin',bytes(n),true)}
 const kept=(await getStore('files','kept.bin'))?.versions||[],versions=await Promise.all(kept.map(async v=>(await v.blob.arrayBuffer()).byteLength));
 say({before,versions,blobs:await blobsWork,left:await bareTx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').getAllKeys()))})
})().catch(e=>say({error:String(e)}))</script>"""
class Site(http.server.BaseHTTPRequestHandler):
    def answer(self, body=b'', kind='text/html'): self.send_response(200); self.send_header('Content-Type', kind); self.end_headers(); self.wfile.write(body)
    def do_GET(self): self.answer((ROOT / 'pwa/storage.js').read_bytes(), 'text/javascript') if self.path == '/storage.js' else self.answer(PAGE.encode())
    def do_POST(self): said.put(json.loads(self.rfile.read(int(self.headers['Content-Length'])))); self.answer()
    def log_message(self, *a): pass
site = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site); threading.Thread(target=site.serve_forever, daemon=True).start()
browser = glob.glob('/usr/lib/*/webkit2gtk*/MiniBrowser')[0]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as home:
    env = {**os.environ, 'HOME': home, 'XDG_DATA_HOME': home + '/data', 'XDG_CACHE_HOME': home + '/cache', 'XDG_CONFIG_HOME': home + '/config', 'WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS': '1', 'no_proxy': '127.0.0.1'}
    def visit(step):
        p = subprocess.Popen([browser, 'http://127.0.0.1:%d/?%s' % (site.server_port, step)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try: r = said.get(timeout=60)
        finally: p.terminate(); p.wait(15)
        assert 'error' not in r, r; return r
    visit('old'); r = visit('new'); old = r['before']; assert r['blobs'], 'this run keeps no Blobs, so it proves nothing'
    broken = [n for n, (size, bad) in old.items() if size == 1]; assert broken and all(old[n][1] for n in broken) and not any(bad for n, (size, bad) in old.items() if n not in broken), old
    print('ok  the mistake of 1.3 to 1.16 shows up here and is recognised:', ', '.join(broken))
    r = visit('look'); now = {n: v for n, v in r['before'].items() if n not in old}
    want = {('moved' if i == 1 else 'new%d' % i) + '.bin': [6000 + i if i % 2 else 7000 + i, False] for i in range(12)} | {'kept.bin': [8003, False]}; assert r['versions'] == [8000, 8002], r['versions']; assert now == want, (now, want)
    assert {n: r['before'][n] for n in old} == old and not any(str(k).startswith('blob-check') for k in r['left']), r
print('ok  everything stored, replaced and moved since is whole after a restart')
