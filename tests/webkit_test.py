"""Safari-engine check using WebKitGTK (Ubuntu: apt install webkit2gtk-driver xvfb; pip install selenium).
Shares Safari's rendering engine, but is not a substitute for testing on an iPhone. Run under xvfb-run."""
import base64, glob, io, os, time
from PIL import Image, ImageDraw
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
SHOTS = os.getenv('FOLIO_SHOTS', '/tmp')
exif = Image.Exif(); exif[0x0112] = 6; out = io.BytesIO(); Image.new('RGB', (400, 200), 'red').save(out, 'JPEG', exif=exif)
o = Options(); o.binary_location = glob.glob('/usr/lib/*/webkit2gtk*/MiniBrowser')[0]; o.add_argument('--automation')
d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); d.set_script_timeout(60)
JS = """const [b,cb]=arguments;(async()=>{const f=new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'p.jpg',{type:'image/jpeg'}),{PDFDocument}=await pdfLib(),R={};
const run=async(k,fn)=>{try{R[k]=await fn()}catch(e){R[k]='ERROR '+e.message}};
await run('upright photo',async()=>{const r=await executeNative('image-to-pdf',[f],{},()=>{}),s=(await PDFDocument.load(await r[0].blob.arrayBuffer())).getPage(0).getSize();return s.width===200&&s.height===400});
await run('grayscale',async()=>{const c=await scanCanvas(f,null,{enhance:'gray'}),p=c.getContext('2d').getImageData(5,5,1,1).data;return p[0]===p[1]&&p[1]===p[2]});
const doc=await PDFDocument.create();doc.addPage([300,300]);doc.addPage([300,300]);const pdf=new File([await doc.save()],'a.pdf',{type:'application/pdf'});
for(const [id,o,n] of [['merge-pdf',{},2],['rotate-pdf',{rotation:90},1],['split-pdf',{pages:'2'},1],['compress-pdf',{level:'medium'},1],['protect-pdf',{password:'x'},1],['pdf-to-jpg',{quality:1},1],['add-watermark',{text:'পরীক্ষা'},1]])await run(id,async()=>(await executeNative(id,Array(n).fill(pdf),o,()=>{})).every(x=>x.blob.size>0));
await run('library',async()=>{const r=await storeFile('a.pdf',pdf);await localManage(new URLSearchParams({action:'trash',path:r.path}));const [t]=await listStore('trash');await localManage(new URLSearchParams({action:'restore',id:t.id}));return (await localFile(r.path)).blob.size===pdf.size&&(await browserState()).files[0].size===pdf.size});
await run('scan: edges, flattening and shadows',async()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#4a3a2d';x.fillRect(0,0,900,1200);x.beginPath();x.moveTo(160,190);x.lineTo(740,150);x.lineTo(830,1030);x.lineTo(80,1070);x.closePath();const g=x.createLinearGradient(0,0,900,1200);g.addColorStop(0,'#777');g.addColorStop(1,'#eee');x.fillStyle=g;x.fill();x.fillStyle='#111';for(let i=0;i<9;i++)x.fillRect(240,300+i*70,380,14);
 const r=detectPage(c),want=[[160,190],[740,150],[830,1030],[80,1070]];if(!r.sure||r.quad.some(([u,v],i)=>Math.hypot(u*900-want[i][0],v*1200-want[i][1])>18))return JSON.stringify(r);const o=applyFilter(warpPage(c,r.quad,900),'auto'),d=o.getContext('2d'),at=(u,v)=>d.getImageData(o.width*u,o.height*v,1,1).data[1];return at(.05,.05)>230&&at(.95,.95)>230&&at(.05,.95)>230});
return R})().then(cb,e=>cb({fatal:e.message}))"""
try:
    d.get(os.environ['FOLIO_URL'] + '/workspace/'); time.sleep(3); d.refresh(); time.sleep(2)
    assert d.execute_script("return document.querySelector('h1').textContent") == 'Folio'; print('ok  opens on a second visit')
    r = d.execute_async_script(JS, base64.b64encode(out.getvalue()).decode())
    for k, v in r.items(): print('ok ' if v is True else 'FAIL', k, '' if v is True else v)
    assert all(v is True for v in r.values())
    # The face finder needs the graphics part of the browser, where Safari's engine differs most.
    r = d.execute_async_script("const [b,cb]=arguments;(async()=>{const blob=new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:'image/jpeg'});await openOfficialPhoto({name:'me.jpg',path:'me.jpg',size:blob.size,blob},'europe');const t=document.querySelector('.photo-report').innerText;document.querySelector('.photo-studio').remove();return t})().then(cb,e=>cb(e.message))", base64.b64encode(open(os.path.dirname(os.path.abspath(__file__)) + '/data/portrait-nasa-public-domain.jpg', 'rb').read()).decode())
    assert 'Eyes are level' in r and 'replaced by Folio' in r, r; print('ok  official photo: face found, aligned, background replaced')
    # The two editors: text drawn without a font server, edits exported back to Folio.
    d.set_window_size(400, 860); d.execute_async_script("""const cb=arguments[0];(async()=>{window.outs=[];addEventListener('message',e=>{if(e.data?.kind==='folio-output')outs.push(e.data)});const {PDFDocument}=await pdfLib(),l=await asset('es-CPD-7Unk.js'),x=await PDFDocument.create(),f=await x.embedFont(l.y.Helvetica);x.addPage([595,842]).drawText('Lecture notes',{x:60,y:640,size:60,font:f});window.doc=new File([await x.save()],'notes.pdf',{type:'application/pdf'});openTool('edit-pdf','Edit PDF',[doc])})().then(cb,cb)""")
    def until(js, what, limit=40):
        end = time.time() + limit
        while time.time() < end:
            if d.execute_script('return ' + js): return
            time.sleep(.5)
        d.save_screenshot(SHOTS + '/folio-webkit-fail.png'); raise AssertionError(what + '. On the page: ' + d.execute_script("const t=x=>(x?.body?.innerText||'').replace(/\\s+/g,' ').slice(-600);let f;try{f=t(frame.contentDocument)}catch(e){f=e.message}return t(document)+' | in the tool: '+f+' | results: '+(window.outs||[]).length+' | errors: '+(window.said||[]).join(' // ').slice(0,1500)"))
    until("!!frame.contentDocument.querySelector('#download-edited-pdf:not(.hidden)')", 'Edit PDF did not open the file');     # The page appears some seconds after the toolbar; the grey "Loading" text is lighter than this limit.
    for _ in range(20):
        time.sleep(1.5); d.save_screenshot(SHOTS + '/folio-webkit-edit.png'); shot = Image.open(SHOTS + '/folio-webkit-edit.png').convert('L'); w, h = shot.size
        if sum(shot.crop((int(w * .15), int(h * .3), int(w * .85), int(h * .6))).histogram()[:60]) > 60: break
    else: raise AssertionError('Edit PDF page text is missing')
    fits = d.execute_script("return frame.getBoundingClientRect().bottom<=innerHeight+1&&getComputedStyle(document.querySelector('.pwa-bottom')).display==='none'"); assert fits, 'the tool sits under the phone navigation'
    d.execute_script("const w=frame.contentWindow;window.said=[];w.console.error=(...a)=>{window.said.push(a.map(x=>x?.stack?x+' '+x.stack:x?.reason?JSON.stringify(x):String(x)).join(' '));}"); d.execute_script("frame.contentDocument.querySelector('#download-edited-pdf').click()"); until("outs.length>0&&outs[0].blob.size>500", 'Edit PDF did not export'); print('ok  Edit PDF draws, fits and exports')
    d.execute_script("outs.length=0;openTool('edit-pdf','Edit PDF',[doc])"); time.sleep(.2); until("!!frame.contentDocument?.querySelector('#download-edited-pdf:not(.hidden)')", 'Edit PDF did not open again')
    d.execute_script("frame.contentDocument.querySelector('#download-edited-pdf').click()"); until("outs.length>0&&outs[0].blob.size>500", 'Edit PDF did not export right after opening'); print('ok  Edit PDF exports when tapped before the page appears')
    d.execute_script("outs.length=0;[...document.querySelectorAll('#edit-modes button')].find(b=>b.textContent==='Change text').click()"); until("!!frame.contentDocument.querySelector('.para-box')", 'Edit text did not open the file'); time.sleep(1); d.save_screenshot(SHOTS + '/folio-webkit-text.png')
    d.execute_script("frame.contentDocument.querySelector('#save').click()"); until("outs.length>0&&outs[0].blob.size>500", 'Edit text did not export'); print('ok  Edit text opens and exports')
    # The phone scan flow, with a draft that survives a reload.
    photo = Image.new('RGB', (900, 1200), (70, 56, 44)); draw = ImageDraw.Draw(photo); draw.polygon([(160, 190), (740, 150), (830, 1030), (80, 1070)], fill=(225, 222, 215)); [draw.rectangle([240, 300 + i * 70, 620, 314 + i * 70], fill=(20, 20, 20)) for i in range(9)]; out = io.BytesIO(); photo.save(out, 'JPEG')
    d.execute_script("show('scan');const f=new File([Uint8Array.from(atob(arguments[0]),c=>c.charCodeAt(0))],'p.jpg',{type:'image/jpeg'});scanFlow.open([f,f])", base64.b64encode(out.getvalue()).decode())
    until("document.querySelectorAll('.scan-card').length===2", 'photos did not become pages'); time.sleep(1); d.save_screenshot(SHOTS + '/folio-webkit-scan.png'); d.refresh(); time.sleep(2); d.execute_script("show('scan')"); until("document.querySelectorAll('.scan-card').length===2", 'the draft was lost')
    d.execute_script("[...document.querySelectorAll('button')].find(b=>b.textContent==='Create PDF').click()"); until("!!document.querySelector('.native-results')", 'the scan was not created'); print('ok  scan flow: two photos, draft after reload, PDF')
finally: d.quit()
