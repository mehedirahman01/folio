"""Actual offline LibreOffice WASM conversions. Requires playwright, pypdf, python-docx, openpyxl, python-pptx."""
import io, os, base64
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches
d=Document();d.add_paragraph('Folio Word proof');a=io.BytesIO();d.save(a)
w=Workbook();w.active['A1']='Folio Excel proof';b=io.BytesIO();w.save(b)
p=Presentation();s=p.slides.add_slide(p.slide_layouts[6]);s.shapes.add_textbox(Inches(1), Inches(1), Inches(7), Inches(1)).text='Folio PowerPoint proof';c=io.BytesIO();p.save(c)
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=br.new_context()
 page=ctx.new_page();page.on('pageerror',lambda e: print('ERROR',e,flush=True))
 page.goto(os.getenv('FOLIO_URL','http://127.0.0.1:8898')+'/workspace/')
 page.wait_for_function('navigator.serviceWorker.controller !== null')
 page.evaluate("installBrowserPack('office')")
 print('Office module installed',flush=True)
 # preload core dependencies in addition to the optional Office module
 page.evaluate("installBrowserPack('core')")
 ctx.set_offline(True)
 page.reload()
 for name,fixture,proof in [('test.docx',a,'Folio Word proof'),('test.xlsx',b,'Folio Excel proof'),('test.pptx',c,'Folio PowerPoint proof')]:
  result=page.evaluate("""async ([name,b64])=>{const f=new File([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],name);const blob=await officeBytes(f,console.log);const buf=new Uint8Array(await blob.arrayBuffer());let str='';for(const x of buf)str+=String.fromCharCode(x);return btoa(str)}""",[name,base64.b64encode(fixture.getvalue()).decode()])
  r=PdfReader(io.BytesIO(base64.b64decode(result)));assert proof in ' '.join(x.extract_text() for x in r.pages)
  print('Offline conversion PASS',name,flush=True)
 br.close()
