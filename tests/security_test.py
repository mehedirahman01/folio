"""Hostile files: names and contents that try to run code must stay text, in every tool page.
Usage: security_test.py folio | headers | pages N/M   (parts are independent and can run side by side). FOLIO_URL points to a build."""
import io, os, re, sys, zipfile, urllib.request
from playwright.sync_api import sync_playwright
URL=os.getenv('FOLIO_URL','http://127.0.0.1:8898')
MARK='folio-attack'
TAG=f"<img src={MARK} onerror=\"console.log('{MARK}')\">"
NAME=f"<img src={MARK} onerror=console.log('{MARK}')>"   # allowed as a file name on Mac and Linux, and in a transfer
def pdf():
    from pypdf import PdfWriter
    from pypdf.actions import JavaScript
    w=PdfWriter();w.add_blank_page(300,300);w.add_metadata({'/Title':TAG,'/Author':TAG,'/Subject':TAG});w.add_outline_item(TAG,0);w.add_attachment(NAME+'.txt',b'x');w.add_open_action(JavaScript(f"console.println('{MARK}')"))
    b=io.BytesIO();w.write(b);return b.getvalue()
def docx():
    from docx import Document
    d=Document();d.add_paragraph(TAG);d.core_properties.title=TAG;b=io.BytesIO();d.save(b);return b.getvalue()
def xlsx():
    from openpyxl import Workbook
    w=Workbook();w.active.title='A&B <b>';w.active['A1']=TAG;w.active['A2']='=1+1';w.active['A3']=f'=HYPERLINK("javascript:console.log(\'{MARK}\')","x")';b=io.BytesIO();w.save(b);return b.getvalue()
def png():
    from PIL import Image
    b=io.BytesIO();Image.new('RGB',(40,40),'red').save(b,'PNG');return b.getvalue()
def epub():
    b=io.BytesIO();z=zipfile.ZipFile(b,'w');z.writestr('mimetype','application/epub+zip');z.writestr('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');z.writestr('c.opf','<package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata/><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>');z.writestr('a.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><p>x</p>'+f'<script>console.log("{MARK}")</script></body></html>');z.close();return b.getvalue()
text=lambda s:lambda:s.encode()
FILES={'pdf':pdf,'docx':docx,'xlsx':xlsx,'png':png,'epub':epub,
 'md':text(f"# Hi\n\n{TAG}\n\n<script>console.log('{MARK}')</script>\n\n[x](javascript:console.log('{MARK}'))"),
 'html':text(f"<p>x</p>{TAG}<script>console.log('{MARK}')</script>"),'txt':text(TAG),'csv':text(f'a,b\n"{TAG.replace(chr(34),chr(34)*2)}",2\n'),
 'json':text('{"a":"<img src=x onerror=console.log(\'%s\')>"}'%MARK),'xml':text(f"<a><![CDATA[{TAG}]]></a>"),
 'svg':text(f"<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' onload=\"console.log('{MARK}')\"><script>console.log('{MARK}')</script><rect width='9' height='9'/></svg>"),
 'eml':text(f"From: {TAG} <a@b.c>\nTo: d@e.f\nSubject: {TAG}\nMIME-Version: 1.0\nContent-Type: text/html\n\n<p>hi</p>{TAG}<script>console.log('{MARK}')</script>")}
def watch(p):
    p.ran=[];p.blocked=[];p.injected=[]
    def said(m):
        t=m.text
        if t.strip()==MARK:p.ran.append(p.url)
        elif 'Content Security Policy' in t:p.blocked.append(t[:260])
    p.on('console',said);p.on('request',lambda r:p.injected.append(r.url) if r.url.endswith('/'+MARK) else None);p.on('dialog',lambda d:d.dismiss())
    return p
def browser(pw):return pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
def pages(pw,part):
    n,m=map(int,part.split('/'));names=sorted(set(re.findall(r'\["([a-z0-9-]+)", "',open(os.path.join(os.path.dirname(__file__),'../web/tool-directory.js')).read())))[n-1::m]
    b=browser(pw);c=b.new_context();ran=[];blocked={};injected=[];fed=0
    for name in names:
        p=watch(c.new_page())
        try:
            p.goto(f'{URL}/{name}.html',wait_until='load',timeout=20000);p.wait_for_timeout(500)
            box=p.locator('input[type=file]').first
            if box.count():
                accept=(box.get_attribute('accept') or '.pdf').lower();ext=next((e for e in FILES if '.'+e in accept),'png' if 'image' in accept or re.search('jpe?g|webp|bmp|tif',accept) else 'pdf')
                box.set_input_files([{'name':NAME+'.'+ext,'mimeType':{'pdf':'application/pdf','png':'image/png','svg':'image/svg+xml'}.get(ext,'text/plain'),'buffer':FILES[ext]()}]);fed+=1
                p.wait_for_timeout(1200);go=p.locator('#process-btn:visible')
                if go.count() and go.first.is_enabled():go.first.click(timeout=2000);p.wait_for_timeout(1500)
        except Exception as e:print('   ',name,str(e).split('\n')[0][:120])
        ran+=[name]*bool(p.ran);injected+=[name]*bool(p.injected)
        if p.blocked:blocked[name]=p.blocked[:2]
        p.close()
    for k,v in blocked.items():print('   blocked by the page rules in',k,v)
    if injected:print('   a file name or content became markup in',injected)
    assert not ran,('code from a file ran in',ran);print(f'ok  {len(names)} tool pages, {fed} fed with a hostile file: nothing ran')
def folio(pw):
    b=browser(pw);c=b.new_context();p=watch(c.new_page());p.goto(URL+'/workspace/');p.wait_for_function('navigator.serviceWorker.controller !== null')
    import base64
    assert 'refused'==p.evaluate("n=>storeFile(n,new Blob(['x'])).then(()=>'stored',()=>'refused')",NAME+'.txt'),'such a name must be refused'
    for ext in ('pdf','docx','xlsx','png','csv','md','html','svg','txt','json'):
        p.evaluate("([n,b])=>storeFile(n,new Blob([Uint8Array.from(atob(b),x=>x.charCodeAt(0))]))",['&lt;img src=x&gt; '+chr(39)+' & '+ext+'.'+ext,base64.b64encode(FILES[ext]()).decode()])
    p.evaluate('refresh()')
    for page in ('home','files','documents','tools','share','account'):
        try:p.evaluate("n=>show(n)",page);p.wait_for_timeout(500)
        except Exception:pass
    paths=p.evaluate("state.files.map(f=>f.path)");assert len(paths)==10,paths
    for path in paths:
        p.evaluate("path=>openPreview(state.files.find(f=>f.path===path))",path);p.wait_for_timeout(1200)
        p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    p.evaluate("toast('%s')"%NAME.replace("'","\\'"));p.wait_for_timeout(300)
    assert not p.ran,p.ran;assert not p.injected,p.injected;print('ok  ten hostile files listed and opened in Folio: shown as text',p.blocked[:2])
def headers(pw):
    get=lambda path:urllib.request.urlopen(URL+path).headers.get('Content-Security-Policy') or ''
    main=get('/workspace/');office=get('/office-editor/editor.html') or get('/office-editor/editor')
    script=re.search('script-src [^;]*',main)[0];assert "'unsafe-inline'" not in script,script
    connect=re.search('connect-src [^;]*',main)[0];assert '*' not in connect and re.search(r'https://[a-z0-9-]+\.supabase\.co',connect),connect
    assert 'supabase' not in office and "script-src 'self'" in office and office.count('script-src')==1,office
    p=browser(pw).new_page();p.goto(URL+'/workspace/')
    assert p.evaluate("fetch('https://example.supabase.co/').then(()=>'sent',e=>'refused')")=='refused'
    print('ok  no inline code, and data can only go to the own account server, Google Drive and the link service')
with sync_playwright() as pw:
    part=sys.argv[1];pages(pw,sys.argv[2]) if part=='pages' else {'folio':folio,'headers':headers}[part](pw)
