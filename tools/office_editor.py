"""Prepare the Office editor for Folio from a finished build of https://github.com/ranuts/document (AGPL-3.0).

Usage: office_editor.py path/to/document path/to/output
Keeps only the Word, Excel and PowerPoint editors, removes the visitor statistics and external addresses of the
original site, and packs the converter as gzip so that it works on any static host. Licences and notices are kept."""
import gzip, json, re, shutil, subprocess, sys
from pathlib import Path
source, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
dist = source / 'dist'
if out.exists(): raise SystemExit('Output exists: ' + str(out))
LOCALES = {'en', 'de', 'bn'}
SKIP = re.compile(r'^(web-apps/apps/(pdfeditor|[a-z]+editor/(mobile|embed|forms))/|sdkjs/pdf/|assets/(webllm|pdf[.-]|lib-xEA)|web-apps/vendor/monaco/)')
def wanted(name):
    if SKIP.match(name) or name.endswith('.map'): return False
    m = re.match(r'^web-apps/apps/[a-z]+/main/locale/(?:.*/)?([a-z]{2}(?:-[A-Za-z]+)?)(?:\.json|/)', name)
    return not m or m[1] in LOCALES
PHONE_FIELDS = '<style>@media (pointer:coarse){input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]{font-size:16px!important}html{touch-action:pan-x pan-y}}</style>'
for folder in ['assets', 'sdkjs', 'web-apps', 'fonts', 'libs', 'ran-fonts', 'ranui', 'icons', 'licenses']:
    for f in sorted((dist / folder).rglob('*')):
        name = f.relative_to(dist).as_posix()
        if f.is_file() and wanted(name): (out / name).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, out / name)
for f in list(dist.glob('ran-tokens*.css')) + [dist / n for n in ['app-tokens.css', 'theme-presentation.js', 'plugins.json', 'themes.json', 'LICENSE', 'NOTICE']]: shutil.copy2(f, out / f.name)
page = (dist / 'editor.html').read_text(encoding='utf-8')
page, removed = re.subn(r'<script>(?:(?!</script>).)*googletagmanager(?:(?!</script>).)*</script>', '', page, flags=re.S)
if removed != 1: raise SystemExit('The visitor statistics script was not found; check editor.html')
page = re.sub(r'<meta\s+(?:property="og:|name="twitter:)[^>]*>\s*', '', page); page = re.sub(r'<link rel="manifest"[^>]*>\s*', '', page)
page = re.sub(r'(http-equiv="Content-Security-Policy" content=")([^"]*)', lambda m: m[1] + re.sub(r' https://[^ ;]+', '', m[2]).replace("connect-src 'self' https: http: blob: data:", "connect-src 'self' blob: data:"), page)
if re.search(r'https?://(?!www\.w3\.org)', re.sub(r'<!--.*?-->', '', page, flags=re.S)): raise SystemExit('editor.html still names an external address')
(out / 'editor.html').write_text(page, encoding='utf-8')
# iPhones zoom in when a text field below 16 px gets the focus, and nothing in a full-screen editor lets you zoom out again.
for f in (out / 'web-apps/apps').glob('*/main/index*.html'):
    text = f.read_text(encoding='utf-8')
    if '</head>' not in text: raise SystemExit(str(f) + ' has no head')
    f.write_text(text.replace('</head>', PHONE_FIELDS + '</head>', 1), encoding='utf-8')
folder = out / 'sdkjs/common/wasm/x2t'
node = "const z=require('zlib'),f=require('fs');f.writeFileSync(process.argv[2],z.brotliDecompressSync(f.readFileSync(process.argv[1])))"
subprocess.run(['node', '-e', node, str(folder / 'x2t.wasm.br'), str(folder / 'x2t.wasm')], check=True)
(folder / 'x2t.wasm.gz').write_bytes(gzip.compress((folder / 'x2t.wasm').read_bytes(), 9, mtime=0)); (folder / 'x2t.wasm').unlink(); (folder / 'x2t.wasm.br').unlink()
helper = folder / 'x2t_helper.js'; text = helper.read_text(encoding='utf-8')
for a, b in [('x2t.wasm.br', 'x2t.wasm.gz'), ('if (response.ok) return response;', "if (response.ok) return new Response(response.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': 'application/wasm' } });")]:
    if a not in text: raise SystemExit('x2t_helper.js changed: ' + a)
    text = text.replace(a, b)
helper.write_text(text, encoding='utf-8')
# The editor expects to live at the top of a site; in Folio it is one folder down.
# It would also install its own service worker over Folio's; Folio's already serves these files.
for name, a, b in [('editor-D', '`serviceWorker`in navigator){let t=navigator.serviceWorker.controller', '!1){let t=navigator.serviceWorker.controller'),
                   # With another language the page is already loaded when this runs, so 'ready' was never sent.
                   ('editor-D', 'window.addEventListener(`load`,()=>{R(`document:ready`)})', '(document.readyState===`complete`?R(`document:ready`):window.addEventListener(`load`,()=>{R(`document:ready`)}))'),
                   # New files must also work inside a frame, and say when they are open.
                   ('editor-D', 'else if(mn&&!$)await g(`.${pn}`,{docId:Q||void 0})', 'else if(mn)await g(`.${pn}`,{docId:Q||void 0}).then(()=>R(`document:opened`,{readonly:!1}))'),
                   ('document-', 'function Ie(){return Fe??=Pe()}', 'function Ie(){return Fe??=Promise.resolve(navigator.serviceWorker?.controller?.scriptURL)}'),
                   ('document-', '`/sdkjs/common/wasm/x2t/x2t.worker.js', '`/office-editor/sdkjs/common/wasm/x2t/x2t.worker.js'), ('pwa-install', '`/manifest.json', '`/manifest.webmanifest')]:
    asset = next((out / 'assets').glob(name + '*.js')); text = asset.read_text(encoding='utf-8')
    if text.count(a) != 1: raise SystemExit(asset.name + ' changed: ' + a)
    asset.write_text(text.replace(a, b), encoding='utf-8')
for f in [*(out / 'assets').glob('*.js'), folder / 'x2t.worker.js', folder / 'x2t.js']:
    text = f.read_text(encoding='utf-8')
    if 'x2t.wasm.br' in text: f.write_text(text.replace('x2t.wasm.br', 'x2t.wasm.gz'), encoding='utf-8')
commit = subprocess.run(['git', '-C', str(source), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
(out / 'FOLIO-CHANGES.txt').write_text('Based on https://github.com/ranuts/document at ' + commit + ' (AGPL-3.0), which contains the ONLYOFFICE editors.\nChanged for Folio: visitor statistics, page previews and external addresses removed; PDF, mobile and AI model parts and most languages left out; the converter is packed as gzip. The script is tools/office_editor.py in the Folio source.\n', encoding='utf-8')
files = [f for f in out.rglob('*') if f.is_file()]; print('Office editor files:', len(files), 'MiB:', round(sum(f.stat().st_size for f in files) / 2**20, 1), 'largest:', max((f.stat().st_size, f.name) for f in files))
