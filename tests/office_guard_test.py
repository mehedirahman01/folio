"""A stalled Office converter must be restarted and the document finished.
Usage: office_guard_test.py convert|init|page|always|crash|start|slowstart|unknown|unreadable|trial|thread   (each runs on its own, so they can run side by side)"""
import base64, io, os, sys, time
from docx import Document
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
case=sys.argv[1]
swallow={'convert':"['convert',1]",'init':"['init',1]",'page':"['convert',1]",'always':"['convert',99]",'crash':"['convert',1]",'start':"['init',1]",'slowstart':"['init',1]",'unknown':"['convert',1]",'unreadable':"['convert',99]",'trial':"['convert',2]",'thread':"['none',0]"}[case]
d=Document();d.add_paragraph('Folio guard proof');f=io.BytesIO();d.save(f);data=f.getvalue()
STALL="(()=>{const [type,times]=%s;let left=times;const post=Worker.prototype.postMessage;window.stalls=0;Worker.prototype.postMessage=function(m,...r){if(m?.type===type&&(type!=='convert'||(m.inputData.length<2000)===TINY)&&left>0){left--;window.stalls++;CRASH;return}return post.call(this,m,...r)}})()"%swallow
# What the engine says when it breaks at work, while it starts, when its first file loads too slowly, with words nobody has seen yet, and when only the document is at fault.
SAID={'crash':'unwind','start':'Failed to initialize LibreOfficeKit: unwind','slowstart':'Worker load timeout','unknown':'null function or function signature mismatch','unreadable':'Failed to load document'}.get(case)
STALL=STALL.replace('TINY',str(case=='trial').lower())  # Folio tries every fresh engine with a tiny file before the person's document.
STALL=STALL.replace('CRASH',"this.dispatchEvent(new MessageEvent('message',{data:{type:'error',id:m.id,error:'%s'}}))"%SAID if SAID else '0')
def text(b):return ' '.join(p.extract_text() for p in PdfReader(io.BytesIO(b)).pages)
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=br.new_context();page=ctx.new_page();url=os.getenv('FOLIO_URL','http://127.0.0.1:8898')
 errors=[];heard=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:'sent an error' in m.text and heard.append(m.text))
 if case=='thread':
  # One helper thread of the real engine breaks once, inside the engine's own code.
  left=[1];start_="try{invokeEntryPoint(msgData.start_routine,msgData.arg)}"
  def engine(route):
   r=route.fetch();code=r.text();assert code.count(start_)==1;route.fulfill(response=r,body=code.replace(start_,"{const x=new XMLHttpRequest();x.open('GET','/break-now?'+workerID,false);x.send();if(x.responseText==='yes')throw new WebAssembly.Exception(new WebAssembly.Tag({parameters:[]}),[])}"+start_))
  def now(route):
   yes=route.request.url.endswith('?'+os.getenv('BREAK_THREAD','2')) and left[0]>0;left[0]-=yes;route.fulfill(status=200,content_type='text/plain',body='yes' if yes else 'no')
  ctx.route('**/libreoffice-wasm/soffice.js*',engine);ctx.route('**/break-now*',now)
 page.goto(url+'/workspace/');page.wait_for_function('navigator.serviceWorker.controller !== null');page.evaluate("installBrowserPack('office')")
 if case!='page':
  page.evaluate(STALL)
  if case=='always':page.clock.install()
  start=time.time()
  run="""async b=>{const f=new File([Uint8Array.from(atob(b),x=>x.charCodeAt(0))],'t.docx');const o=await officeBytes(f);const u=new Uint8Array(await o.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}"""
  if case=='always':
   page.evaluate("b=>{window.outcome=null;(%s)(b).then(()=>outcome='done',e=>outcome=e.message)}"%run,base64.b64encode(data).decode())
   for n in (1,2,3):
    page.wait_for_function('n=>stalls===n',arg=n,timeout=60000);page.clock.fast_forward(601000)
   page.wait_for_function('outcome!==null',timeout=20000);said=page.evaluate('outcome');assert 'stopped working' in said,said
   print('ok  gives up with a message after three tries:',said)
  elif case=='unreadable':
   said=page.evaluate("b=>(%s)(b).then(()=>'made',e=>e.message)"%run,base64.b64encode(data).decode());assert SAID in said and page.evaluate('stalls')==1,(said,page.evaluate('stalls'))
   print('ok  a document that cannot be read is said to be so at once, without starting again:',said)
  else:
   out=page.evaluate(run,base64.b64encode(data).decode())
   if case!='thread':assert page.evaluate('stalls')==(2 if case=='trial' else 1)
   assert 'Folio guard proof' in text(base64.b64decode(out))
   if case=='thread':
    # Exactly what the engine lets out when it breaks. launch_test.py convert accepts these words, and only together with the engine's own report.
    page.wait_for_timeout(500);assert left[0]==0 and len(heard)==1 and errors[:1]==['Exception'] and errors==['Exception','ErrorEvent','null'][:len(errors)],(left,heard,errors)
   print('ok ',case,'stall recovered in',round(time.time()-start),'s')
 else:
  page.goto(url+'/odt-to-pdf.html')
  page.evaluate(STALL);page.wait_for_timeout(1500)
  start=time.time()
  page.evaluate("window.made=[];const m=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{if(b.type==='application/pdf')made.push(b);return m(b)};0")
  page.locator('#file-input').set_input_files({'name':'t.odt','mimeType':'application/vnd.oasis.opendocument.text','buffer':data})
  page.locator('#process-btn').click();page.wait_for_function('made.length>0',timeout=80000)
  assert page.evaluate('stalls')==1
  print('ok  stall inside a bundled page recovered in',round(time.time()-start),'s')
 br.close()
print('PASS',case)
