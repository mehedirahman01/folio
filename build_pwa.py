#!/usr/bin/env python3
"""Build a static, root-origin Folio installation using the pinned existing BentoPDF engine."""
import argparse, hashlib, json, shutil, sys, tempfile, zipfile, re
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'tools'));import office_fonts, sources
EXPECTED="6a8dde12dde0feb834a2bcd3d8d2f63eeda784fa3644b20a8b904a0d43c67334"
p=argparse.ArgumentParser()
p.add_argument('--engine',type=Path,help='Existing Folio v1.0 or v1.1 installed engine directory')
p.add_argument('--archive',type=Path,help='Original verified BentoPDF 2.8.12 dist-simple ZIP instead of installed folder')
p.add_argument('--office-editor',type=Path,help='Office editor prepared by tools/office_editor.py');p.add_argument('--photo-engine',type=Path,help='Photo engine collected by tools/photo_engine.py');p.add_argument('--apps',type=Path,help='Folder with Folio.exe and Folio.apk from tools/build_apps.sh');p.add_argument('--out',type=Path,default=ROOT/'dist-web')
p.add_argument('--cloud-config',type=Path,help='Optional public Supabase URL and anon/publishable key')
p.add_argument('--label',help='Mark a preview: this text is shown on every Folio page and search engines are asked to stay away')
a=p.parse_args()
out=a.out.resolve()
if out.exists():raise SystemExit('Choose a new empty output directory (will not overwrite an existing deployment).')
if bool(a.engine)==bool(a.archive):raise SystemExit('Provide exactly one --engine or --archive.')
temp=None
if a.archive:
 h=hashlib.sha256()
 with a.archive.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 if h.hexdigest()!=EXPECTED:raise SystemExit('Pinned archive checksum mismatch')
 temp=tempfile.TemporaryDirectory();engine=Path(temp.name)
 with zipfile.ZipFile(a.archive) as z:
  for info in z.infolist():
   if not (engine/info.filename).resolve().is_relative_to(engine.resolve()) or (info.external_attr>>16)&0o170000==0o120000:raise SystemExit('Unsafe archive')
  z.extractall(engine)
else:engine=a.engine.resolve()
for f in ['assets/es-CPD-7Unk.js','assets/compress-D35sJ7VD.js','assets/jszip.min-BJikmfrD.js','pdfjs-viewer/pdf.mjs','index.html']:
 if not (engine/f).is_file():raise SystemExit('Missing pinned engine asset: '+f)
out.mkdir(parents=True)
# Copy only required engine subtrees and top-level upstream English tools.
shutil.copytree(ROOT/'web',out/'workspace',ignore=shutil.ignore_patterns('privacy.html','rules.html','legal.html','landing.html'))
for f in (ROOT/'pwa').glob('*.js'):
 if f.name!='sw-template.js':shutil.copy2(f,out/'workspace'/f.name)
for folder in ['assets','pdfjs-viewer']:
 shutil.copytree(engine/folder,out/folder)
# BentoPDF's own terms, offers and addresses are not Folio's; its copyright and license stay, see "About Folio".
NOT_OURS={'terms.html','licensing.html','kura.html','about.html','contact.html','faq.html'}
for file in engine.iterdir():
 if file.is_file() and file.name not in NOT_OURS and file.suffix.lower() in ('.html','.js','.wasm','.icc','.json','.png','.ico','.svg','.webp','.txt') and file.name not in ('sw.js','index.html','manifest.json','cloud-config.json'):
  shutil.copy2(file,out/file.name)
# Upstream tool pages are optional advanced screens, preserve attribution.
shutil.copy2(engine/'index.html',out/'toolkit.html')
for file in out.glob('*.html'):
 text=file.read_text(encoding='utf-8')
 text=re.sub(r'<script src="/assets/language-redirect[^>]*></script>','',text) # Only English pages are bundled.
 if '<head>' in text:text=text.replace('<head>','<head><script src="/workspace/bridge.js"></script>',1)
 text=text.replace('href="/licensing#','href="https://bentopdf.com/licensing#')
 if m:=re.search(r'href="/(?:'+'|'.join(n[:-5] for n in sorted(NOT_OURS))+r')(?:\.html)?["#]',text):raise SystemExit(f'{file.name}: still links to a page of BentoPDF that Folio leaves out: {m[0]}')
 file.write_text(text,encoding='utf-8')
(out/'404.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Page not found · Folio</title><style>body{font:16px system-ui;display:grid;place-content:center;min-height:90vh;text-align:center;color-scheme:light dark}</style><h1>Page not found</h1><p><a href="/workspace/">Open Folio</a></p></html>')
conf=json.loads(a.cloud_config.read_text()) if a.cloud_config else {}
# First visits see what Folio is. After that the service worker opens the workspace at once.
page=(ROOT/'web/landing.html').read_text(encoding='utf-8');tag=conf.get('google_verification','')
if not re.fullmatch(r'[\w-]*',tag):raise SystemExit('google_verification: only the code itself, not the whole tag')
page=page.replace('{{verification}}',f'<meta name="google-site-verification" content="{tag}">' if tag else '').replace('{{privacy}}','<a href="/privacy.html">Privacy</a> · <a href="/rules.html">Rules</a> · '+('<a href="/legal.html">Legal notice</a> · ' if conf.get('address') else '') if conf.get('operator') and conf.get('contact') else '')
(out/'index.html').write_text(page,encoding='utf-8')
shutil.copy2(ROOT/'UPSTREAM-BENTOPDF-LICENSE.txt',out/'UPSTREAM-BENTOPDF-LICENSE.txt')
shutil.copy2(ROOT/'OPEN-SOURCE-LICENSES.txt',out/'OPEN-SOURCE-LICENSES.txt');(out/'SOURCE-CODE.txt').write_text(sources.text(),encoding='utf-8')
shutil.copytree(ROOT/'icons',out/'icons')
# Upstream workers and favicons that the engine directory may lack; several advanced tools fail without them.
for folder in ['workers','images']:
 shutil.copytree(ROOT/'vendor/bentopdf-2.8.12'/folder,out/folder)
# The editor's engine asks a public CDN for stand-ins when a PDF does not embed its fonts, and draws no
# text at all if that fails. Serve the four common Latin faces plus Arabic and Hebrew from this site.
for folder,pattern in [('latin','*.ttf'),('arabic','*.ttf'),('hebrew','*.ttf'),('bengali','*.ttf')]:
 (out/'fonts'/folder).mkdir(parents=True)
 for f in (ROOT/'vendor/noto-fonts'/folder).glob(pattern):shutil.copy2(f,out/'fonts'/folder/f.name)
 shutil.copy2(ROOT/'vendor/noto-fonts'/folder/'LICENSE',out/'fonts'/folder/'LICENSE.txt')
patched=0
for f in (out/'assets').glob('worker-engine-*.js'):
 text=f.read_text(encoding='utf-8')
 for folder in ['latin','arabic','hebrew']:
  text,n=re.subn(r'https://cdn\.jsdelivr\.net/npm/@embedpdf/fonts-'+folder+r'@\\\$\{version\}/fonts',lambda m:"\\${new URL(self.location.href.replace(/^blob:/,'')).origin}/fonts/"+folder,text);patched+=n
 # Keep only the font weights that are shipped.
 text=re.sub(r'\{ file: "NotoSans-(?!Regular\.|Bold\.|Italic\.|BoldItalic\.)\w+\.ttf", weight: \d+(?:, italic: true)? \},?\s*','',text)
 f.write_text(text,encoding='utf-8')
def patch_asset(pattern,*pairs):
 # Fail the build instead of silently shipping an unpatched editor when the engine is upgraded.
 f,=(out/'assets').glob(pattern);text=f.read_text(encoding='utf-8')
 for old,new in pairs:
  if old not in text:raise SystemExit(f'{f.name}: patch did not apply, check the engine version: {old[:60]}')
  text=text.replace(old,new)
 f.write_text(text,encoding='utf-8')
if patched!=3:raise SystemExit('Editor font patch did not apply; check the engine version')
latin='['+','.join('{url:location.origin+`/fonts/latin/NotoSans-%s.ttf`,weight:%d,italic:%s}'%x for x in [('Regular',400,'!1'),('Italic',400,'!0'),('Bold',700,'!1'),('BoldItalic',700,'!0')])+']'
# BentoPDF fades from page to page. In Folio's frame a newer page often cuts that off, which browsers report as an error; Folio moves its own screens.
patch_asset('lucide-*.css',('@view-transition{navigation:auto}',''))
patch_asset('edit-pdf-[!t]*.js',
 ('latin:`fonts-latin@1.0.0/fonts/NotoSans-Regular.ttf`','latin:'+latin),
 ('arabic:`fonts-arabic@1.0.0/fonts/','arabic:location.origin+`/fonts/arabic/'),
 ('hebrew:`fonts-hebrew@1.0.0/fonts/','hebrew:location.origin+`/fonts/hebrew/'),
 ('name:s(e,h[e].name)','name:h[e].name'),('name:s(0,t.name)','name:t.name'),('`data-pending-name`,s(e,t.name)','`data-pending-name`,t.name')) # Show the real file name, not "0_name".
# The download button is there before the file is open; a quick tap then failed. Now it waits for the file.
patch_asset('edit-pdf-[!t]*.js',('let r=await _.getPlugin(`export`).provides().saveAsCopy().toPromise(),','let r=await(async()=>{for(let n=0;;n++)try{return await _.getPlugin(`export`).provides().saveAsCopy().toPromise()}catch(e){if(n>120||!/not found/.test(e?.message))throw e;P.disabled=!0;await new Promise(e=>setTimeout(e,250))}finally{P.disabled=!1}})(),'))
# The page editor follows Folio's light or dark setting and accent colour.
patch_asset('viewer-theme-*.js',('var e={light:','var e={preference:document.documentElement.classList.contains(`folio-light`)?`light`:`dark`,light:'),('primary:`#6366f1`,primaryHover:`#4f46e5`,primaryActive:`#4338ca`,primaryLight:`#38395c`','primary:`#7a72e8`,primaryHover:`#6a62d8`,primaryActive:`#5850cb`,primaryLight:`#38395c`'),('primary:`#6366f1`','primary:`#5850cb`'),('primaryHover:`#4f46e5`','primaryHover:`#4a43b0`'),('app:`#222222`','app:`#141416`'),('`#2a2a2a`','`#1b1b1f`'),('`#383838`','`#26262c`'),('`#444444`','`#303037`'))
patch_asset('libreoffice-loader-*.js',('browserWorkerJs:`${this.basePath}browser.worker.global.js`','browserWorkerJs:`/workspace/office-worker.js`'))
# Four steps of the Workflow builder turn pages into pictures. They keep the text the same way as the tools do.
def text_step(tool,var,ending):return (f'document:t,bytes:new Uint8Array({var}),filename:e.filename.replace(/\\.pdf$/i,`{ending}.pdf`)',f'...await folioText(`{tool}`,e.bytes,{var}),filename:e.filename.replace(/\\.pdf$/i,`{ending}.pdf`)')
patch_asset('pdf-workflow-*.js',*[text_step(*x) for x in [('pdf-to-greyscale','r','_greyscale'),('invert-colors','r','_inverted'),('adjust-colors','i','_adjusted'),('scanner-effect','a','_scanned')]],('({data:e.bytes})','({data:e.bytes.slice()})')) # pdf.js takes the bytes away from the step before.
f,=(out/'assets').glob('pdf-workflow-*.js')
f.write_text(f.read_text(encoding='utf-8')+'\nasync function folioText(e,t,n){try{const r=await(await import(`/workspace/keep-text.js`)).keepText(e,new Blob([t]),new Blob([n]));if(!r)throw Error(`Other pages`);n=await r.arrayBuffer()}catch(e){console.warn(e);window.folioPictures=!0}const r=new Uint8Array(n);return{document:await w(r),bytes:r}}\n',encoding='utf-8')
patch_asset('markdown-to-pdf-*.js',('BentoPDF Markdown Editor','the Markdown editor'),('BentoPDF','Folio'))
# Newer versions of three libraries inside BentoPDF 2.8.12, for their security repairs. They come from npm, see vendor/repaired;
# tests/repaired_test.py attacks them. Remove an entry when BentoPDF itself brings that version or a newer one.
repaired=ROOT/'vendor/repaired'
def library(name,file):
 folder,=repaired.glob(name+'-*')
 if (folder/'LICENSE').is_file():shutil.copy2(folder/'LICENSE',out/'assets'/(folder.name+'-LICENSE.txt'))
 return re.sub(r'\n?//# sourceMappingURL=\S+\s*$','',(folder/file).read_text(encoding='utf-8'))
def replace_asset(pattern,text,exports):
 f,=(out/'assets').glob(pattern)
 if not f.read_text(encoding='utf-8').rstrip().endswith(exports):raise SystemExit(f'{f.name}: not the expected file, check the engine version')
 f.write_text(text,encoding='utf-8')
def as_module(text):return '(()=>{const module={exports:{}},exports=module.exports,define=void 0;(function(){'+text+'\n}).call(globalThis);return module.exports})()'
text=library('dompurify','purify.es.mjs');end='export { purify_default as default };'
if text.count(end)!=1:raise SystemExit('DOMPurify: unknown ending')
replace_asset('purify.es-B*.js',text.replace(end,'export{purify_default as t};'),'export{M as t};')
replace_asset('lib-*.js','let forge;const t=()=>forge??='+as_module(library('node-forge','forge.min.js'))+';export{t};','export{q as t};')
f,=(out/'assets').glob('csv-to-pdf-B*.js');text=f.read_text(encoding='utf-8')
start,end='var a=e(t(((e,t,n)=>{','}))(),1);async function o('
if text.count(start)!=1 or text.count(end)!=1 or 'n.Papa=r()' not in text:raise SystemExit(f'{f.name}: Papa Parse is not where it was, check the engine version')
f.write_text(text[:text.index(start)]+'var a={default:'+as_module(library('papaparse','papaparse.min.js'))+'};async function o('+text[text.index(end)+len(end):],encoding='utf-8')
# Mermaid's three files with parts of es-toolkit: the old functions go, the four it calls come from one newer file.
toolkit='es-toolkit-1.53.2.js';(out/'assets'/toolkit).write_text(library('es-toolkit','es-toolkit.mjs'),encoding='utf-8')
def without(pattern,start,end,names):
 f,=(out/'assets').glob(pattern);text=f.read_text(encoding='utf-8')
 if text.count(start)!=1 or text.count(end)!=1:raise SystemExit(f'{f.name}: es-toolkit is not where it was, check the engine version')
 i,j=text.index(start),text.index(end);old=text[i:j]
 return f,'import{'+names+'}from"./'+toolkit+'";'+text[:i]+text[j:],old
f,text,old=without('chunk-7S6XSTFO-*.js','function ke(e){return Number.isSafeInteger(e)','var ot=c(),st={curveBasis','memoize as B,merge as at')
top=set(re.findall(r'function ([\w$]+)\(',old))|set(re.findall(r'(?:var |,)([\w$]+)=`\[object',old));head,exports=text.rsplit('export{',1);exports=exports.rstrip().removesuffix('};').split(',')
gone={e.split(' as ')[-1] for e in exports if e.split(' as ')[0] in top};shared=f.name
f.write_text(head+'export{'+','.join(e for e in exports if e.split(' as ')[0] not in top)+'};',encoding='utf-8')
users={}
for pattern,start,end,names in [('mermaid.core-*.js','function be(e){let t=e?.constructor','var Se=`comm`','isEmpty as xe'),('blockDiagram-*.js','function me(e){return Array.isArray(e)}function he(e)','var L=(function(){var e=','clone as he')]:
 f,text,old=without(pattern,start,end,names)
 users[f]=re.sub(r'(import\{)([^}]*)(\}from"\./'+re.escape(shared)+'")',lambda m:m[1]+','.join(x for x in m[2].split(',') if x.split(' as ')[0] not in gone)+m[3],text)
for f,text in users.items():f.write_text(text,encoding='utf-8')
for f in (out/'assets').glob('*.js'):
 for m in re.finditer(r'import\{([^}]*)\}from"\./'+re.escape(shared)+'"',f.read_text(encoding='utf-8')):
  if gone&{x.split(' as ')[0] for x in m[1].split(',')}:raise SystemExit(f'{f.name}: still uses the old es-toolkit')
# The second way to lay out a diagram is elkjs, under the EPL-2.0, which doesn't go together with the AGPL. The usual way draws those diagrams too.
layout,=(out/'assets').glob('dagre-*.js');elk,=(out/'assets').glob('elk-*.js')
if not elk.read_text(encoding='utf-8').rstrip().endswith('export{eee as render};') or ' as render' not in layout.read_text(encoding='utf-8')[-400:]:raise SystemExit('The diagram layouts are not the expected files, check the engine version')
elk.write_text('export{render}from"./'+layout.name+'";',encoding='utf-8')
def cut(pattern,start,end,between):
 """Replaces everything from start up to end."""
 f,=(out/'assets').glob(pattern);text=f.read_text(encoding='utf-8')
 if text.count(start)!=1 or text.count(end)!=1:raise SystemExit(f'{f.name}: the library is not where it was, check the engine version')
 f.write_text(text[:text.index(start)]+between+text[text.index(end):],encoding='utf-8')
def own_file(name):
 folder,=repaired.glob(name+'-*');file=folder.name+'.js';(out/'assets'/file).write_text(library(name,name+'.mjs'),encoding='utf-8');return file
cut('xml-to-pdf-C*.js','var h=RegExp(`^[:A-Za-z_','q=`@_`,J=`#text`;','import{XMLParser as ht}from"./'+own_file('fast-xml-parser')+'";var ')
patch_asset('xml-to-pdf-C*.js',('processEntities:!0,','processEntities:!0,htmlEntities:!0,')) # &#252; is an ü, also in XML.
cut('i18n-B*.js','var e=e=>typeof e==`string`,t=()=>','R.createInstance,R.dir,R.init','import R from"./'+own_file('i18next')+'";')
# Encrypted sharing: loaded by pwa/seal.js when needed.
for name,file in (('age-encryption','age.js'),('qr','qr.js')):(out/'workspace'/file).write_text(library(name,name+'.mjs'),encoding='utf-8')
# A certificate counted as an authority because of an outdated field that the repaired library no longer trusts either (CVE-2026-119190).
patch_asset('validate-signature-pdf-B*.js',('.getExtension(`basicConstraints`)?.cA===!0','.getExtension({id:`2.5.29.19`})?.cA===!0'))
# The reader for photos of an iPhone was from 2020. Now libheif 1.23.7 does it, in a worker of Folio's own; same call, same answer.
replace_asset('heic2any-*.js',(ROOT/'vendor/heic/heic2any.js').read_text(encoding='utf-8'),'export{t};')
for name in ('libheif.js','libheif.wasm'):shutil.copy2(engine/'folio-heic/libheif-wasm'/name,out/'assets'/name.replace('.','-1.23.7.'))
shutil.copy2(engine/'folio-heic/libheif-wasm/LICENSE',out/'assets/libheif-LICENSE.txt')
# AGPL-3.0: offer the corresponding source of this build from the site itself.
SOURCE=['apps','tools','web','pwa','icons','tests','supabase','vendor','docs']
with zipfile.ZipFile(out/'folio-source.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in sorted([x for x in ROOT.iterdir() if x.is_file() and x.suffix in ('.py','.md','.txt','.sh') or x.name in ('cloud-config.example.json','LICENSE','.gitignore')]+[ROOT/'ci'/n for n in ('engines.toml','engine-files.sha256','bundled-parts.cdx.json','licenses.toml','sources.toml','office-fonts.json')]+[x for d in SOURCE for x in (ROOT/d).rglob('*') if x.is_file() and not {'__pycache__','target','site','gen','node_modules'}&set(x.relative_to(ROOT).parts)]):
  if f.name in ('AGENTS.md','CLAUDE.md','GEMINI.md') or 'internal' in f.relative_to(ROOT).parts:continue # Working notes, not source.
  info=zipfile.ZipInfo('folio-source/'+f.relative_to(ROOT).as_posix(),(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,f.read_bytes())
manifest={'id':'/workspace/','name':'Folio — Document Workspace','short_name':'Folio','start_url':'/workspace/','scope':'/','display':'standalone','background_color':'#f6f6f7','theme_color':'#202020','icons':[{'src':f'/icons/icon-{s}.png','sizes':f'{s}x{s}','type':'image/png','purpose':'any'} for s in [192,512]]}
(out/'manifest.webmanifest').write_text(json.dumps(manifest))
if a.cloud_config:
 d=json.loads(a.cloud_config.read_text())
 if not re.fullmatch(r'https://[a-z0-9-]+\.supabase\.co',d.get('url','')) or not d.get('anon_key') or d['anon_key'].startswith('sb_secret_'):raise SystemExit('Invalid cloud config; public key only')
 if d.get('google_client_id') and not re.fullmatch(r'[\w.-]+\.apps\.googleusercontent\.com',d['google_client_id']):raise SystemExit('google_client_id is the client ID, not the secret')
 if d['anon_key'].count('.')==2:
  import base64
  if json.loads(base64.urlsafe_b64decode(d['anon_key'].split('.')[1]+'===')).get('role')!='anon':raise SystemExit('Never publish a privileged key')
 (out/'cloud-config.json').write_text(json.dumps({'url':d['url'],'anon_key':d['anon_key'],'email_signup':bool(d.get('email_signup')),'privacy':bool(d.get('operator') and d.get('contact')),'contact':d.get('contact',''),'legal':bool(d.get('operator') and d.get('contact') and d.get('address')),**({'google_client_id':d['google_client_id']} if d.get('google_client_id') else {})}))
 # These pages need a real name and contact, and the legal notice a postal address, so they only exist once those are filled in.
 if d.get('operator') and d.get('contact'):
  import html
  for name in ('privacy.html','rules.html',*(['legal.html'] if d.get('address') else [])):
   page=(ROOT/'web'/name).read_text(encoding='utf-8')
   for key in ('operator','contact','address'):page=page.replace('{{'+key+'}}',html.escape(d.get(key,'')).replace('\n','<br>'))
   (out/name).write_text(page,encoding='utf-8')
# A preview must not be mistaken for the real site.
if a.label:
 import html as escaper
 badge='<div style="position:fixed;left:50%;top:env(safe-area-inset-top);transform:translateX(-50%);z-index:99999;pointer-events:none;font:11px system-ui;padding:2px 8px;border-radius:0 0 8px 8px;background:#a1161f;color:#fff;white-space:nowrap">'+escaper.escape(a.label)+'</div>'
 for f in (out/'index.html',out/'workspace/index.html'):
  text=f.read_text(encoding='utf-8')
  if '</body>' not in text:raise SystemExit(f'{f.name}: no place for the preview label')
  f.write_text(text.replace('</body>',badge+'</body>',1),encoding='utf-8')
# Host header configuration for root deployment. WASM threads require cross-origin isolation.
# All locally bundled modules are self-hosted to avoid external document processing.
def security_headers():
 """Written last: inline scripts are allowed by their hash only, so text inside a document or a file name can never run as code."""
 import base64,hashlib
 inline=set()
 for f in out.rglob('*.html'):
  if f.relative_to(out).parts[0]=='office-editor':continue
  for m in re.finditer(r'<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>',f.read_text(encoding='utf-8',errors='ignore'),re.S):
   if 'json' not in m[1]:inline.add("'sha256-"+base64.b64encode(hashlib.sha256(m[2].encode()).digest()).decode()+"'")
 # Folio talks to its own account server only, not to any other project at the same provider.
 server=' '+json.loads(a.cloud_config.read_text())['url'] if a.cloud_config else ''
 def policy(scripts,connect):return f"  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' {scripts} blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob: data:{connect}; object-src 'none'; frame-src 'self' blob:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'\n"
 text='''/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
'''+policy(' '.join(sorted(inline)),server+' https://www.googleapis.com')+'''/office-editor/*
  ! Content-Security-Policy
'''+policy("'unsafe-inline'",'')+'''/sw.js
  Cache-Control: no-cache
/cloud-config.json
  Cache-Control: no-store
/downloads/*
  Content-Disposition: attachment
'''
 if max(map(len,text.splitlines()))>2000:raise SystemExit('A header is longer than Cloudflare allows')
 if a.label:text=text.replace('/*\n','/*\n  X-Robots-Tag: noindex\n',1)
 (out/'_headers').write_text(text)
# Ready-made apps, and the file that lets Android show the site without an address bar.
if a.apps:
 (out/'downloads').mkdir()
 for f in ('Folio.exe','Folio.apk'):shutil.copy2(a.apps/f,out/'downloads'/f)
 (out/'.well-known').mkdir();(out/'.well-known/assetlinks.json').write_text(json.dumps([{'relation':['delegate_permission/common.handle_all_urls'],'target':{'namespace':'android_app','package_name':'dev.folio.workspace','sha256_cert_fingerprints':[(ROOT/'apps/android/fingerprint.txt').read_text().strip()]}}]))
packs={}
def files_under(folder):return sorted(p for p in (out/folder).rglob('*') if p.is_file())
def add_pack(id,paths):
 if paths:packs[id]={'files':['/'+p.relative_to(out).as_posix() for p in paths],'bytes':sum(p.stat().st_size for p in paths)}
core=files_under('assets')+files_under('pdfjs-viewer')+files_under('workers')+files_under('images')+files_under('fonts')+[x for x in out.iterdir() if x.is_file() and x.name not in ('index.html','_headers','manifest.webmanifest','cloud-config.json','folio-source.zip','OPEN-SOURCE-LICENSES.txt','SOURCE-CODE.txt')]
add_pack('core',sorted(set(core)))
for id,folder in [('office','libreoffice-wasm'),('ocr','folio-ocr'),('advanced','folio-advanced')]:
 if (engine/folder).is_dir():
  if id=='office' and not all((engine/folder/f).is_file() for f in ['soffice.wasm.gz','soffice.data.gz','soffice.js','browser.worker.global.js','soffice.worker.js']):continue
  if id=='ocr' and not (engine/folder/'worker.min.js').is_file():continue
  if id=='advanced' and not (engine/folder/'pymupdf/dist/index.js').is_file():continue
  shutil.copytree(engine/folder,out/folder)
  if id=='advanced':
   # Its loader names each Python package. Two are newer here, see tools/fetch_engine.py.
   f=out/folder/'pymupdf/dist/index.js';text=f.read_text(encoding='utf-8')
   for name,old in [('pymupdf','pymupdf-1.26.3-cp313-none-pyodide_2025_0_wasm32.whl'),('fonttools','fonttools-4.56.0-py3-none-any.whl')]:
    wheel,=(out/folder/'pymupdf/assets').glob(name+'-*.whl')
    if text.count(old)!=1:raise SystemExit(f'{f.name}: {old} is not where it was, check the engine version')
    text=text.replace(old,wheel.name)
   f.write_text(text,encoding='utf-8')
  if id=='ocr':
   for f in (ROOT/'vendor/tessdata').glob('*.gz'):shutil.copy2(f,out/folder/'lang'/f.name)
  add_pack(id,files_under(folder))
if a.office_editor:
 shutil.copytree(a.office_editor,out/'office-editor')
 # The editor came with SheetJS 0.20.1, which a prepared table can freeze (CVE-2024-22363). BentoPDF has 0.20.3, as a module; here it becomes a plain script.
 f,=(out/'assets').glob('xlsx-D*.js');text=f.read_text(encoding='utf-8');start,end='var i={};i.version=`0.20.3`;',',tx={parse_xlscfb:';head,rest=text.partition(start)[::2];body,tail=rest.partition(end)[::2]
 if not rest or not tail or '\n' in head or head.count('import')!=2:raise SystemExit(f'{f.name}: not the expected SheetJS, check the engine version')
 (out/'office-editor/libs/sheetjs/xlsx.full.min.js').write_text('/*! SheetJS 0.20.3 (C) 2013-present SheetJS -- http://sheetjs.com, Apache-2.0 */\nvar XLSX=(()=>{var e=()=>{},r=e,t,n;'+start+body+end+tail.partition('};export{')[0]+'};tx.version=i.version;return tx})();\n',encoding='utf-8')
 # RequireJS 2.3.6 and Underscore 1.13.6 have published holes (CVE-2024-38999, CVE-2026-27601). An editor taken from the published site has the new ones already.
 for name,old,place in [('requirejs','RequireJS 2.3.6','requirejs/require.js'),('underscore','Underscore.js 1.13.6','underscore/underscore-min.js')]:
  f=out/'office-editor/web-apps/vendor'/place
  new=library(name,{'requirejs':'require.js','underscore':'underscore-umd-min.js'}[name]);was=f.read_text(encoding='utf-8')
  if old not in was and was!=new:raise SystemExit(f'{f.name}: not the expected version, check the Office editor')
  f.write_text(new,encoding='utf-8')
 for f in (engine/'folio-x2t').iterdir():shutil.copy2(f,out/'office-editor/sdkjs/common/wasm/x2t'/f.name)
 catalogue=out/'office-editor/sdkjs/common/AllFonts.js';text,gone=office_fonts.without(catalogue.read_text(encoding='utf-8'));catalogue.write_text(text,encoding='utf-8')
 for name in gone:(out/'office-editor/fonts'/name).unlink(missing_ok=True)
 # The project this build comes from hides ONLYOFFICE's logo. ONLYOFFICE asks for it to stay, so Folio shows it where it belongs, in the header and in About.
 editor=out/'office-editor';hidden='#header-logo, .brand-logo, .asc-about-office, #id-about-company-logo { display: none !important; }';screens=[editor/'web-apps/apps'/f'{k}editor/main/index.html' for k in ('document','spreadsheet','presentation')];shown='Folio shows the logo of ONLYOFFICE again, in the header and in About.\n'
 for f in [next(f for f in (editor/'assets').glob('document-*.js') if 'oo-local-chrome-css' in f.read_text(encoding='utf-8')),*screens]:
  text=f.read_text(encoding='utf-8')
  if hidden not in text and 'id-about-licensor-logo' not in text:raise SystemExit(f'{f.name}: the rules for the logo changed, check the Office editor')
  f.write_text(text.replace(hidden,''),encoding='utf-8')
 changes=editor/'FOLIO-CHANGES.txt';text=changes.read_text(encoding='utf-8');changes.write_text(text if shown in text else text+shown,encoding='utf-8')
 # Previews and tests get the editor from the published site, so they have to know every file as this build leaves it.
 known={}
 for line in (ROOT/'tools/parts.sha256').read_text().splitlines():
  sha,_,name=line.split('  ',2);known.setdefault(name,set()).add(sha)
 for name,right in known.items():
  if name.startswith('office-editor/') and hashlib.sha256((out/name).read_bytes()).hexdigest() not in right:raise SystemExit(f'{name}: add a line with its new checksum and size to tools/parts.sha256, or no preview can be built after publishing')
 add_pack('editor',files_under('office-editor'))
if a.photo_engine:
 shutil.copytree(a.photo_engine,out/'photo-engine');add_pack('photo',files_under('photo-engine'))
# Content hash per pack: engine downloads survive app updates that do not change them.
for pack in packs.values():
 h=hashlib.sha256()
 for name in pack['files']:h.update(name.encode());h.update(hashlib.sha256((out/name.lstrip('/')).read_bytes()).digest())
 pack['hash']=h.hexdigest()[:12]
# Static hosts often limit individual assets. Split oversized binary files into
# 8 MiB immutable chunks; the origin's service worker reassembles the original URL.
chunks={}
for id,pack in packs.items():
 updated=[]
 for name in pack['files']:
  f=out/name.lstrip('/')
  if f.stat().st_size<=20*1024*1024:updated.append(name);continue
  parts=[];byte_count=f.stat().st_size
  with f.open('rb') as stream:
   i=0
   while b:=stream.read(8*1024*1024):
    dest=f.with_name(f.name+f'.part{i:03d}');dest.write_bytes(b);parts.append('/'+dest.relative_to(out).as_posix());i+=1
  f.unlink();chunks[name]={'parts':parts,'bytes':byte_count,'type':'application/gzip' if name.endswith('.gz') else 'application/wasm' if name.endswith('.wasm') else 'application/octet-stream'};updated.extend(parts)
 pack['files']=updated
shell=['/workspace/index.html','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png','/pwa-catalog.json']+['/'+f.relative_to(out).as_posix() for f in sorted((out/'workspace').rglob('*')) if f.suffix in ('.js','.css','.docx','.pptx','.bin')]
# Cache namespace changes with all client source and engine metadata changes.
digest=hashlib.sha256()
for f in sorted((out/'workspace').rglob('*')):
 if f.is_file():digest.update(f.read_bytes())
digest.update(json.dumps(packs,sort_keys=True).encode())
security_headers();digest.update((out/'_headers').read_bytes())
cat={'apps':bool(a.apps),'version':'v14-'+digest.hexdigest()[:12],'packs':packs,'chunks':chunks,'shell':shell}
(out/'pwa-catalog.json').write_text(json.dumps(cat))
(out/'sw.js').write_text((ROOT/'pwa/sw-template.js').read_text().replace('__CATALOG__',json.dumps(cat)))
# The engines have to be the listed ones, so that an update can't bring back a library that was repaired here.
sys.path.insert(0,str(ROOT/'tools'));import engines;print('Checked:',engines.check(out))
print('Static output:',out,'files:',sum(1 for f in out.rglob('*') if f.is_file()),'MiB:',round(sum(f.stat().st_size for f in out.rglob('*') if f.is_file())/2**20,1))
for id,p in packs.items():print(id,round(p['bytes']/2**20,1),'MiB')
