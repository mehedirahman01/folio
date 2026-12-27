"""Static PWA browser test, no Python API or actual external account."""
import os,io,json,zipfile,tempfile,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
BASE=os.getenv('FOLIO_URL','http://127.0.0.1:8898')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2)
 page=c.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
 page.goto(BASE+'/workspace/')
 page.get_by_role('heading',name='Folio',exact=True).wait_for()
 page.wait_for_function('navigator.serviceWorker.controller !== null',timeout=30000)
 assert page.evaluate('crossOriginIsolated')
 page.locator('#import-input').set_input_files({'name':'test.txt','mimeType':'text/plain','buffer':b'hello offline'})
 page.wait_for_function('state.files.some(f=>f.name==="test.txt")')
 page.locator('.pwa-bottom button[data-view="library"]').click()
 page.get_by_text('test.txt',exact=True).first.wait_for()
 page.screenshot(path='/tmp/folio-pwa-mobile.png',full_page=True)
 print('Mobile layout and import OK',flush=True)
 result=page.evaluate("""async()=>{
  const {PDFDocument}=await pdfLib();const d=await PDFDocument.create();d.addPage([200,300]);const data=await d.save();
  const a=new File([data],'one.pdf',{type:'application/pdf'}),b=new File([data],'two.pdf',{type:'application/pdf'});
  await storeFile('one.pdf',a);await storeFile('two.pdf',b);
  const merged=(await executeNative('merge-pdf',[a,b],{},()=>{}))[0];
  const output=await PDFDocument.load(await merged.blob.arrayBuffer());await storeFile('merged.pdf',merged.blob);
  const rotated=(await executeNative('rotate-pdf',[a],{rotation:90,pages:''},()=>{}))[0];
  const rot=await PDFDocument.load(await rotated.blob.arrayBuffer());
  await localManage(new URLSearchParams({action:'trash',path:'two.pdf'}));const trash=await listStore('trash');await localManage(new URLSearchParams({action:'restore',id:trash[0].id}));
  return {pages:output.getPageCount(),rotation:rot.getPage(0).getRotation().angle,restored:!!await getStore('files','two.pdf')}
 }""")
 assert result=={'pages':2,'rotation':90,'restored':True},result
 print('Actual local PDF merge/rotation and recoverable trash OK',flush=True)
 # Create genuine OOXML docx via fixture (minimal XML package sufficient for bounded editor).
 docx=io.BytesIO()
 with zipfile.ZipFile(docx,'w',zipfile.ZIP_DEFLATED) as z:
  z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
  z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Original text</w:t></w:r></w:p></w:body></w:document>')
 doc64=base64.b64encode(docx.getvalue()).decode()
 info=page.evaluate("""async b64=>{const b=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))]);await storeFile('class.docx',b);const f=await localFile('class.docx'),p=await browserOfficePreview(f),fields=await browserOfficeFields(f);const saved=await browserOfficeSave(f,{digest:fields.digest,changes:{'0':'Edited text'}});return {old:p.sections[0].lines[0],new:(await browserOfficePreview(await localFile(saved.path))).sections[0].lines[0]}}""",doc64)
 assert info=={'old':'Original text','new':'Edited text'},info
 print('OOXML preview and edit-copy OK',flush=True)
 img=Image.new('RGB',(140,200),'white');im=io.BytesIO();img.save(im,'PNG')
 pages=page.evaluate("""async b64=>{const f=new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],'scan.png',{type:'image/png'});const r=await executeNative('image-to-pdf',[f],{enhance:'bw'},()=>{});const {PDFDocument}=await pdfLib();return (await PDFDocument.load(await r[0].blob.arrayBuffer())).getPageCount()}""",base64.b64encode(im.getvalue()).decode());assert pages==1
 print('Image enhancement and image-to-PDF OK',flush=True)
 # Simulate offline after explicitly downloading all core files.
 page.evaluate("installBrowserPack('core')",timeout=120000) if False else page.evaluate("installBrowserPack('core')")
 assert page.evaluate("packState('core').then(x=>x.installed)")
 print('Core module cache downloaded',flush=True)
 c.set_offline(True)
 page.reload(wait_until='load')
 page.wait_for_function('state.files.some(f=>f.name==="merged.pdf")')
 assert page.evaluate("""async()=>{const {PDFDocument}=await pdfLib(),x=await localFile('merged.pdf');const r=await executeNative('split-pdf',[new File([x.blob],'merged.pdf')],{pages:'1'},()=>{});return (await PDFDocument.load(await r[0].blob.arrayBuffer())).getPageCount()}""")==1
 print('Offline reload, IndexedDB persistence and new PDF processing OK',flush=True)
 c.set_offline(False)
 page.locator('.pwa-bottom button[data-view="shared"],.pwa-bottom button[data-view="share"]').click()
 page.get_by_role('heading',name='Share',exact=True).wait_for()
 assert page.get_by_role('button',name='Send a file').is_visible()
 assert not errors,errors
 b.close()
