"""Release checks for the built site. Usage: launch_test.py [pages] [tools] [cloud] [sealed] [links] [advanced] [preview] [editing_desktop] [editing_phone] [look] [scan] [options] [phone] [excel] [everyday] [results] [unfinished] [convert] [choose] [modes]  (default: all)
Set FOLIO_URL to `wrangler pages dev` output: the bundled Python server does not reproduce host redirects."""
import urllib.request
import base64, hashlib, io, json, os, re, sys, time
from urllib.parse import urlparse, parse_qs
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright
BASE = os.getenv('FOLIO_URL', 'http://127.0.0.1:8788')
SHOTS = os.getenv('FOLIO_SHOTS', '/tmp')
PICK = sys.argv[1:] or ['pages', 'tools', 'cloud', 'sealed', 'links', 'damaged', 'sync', 'report', 'back', 'advanced', 'preview', 'editing_desktop', 'editing_phone', 'look', 'scan', 'options', 'phone', 'excel', 'everyday', 'opening', 'results', 'unfinished', 'convert', 'choose', 'modes']
def ok(what): print('ok ', what, flush=True)
def b64(image, fmt='PNG', **kw):
    out = io.BytesIO(); image.save(out, fmt, **kw); return base64.b64encode(out.getvalue()).decode()
def open_app(ctx):
    page = ctx.new_page(); page.errors = []; page.on('pageerror', lambda e: 'Transition was' in str(e) or page.errors.append(str(e)))  # A page change that skips its fade is not a fault.
    page.prompts = []; page.on('dialog', lambda d: (page.prompts.append(d.message), d.accept('pw')) if d.type == 'prompt' else d.accept())
    page.goto(BASE + '/workspace/'); page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000)
    page.evaluate("""()=>{window.mk=(b,n,t)=>new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n,{type:t});
      window.blank=async(n,name)=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([595,842]);return new File([await d.save()],name,{type:'application/pdf'})}}""")
    return page
def pages(browser):
    ctx = browser.new_context(); page = open_app(ctx)
    for path in ['/workspace/', '/workspace', '/', '/workspace/index.html']:
        page.goto(BASE + path); page.get_by_role('heading', name='Folio', exact=True).wait_for(timeout=10000)
    ok('app opens again after the offline worker is active')
    page.evaluate("installBrowserPack('core')"); ctx.set_offline(True)
    page.reload(); page.get_by_role('heading', name='Folio', exact=True).wait_for(timeout=10000)
    for path in ['/rotate-pdf.html', '/rotate-pdf']:
        page.goto(BASE + path); page.get_by_role('heading', name='Rotate PDF').first.wait_for(timeout=10000)
    ctx.set_offline(False); page.goto(BASE + '/workspace/'); ok('app and advanced pages open offline')
    page.evaluate("async()=>{await caches.open('folio-pack-old-core');await caches.open('folio-shell-old');const r=await navigator.serviceWorker.getRegistration();await r.unregister();return 1}")
    page.goto(BASE + '/workspace/'); page.wait_for_timeout(1500); page.reload()
    page.wait_for_function("caches.keys().then(names=>!names.some(n=>n.includes('old')))", timeout=10000)
    assert page.evaluate("packState('core').then(x=>x.installed)"); ok('an update removes old caches and keeps downloaded engines')
    r = page.request.get(BASE + '/folio-source.zip'); assert r.ok and r.body()[:2] == b'PK'; ok('source download is offered')
    ctx.close()
def tools(browser):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); page = open_app(ctx)
    exif = Image.Exif(); exif[0x0112] = 6
    photo = Image.new('RGB', (400, 200), 'white'); ImageDraw.Draw(photo).rectangle([0, 0, 199, 199], fill='red')
    size = page.evaluate("""async b=>{const r=await executeNative('image-to-pdf',[mk(b,'p.jpg','image/jpeg')],{},()=>{});const {PDFDocument}=await pdfLib();const s=(await PDFDocument.load(await r[0].blob.arrayBuffer())).getPage(0).getSize();
      let px;await rasterPages(new File([r[0].blob],'x.pdf'),'',1,async c=>{const g=c.getContext('2d');px=[[...g.getImageData(c.width/2,20,1,1).data],[...g.getImageData(c.width/2,c.height-20,1,1).data]]});return [s.width,s.height,px]}""", b64(photo, 'JPEG', exif=exif, quality=95))
    assert size[:2] == [200, 400] and size[2][0][1] < 40 and size[2][1][1] > 215, size; ok('rotated phone photo comes out upright')
    grey = page.evaluate("""async b=>{const f=mk(b,'p.png','image/png');const c=await scanCanvas(f,null,{enhance:'gray'});return [...c.getContext('2d').getImageData(10,10,1,1).data]}""", b64(photo))
    assert grey[0] == grey[1] == grey[2], grey; ok('enhancement works without canvas filters')
    big = Image.effect_noise((4032, 3024), 40).convert('RGB')
    n = page.evaluate("async b=>{const f=mk(b,'b.jpg','image/jpeg');const r=await executeNative('image-to-pdf',[f],{enhance:'bw'},()=>{});return [f.size,r[0].blob.size]}", b64(big, 'JPEG', quality=85))
    assert n[1] < n[0] * 1.2, n; ok('12 MP enhanced scan: %.1f MB in, %.1f MB out' % (n[0] / 1e6, n[1] / 1e6))
    for tool, opts in [('compress-pdf', {'level': 'medium'}), ('crop-pdf', {'margin': 12}), ('add-watermark', {'text': 'Draft'}), ('add-watermark', {'text': 'পরীক্ষা'}), ('add-watermark', {'text': '你好', 'layout': 'tiled', 'angle': 45}), ('sign-pdf', {'text': 'Zoë'}), ('protect-pdf', {'password': 'pw'}), ('pdf-to-jpg', {'quality': 1}), ('organize-pdf', {'pages': '2,1'})]:
        got = page.evaluate("async([id,o])=>{const r=await executeNative(id,[await blank(2,'s.pdf')],o,()=>{});return r.map(x=>x.blob.size)}", [tool, opts]); assert all(got), (tool, got)
    ok('compress, crop, watermark, sign, protect, to JPG, organize; including Bengali and Chinese text')
    page.locator('.pwa-bottom button[data-view="scan"]').click()
    assert page.locator('#scan-input').get_attribute('capture') is None and page.locator('#camera-input').get_attribute('capture') == 'environment'
    page.locator('#scan-input').set_input_files([{'name': n + '.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(b64(photo))} for n in 'ab'])
    page.get_by_label('File name').fill('images_to_pdf'); page.get_by_role('button', name='Create PDF').click(); page.get_by_role('button', name='Save in Folio').last.click(); page.get_by_text('Saved images_to_pdf.pdf').wait_for(); ok('scan flow: pick two photos, create and save a PDF')
    page.locator('#import-input').set_input_files({'name': 'Lecture 1: intro?.txt', 'mimeType': 'text/plain', 'buffer': b'hi'})
    page.wait_for_function("state.files.some(f=>f.name==='Lecture 1- intro-.txt')"); ok('file names with : or ? are imported, not rejected')
    page.evaluate("localManage(new URLSearchParams({action:'trash',path:'images_to_pdf.pdf'}))"); page.locator('.pwa-bottom button[data-view="library"]').click(); page.get_by_role('button', name='View and folders').click(); page.get_by_role('button', name='Trash').click()
    page.get_by_role('button', name='Empty trash').click(); page.get_by_text('Trash is empty.').wait_for(); assert page.evaluate("listStore('trash').then(x=>x.length)") == 0; ok('trash can be emptied')
    assert not page.errors, page.errors; ctx.close()
def preview(browser):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); page = open_app(ctx); page.evaluate("installBrowserPack('ocr')")
    red = "(()=>{const c=document.querySelector('#preview-stage canvas');if(!c)return 0;return c.width*c.height})()"
    def run(tool, name, files, action, setup=None):
        page.evaluate("async([id,n,k])=>openTool(id,n,await Promise.all([...Array(k)].map((_,i)=>blank(i+1,'in'+i+'.pdf'))))", [tool, name, files])
        page.locator('.native-file-row').get_by_role('button', name='Preview').first.click(); page.wait_for_function(red + '>100'); assert page.locator('#preview-actions button').count() == 0; page.locator('#preview-close').click()
        if setup: setup()
        page.get_by_role('button', name=action, exact=True).click(); page.locator('.result-thumb').first.wait_for(timeout=30000)
        page.locator('.native-results').get_by_role('button', name='Preview', exact=True).first.click()
    def shown(): page.wait_for_function(red + '>100'); page.locator('#preview-close').click()
    run('merge-pdf', 'Merge PDF', 2, 'Merge PDFs'); page.wait_for_function("document.querySelector('#page-readout').textContent==='1 / 3'"); page.locator('#next-page').click(); page.wait_for_function("document.querySelector('#page-readout').textContent==='2 / 3'")
    assert page.evaluate('state.files.length') == 0; page.screenshot(path='/tmp/folio-result-preview.png')
    page.locator('#preview-actions').get_by_role('button', name='Save in Folio').click(); page.wait_for_function("state.files.some(f=>f.name==='merged.pdf')"); page.locator('#preview-close').click(); page.screenshot(path='/tmp/folio-results.png', full_page=True); ok('merge: input and result preview, page through, save from preview')
    for tool, name, action, setup in [('compress-pdf', 'Compress PDF', 'Compress PDFs', None), ('rotate-pdf', 'Rotate PDF', 'Rotate PDF', None), ('split-pdf', 'Split PDF', 'Split PDF', None), ('organize-pdf', 'Organize pages', 'Create PDF', None), ('crop-pdf', 'Crop PDF', 'Crop PDF', None),
        ('add-watermark', 'Watermark', 'Add watermark', lambda: page.locator('.native-config input[maxlength]').fill('Draft')), ('sign-pdf', 'Sign PDF', 'Apply signature', lambda: page.locator('.native-config input[maxlength]').fill('Jim')), ('protect-pdf', 'Protect PDF', 'Protect PDF', lambda: page.locator('.native-config input[type=password]').fill('pw')), ('ocr-pdf', 'Extract text', 'Recognize text', None)]: run(tool, name, 1, action, setup); shown()
    ok('compress, rotate, split, organize, crop, watermark, sign, protect and OCR results preview')
    run('pdf-to-jpg', 'PDF to JPG', 1, 'Convert'); page.locator('#preview-stage img').wait_for(); page.locator('#preview-close').click(); ok('exported images preview')
    page.evaluate("async()=>{const r=await executeNative('protect-pdf',[await blank(1,'x.pdf')],{password:'pw'},()=>{});await storeFile('locked.pdf',r[0].blob);await refresh();openPreview(state.files.find(f=>f.name==='locked.pdf'))}")
    until = time.time() + 20
    while not page.prompts and time.time() < until: page.wait_for_timeout(100)
    assert page.prompts and 'protected' in page.prompts[0], page.prompts; ok('protected library PDF asks for its password')
    assert not page.errors, page.errors; ctx.close()
def advanced(browser):
    ctx = browser.new_context(); page = open_app(ctx)
    page.evaluate("async()=>openTool('merge-pdf','Merge PDF',[await blank(1,'a.pdf'),await blank(2,'b.pdf')],true)")
    frame = page.frame_locator('#tool-frame'); frame.get_by_text('b.pdf').first.wait_for(timeout=20000); frame.locator('#process-btn').click(timeout=20000)
    page.locator('#output-text[aria-label^="Ready:"]').wait_for(timeout=30000); page.locator('#preview-output').click(); page.wait_for_function("document.querySelector('#page-readout').textContent==='1 / 3'"); ok('advanced merge receives library files, exports and previews'); ctx.close()
    assert page.errors == [], page.errors
def editing(browser, sizes=({'width': 1280, 'height': 860}, {'width': 390, 'height': 844})):
    """Everyday editors opened from the main Tools section, each checked by reading the exported PDF. Needs pypdf."""
    from pypdf import PdfReader
    for size in sizes:
        phone = size['width'] < 500; ctx = browser.new_context(viewport=size, is_mobile=phone, has_touch=phone); page = open_app(ctx)
        page.evaluate("""()=>{window.outs=[];addEventListener('message',e=>{if(e.data?.kind==='folio-output')outs.push(e.data)});
          window.notes=async(lock)=>{const {PDFDocument}=await pdfLib(),l=await asset('es-CPD-7Unk.js'),d=await PDFDocument.create(),f=await d.embedFont(l.y.Helvetica);
            for(let i=1;i<4;i++){const g=d.addPage([595,842]);g.drawText('Lecture notes '+i,{x:60,y:740,size:28,font:f})}
            const t=d.getForm().createTextField('name');t.addToPage(d.getPage(0),{x:60,y:600,width:200,height:30});
            const out=new File([await d.save()],'notes.pdf',{type:'application/pdf'});
            return lock?new File([(await executeNative('protect-pdf',[out],{password:'pw'},()=>{}))[0].blob],'notes.pdf',{type:'application/pdf'}):out}}""")
        frame = page.frame_locator('#tool-frame')
        def start(name, lock=False):
            page.evaluate("()=>{outs.length=0;clearOutputs();show('tools')}"); page.get_by_role('heading', name='Tools', exact=True).wait_for()
            page.evaluate("async([n,l])=>{const id=mainTools.find(t=>t[1]===n)[0];openTool(id,n,[await notes(l)])}", [name, lock])
        def result():
            page.wait_for_function('outs.length>0', timeout=30000)
            raw = page.evaluate("()=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(outs.at(-1).blob)})")
            page.locator('#preview-output').wait_for(); return PdfReader(io.BytesIO(base64.b64decode(raw)))
        def finish(): frame.locator('#process-btn').click(timeout=20000); return result()
        where = 'phone' if phone else 'desktop'
        start('Page numbers'); frame.get_by_text('notes.pdf').first.wait_for(timeout=20000); r = finish(); assert '2' in r.pages[1].extract_text().replace('Lecture notes 2', ''), r.pages[1].extract_text()
        start('Delete pages'); frame.locator('#pages-to-delete').fill('2', timeout=20000); r = finish(); assert [p.extract_text().strip()[-1] for p in r.pages] == ['1', '3']
        start('Unlock PDF', True); frame.locator('input[type=password]').first.fill('pw', timeout=20000); r = finish(); assert not r.is_encrypted and len(r.pages) == 3
        start('Pages per sheet'); frame.get_by_text('notes.pdf').first.wait_for(timeout=20000); r = finish(); assert len(r.pages) < 3, len(r.pages)
        ok(where + ': page numbers, delete pages, unlock and pages per sheet export correct files')
        start('Edit PDF'); frame.locator('#download-edited-pdf').wait_for(timeout=40000)
        canvas = frame.locator('#embed-pdf-container')
        for _ in range(12):  # The page appears some seconds after the toolbar.
            page.wait_for_timeout(1500); page.screenshot(path='/tmp/folio-edit-%s.png' % where)
            dark = page.evaluate("async b=>{const i=new Image;i.src='data:image/png;base64,'+b;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(i.width*.3,i.height*.16,i.width*.4,i.height*.3).data;let n=0;for(let j=0;j<d.length;j+=4)if(d[j]+d[j+1]+d[j+2]<200)n++;return n}", base64.b64encode(page.locator('#tool-frame').screenshot()).decode())
            if dark > 20: break
        assert dark > 20, 'the page text is not drawn in Edit PDF'; ok(where + ': Edit PDF draws text that relies on standard fonts')
        if phone: frame.get_by_text('View', exact=True).first.click(); page.wait_for_timeout(400); page.screenshot(path='/tmp/folio-edit-menu.png'); frame.get_by_text('Shapes', exact=True).last.click()
        else: frame.get_by_text('Shapes', exact=True).first.click()
        page.wait_for_timeout(700); page.screenshot(path='/tmp/folio-edit-shapes-%s.png' % where)
        frame.get_by_role('button', name='Rectangle').first.click(); box = canvas.bounding_box(); x, y = box['x'] + box['width'] * .45, box['y'] + box['height'] * .45
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + 60, y + 50, steps=6); page.mouse.up(); page.wait_for_timeout(500)
        frame.locator('#download-edited-pdf').click(); r = result(); kinds = [a.get_object()['/Subtype'] for a in r.pages[0].get('/Annots', [])]; assert '/Square' in kinds, kinds; ok(where + ': Edit PDF adds a shape and exports it')
        start('Fill in a form'); field = frame.locator('iframe').content_frame.locator('input[name=name]'); field.fill('Jim', timeout=40000); r = finish(); assert r.get_form_text_fields()['name'] == 'Jim'; ok(where + ': form filled and exported')
        start('Edit PDF'); frame.locator('#download-edited-pdf').wait_for(timeout=40000); page.get_by_role('button', name='Change text').click(); frame.locator('#save:not([disabled])').first.wait_for(state='attached', timeout=60000); page.wait_for_timeout(1500); page.screenshot(path='/tmp/folio-text-%s.png' % where)
        box = frame.locator('.para-box').first; (box.tap if phone else box.click)(); page.wait_for_timeout(500); page.keyboard.press('ControlOrMeta+a'); page.keyboard.type('Changed title'); page.wait_for_timeout(300)
        frame.locator('#save').evaluate('b=>b.click()'); r = result(); assert 'Changed title' in r.pages[0].extract_text(), r.pages[0].extract_text(); ok(where + ': Edit text rewrites a line and exports it')
        assert page.errors == [], page.errors; ctx.close()
def editing_desktop(browser): editing(browser, [{'width': 1280, 'height': 860}])
def editing_phone(browser): editing(browser, [{'width': 390, 'height': 844}])
BLANK = "window.blank=async(n,name)=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([595,842]);return new File([await d.save()],name,{type:'application/pdf'})}"
def look(browser):
    """Every tool page wears Folio's look, embedded and full screen; the directory reaches every bundled tool."""
    ctx = browser.new_context(); page = open_app(ctx); page.evaluate("localStorage.setItem('folio-pinned-tools',JSON.stringify(['pdf-editor','merge-pdf']));localStorage.removeItem('folio-pins-v2')"); page.reload(); page.wait_for_function("typeof pins!=='undefined'")
    assert page.evaluate('pins') == ['edit-pdf', 'merge-pdf']; ok('an old Read & annotate pin becomes Edit PDF')
    page.evaluate("show('tools')"); page.get_by_role('heading', name='Photos', exact=True).wait_for(); page.get_by_role('button', name='More tools').click(); assert page.locator('.kinds button').count() == 6
    page.locator('.kinds button').first.click(); page.get_by_role('button', name='Edit Bookmarks').first.click(); page.get_by_text('Which file?').or_(page.get_by_text('Drop a file here')).wait_for(); page.evaluate('()=>{' + BLANK + '}'); page.evaluate("async()=>openTool('bookmark','Edit Bookmarks',[await blank(1,'b.pdf')])"); page.wait_for_function("frame.contentWindow.location.pathname.startsWith('/bookmark')"); ok('More tools opens a tool')
    page.evaluate("frame.contentWindow.location.href='/'"); page.get_by_role('heading', name='More tools', exact=True).wait_for(timeout=10000); ok('leaving a tool returns to the Folio tool list')
    ids = page.evaluate("[...new Set(tools.map(t=>t[0]).filter(x=>!nativeSpecs[x]||x.endsWith('pdf')))].filter(x=>!['share-files','to-pdf','from-pdf','office-edit', 'photo-official', 'photo-edit', 'photo-background', 'photo-resize'].includes(x)&&!TOOL_ALIAS[x])")
    # A page may need a moment for its own texts and its style, on a busy machine a long one. What counts is that everything is right in the end, and stays so.
    bad = page.evaluate("""async ids=>{const all=[];const look=(id,d)=>{const bad=[];
        const walk=d.createTreeWalker(d.body,4);if(!d.querySelector('input[type=file],textarea,#app,#rete-container'))bad.push(id+': no tool on the page');
        while(walk.nextNode()){const n=walk.currentNode,e=n.parentElement;if(/bento/i.test(n.data)&&!/SCRIPT|STYLE|NOSCRIPT|TEXTAREA/.test(e.tagName)&&e.getClientRects().length)bad.push(id+': '+n.data.trim().slice(0,60))}
        const box=d.querySelector('#tool-uploader');if(box&&getComputedStyle(box).backgroundColor!==getComputedStyle(document.documentElement).getPropertyValue('--panel').trim().replace('#fff','rgb(255, 255, 255)'))bad.push(id+': colour '+getComputedStyle(box).backgroundColor);return bad};
      const pause=ms=>new Promise(r=>setTimeout(r,ms));
      const next=async()=>{for(let id;id=ids.pop();){const f=document.createElement('iframe');f.style.cssText='width:900px;height:700px;position:absolute;left:-9999px';f.src='/'+id+'.html';document.body.append(f);await new Promise(r=>f.onload=r);await pause(900);
        let bad=look(id,f.contentDocument);for(const end=Date.now()+20000;bad.length&&Date.now()<end;){await pause(300);bad=look(id,f.contentDocument);if(!bad.length){await pause(900);bad=look(id,f.contentDocument)}}all.push(...bad);f.remove()}};await Promise.all([next(),next(),next(),next()]);return all}""", ids)
    assert not bad, bad; ok('%d tool pages show no upstream branding' % len(ids)); assert page.errors == [], page.errors; ctx.close()
def photo_of(page_image, corners, size=(1500, 2000), dark=False, shadow=True):
    """A synthetic phone photo: the page lies at an angle on a desk, with a shadow, blur and noise."""
    import random; W, H = size; rng = random.Random(4); w, h = page_image.size; q = [(x * W, y * H) for x, y in corners]; m = []
    for (X, Y), (u, v) in zip(q, [(0, 0), (w, 0), (w, h), (0, h)]): m += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y, u], [0, 0, 0, X, Y, 1, -v * X, -v * Y, v]]
    for k in range(8):
        p = max(range(k, 8), key=lambda i: abs(m[i][k])); m[k], m[p] = m[p], m[k]; m[k] = [v / m[k][k] for v in m[k]]
        for i in range(8):
            if i != k: m[i] = [a - m[i][k] * b for a, b in zip(m[i], m[k])]
    c = [r[8] for r in m]; base = (74, 58, 45) if dark else (176, 146, 112); desk = Image.new('RGB', size, base); d = ImageDraw.Draw(desk)
    for y in range(0, H, 9): t = rng.randint(-9, 9); d.rectangle([0, y, W, y + 9], fill=tuple(v + t for v in base))
    flat = page_image.convert('RGB').transform(size, Image.PERSPECTIVE, c, Image.BICUBIC); mask = Image.new('L', (w, h), 255).transform(size, Image.PERSPECTIVE, c, Image.BICUBIC); desk.paste(flat, mask=mask)
    if shadow:
        light = Image.linear_gradient('L').resize((512, 512)).rotate(35, Image.BICUBIC).crop((106, 106, 406, 406)).resize(size, Image.BICUBIC).point(lambda v: min(255, 110 + v * 170 // 255)); desk = ImageChops.multiply(desk, Image.merge('RGB', [light] * 3))
    noise = Image.effect_noise(size, 10); return Image.blend(desk.filter(ImageFilter.GaussianBlur(.7)), Image.merge('RGB', [noise] * 3), .04)
def written(browser, text, font=None):
    """Renders text as an A4 page with the browser, so that every script is shaped correctly."""
    p = browser.new_page(viewport={'width': 794, 'height': 1123}, device_scale_factor=1.9); face = ''
    if font: face = '@font-face{font-family:T;src:url(data:font/ttf;base64,%s)}' % base64.b64encode(open(font, 'rb').read()).decode()
    p.set_content('<style>%s body{margin:0;padding:90px 80px;font:25px/1.7 T,serif;background:#fdfcf8}</style>%s' % (face, ''.join('<p>%s</p>' % t for t in text))); p.wait_for_timeout(300); shot = p.screenshot(); p.close(); return Image.open(io.BytesIO(shot)).convert('RGB')
def upload(image, name): return {'name': name, 'mimeType': 'image/jpeg', 'buffer': base64.b64decode(b64(image, 'JPEG', quality=90))}
def scan(browser):
    """Scanner: edges, shape, shadows, the multi-page flow, drafts and text recognition in English, German and Bangla."""
    from pypdf import PdfReader
    english, german = ['The quick brown fox jumps over the lazy dog.', 'Meeting notes from Tuesday afternoon', 'Please return this form before Friday.'], ['Die Prüfung findet am Donnerstag statt.', 'Bitte füllen Sie das Formular vollständig aus.', 'Schöne Grüße aus Köln und München']
    sheet = written(browser, english); ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); page = open_app(ctx)
    find = "async b=>{const m=await createImageBitmap(mk(b,'p.jpg','image/jpeg')),r=detectPage(m),c=r.sure?warpPage(m,r.quad,1200):null;return [r.sure,r.quad,c?c.height/c.width:0]}"
    for name, corners, dark, shadow in [('tilted', [(.18, .16), (.82, .12), (.93, .86), (.08, .9)], True, True), ('light desk', [(.12, .1), (.86, .13), (.9, .9), (.1, .87)], False, True), ('turned', [(.3, .08), (.92, .3), (.68, .94), (.06, .7)], True, False), ('partly outside', [(.1, .1), (.9, .12), (.95, 1.1), (.05, 1.08)], True, False)]:
        sure, quad, ratio = page.evaluate(find, b64(photo_of(sheet, corners, dark=dark, shadow=shadow), 'JPEG', quality=90)); off = max(abs(a - min(1, b)) for q, c in zip(quad, corners) for a, b in zip(q, c))
        assert sure and off < (.02 if name != 'partly outside' else .06), (name, sure, off, quad)
        if name == 'tilted': assert 1.25 < ratio < 1.6, ratio
    blank = page.evaluate(find, b64(Image.blend(Image.new('RGB', (900, 1200), (150, 150, 150)), Image.effect_noise((900, 1200), 40).convert('RGB'), .3), 'JPEG')); assert not blank[0], blank; ok('page edges found on dark and light desks, turned and cut off; none invented on an empty photo')
    level = page.evaluate("""async b=>{const m=await createImageBitmap(mk(b,'p.jpg','image/jpeg')),q=detectPage(m).quad,out={};for(const f of ['none','auto','bw','gray']){const c=applyFilter(warpPage(m,q,900),f),x=c.getContext('2d'),at=(u,v)=>x.getImageData(c.width*u,c.height*v,1,1).data[1];out[f]=[at(.05,.05),at(.95,.05),at(.05,.95),at(.95,.95)]}return out}""", b64(photo_of(sheet, [(.18, .16), (.82, .12), (.93, .86), (.08, .9)], dark=True), 'JPEG', quality=90))
    assert max(level['none']) - min(level['none']) > 40 and all(min(level[f]) > 235 for f in ['auto', 'bw', 'gray']), level; ok('shadows are removed: paper is white in every corner')
    page.evaluate("installBrowserPack('ocr')"); page.locator('.pwa-bottom button[data-view="scan"]').click(); shots = [photo_of(sheet, [(.18, .16), (.82, .12), (.93, .86), (.08, .9)], dark=True), photo_of(written(browser, german), [(.12, .1), (.86, .13), (.9, .9), (.1, .87)])]
    font = os.path.join(os.path.dirname(__file__), '../vendor/noto-fonts/bengali/NotoSansBengali-Regular.ttf'); langs = ['German', 'Bangla']; shots.append(photo_of(written(browser, ['আমি বাংলায় গান গাই', 'আমাদের বিদ্যালয় আগামী রবিবার বন্ধ থাকবে', 'ধন্যবাদ এবং শুভেচ্ছা'], font), [(.1, .1), (.9, .1), (.9, .9), (.1, .9)], dark=True))
    page.locator('#camera-input').set_input_files(upload(shots[0], 'one.jpg')); page.wait_for_function("document.querySelector('.scan-stage canvas')?.dataset.ready"); page.get_by_role('button', name='Black & white').click(); page.wait_for_function("document.querySelector('.scan-stage canvas').dataset.ready.endsWith('bw')"); page.get_by_role('button', name='Done').click()
    page.reload(); page.wait_for_function("typeof scanFlow!=='undefined'"); page.locator('.pwa-bottom button[data-view="scan"]').click(); page.get_by_text('Your unfinished scan is still here.').wait_for(); assert page.locator('.scan-card').count() == 1; ok('an unfinished scan survives closing the app')
    page.locator('#scan-input').set_input_files([upload(s, 'p%d.jpg' % i) for i, s in enumerate(shots[1:])]); page.wait_for_function('document.querySelectorAll(".scan-card").length===%d' % len(shots)); page.get_by_role('button', name='Move forward page 1').click(); page.get_by_role('button', name='Move back page 2').click()
    page.locator('.scan-thumb').first.click(); page.get_by_role('button', name='Corners').click(); page.wait_for_timeout(500); box = page.locator('.scan-stage canvas').bounding_box(); before = page.evaluate('JSON.stringify(scanFlow.pages[0].quad)')
    page.mouse.move(box['x'] + box['width'] * .18, box['y'] + box['height'] * .16); page.mouse.down(); page.mouse.move(box['x'] + box['width'] * .3, box['y'] + box['height'] * .3, steps=4); page.mouse.up(); page.get_by_role('button', name='Apply').click(); assert page.evaluate('JSON.stringify(scanFlow.pages[0].quad)') != before
    page.get_by_role('button', name='Corners').click(); page.wait_for_timeout(400); page.get_by_role('button', name='Find edges').click(); page.wait_for_timeout(400); page.get_by_role('button', name='Apply').click(); page.wait_for_timeout(300)
    page.get_by_role('button', name='Rotate').click(); assert page.evaluate('scanFlow.pages[0].rotate') == 90
    for _ in range(3): page.get_by_role('button', name='Rotate').click()
    page.get_by_role('button', name='Done').click(); page.get_by_text('Make the text searchable').click()
    for l in langs: page.get_by_label(l).check()
    page.get_by_label('File name').fill('My scan'); page.get_by_role('button', name='Create PDF').click(); page.locator('.native-results').wait_for(timeout=120000); page.locator('.native-results').get_by_role('button', name='Save in Folio').click(); page.wait_for_function("state.files.some(f=>f.name==='My scan.pdf')")
    raw = page.evaluate("localFile('My scan.pdf').then(f=>new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result.split(',')[1]);x.readAsDataURL(f.blob)}))"); pdf = PdfReader(io.BytesIO(base64.b64decode(raw))); texts = [p.extract_text() for p in pdf.pages]; print('   recognised:', [t[:160] for t in texts], flush=True)
    assert len(texts) == len(shots) and [round(v) for v in pdf.pages[0].mediabox[2:]] == [595, 842]; assert 'quick brown fox' in texts[0] and 'Prüfung' in texts[1], texts
    if font: assert 'বাংলায়' in texts[2].replace('\u09af\u09bc', '\u09df') or 'বাংলা' in texts[2], texts[2]
    page.reload(); page.wait_for_function("typeof scanFlow!=='undefined'"); page.locator('.pwa-bottom button[data-view="scan"]').click(); page.wait_for_timeout(600); assert page.locator('.scan-card').count() == 0; ok('photo, filter, corners, order, rotate, name, A4 and searchable text in ' + ', '.join(['English'] + langs)); assert page.errors == [], page.errors; ctx.close()
def options(browser):
    """Options that used to sit behind "Advanced options", checked in the finished files."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); page = open_app(ctx)
    page.evaluate("""()=>{window.sized=async(n,name)=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=1;i<=n;i++)d.addPage([500+i,800]);return new File([await d.save()],name,{type:'application/pdf'})};
      window.widths=async b=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.load(await b.arrayBuffer());return d.getPages().map(p=>[Math.round(p.getCropBox().width),Math.round(p.getCropBox().height),p.getRotation().angle])}}""")
    run = lambda id, files, opts: page.evaluate("async([id,files,o])=>{const f=await Promise.all(files.map((n,i)=>sized(n,'f'+i+'.pdf')));const r=await executeNative(id,f,o,()=>{});return Promise.all(r.map(async x=>(await widths(x.blob)).map(w=>w[0]-500)))}", [id, files, opts])
    assert run('split-pdf', [5], {'mode': 'each'}) == [[1], [2], [3], [4], [5]] and run('split-pdf', [5], {'mode': 'every', 'every': 2}) == [[1, 2], [3, 4], [5]] and run('split-pdf', [5], {'mode': 'odd'}) == [[1, 3, 5]] and run('split-pdf', [5], {'mode': 'ranges', 'pages': '1-2, 5'}) == [[1, 2], [5]]; assert run('merge-pdf', [3, 2], {'ranges': ['2-3', '']}) == [[2, 3, 1, 2]]; ok('split by page, by count, odd pages and ranges; merge with chosen pages')
    assert page.evaluate("async()=>widths((await executeNative('crop-pdf',[await sized(1,'c.pdf')],{margins:[10,20,30,40]},()=>{}))[0].blob)") == [[441, 760, 0]]; ok('crop trims each side separately')
    noisy = Image.effect_noise((1400, 1400), 90).convert('RGB'); got = page.evaluate("async b=>{const p=(await executeNative('image-to-pdf',[mk(b,'n.jpg','image/jpeg')],{paper:'a4',quality:'high'},()=>{}))[0].blob,r=(await executeNative('compress-pdf',[new File([p],'n.pdf')],{level:'low',target:.4},()=>{}))[0];return [p.size,r.blob.size,(await widths(p))[0]]}", b64(noisy, 'JPEG', quality=95)); assert got[1] < .4 * 1048576 < got[0] and got[2][:2] == [595, 842], got; ok('compress reaches a target size; images fit A4')
    page.evaluate("async()=>openTool('organize-pdf','Organize pages',[await sized(3,'o.pdf')])"); page.locator('.native-page-preview .scan-card').nth(2).wait_for(); page.get_by_role('button', name='Move back page 3').click(); page.get_by_role('button', name='Turn page 1').click(); page.get_by_role('button', name='Remove page 3').click(); page.evaluate("()=>{window.real=executeNative;executeNative=async(...a)=>window.last=await real(...a)}"); page.get_by_role('button', name='Create PDF').click(); page.wait_for_function('window.last'); assert page.evaluate('widths(last[0].blob)') == [[501, 800, 90], [503, 800, 0]]; ok('organize: move, turn and remove with page pictures')
    ink = Image.new('RGB', (900, 500), (214, 205, 190)); ImageDraw.Draw(ink).line([(200, 300), (350, 150), (450, 320), (650, 200)], fill=(25, 30, 90), width=9); png = page.evaluate("async b=>{const u=await inkOnly(mk(b,'s.jpg','image/jpeg')),i=new Image;i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let clear=0;for(let k=3;k<d.length;k+=4)if(d[k]<30)clear++;return [i.width,i.height,clear/(d.length/4)]}", b64(ink, 'JPEG')); assert 420 < png[0] < 520 and png[2] > .7, png; ok('a photographed signature keeps the ink and drops the paper')
    assert page.locator('text=Advanced options').count() == 0 and page.evaluate("mainTools.filter(t=>/edit/i.test(t[1])&&/pdf/i.test(t[1])).length") == 1; assert page.errors == [], page.errors; ctx.close()
def phone(browser):
    """What went wrong on a real iPhone: blurry pages, overlapping buttons, unreadable tabs, hidden buttons, lined paper and hard shadows."""
    ctx = browser.new_context(viewport={'width': 393, 'height': 800}, device_scale_factor=3, is_mobile=True, has_touch=True, color_scheme='dark'); page = open_app(ctx)
    page.evaluate("async()=>openTool('merge-pdf','Merge PDF',[await blank(1,'a long name for a document.pdf'),await blank(2,'b.pdf')])"); page.locator('.native-run').click(); page.locator('.native-results .result-thumb canvas').wait_for()
    crossing = page.evaluate("""()=>{const v=[...document.querySelectorAll('.native-shell :is(button,input,select)')].filter(e=>e.offsetParent&&!e.matches('.native-run')),bad=[];for(const a of v){const x=a.getBoundingClientRect();if(x.right>innerWidth-10||x.left<10)bad.push('outside: '+a.textContent);for(const b of v)if(a!==b&&!a.contains(b)&&!b.contains(a)){const y=b.getBoundingClientRect();if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)bad.push(a.textContent+' / '+b.textContent)}}return bad}"""); assert crossing == [], crossing; ok('merge: no button covers another or leaves the screen')
    dots = "s=>{const c=document.querySelector(s);return c.width/c.getBoundingClientRect().width}"; assert page.evaluate(dots, '.result-thumb canvas') > 2.4; page.locator('.native-results').get_by_role('button', name='Preview', exact=True).click(); page.locator('#preview-stage canvas').wait_for(); page.wait_for_function("document.querySelector('#page-readout').textContent.includes('/ 3')"); assert page.evaluate(dots, '#preview-stage canvas') > 2.7; page.evaluate('closePreview()'); ok('previews are drawn at the full sharpness of the screen')
    assert page.locator('text=/drop/i').filter(visible=True).count() == 0; page.evaluate("show('library')"); assert page.locator('text=/drop files/i').count() == 0; ok('a phone is never told to drop files')
    page.evaluate("show('account')"); tab = page.locator('.device-settings .segmented button').nth(2); tab.tap(); page.wait_for_timeout(400); a, b = tab.evaluate("e=>{const c=getComputedStyle(e);return [c.color,c.backgroundColor].map(x=>x.match(/\\d+/g).slice(0,3).reduce((s,v)=>s+ +v,0)/3)}"); assert abs(a - b) > 120, (a, b); ok('the selected option is readable')
    lined = Image.new('RGB', (1000, 1400), (238, 234, 224)); d = ImageDraw.Draw(lined)
    for y in range(150, 1390, 52): d.line((0, y, 1000, y), fill=(120, 140, 170), width=2); d.line((190, y - 20, 190 + y * 7 % 600, y - 20), fill=(35, 35, 50), width=5)
    d.line((120, 0, 120, 1400), fill=(205, 80, 70), width=3); corners = [(.1, .07), (.88, .1), (.93, .93), (.05, .9)]; shot = photo_of(lined, corners, dark=True, shadow=False); mask = Image.new('L', shot.size, 255); ImageDraw.Draw(mask).rectangle((-1, shot.height * .66, shot.width * .42, shot.height + 1), fill=120); shot = ImageChops.multiply(shot, mask.filter(ImageFilter.GaussianBlur(5)).convert('RGB'))
    page.evaluate("show('scan')"); page.locator('#scan-input').set_input_files(upload(shot, 'lined.jpg')); page.wait_for_function("document.querySelector('.scan-stage canvas')?.dataset.ready"); quad = page.evaluate('scanFlow.pages[0].quad'); off = max(abs(a - b) for q, c in zip(quad, corners) for a, b in zip(q, c)); assert off < .02, (off, quad)
    edge = page.evaluate("()=>{const c=document.querySelector('.scan-stage canvas'),d=c.getContext('2d').getImageData(0,c.height*.6,c.width,c.height*.35).data;let grey=0;for(let k=0;k<d.length;k+=4)if(d[k+1]<225&&d[k+1]>90&&Math.abs(d[k]-d[k+2])<14)grey++;return grey/(d.length/4)}"); assert edge < .03, edge; ok('lined paper with a hard shadow: right corners, clean paper')
    low, nav = page.evaluate("()=>[document.querySelector('.scan-next').getBoundingClientRect().bottom,document.querySelector('.pwa-bottom').getBoundingClientRect().top]"); assert nav == 0 and low <= 800, (low, nav); ok('the scanner has the whole screen; its main buttons are visible')
    page.get_by_role('button', name='Done', exact=True).tap(); page.set_viewport_size({'width': 360, 'height': 740}); back = page.locator('.scan-head .back-button'); back.wait_for(); page.locator('.scan-card img[src]').wait_for(); SHOTS and page.screenshot(path=SHOTS + '/scan-back.png')
    assert page.evaluate("()=>{const h=[...document.querySelector('.scan-head').children].map(e=>e.getBoundingClientRect());return h.at(-1).right<=innerWidth-10&&h[0].left>=10&&h[0].height>=44&&h.every((r,i)=>!i||r.left>=h[i-1].right)}")
    back.tap(); page.locator('.pwa-bottom').wait_for(); page.locator('.left-row', has_text='Scan').wait_for(); assert page.evaluate('scanFlow.pages.length') == 1; ok('the scan pages have a way back, and the scan is kept'); assert page.errors == [], page.errors; ctx.close()
def world(browser):
    """An in-memory stand-in for Supabase and Google, and a way to add devices to it."""
    U = json.load(urllib.request.urlopen(BASE + '/cloud-config.json')).get('url')  # the page rules allow this server only; every call to it is answered by the test
    U = U or 'https://folio-test.supabase.co'; S = {'refresh': 'r1', 'n': 1, 'files': {}, 'hidden': {}, 'objects': {}, 'transfers': {}, 'handles': {}, 'devices': {}, 'links': {}, 'wire': [], 'linked': False, 'logouts': [], 'expires': 30}
    def handle(route):
        q = route.request; u = urlparse(q.url); p = u.path; qs = parse_qs(u.query); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}
        def send(d, status=200, raw=False): route.fulfill(status=status, headers=H, content_type='application/octet-stream' if raw else 'application/json', body=d if raw else json.dumps(d))
        if q.method == 'OPTIONS': return route.fulfill(status=204, headers=H)
        S['wire'].append((q.url + ' ' + json.dumps(q.headers)).encode() + (q.post_data_buffer or b'')); who = (q.headers.get('authorization') or '').split('-')[-1]; body = q.post_data_json if q.headers.get('content-type') == 'application/json' else None
        def session(name): S['n'] += 1; S['refresh'] = 'r%d-%s' % (S['n'], name); return {'access_token': 'at%d-%s' % (S['n'], name), 'refresh_token': S['refresh'], 'expires_in': S['expires'], 'user': {'id': name, 'email': name + '@example.com'}}
        if p == '/auth/v1/token':
            if qs['grant_type'] == ['pkce']:
                proof = base64.urlsafe_b64encode(hashlib.sha256(body['code_verifier'].encode()).digest()).decode().rstrip('='); return send(session('gina')) if body['auth_code'] == 'g00gle' and proof == S['challenge']['code_challenge'][0] else send({'msg': 'bad code'}, 400)
            if qs['grant_type'] == ['id_token']: return send({**session(body['id_token']), 'user': {'id': body['id_token'], 'email': body['id_token'] + '@example.com', 'user_metadata': {'full_name': 'Nora Näslund'}}}) if hashlib.sha256(body['nonce'].encode()).hexdigest() == S['asked_google']['nonce'][0] else send({'msg': 'bad nonce'}, 400)
            if qs['grant_type'] == ['password']: return send(session(body['email'].split('@')[0])) if body['password'] == 'correct-horse' else send({'msg': 'Invalid login credentials'}, 400)
            if body['refresh_token'] != S['refresh']: return send({'msg': 'Already used'}, 400)
            return send(session(S['refresh'].split('-')[1]))
        if p == '/auth/v1/settings': return send({'disable_signup': S.get('closed', False), 'external': {'google': S.get('google', False), 'email': True}})
        if p == '/auth/v1/authorize': S['challenge'] = qs; back = qs['redirect_to'][0] + ('?error=access_denied&error_description=x#error=access_denied' if S.get('deny') else '?code=g00gle'); return route.fulfill(status=200, content_type='text/html', body='<script>location.replace(%s)</script>' % json.dumps(back))
        if p == '/functions/v1/account': S['deleted'] = who; return send({'deleted': True})
        if p == '/auth/v1/logout': S['logouts'].append(u.query); return send({})
        if p == '/functions/v1/drive':
            a = body['action']
            if a == 'complete': S['linked'] = body['code'] == 'c0de'; return send({'connected': True})
            return send({'status': {'connected': S['linked']}, 'connect': {'url': 'https://accounts.google.com/o?x=1'}, 'token': {'access_token': 'g', 'expires_in': 3600, 'connection_id': 'k1'}, 'disconnect': {'connected': False}}[a])
        if p.startswith('/rest/v1/rpc/'):
            f = p.split('/')[-1]
            if f == 'folio_profile': S['handles'][body['handle']] = who; return send({'handle': body['handle']})
            D = S['devices'].setdefault(who, {}); named = lambda w: next((h for h, x in S['handles'].items() if x == w), None)
            def person(w):
                every = S['devices'].get(w, {}); return {'id': w, 'handle': named(w), 'devices': [{'id': i, 'seal_key': v['seal_key'], 'sign_key': v['sign_key'], 'confirmations': [{'by': every[b]['sign_key'], 'signature': g} for b, g in v['confirmed'].items()]} for i, v in every.items() if not v['removed']]}
            if f == 'folio_device_keys':
                v = D.setdefault(body['device_id'], {**body, 'label': body['device_label'], 'confirmed': {}, 'removed': False}); assert v['removed'] or (v['seal_key'], v['sign_key']) == (body['seal_key'], body['sign_key']); return send({'removed': v['removed']})
            if f == 'folio_confirm_device': D[body['device_id']]['confirmed'][body['by_device']] = body['signature']; return send({'ok': True})
            if f == 'folio_remove_device': D[body['device_id']]['removed'] = True; return send({'ok': True})
            if f == 'folio_person': return send(person(S['handles'][body['handle']])) if S['handles'].get(body['handle'], who) != who else send({'message': 'Recipient not found'}, 400)
            if f == 'folio_begin_sealed':
                if S.get('full'): return send({'message': 'Shared transfer space is full. Try again later'}, 400)
                assert set(body) == {'transfer_id', 'recipient_handle', 'file_size'}; t = S['transfers'][body['transfer_id']] = {'id': body['transfer_id'], 'to': S['handles'][body['recipient_handle']], 'sender': who, 'file_size': body['file_size'], 'object_path': who + '/' + body['transfer_id'], 'status': 'pending', 'file_name': 'Encrypted file', 'sealed': True, 'expires_at': '2099-01-01T00:00:00Z'}; return send(t)
            if f in ('folio_finish_transfer', 'folio_cancel_transfer', 'folio_mark_received', 'folio_decline_transfer'):
                t = S['transfers'][body['transfer_id']]; assert f != 'folio_finish_transfer' or len(S['objects'][t['object_path']]) == t['file_size']; t['status'] = {'finish': 'ready', 'cancel': 'cancelled', 'mark': 'received', 'decline': 'declined'}[f.split('_')[1]]; return send(t)
            if f == 'folio_transfers': return send([{**t, 'direction': 'sent' if t['sender'] == who else 'received', 'peer': named(t['to'] if t['sender'] == who else t['sender'])} for t in S['transfers'].values() if t['sender'] == who or t['to'] == who and t['status'] != 'pending'])
            if f == 'folio_receive_sealed':
                t = S['transfers'].get(body['transfer_id']); return send({'id': t['id'], 'file_size': t['file_size'], 'object_path': t['object_path'], 'from': person(t['sender'])}) if t and t['to'] == who and t['status'] in ('ready', 'received') else send({'message': 'This file is no longer available'}, 400)
            if f == 'folio_begin_link': assert set(body) == {'link_id', 'file_size', 'hours', 'max_opened'}; l = S['links'][body['link_id']] = {'id': body['link_id'], 'owner': who, 'file_size': body['file_size'], 'max_opened': body['max_opened'], 'opened': 0, 'expires_at': '2099-01-01T00:00:00Z', 'object_path': who + '/link-' + body['link_id'], 'ready': False}; return send(l)
            if f == 'folio_finish_link': l = S['links'][body['link_id']]; l['ready'] = len(S['objects'][l['object_path']]) == l['file_size']; return send(l) if l['ready'] else send({'message': 'Upload incomplete or not authorized'}, 400)
            if f == 'folio_links': return send([l for l in S['links'].values() if l['owner'] == who and l['ready']])
            if f == 'folio_cancel_link': return send(S['links'].pop(body['link_id']))
            if f == 'folio_send_feedback': S.setdefault('reports', []).append({**body, 'who': who}); return send({'ok': True})
            if f == 'folio_sync_choice': S.setdefault('modes', {})[who] = body['choice']; return send({'ok': True})
            if f == 'folio_handle_free': return send(S['handles'].get(body['handle'], who) == who)
            return send({'handle': next((h for h, w in S['handles'].items() if w == who), None) if who in S.get('nameless', []) else who, 'sync_mode': S.get('modes', {}).get(who), 'keys': person(who), 'devices': [{'id': i, 'label': v['label'], 'last_seen': '2026-12-27T10:00:00Z'} for i, v in D.items() if not v['removed']]})
        if p == '/functions/v1/link':
            assert set(body) == {'id'} and q.headers.get('authorization') is None; l = S['links'].get(body['id'])
            if not l or l['opened'] >= l['max_opened']: return send({'message': 'This link has expired, was revoked or was opened as often as allowed'}, 404)
            l['opened'] += 1; return send({'url': U + '/storage/v1/object/sign/folio-transfers/' + l['object_path'] + '?token=x'})
        if p.startswith('/storage/v1/object/'):
            if q.method == 'POST' and S.get('cut'): return route.abort()
            if q.method == 'DELETE': S['objects'].pop(p.split('folio-transfers/')[1], None); return send({})
            if q.method == 'POST': S['objects'][p.split('folio-transfers/')[1]] = q.post_data_buffer; return send({})
            return send(S['objects'][p.split('folio-transfers/')[1]], raw=True)
        F = S['files']; fid = p.split('/')[4] if p.startswith('/drive/v3/files/') else None
        info = lambda i: {'id': i, 'name': F[i]['name'], 'description': F[i].get('description', ''), 'size': str(len(F[i].get('data', b''))), 'sha256Checksum': hashlib.sha256(F[i].get('data', b'')).hexdigest(), 'webViewLink': 'https://drive.google.com/file/d/%s/view' % i, 'createdTime': '2026-12-27T00:%02d:%02dZ' % divmod(int(i[1:]), 60), 'parents': F[i].get('parents', []), 'trashed': bool(F[i].get('trashed'))}
        if p == '/drive/v3/about': return send({'storageQuota': {'limit': '1000', 'usage': '400'}})
        if p == '/drive/v3/files' and q.method == 'POST': i = 'f%d' % len(F); F[i] = {**body}; return send({'id': i})
        if p == '/drive/v3/files' and qs.get('spaces') == ['appDataFolder']:
            return send({'files': [{'id': i, 'name': 'folio-document-v1', 'description': d['description'], 'size': str(len(d['data'])), 'createdTime': i} for i, d in S['hidden'].items()]})
        if p == '/drive/v3/files':
            want = re.search(r"value='(\w+)'", qs['q'][0])[1]; S['asked'] = S.get('asked', 0) + (want == 'synced')
            return send({'files': [info(i) for i, f in reversed(F.items()) if f['appProperties']['folio'] == want and not f.get('trashed') and i not in S.get('lag', [])]})
        if p.startswith('/upload/drive/v3/files') and q.method != 'PUT':
            if S.get('quota'): return send({'error': {'errors': [{'reason': 'storageQuotaExceeded'}]}}, 403)
            i = p.split('/')[5] if q.method == 'PATCH' else 'f%d' % len(F); assert qs['uploadType'] == ['resumable']; F.setdefault(i, {}).update(body); H.update({'Location': 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=' + i, 'Access-Control-Expose-Headers': 'Location'}); return send({})
        if p.startswith('/upload/drive'): i = qs['upload_id'][0]; F[i]['data'] = q.post_data_buffer or b''; F[i].setdefault('versions', []).append(F[i]['data']); return send(info(i))
        if '/revisions' in p:
            v = F[fid]['versions']; n = p.split('/revisions')[1].strip('/')
            return send(v[int(n)], raw=True) if n else send({'revisions': [{'id': str(k), 'size': str(len(x)), 'modifiedTime': '2026-12-27T00:00:%02dZ' % k} for k, x in enumerate(v)]})
        if p.endswith('/permissions'):
            if S.get('noshare'): return send({'error': {'message': 'no'}}, 403)
            assert body == {'role': 'reader', 'type': 'anyone'}; F[fid]['open'] = True; return send({})
        if p.endswith('/permissions/anyoneWithLink'): F[fid]['open'] = False; return route.fulfill(status=204, headers=H)
        if fid and q.method == 'PATCH':
            F[fid].update(body)
            if 'addParents' in qs: F[fid]['parents'] = qs['addParents']
            return send({})
        if fid and fid not in F and fid not in S['hidden']: return send({'error': {}}, 404)
        if fid and qs.get('alt') != ['media']: return send(info(fid))
        if fid: return send((F.get(fid) or S['hidden'][fid])['data'], raw=True)
        send({'message': 'unhandled ' + p}, 500)
    kind = lambda k: [f for f in S['files'].values() if f['appProperties']['folio'] == k and not f.get('trashed')]
    def device():
        ctx = browser.new_context()
        def google(route):
            S['asked_google'] = q = parse_qs(urlparse(route.request.url).query); back = q['redirect_uri'][0] + '#state=%s&' % q['state'][0] + ('error=access_denied' if S.get('deny') else 'id_token=' + S.get('as', 'nora')); route.fulfill(status=200, content_type='text/html', body='<script>location.replace(%s)</script>' % json.dumps(back))
        ctx.route('https://accounts.google.com/**', google)
        ctx.route('**/cloud-config.json', lambda r: r.fulfill(json={'url': U, 'anon_key': 'sb_publishable_test', **({'google_client_id': S['client']} if S.get('client') else {})})); ctx.route(U + '/**', handle); ctx.route('https://www.googleapis.com/**', handle)
        return ctx, open_app(ctx)
    return S, U, kind, device, "([a,d])=>connectedCall(a,d||{}).catch(e=>({error:e.message}))"
def damaged(browser):
    """Folio 1.3 to 1.16 could store one byte instead of a file on Safari. It must not spread, and the good version comes back."""
    S, U, kind, device, call = world(browser); S['linked'] = True; S['expires'] = 3600
    here = "async()=>Object.fromEntries(await Promise.all((await listStore('files')).map(async f=>[f.path,await f.blob.text()])))"
    def go(d): d.evaluate("async()=>{clearTimeout(soon);for(let i=0;i<200&&cloudBusy;i++)await new Promise(r=>setTimeout(r,25))}"); r = d.evaluate(call, ['sync-now', {}]); assert not r.get('error'), r; return r
    def start(): c, d = device(); d.evaluate("()=>{window.autoSync=async()=>{}}"); d.evaluate(call, ['signin', {'email': 'alice@example.com', 'password': 'correct-horse'}]); d.evaluate(call, ['sync-enable', {}]); return d
    # An old record has no size beside it, a new one has.
    ruin = lambda d, path, size='null': d.evaluate("([p,n])=>tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),{size,...r}=await reqResult(s.get(p));await reqResult(s.put({...r,blob:new Blob(['x']),...(n==='null'?{}:{size:n})}))})", [path, size])
    put = lambda d, path, text: d.evaluate("([p,t])=>storeFile(p,new Blob([t]),true)", [path, text]); live = lambda: {f['name']: f['data'].decode() for f in kind('synced')}
    a, b = start(), start(); files = {n + '.pptx': 'slides ' + n for n in 'abcd'}
    for n, t in files.items(): put(a, n, t)
    go(a); go(b); ruin(a, 'a.pptx'); ruin(a, 'b.pptx', 8); assert 'damaged' in a.evaluate("()=>localFile('a.pptx').then(()=>'opened',e=>e.message)")
    go(a); go(b); assert a.evaluate(here) == b.evaluate(here) == live() == files; ok('a damaged file never reaches Drive; the good one replaces it here')
    f = next(f for f in kind('synced') if f['name'] == 'c.pptx'); f['data'] = b'x'; f['versions'].append(b'x'); f['description'] = json.dumps({'path': 'c.pptx', 'hash': hashlib.sha256(b'x').hexdigest()}); ruin(a, 'c.pptx')
    go(b); go(a); go(b); assert a.evaluate(here) == b.evaluate(here) == live() == files, (a.evaluate(here), live()); ok('damaged in Drive already: an earlier version from Drive comes back on every device')
    a.evaluate("()=>localManage(new URLSearchParams({action:'move',path:'d.pptx',dest:'e.pptx'}))"); ruin(a, 'e.pptx'); go(a); assert live()['d.pptx'] == 'slides d' and a.evaluate(here)['d.pptx'] == 'slides d' and 'e.pptx' not in live(); ok('renamed and damaged: the good one stays in Drive and comes back')
    put(a, 'only.docx', 'never synced'); ruin(a, 'only.docx'); r = go(a); assert {'path': 'only.docx', 'why': 'damaged'} in r['problems'] and 'only.docx' not in live() and 'only.docx' in a.evaluate(here); ok('without a good version the file is named, not removed')
    put(a, 'x.txt', 'x'); assert a.evaluate("()=>localFile('x.txt').then(f=>f.blob.text())") == 'x'; go(a); go(b); assert b.evaluate(here)['x.txt'] == 'x'; ok('a text that really is one letter is left alone')
def sync(browser):
    """Two-way sync: several devices, one Drive. No case may lose a file."""
    S, U, kind, device, call = world(browser); S['linked'] = True; S['expires'] = 3600
    F = S['files']; live = lambda: {(lambda p: p[:p.rfind('/') + 1] + f['name'])(json.loads(f['description'])['path']): f['data'].decode() for f in kind('synced')}
    here = "async()=>Object.fromEntries(await Promise.all((await listStore('files')).map(async f=>[f.path,await f.blob.text()])))"
    away = "async()=>Object.values(await getMeta('cloud-files')||{}).map(x=>x.path)"
    login = {'email': 'alice@example.com', 'password': 'correct-horse'}
    def go(d, action='sync-now', data=None):
        d.evaluate("async()=>{clearTimeout(soon);for(let i=0;i<200&&cloudBusy;i++)await new Promise(r=>setTimeout(r,25))}"); r = d.evaluate(call, [action, data or {}]); assert not r.get('error'), r; return r
    def start(login=login, **mode):
        c, d = device(); d.evaluate("()=>{window.autoSync=async()=>{}}"); d.evaluate(call, ['signin', login]); d.evaluate(call, ['sync-enable', mode]); return d
    put = lambda d, path, text: d.evaluate("([p,t])=>storeFile(p,new Blob([t]),true)", [path, text]); write = lambda d, path, text: d.evaluate("([p,t])=>replaceFile(p,new Blob([t]))", [path, text])
    manage = lambda d, action, path, dest='': d.evaluate("([a,p,d])=>localManage(new URLSearchParams({action:a,path:p,dest:d}))", [action, path, dest])
    bin = lambda d: d.evaluate("async()=>(await listStore('trash')).map(x=>x.path)")
    a, b = start(), start()
    for n in 'abcdefgh': put(a, 'Work/%s.txt' % n, 'text ' + n)
    r = go(a); assert r['uploaded'] == 8 and len(live()) == 8, r; r = go(b); assert r['downloaded'] == 8 and b.evaluate(here) == a.evaluate(here), r; r = go(a); assert r['uploaded'] == r['downloaded'] == r['deleted'] == r['moved'] == 0; ok('files reach Drive and the second device; a quiet round does nothing')
    n = len(F); write(a, 'Work/a.txt', 'text a, better'); go(a); go(b); assert b.evaluate(here)['Work/a.txt'] == 'text a, better' and len(F) == n and len(b.evaluate(here)) == 8; ok('an edit replaces the file everywhere, without extra copies')
    manage(a, 'move', 'Work/b.txt', 'Work/renamed.txt'); a.evaluate("tx(['folders'],'readwrite',t=>reqResult(t.objectStore('folders').put({path:'Home'})))"); manage(a, 'move', 'Work/c.txt', 'Home/c.txt'); go(a); go(b)
    now = b.evaluate(here); assert 'Work/renamed.txt' in now and 'Home/c.txt' in now and len(now) == 8 and len(F) == n + 1 and live().keys() == now.keys(), (now, live()); f = next(f for f in kind('synced') if f['name'] == 'c.txt'); assert F[f['parents'][0]]['name'] == 'Home'; ok('renaming and moving reach Drive and the other device, in the same Drive file')
    manage(a, 'trash', 'Work/d.txt'); go(a); go(b); assert 'Work/d.txt' not in b.evaluate(here) and 'Work/d.txt' not in live() and bin(b) == ['Work/d.txt']; ok('a deleted file goes to the trash in Drive and on the other device')
    b.evaluate("async()=>localManage(new URLSearchParams({action:'restore',id:(await listStore('trash'))[0].id}))"); go(b); go(a); assert a.evaluate(here)['Work/d.txt'] == 'text d' and 'Work/d.txt' in live(); ok('restoring on one device brings it back everywhere')
    write(a, 'Work/e.txt', 'from a'); write(b, 'Work/e.txt', 'from b'); go(a); go(b); go(a); now = a.evaluate(here); assert now == b.evaluate(here) == live() and now['Work/e.txt'] == 'from a' and [v for k, v in now.items() if k.startswith('Work/e (edited on ')] == ['from b'], now; ok('edits on two devices are both kept, with a clear name')
    manage(a, 'trash', 'Work/f.txt'); write(b, 'Work/f.txt', 'still needed'); go(a); go(b); go(a); assert a.evaluate(here)['Work/f.txt'] == 'still needed' == live()['Work/f.txt']; write(a, 'Work/f.txt', 'again'); manage(b, 'trash', 'Work/f.txt'); go(a); go(b); assert b.evaluate(here)['Work/f.txt'] == 'again'; ok('an edit wins over a delete on another device, in both orders')
    put(a, 'same.txt', 'one'); put(b, 'same.txt', 'two'); go(a); go(b); go(a); now = a.evaluate(here); assert now == b.evaluate(here) == live() and sorted(v for k, v in now.items() if k.startswith('same')) == ['one', 'two'], now; put(a, 'twin.txt', 'x'); put(b, 'twin.txt', 'x'); go(a); go(b); go(a); assert sum(k.startswith('twin') for k in live()) == 1 and a.evaluate(here) == b.evaluate(here) == live(); ok('two files with one name are both kept; the same file twice stays one')
    f = next(f for f in kind('synced') if f['name'] == 'g.txt'); f['name'] = 'from the app.txt'; go(a); assert a.evaluate(here)['Work/from the app.txt'] == 'text g'; f = next(f for f in kind('synced') if f['name'] == 'h.txt'); f['trashed'] = True; go(a); go(b); assert 'Work/h.txt' not in a.evaluate(here) and 'Work/h.txt' in bin(a) and a.evaluate(here) == b.evaluate(here); ok('renaming and deleting in the Drive app count too')
    i = next(i for i, f in F.items() if f.get('name') == 'a.txt'); S['lag'] = [i]; r = go(a); assert r['deleted'] == 0 and 'Work/a.txt' in a.evaluate(here); S['lag'] = []; go(a); assert len(a.evaluate(here)) == len(live()); ok('a file missing from a slow list is not taken for deleted')
    a.evaluate("heldPaths.add('Work/a.txt')"); write(b, 'Work/a.txt', 'changed elsewhere'); go(b); go(a); assert a.evaluate(here)['Work/a.txt'] == 'text a, better'; write(a, 'Work/a.txt', 'typed meanwhile'); a.evaluate("heldPaths.clear()"); go(a); go(b); go(a); now = a.evaluate(here); assert {'changed elsewhere', 'typed meanwhile'} <= set(now.values()) and now == b.evaluate(here) == live(), (now, b.evaluate(here), live()); ok('a file open in an editor is left alone; afterwards both versions are kept')
    # many deletions
    before = a.evaluate(here)
    for p in before: manage(a, 'trash', p)
    r = go(a); assert r['ask']['kind'] == 'many' and r['ask']['drive'] == len(before) and len(live()) == len(before), r; go(a, 'sync-answer', {'kind': 'many', 'choice': 'keep'}); assert a.evaluate(here) == before == live(); ok('many deletions wait for a yes; "keep" brings everything back')
    for p in list(before)[:4]: manage(a, 'trash', p)
    r = go(a); r = go(a, 'sync-answer', {'kind': 'many', 'choice': 'delete'}) if r['ask'] else r; go(b); r = go(b); assert len(live()) == len(before) - 4 and (r['ask'] or b.evaluate(here) == live()), r
    if r['ask']: go(b, 'sync-answer', {'kind': 'many', 'choice': 'delete'})
    assert a.evaluate(here) == b.evaluate(here) == live(); ok('after a yes they are deleted everywhere')
    # storage cleared: nothing is deleted
    n = len(live()); a.evaluate("async()=>{await tx(['files','folders','trash','meta'],'readwrite',async t=>{for(const s of ['files','folders','trash'])t.objectStore(s).clear();for(const k of await reqResult(t.objectStore('meta').getAllKeys()))if(k.startsWith('sync:')||k==='cloud-files')t.objectStore('meta').delete(k)})}"); go(a); assert len(a.evaluate(here)) == n == len(live()); ok('a cleared browser gets its files back and deletes nothing')
    # places
    p = sorted(live())[0]; text = live()[p]; go(a, 'sync-place', {'path': p, 'place': 'drive'}); go(a); assert p not in a.evaluate(here) and a.evaluate(away) == [p] and p in live() and p in b.evaluate(here); assert a.evaluate("p=>localFile(p).then(f=>f.blob.text())", p) == text and p not in a.evaluate(here) and a.evaluate("async p=>{await refresh();return state.files.find(f=>f.path===p).away}", p); ok('"only in Drive" frees the space here, stays listed and opens')
    write(a, p, 'edited from afar'); go(a); go(b); assert b.evaluate(here)[p] == 'edited from afar' and p not in a.evaluate(here) and a.evaluate("p=>localFile(p).then(f=>f.blob.text())", p) == 'edited from afar'; write(b, p, 'and back'); go(b); go(a); assert a.evaluate("p=>localFile(p).then(f=>f.blob.text())", p) == 'and back'; ok('files only in Drive can be edited, and follow edits from other devices')
    manage(a, 'move', p, 'far.txt'); go(a); go(b); assert b.evaluate(here)['far.txt'] == 'and back' and a.evaluate(away) == ['far.txt']; manage(a, 'trash', 'far.txt'); go(a); go(b); assert 'far.txt' not in live() and 'far.txt' not in b.evaluate(here); a.evaluate("async()=>localManage(new URLSearchParams({action:'restore',id:(await listStore('trash')).find(x=>x.path==='far.txt').id}))"); go(a); go(b); assert 'far.txt' in live() and b.evaluate(here)['far.txt'] == 'and back' and a.evaluate(away) == ['far.txt']; ok('files only in Drive can be renamed, deleted and restored')
    go(a, 'sync-place', {'path': 'far.txt', 'place': 'synced'}); go(a); assert a.evaluate(here)['far.txt'] == 'and back' and a.evaluate(away) == []
    go(a, 'sync-place', {'path': 'far.txt', 'place': 'drive'}); go(a); go(a, 'sync-place', {'path': 'far.txt', 'place': 'device'}); go(a); go(b); assert a.evaluate(here)['far.txt'] == 'and back' and 'far.txt' not in live() and 'far.txt' not in b.evaluate(here) and 'far.txt' in bin(b); write(a, 'far.txt', 'secret'); go(a); assert 'far.txt' not in live(); ok('"only on this device" leaves Drive and the other devices, also after an edit')
    put(a, 'Private/diary.txt', 'dear diary'); go(a, 'sync-place', {'folder': 'Private', 'place': 'device'}); go(a); put(a, 'Private/two.txt', '2'); go(a); assert not any(k.startswith('Private') for k in live()); go(a, 'sync-place', {'folder': 'Private', 'place': 'drive'}); go(a); go(a); assert {'Private/diary.txt', 'Private/two.txt'} <= set(live()) and sorted(a.evaluate(away)) == ['Private/diary.txt', 'Private/two.txt']; ok('a choice for a folder counts for what is in it, new files included')
    assert go(a, 'sync-fetch')['fetched'] == 2 and a.evaluate(away) == [] and a.evaluate(here)['Private/two.txt'] == '2'; ok('everything can be brought back before sync is switched off')
    # trouble
    go(a, 'sync-place', {'folder': 'Private', 'place': 'synced'}); go(a); go(b); go(a); S['quota'] = True; put(a, 'big idea.txt', 'no room'); manage(b, 'trash', 'Private/two.txt'); go(b); r = go(a); assert r['problems'] == [{'path': 'big idea.txt', 'why': 'full'}] and 'Private/two.txt' not in a.evaluate(here) and a.evaluate(here)['big idea.txt'] == 'no room', r; S['quota'] = False; go(a); assert live()['big idea.txt'] == 'no room'; assert go(a, 'drive-space') == {'limit': 1000, 'used': 400}; ok('a full Drive keeps the file here and the rest goes on; later it is uploaded')
    a.evaluate("storeFile('huge.bin',new Blob([new Uint8Array(51*1024*1024)]))"); r = go(a); assert r['problems'] == [{'path': 'huge.bin', 'why': 'large'}] and 'huge.bin' not in live(); manage(a, 'trash', 'huge.bin'); ok('a file over 50 MB stays here and is named')
    f = next(f for f in kind('synced') if f['name'] == 'big idea.txt'); a.evaluate("()=>{window.realPut=putSynced;putSynced=async()=>{throw new DOMException('full','QuotaExceededError')}}"); put(b, 'late.txt', 'late'); go(b); r = go(a); assert r['problems'] == [{'path': 'late.txt', 'why': 'device-full'}] and a.evaluate(away) == ['late.txt'], r; a.evaluate("()=>{putSynced=realPut}"); go(a, 'sync-place', {'path': 'late.txt', 'place': 'synced'}); go(a); assert a.evaluate(here)['late.txt'] == 'late'; ok('a full device leaves the file in Drive and says so')
    put(a, 'cut.txt', 'cut'); a.evaluate("()=>{window.realUp=driveUpload;driveUpload=async(...x)=>{await realUp(...x);throw Error('connection lost')}}"); assert a.evaluate(call, ['sync-now'])['error'] == 'connection lost'; a.evaluate("()=>{driveUpload=realUp}"); go(a); assert sum(f['name'] == 'cut.txt' for f in kind('synced')) == 1 and a.evaluate(here) == live() | {'far.txt': 'secret'}; ok('an interrupted round goes on without duplicates')
    # another account on the same device
    mine = set(live()); a.evaluate(call, ['signout']); a.evaluate(call, ['signin', {**login, 'email': 'eve@example.com'}]); saved = dict(F); F.clear(); a.evaluate(call, ['sync-enable']); put(a, 'eve.txt', 'e'); r = go(a); assert r['ask']['kind'] == 'foreign' and r['ask']['count'] == len(mine) and list(live()) == ['eve.txt'], (r, live()); go(a, 'sync-answer', {'kind': 'foreign', 'choice': 'leave'}); r = go(a); assert not r['ask'] and list(live()) == ['eve.txt']; ok("another account does not get the first account's files without a yes")
    F.clear(); F.update(saved); a.evaluate(call, ['signout']); a.evaluate(call, ['signin', login]); a.evaluate(call, ['sync-enable']); r = go(a); assert set(live()) == mine and r['ask']['names'] == ['eve.txt'], (r, live()); ok('back in the first account, its files are untouched')
    # big Drive, new device; chosen files only
    d = start(); d.evaluate("()=>{window.realFields=readRemoteFile;readRemoteFile=f=>{const r=realFields(f);return r&&{...r,size:200*1024*1024}}}"); r = go(d); assert r['ask']['kind'] == 'new' and d.evaluate(here) == {} and set(d.evaluate(away)) == set(live()), r; go(d, 'sync-answer', {'kind': 'new', 'choice': 'all'}); go(d); assert d.evaluate(here) == live(); ok('a big Drive is listed at once on a new device and downloaded after a yes')
    e = start(mode='chosen'); put(e, 'mine only.txt', 'm'); go(e); assert 'mine only.txt' not in live() and len(e.evaluate(here)) == len(live()) + 1; r = go(e); assert set(live()) <= set(e.evaluate(here)); go(e, 'sync-place', {'path': 'mine only.txt', 'place': 'synced'}); go(e); assert live()['mine only.txt'] == 'm'; ok('with "only the ones I choose" new files stay here until chosen')
    e.evaluate("show('account')"); row = e.get_by_role('button', name=re.compile('Which files sync')); row.wait_for(); assert 'Only the ones I choose' in row.inner_text(); row.click(); e.get_by_role('dialog', name='Which files should sync?').get_by_role('button', name=re.compile('All files')).click(); e.wait_for_function("[...document.querySelectorAll('.line-row')].some(r=>/Which files sync/.test(r.innerText)&&/All files/.test(r.innerText))"); go(e, 'sync-mode', {'mode': 'chosen'})
    # Signing out does not make Folio forget the choice about sync.
    signed = lambda d: d.evaluate("async s=>{await connectedCall('signin',s);await afterSignIn(true)}", login); on = lambda d: (lambda s: (s['sync'], s['mode']))(d.evaluate(call, ['status']))
    m = start(mode='chosen'); m.evaluate(call, ['signout']); assert on(m)[0] is False; signed(m); assert on(m) == (True, 'chosen'); assert m.get_by_role('dialog', name='Which files should sync?').count() == 0
    m.evaluate(call, ['sync-disable']); m.evaluate(call, ['signout']); signed(m); assert on(m)[0] is False; ok('after signing in again sync is as it was on this device, on or off')
    c9, w = device(); w.evaluate("()=>{window.autoSync=async()=>{}}"); signed(w); assert on(w) == (True, 'chosen'); ok('a new, empty device switches sync on by itself')
    c10, w = device(); w.evaluate("()=>{window.autoSync=async()=>{}}"); put(w, 'friend.txt', 'f'); signed(w); w.get_by_role('dialog', name='Which files should sync?').wait_for(); assert on(w)[0] is False and 'friend.txt' not in live(); ok('a new device with files of its own asks first')
    # Deleting while sync is off counts for this device only; a shared device can be left clean.
    x = start(); go(x); keepers = set(live()); one = sorted(p for p in x.evaluate(here))[0]; x.evaluate(call, ['sync-disable']); manage(x, 'trash', one); assert one not in x.evaluate(here); go(x, 'sync-enable', {'mode': 'all'}); go(x); go(x); assert set(live()) == keepers and one in x.evaluate(here); manage(x, 'trash', one); go(x); assert one not in live(); keepers -= {one}; ok('a file deleted while sync was off comes back; with sync on the deletion counts')
    put(x, 'only here.txt', 'o'); x.evaluate(call, ['sync-place', {'path': 'only here.txt', 'place': 'device'}]); x.evaluate("refresh()"); x.evaluate("show('account')"); x.get_by_role('button', name='Sign out').click(); x.get_by_role('button', name=re.compile('Remove synced files')).click(); x.get_by_text('removed from this device, 1 not in Drive stay here').wait_for(); x.wait_for_function('!cloudSession'); assert set(x.evaluate(here)) == {'only here.txt'} and set(live()) == keepers, (x.evaluate(here), live()); signed(x); go(x); go(x); assert set(live()) == keepers == set(x.evaluate(here)) - {'only here.txt'}, set(live()) ^ keepers; ok('leaving a shared device removes the synced files here only; they return after signing in')
    # The general choice can change at any time and never removes anything from Drive.
    before = set(live()); go(e, 'sync-mode', {'mode': 'all'}); put(e, 'later.txt', 'l'); go(e); assert set(live()) == before | {'later.txt'}; go(e, 'sync-mode', {'mode': 'chosen'}); go(e); go(e); put(e, 'private.txt', 'p'); go(e); assert set(live()) == before | {'later.txt'} and e.evaluate(here)['private.txt'] == 'p'
    go(e, 'sync-disable'); go(e, 'sync-enable', {'mode': 'all'}); go(e); go(e, 'sync-disable'); go(e, 'sync-enable', {'mode': 'chosen'}); go(e); go(e); assert set(live()) == before | {'later.txt', 'private.txt'}, set(live()) ^ before; ok('changing which files sync, also by turning sync off and on, takes nothing out of Drive')
    # coming from 1.9
    F.clear(); g = start(); K = "drive:'+cfg.url+':'+cloudSession.user.id+':'+cloudConnection"
    for p in ['keep.txt', 'gone.txt', 'edit.txt']: put(g, p, p)
    go(g); g.evaluate("async()=>{const h=async t=>sha(new Blob([t])),base={},seen=[];for(const p of ['keep.txt','gone.txt','edit.txt']){base[p]=await h(p);seen.push(p+'\\n'+base[p])}await saveMeta('" + K + ",{seen,base});await tx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').delete(syncKey())))}"); manage(g, 'trash', 'gone.txt'); write(g, 'edit.txt', 'new words'); n = len(F); r = go(g)
    assert r['ask'] == {'kind': 'old', 'drive': 1, 'here': 0, 'names': ['gone.txt']} and len(F) == n and live()['edit.txt'] == 'new words' and 'gone.txt' not in g.evaluate(here), (r, live()); go(g, 'sync-answer', {'kind': 'old', 'choice': 'delete'}); assert set(live()) == {'keep.txt', 'edit.txt'} == set(g.evaluate(here)); r = go(g); assert not r['ask']; ok('coming from 1.9: no second upload, and one question about old leftovers')
    for d in [a, b, g]: assert d.errors == [], d.errors
def cloud(browser):
    """Browser side of accounts, sync and transfers."""
    S, U, kind, device, call = world(browser)
    c1, a = device(); login = {'email': 'alice@example.com', 'password': 'correct-horse'}
    assert a.evaluate(call, ['signin', {**login, 'password': 'wrong-horse'}])['error'] == 'Invalid login credentials'; ok('a wrong password shows a useful message')
    assert a.evaluate(call, ['signin', login])['user']['id'] == 'alice'
    a.reload(); assert a.evaluate(call, ['status'])['user']['email'] == 'alice@example.com'
    got = a.evaluate("Promise.all([1,2,3,4].map(()=>connectedCall('account-info')))"); assert len(got) == 4 and S['n'] >= 3; ok('sign-in survives reload; parallel calls refresh an expiring session safely')
    S['expires'] = 3600;
    a.goto('about:blank'); a.goto(BASE + '/workspace/#drive-link?code=c0de&state=st'); a.get_by_text('Google Drive connected', exact=True).wait_for(); assert S['linked'] and 'c0de' not in a.url; ok('returning from Google finishes the link and clears the code from the address')
    a.evaluate("storeFile('Notes/week1.txt',new Blob(['hello']),true)"); a.evaluate(call, ['sync-enable']); assert a.evaluate(call, ['sync-now'])['uploaded'] == 1
    f = kind('synced')[0]; sub = S['files'][f['parents'][0]]; assert f['name'] == 'week1.txt' and f['data'] == b'hello' and sub['name'] == 'Notes' and S['files'][sub['parents'][0]]['name'] == 'Folio', S['files']; assert a.evaluate(call, ['drive-folder'])['url'].endswith('/folders/f0'); ok('synced files are ordinary files in a visible Folio folder')
    a.reload(); a.wait_for_function("connectedCall('status').then(s=>s.sync)"); ok('sync uploads, and stays on after reload')
    idle = '!cloudBusy&&!changedHere'; a.wait_for_function(idle); a.evaluate('autoSync()'); a.wait_for_function(idle); n = S['asked']; a.evaluate('(async()=>{for(let i=0;i<5;i++)await autoSync()})()'); assert S['asked'] == n; a.evaluate("storeFile('Notes/week2.txt',new Blob(['two']),true).then(autoSync)"); assert S['asked'] == n + 1 and len(kind('synced')) == 2; ok('automatic sync only asks Google after a change or a minute')
    a.evaluate("storeFile('Notes/week3.txt',new Blob(['three']),true)"); a.wait_for_function("cloudLast?.total===3", timeout=12000); assert len(kind('synced')) == 3; ok('a change is synced by itself a few seconds later')
    a.evaluate("async()=>{await refresh();shareFile(state.files.find(f=>f.path==='Notes/week1.txt'))}"); a.get_by_role('button', name='Google Drive link').click(); a.locator('.connected-panel:visible .document-name').get_by_text('week1').wait_for(); a.get_by_role('button', name='Create link').click(); a.get_by_label('Google Drive link').wait_for(); assert a.get_by_label('Google Drive link').input_value() == 'https://drive.google.com/file/d/f%d/view' % (len(S['files']) - 1)
    f = kind('shared')[0]; assert f['open'] and f['data'] == b'hello' and f['name'] == 'week1.txt' and S['files'][f['parents'][0]]['name'] == 'Shared links', f; a.get_by_role('button', name='Back', exact=True).click(); a.get_by_role('button', name='Stop sharing').click(); a.get_by_text('Nothing shared yet.').wait_for(); assert not f['open'] and f['trashed']; ok('a Drive link is created in the Folio folder and can be switched off')
    S['noshare'] = True; assert 'does not allow links' in a.evaluate(call, ['drive-share', {'path': 'Notes/week1.txt'}])['error'] and list(S['files'].values())[-1]['trashed'] and len(kind('folder')) == 1 and len(kind('subfolder')) == 2; S['noshare'] = False
    n = a.evaluate("listStore('files').then(l=>l.length)"); a.evaluate("show('share')"); a.get_by_role('button', name='Send a file').click()
    with a.expect_file_chooser() as fc: a.get_by_role('button', name='Choose from this device').click()
    fc.value.set_files({'name': 'fresh.txt', 'mimeType': 'text/plain', 'buffer': b'fresh'}); a.get_by_role('button', name='Google Drive link').click(); a.get_by_role('button', name='Create link').click(); a.get_by_label('Google Drive link').wait_for(); assert kind('shared')[0]['data'] == b'fresh' and kind('shared')[0]['name'] == 'fresh.txt' and a.evaluate("listStore('files').then(l=>l.length)") == n; ok('a file from the device can be shared without adding it to the library'); ok('a refused link leaves no copy behind; the folder is reused')
    c3, bob = device(); bob.evaluate(call, ['signin', {**login, 'email': 'bob@example.com'}]); bob.evaluate(call, ['profile', {'handle': 'bob'}]); bob.evaluate(call, ['devices-ready']); a.evaluate(call, ['profile', {'handle': 'alice'}])
    assert a.evaluate(call, ['send', {'path': 'Notes/week1.txt', 'recipient': '@nobody'}])['error'] == 'Recipient not found'
    if not a.evaluate("connectedCall('status').then(s=>s.sync)"): a.evaluate("connectedCall('sync-enable')")
    a.evaluate("show('account')"); link = a.get_by_role('link', name='Open the folder in Drive'); link.wait_for(); assert link.get_attribute('href').startswith('https://drive.google.com/drive/folders/f') and link.get_attribute('target') == '_blank'; ok('the Drive folder opens as a normal link, without an empty page in between')
    S['full'] = True; assert a.evaluate(call, ['send', {'path': 'Notes/week1.txt', 'recipient': '@bob'}])['error'].endswith('or share a Google Drive link instead.'); S['full'] = False; ok('full transfer space points to a Drive link')
    r = a.evaluate(call, ['send', {'path': 'Notes/week1.txt', 'recipient': '@bob'}]); assert 'error' not in r, r
    bob.evaluate("show('home');arrivals.forget();arrivals.look()"); bob.get_by_text('@alice sent you a file').wait_for(); assert bob.locator('.count:visible').first.inner_text() == '1'; bob.screenshot(path=SHOTS + '/arrival.png')
    bob.evaluate("arrivals.forget();arrivals.look()"); bob.get_by_role('button', name='Open', exact=True).click(); bob.locator('.is-new').wait_for(); assert bob.locator('.count').count() == 0; bob.screenshot(path=SHOTS + '/arrival-open.png')
    bob.evaluate("show('home');arrivals.forget();arrivals.look()"); bob.wait_for_timeout(800); assert bob.locator('.count').count() == 0; bob.evaluate("show('share')"); bob.locator('.cloud-transfer-row').first.wait_for(); assert bob.locator('.is-new').count() == 0; ok('a new file shows a number on Share and a message, once')
    r = bob.evaluate(call, ['receive', {'id': next(iter(S['transfers']))}]); assert r == {'path': 'Received/week1.txt'}, r; ok('send to a user and receive')
    c4, d = device(); d.evaluate("show('account')"); d.get_by_text('New accounts are created by').wait_for(); assert d.get_by_role('button', name='Create account').count() == 0; ok('email sign-up is not offered without a mail service')
    S['google'] = S['deny'] = True; c5, g = device(); g.evaluate("show('account')"); g.get_by_role('button', name='Continue with Google').wait_for(); assert g.locator('input[type=password]').count() == 0; ok('with Google, no email form is shown'); g.get_by_role('button', name='Continue with Google').click(); g.get_by_text('Google sign-in was cancelled.').wait_for(); assert g.url.endswith('/workspace/'), g.url
    S['deny'] = False; g.get_by_role('button', name='Continue with Google').click(); g.get_by_text('gina@example.com').wait_for(); assert g.url.endswith('/workspace/'); g.reload(); assert g.evaluate(call, ['status'])['user']['email'] == 'gina@example.com'; ok('Continue with Google: cancel, sign in, clean address, stays signed in')
    c6, h = device(); h.goto(BASE + '/workspace/?code=g00gle'); h.get_by_text('This sign-in was started somewhere else').wait_for(); assert h.evaluate(call, ['status'])['user'] is None; ok("another person's sign-in link does nothing")
    # Straight to Google and back, then the username
    S['client'] = 'x.apps.googleusercontent.com'; S['nameless'] = ['nora']; S['handles']['nora_naslund'] = 'someone'; S['deny'] = True; c7, n = device(); n.evaluate("show('account')"); n.get_by_role('button', name='Continue with Google').click(); n.get_by_text('Google sign-in was cancelled.').wait_for(); assert n.url.endswith('/workspace/'), n.url
    S['deny'] = False; n.get_by_role('button', name='Continue with Google').click(); box = n.get_by_role('dialog', name='Choose your username'); box.wait_for(); q = S['asked_google']; assert q['redirect_uri'] == [BASE + '/workspace/'] and 'supabase' not in str(q) and n.url.endswith('/workspace/'), (q, n.url); ok('Google sign-in goes straight back to Folio, without the account server in between')
    field = box.get_by_label('username').last; assert field.input_value() == 'nora', field.input_value(); box.get_by_text('@nora is free').wait_for(); n.keyboard.press('Escape'); assert box.is_visible(); field.fill('nora_naslund'); box.get_by_text('@nora_naslund is taken').wait_for(); assert box.get_by_role('button', name='Continue').is_disabled(); field.fill('N!'); box.get_by_text('3 to 30 lowercase').wait_for()
    n.reload(); box.wait_for(); field.fill('nora_n'); box.get_by_text('@nora_n is free').wait_for(); box.get_by_role('button', name='Continue').click(); n.get_by_text('Welcome, @nora_n').wait_for(); n.evaluate("show('account')"); n.get_by_text('@nora_n', exact=True).wait_for(); n.reload(); n.wait_for_timeout(1200); assert n.get_by_role('dialog', name='Choose your username').count() == 0; ok('a username is required once, with a free suggestion and a check while typing')
    n.evaluate("show('account')"); n.get_by_role('button', name='Change', exact=True).click(); n.get_by_label('username').last.fill('nora_new'); n.get_by_text('@nora_new is free').wait_for(); n.get_by_role('dialog').get_by_role('button', name='Continue').click(); n.get_by_text('You are now @nora_new').wait_for(); ok('the username can be changed later')
    n.evaluate("show('account')"); S['deny'] = True; n.get_by_role('button', name='Switch account').click(); n.get_by_text('Google sign-in was cancelled.').wait_for(); assert n.evaluate(call, ['status'])['user']['id'] == 'nora'
    S['deny'] = False; S['as'] = 'omar'; n.evaluate("show('account')"); n.get_by_role('button', name='Switch account').click(); n.get_by_text('omar@example.com').wait_for(); assert S['asked_google']['prompt'] == ['select_account'] and S['logouts'] == ['scope=local']; S['logouts'].clear(); ok('switching the account always asks which one; cancelling keeps the old one')
    c8, k = device(); k.goto('about:blank'); k.goto(BASE + '/workspace/#state=signin.abc&id_token=mallory'); k.get_by_text('This sign-in was started somewhere else').wait_for(); assert k.evaluate(call, ['status'])['user'] is None; ok("another person's Google answer does nothing"); S['client'] = None; [c.close() for c in (c7, c8)]
    g.evaluate("show('account')"); g.get_by_role('button', name='Delete account').click(); g.get_by_role('button', name='Continue with Google').wait_for(); assert S['deleted'] == 'gina' and g.evaluate("getMeta('session')") is None; ok('an account can be deleted from Folio')
    a.evaluate(call, ['signout']); assert S['logouts'] == ['scope=local']; a.reload(); assert a.evaluate(call, ['status'])['user'] is None and a.evaluate("getMeta('session')") is None; ok('sign-out clears this device only')
    for c in (c1, c3): c.close()
def sealed(browser):
    """Encrypted transfers: what must arrive, what must be refused, and what the server must never see."""
    S, U, kind, device, call = world(browser); S['expires'] = 3600; T = lambda: list(S['transfers'].values())[-1]
    def user(name, new=True):
        c, d = device(); d.evaluate(call, ['signin', {'email': name + '@example.com', 'password': 'correct-horse'}]); new and d.evaluate(call, ['profile', {'handle': name}]); r = d.evaluate(call, ['devices-ready']); assert 'error' not in r, r; return d
    def send(d, to, path='Secret plan ÄÖ.txt', **more): return d.evaluate(call, ['send', {'path': path, 'recipient': to, **more}])
    def take(d, **more): return d.evaluate(call, ['receive', {'id': T()['id'], **more}])
    text = "p=>localFile(p).then(f=>f.blob.text())"; me = "getMeta('device-keys').then(a=>Object.values(a)[0].device)"
    a, b, eve = user('alice'), user('bob'), user('eve'); a.evaluate("storeFile('Secret plan ÄÖ.txt',new Blob(['the quiet otter sleeps'],{type:'text/plain'}))")
    a.evaluate("()=>storeFile('empty.txt',new Blob([]))"); r = send(a, '@bob'); assert r.get('status') == 'ready', r; r = take(b); assert r == {'path': 'Received/Secret plan ÄÖ.txt'} and b.evaluate(text, r['path']) == 'the quiet otter sleeps', r; ok('a file arrives with its name and contents')
    assert send(a, 'bob', 'empty.txt')['status'] == 'ready' and take(b)['path'] == 'Received/empty.txt'; sizes = len(S['objects'][T()['object_path']]); assert sizes == len(list(S['objects'].values())[0]) > 16384; ok('small files all look the same size')
    send(a, 'bob'); assert 'no longer available' in take(eve)['error']; T()['to'] = 'eve'; assert 'not encrypted for this device' in take(eve)['error']; T()['to'] = 'bob'; ok('another person cannot open it, even if the server hands it over')
    # changed on the server
    good = S['objects'][T()['object_path']]; n = b.evaluate("listStore('files').then(l=>l.length)")
    for what, bad in {'one bit in the contents': good[:-9000] + bytes([good[-9000] ^ 1]) + good[-8999:], 'the end is missing': good[:-5000], 'the start': b'x' + good[1:], 'blocks repeated': good + good[-500:], 'plain text instead': b'HELLO', 'nothing': b''}.items():
        S['objects'][T()['object_path']] = bad; assert 'changed or damaged' in take(b)['error'], what
    first = list(S['objects'].values())[0]; S['objects'][T()['object_path']] = first; assert 'cannot confirm' in take(b)['error']; S['objects'][T()['object_path']] = good; T()['sender'] = 'eve'; assert 'cannot confirm' in take(b)['error']; T()['sender'] = 'alice'; assert b.evaluate("listStore('files').then(l=>l.length)") == n; ok('a changed, cut, exchanged or wrongly labelled file is refused and not saved')
    # forged by someone who has the public keys
    forged = a.evaluate("""async([id,evil])=>{const who=await personOf('bob'),own=await ownKeys(),pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']),fake={sign:pair.privateKey,sign_key:base64url(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))};
      const make=async(info,key)=>[...new Uint8Array(await (await encryptFor(who.devices.map(d=>d.seal_key),await pack(new Blob(['forged']),info,key))).arrayBuffer())],base={id,from:'alice',to:'bob',name:'x.txt'};
      return [await make(base,fake),await make(base,null),await make(base,{...fake,sign_key:own.sign_key}),await make({...base,to:'carol'},own),await make({...base,id:crypto.randomUUID()},own),await make({...base,name:evil},own)]}""", [T()['id'], '../../../.ssh/<img src=x onerror=alert(1)>\u202e.html'])
    for bad, why in zip(forged[:5], ['does not belong', 'cannot confirm', 'cannot confirm', 'cannot confirm', 'cannot confirm']): S['objects'][T()['object_path']] = bytes(bad); r = take(b); assert why in r.get('error', ''), (why, r)
    ok('a foreign signature, none, a copied one, or one for another person or transfer is refused')
    S['objects'][T()['object_path']] = bytes(forged[5]); r = take(b)['path']; assert r.startswith('Received/') and '/' not in r[9:] and '<' not in r and '..' not in r.split('/'), r; b.evaluate("refresh().then(()=>show('library'))"); b.wait_for_timeout(300); assert b.locator('img[src=x]').count() == 0; assert b.evaluate("['text/html','image/svg+xml','application/xhtml+xml','text/plain;x=1'].every(t=>harmlessType(t)==='')"); ok('a harmful file name becomes a harmless one')
    # a swapped key: the server adds or exchanges a device of Bob
    S['objects'][T()['object_path']] = good; eves = next(iter(S['devices']['eve'].values())); bobs = dict(S['devices']['bob']); count = len(S['transfers']); S['devices']['bob']['fake'] = {**eves, 'confirmed': {next(iter(bobs)): 'C' * 86}}; r = send(a, 'bob'); assert r['ask'] == 'new-device' and len(S['transfers']) == count, r
    S['devices']['bob'] = {'fake': dict(eves)}; r = send(a, 'bob'); assert r['ask'] == 'new-device' and len(S['transfers']) == count; assert send(a, 'bob', accept=['0' * 64])['ask'] == 'new-device'; S['devices']['bob'] = bobs; assert send(a, 'bob')['status'] == 'ready'; ok('an added or exchanged key is noticed before anything is sent')
    # comparing codes
    p, q = a.evaluate(call, ['person-code', {'handle': 'bob'}]), b.evaluate(call, ['person-code', {'handle': 'alice'}]); assert p['digits'] == q['digits'] and p['qr'] == q['qr'] and re.fullmatch(r'(\d{5} ){5}\d{5}', p['digits'][0]); S['devices']['bob'] = {'fake': dict(eves)}; assert a.evaluate(call, ['person-code', {'handle': 'bob'}])['qr'] != q['qr'] and 'Something changed' in a.evaluate(call, ['person-checked', {'handle': 'bob', 'qr': p['qr']}])['error']; S['devices']['bob'] = bobs
    assert a.evaluate(call, ['person-checked', {'handle': 'bob', 'qr': p['qr']}]) == {'ok': True}; S['devices']['bob'] = {**bobs, 'fake': dict(eves)}; r = send(a, 'bob', accept=send(a, 'bob')['fresh']); assert r['ask'] == 'blocked'; S['devices']['bob'] = bobs; ok('both see the same code; after comparing, an unknown device stops sending')
    # a second device of Bob
    b2 = user('bob', False); assert send(a, 'bob')['ask'] == 'blocked'; r = b.evaluate(call, ['devices-ready']); assert len(r['joined']) == 1, r; assert b.evaluate(call, ['devices-ready'])['joined'] == []; assert b.evaluate(call, ['person-code', {'handle': 'alice'}]) == {'confirmFirst': 1}; ok('a new device is named once on the others, and has to be confirmed before codes are compared')
    i1, i2 = b.evaluate(me), b2.evaluate(me); p, q = b.evaluate(call, ['device-code', {'id': i2}]), b2.evaluate(call, ['device-code', {'id': i1}]); assert p['qr'] == q['qr']
    assert b.evaluate(call, ['device-confirmed', {'id': i2, 'qr': p['qr']}]) == {'ok': True} == b2.evaluate(call, ['device-confirmed', {'id': i1, 'qr': q['qr']}]); assert send(a, 'bob')['status'] == 'ready' and take(b)['path'] and take(b2)['path']; assert [d['trusted'] or d['here'] for d in b2.evaluate(call, ['account-info'])['devices']] == [True, True]; ok('a device confirmed by the old one needs no question, and both can open the file')
    b2.evaluate("storeFile('back.txt',new Blob(['back']))"); assert send(b2, 'alice', 'back.txt')['status'] == 'ready' and take(a)['path'] == 'Received/back.txt'; ok('the new device can send, and is known')
    assert b.evaluate(call, ['device-remove', {'id': i2}]) == {'ok': True}; assert send(a, 'bob')['status'] == 'ready' and 'removed from your account' in take(b2)['error'] and b2.evaluate(call, ['status'])['user'] is None and take(b)['path']; ok('a removed device gets nothing new and is signed out')
    b2.evaluate(call, ['signin', {'email': 'bob@example.com', 'password': 'correct-horse'}]); b2.evaluate(call, ['devices-ready']); assert b2.evaluate(me) != i2 and send(a, 'bob')['ask'] == 'blocked' and a.evaluate(call, ['person-unchecked', {'handle': 'bob'}]) == {'ok': True}; r = send(a, 'bob'); assert r['ask'] == 'new-device' and send(a, 'bob', accept=r['fresh'])['status'] == 'ready' and 'path' in take(b2); ok('after removing the check it is a question again, and a yes counts for exactly that device')
    # received from an unknown device first, a username that moved on, a person without keys
    r = send(b2, 'alice', 'back.txt'); assert r['status'] == 'ready' and take(a)['path']; b3 = user('bob', False); b3.evaluate("storeFile('3.txt',new Blob(['3']))"); send(b3, 'alice', '3.txt'); r = take(a); assert r['ask'] == 'new-device' and take(a, accept=r['fresh'])['path'] == 'Received/3.txt'; ok('a file from an unknown device is saved only after a yes')
    S['handles']['bob'] = 'eve'; r = send(a, 'bob'); assert r['ask'] == 'other', r; S['handles']['bob'] = 'bob'; S['handles']['carol'] = 'carol'; assert send(a, 'carol')['ask'] == 'none'; ok('a username with a new owner is noticed; a person without keys gets nothing unencrypted')
    # interrupted, large, reload
    count = len(S['objects']); S['cut'] = True; assert send(a, 'eve')['error'] and T()['status'] == 'cancelled' and len(S['objects']) == count; S['cut'] = False; assert send(a, 'eve')['status'] == 'ready'; ok('an interrupted upload leaves nothing half-sent and can be repeated')
    a.evaluate("()=>{const b=new Uint8Array(25*1024*1024);for(let i=0;i<b.length;i+=65536)crypto.getRandomValues(b.subarray(i,i+65536));return storeFile('big.bin',new Blob([b]))}"); start = time.time(); assert send(a, 'eve', 'big.bin')['status'] == 'ready'; assert take(eve)['path'] == 'Received/big.bin' and T()['file_size'] <= 27262976; same = "p=>localFile(p).then(f=>sha(f.blob))"; assert a.evaluate(same, 'big.bin') == eve.evaluate(same, 'Received/big.bin'); print('    25 MB there and back: %.1f s' % (time.time() - start)); a.evaluate("storeFile('more.bin',new Blob([new Uint8Array(25*1024*1024+1)]))"); assert 'larger than 25 MB' in send(a, 'eve', 'more.bin')['error']; ok('the largest file fits, one byte more does not')
    a.reload(); a.wait_for_function("typeof connectedCall==='function'"); keep = a.evaluate(me); assert send(a, 'eve')['status'] == 'ready' and a.evaluate(me) == keep; a.evaluate(call, ['signout']); a.evaluate(call, ['signin', {'email': 'alice@example.com', 'password': 'correct-horse'}]); assert send(a, 'eve')['status'] == 'ready' and a.evaluate(me) == keep and take(eve)['path']; ok('the keys survive a reload and signing out')
    assert a.evaluate("getMeta('device-keys').then(async a=>{const k=Object.values(a)[0];try{await crypto.subtle.exportKey('pkcs8',k.sign);return 'exported'}catch{return k.sign.extractable}})") is False
    # nothing readable leaves the device
    wire = b'\n'.join(S['wire']) + b''.join(S['objects'].values()) + json.dumps([S['transfers'], S['devices']]).encode(); secrets = [k for d in (a, b, b2, b3, eve) for k in d.evaluate("getMeta('device-keys').then(a=>Object.values(a).map(k=>k.secret))")]; assert len(secrets) == 5
    import urllib.parse as up
    for word in [*secrets, 'AGE-SECRET-KEY', 'quiet otter', 'Secret plan', up.quote('Secret plan'), base64.b64encode(b'the quiet otter').decode()[:18], hashlib.sha256(b'the quiet otter sleeps').hexdigest(), 'back.txt', 'big.bin']: assert word.encode() not in wire and word.lower().encode() not in wire, word
    ok('server, storage and addresses hold no name, contents, fingerprint or secret key'); assert not a.errors + b.errors + eve.errors, a.errors + b.errors + eve.errors
def links(browser):
    """Links with the key after the #, and the screens around encrypted sharing on a phone."""
    S, U, kind, device, call = world(browser); S['expires'] = 3600; c, a = device(); a.set_viewport_size({'width': 360, 'height': 740}); a.evaluate(call, ['signin', {'email': 'alice@example.com', 'password': 'correct-horse'}]); a.evaluate(call, ['profile', {'handle': 'alice'}]); a.evaluate("storeFile('Rent contract.txt',new Blob(['two rooms and a stove'],{type:'text/plain'})).then(refresh)")
    fits = lambda d: d.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('dialog[open]')].every(x=>x.scrollWidth<=x.clientWidth+1)")
    a.evaluate("shareFile(state.files[0])"); a.wait_for_timeout(400); a.screenshot(path=SHOTS + '/sealed-share.png'); a.get_by_role('button', name=re.compile('^Encrypted link')).click(); a.get_by_role('heading', name='Encrypted link').wait_for(); a.get_by_role('button', name='Create link').wait_for(); assert fits(a); a.screenshot(path=SHOTS + '/sealed-link.png'); a.get_by_role('button', name='Create link').click(); field = a.get_by_label('Encrypted link', exact=True); field.wait_for(); url = field.input_value(); ID, key = url.split('#open=')[1].split('.'); assert len(key) >= 58; a.screenshot(path=SHOTS + '/sealed-link-made.png'); ok('a link is made')
    def visit(url):
        c, d = device(); d.goto('about:blank'); d.goto(url); d.get_by_role('button', name='Open file').wait_for(); assert '#' not in d.url and d.evaluate("JSON.stringify([location.href,history.state])").find(key) < 0; return d
    d = visit(url); d.set_viewport_size({'width': 360, 'height': 740}); d.screenshot(path=SHOTS + '/sealed-open.png'); assert next(iter(S['links'].values()))['opened'] == 0; d.get_by_role('button', name='Open file').click(); d.get_by_text('Rent contract').wait_for(); assert fits(d); d.screenshot(path=SHOTS + '/sealed-opened.png'); d.get_by_role('button', name=re.compile('^Save in Folio')).click(); d.get_by_text('Saved Received/Rent contract.txt').wait_for(); assert d.evaluate("localFile('Received/Rent contract.txt').then(f=>f.blob.text())") == 'two rooms and a stove'; ok('someone without an account opens it; the key leaves the address at once')
    held = d.evaluate("async()=>JSON.stringify([await Promise.all(['meta','files'].map(s=>tx([s],'readonly',t=>reqResult(t.objectStore(s).getAll())))),Object.entries(localStorage),Object.entries(sessionStorage),reportDetails()])"); assert key not in held; got = d.evaluate("async()=>{const out=[];for(const n of await caches.keys())for(const r of await (await caches.open(n)).keys())out.push(r.url);return out.join()}"); assert key not in got; ok('the key is not kept on the visitor\u2019s device')
    d.evaluate("u=>{location.hash=u}", url.split('#')[1]); d.get_by_role('button', name='Open file').wait_for(); assert '#' not in d.url; ok('a link also opens while Folio is already open')
    e = visit(url[:-1] + ('q' if url[-1] != 'q' else 'p')); e.get_by_role('button', name='Open file').click(); e.get_by_text('The link is not complete').wait_for(); e.goto('about:blank'); e.goto(url[:-30]); e.get_by_text('This link is not complete').wait_for(); ok('a wrong or shortened key does not open it')
    path = next(iter(S['links'].values()))['object_path']; good = S['objects'][path]; S['objects'][path] = good[:-100] + bytes(100); e = visit(url); e.get_by_role('button', name='Open file').click(); e.get_by_text('changed or damaged').wait_for(); S['objects'][path] = good; next(iter(S['links'].values()))['opened'] = 5; e.get_by_role('button', name='Open file').click(); e.get_by_text('opened as often as allowed').wait_for(); ok('a changed file and a used-up link are refused')
    r = a.evaluate(call, ['link', {'path': 'Rent contract.txt', 'hours': 1, 'opens': 1, 'password': 'gröner tee 7'}]); e = visit(r['url']); e.get_by_role('button', name='Open file').click(); e.get_by_label('Password').fill('wrong'); e.get_by_role('button', name='Open', exact=True).click(); e.get_by_text('That password is not right').wait_for(); e.screenshot(path=SHOTS + '/sealed-password.png'); e.get_by_label('Password').fill('gröner tee 7'); e.get_by_role('button', name='Open', exact=True).click(); e.get_by_text('Rent contract').wait_for(); ok('a password can be added; a wrong one can be corrected without loading again')
    a.evaluate("show('share')"); a.get_by_text('Encrypted link with password').wait_for(); assert a.get_by_role('button', name='Copy link').count() == 2 and fits(a); a.screenshot(path=SHOTS + '/sealed-home.png', full_page=True); [a.get_by_role('button', name='Revoke').first.click() or a.wait_for_timeout(400) for _ in range(2)]; a.get_by_text('Nothing shared yet').wait_for(); assert not S['links'] and not S['objects'] and a.evaluate("getMeta('shared-notes')") == []; d.get_by_role('button', name='Open file').click(); d.get_by_text('was revoked').wait_for(); ok('revoking deletes the encrypted file')
    S['cut'] = True; assert a.evaluate(call, ['link', {'path': 'Rent contract.txt', 'hours': 1, 'opens': 1}])['error'] and not S['links']; S['cut'] = False; wire = b'\n'.join(S['wire']); assert all(w.encode() not in wire for w in (key, key.upper(), r['url'].split('.')[-1], 'Rent contract', 'stove', 'gröner', 'AGE-SECRET')); ok('neither key, password, name nor contents reach the server')
    # the screens for people and devices
    c2, b = device(); b.evaluate(call, ['signin', {'email': 'bob@example.com', 'password': 'correct-horse'}]); b.evaluate(call, ['profile', {'handle': 'bob'}]); a.evaluate("shareFile(state.files[0])"); a.get_by_role('button', name=re.compile('^Send to a Folio user')).click(); who = a.get_by_label('@username'); who.wait_for(); who.fill('@Bob'); a.get_by_role('button', name='Send document').click(); a.get_by_role('dialog', name='@bob is not ready yet').wait_for(); a.screenshot(path=SHOTS + '/sealed-none.png'); a.get_by_role('button', name='Create an encrypted link').click(); a.get_by_role('heading', name='Encrypted link').wait_for(); assert not S['transfers']; ok('without keys nothing is sent, and a link is offered')
    b.evaluate(call, ['devices-ready']); a.evaluate("shareFile(state.files[0])"); a.get_by_role('button', name=re.compile('^Send to a Folio user')).click(); who.wait_for(); who.fill('bob'); who.blur(); a.get_by_text('You have not compared codes with @bob yet').wait_for(); a.get_by_role('button', name='Compare codes').click(); a.locator('.code-picture').wait_for(); a.wait_for_timeout(400); assert fits(a); a.screenshot(path=SHOTS + '/sealed-code.png')
    b.evaluate("()=>{show('share')}"); b.get_by_role('button', name=re.compile('^Compare codes')).click(); b.get_by_label('@username').fill('@alice'); b.get_by_role('button', name='Show the code').click(); b.locator('.code-picture').wait_for(); assert b.locator('.code-numbers').inner_text() == a.locator('.code-numbers').inner_text()
    code = Image.open(io.BytesIO(b.locator('.code-picture').screenshot())).convert('RGB').resize((620, 620)); photo = Image.new('RGB', (1500, 2000), (92, 84, 70)); photo.paste(code, (420, 600)); photo = photo.rotate(7, Image.BICUBIC, fillcolor=(92, 84, 70)).transform((1500, 2000), Image.PERSPECTIVE, (1.05, .06, -60, .02, 1.08, -70, .00003, .00005), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5)); shot = upload(photo, 'code.jpg')
    other = b.evaluate("async()=>{const c=document.createElement('canvas'),m=await qrPicture('FOLIO1:'+'ab'.repeat(32)+':'+'cd'.repeat(32));c.width=c.height=m.length*8;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.width);x.fillStyle='#000';m.forEach((r,i)=>r.forEach((o,j)=>o&&x.fillRect(j*8,i*8,8,8)));return c.toDataURL('image/png').split(',')[1]}")
    pick = a.locator('.code-sheet input[type=file]'); pick.set_input_files({'name': 'x.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(other)}); a.get_by_text('The codes are different').wait_for(); a.screenshot(path=SHOTS + '/sealed-different.png'); pick.set_input_files(shot); a.get_by_text('@bob is checked on this device').wait_for(); a.get_by_text('@bob is checked.').wait_for(); b.get_by_role('button', name='The numbers match').click(); b.get_by_text('@alice is checked').wait_for(); ok('codes can be compared by photo or by reading; a wrong one is refused')
    a.get_by_role('button', name='Send document').click(); a.get_by_text('File sent, encrypted').wait_for(); b.evaluate("show('share')"); b.get_by_role('button', name='Save copy').click(); b.get_by_text('Saved Received/Rent contract.txt').wait_for(); b.get_by_text('Rent contract').first.wait_for()
    c3, b2 = device(); b2.evaluate(call, ['signin', {'email': 'bob@example.com', 'password': 'correct-horse'}]); b2.evaluate(call, ['devices-ready']); a.evaluate("shareFile(state.files[0])"); a.get_by_role('button', name=re.compile('^Send to a Folio user')).click(); who.wait_for(); who.fill('bob'); a.get_by_role('button', name='Send document').click(); a.get_by_role('dialog', name='@bob has a device nobody confirmed').wait_for(); assert a.get_by_role('button', name='Send', exact=True).count() == 0; a.screenshot(path=SHOTS + '/sealed-blocked.png'); a.get_by_role('button', name='Remove the check').click(); a.get_by_role('button', name='Send document').click(); box = a.get_by_role('dialog', name='@bob uses a new device'); box.wait_for(); a.screenshot(path=SHOTS + '/sealed-new.png'); n = len(S['transfers']); box.get_by_role('button', name='Cancel').click(); assert len(S['transfers']) == n; a.get_by_role('button', name='Send document').click(); box.get_by_role('button', name='Send', exact=True).click(); a.get_by_text('File sent, encrypted').wait_for(); assert len(S['transfers']) == n + 1; ok('a new device: stopped if checked, asked if not')
    for x in (b, b2): x.set_viewport_size({'width': 360, 'height': 740}); x.evaluate("show('account')"); x.get_by_role('button', name='Confirm', exact=True).click(); x.locator('.code-picture').wait_for()
    for x in (b, b2): x.get_by_role('button', name='The numbers match').click(); x.get_by_text('Device confirmed').wait_for()
    b.evaluate("show('account')"); b.get_by_text(re.compile('^Confirmed')).wait_for(); assert fits(b); b.locator('.connected-panel', has_text='Your devices').screenshot(path=SHOTS + '/sealed-devices.png'); b.get_by_role('button', name='Remove', exact=True).click(); b.get_by_text('Device removed').wait_for(); b.wait_for_function("[...document.querySelectorAll('.connected-panel')].some(p=>/Your devices/.test(p.innerText)&&!/Remove/.test(p.innerText))"); ok('own devices can be confirmed and removed in Account')
    for x in (a, b, d, e): assert not x.errors, x.errors
def back(browser):
    """Swiping back and Android's button: one step at a time inside Folio, through pages, folders, tools and panels, without losing work."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True); p = open_app(ctx); p.evaluate("async()=>{for(const n of ['Work/2026/a.pdf','b.pdf'])await storeFile(n,await blank(2,n.split('/').pop()),true);await refresh()}")
    layer = lambda n: p.wait_for_function('n=>history.state?.layer===n', arg=n, timeout=8000)
    where = lambda: p.evaluate("[current,folder,screen.hidden,document.querySelectorAll('dialog[open]').length]"); nav = lambda name: p.locator('.pwa-bottom').get_by_role('button', name=name).tap(); layer(0)
    nav('Files'); layer(1); p.get_by_role('button', name='▤ Work').tap(); layer(2); p.get_by_role('button', name='▤ 2026').tap(); layer(3); p.locator('#content').get_by_text('a.pdf').first.tap(); p.locator('#document-preview[open]').wait_for(); layer(4)
    for n, expected in ((3, ['library', 'Work/2026', True, 0]), (2, ['library', 'Work', True, 0]), (1, ['library', '', True, 0]), (0, ['home', '', True, 0])): p.go_back(); layer(n); p.wait_for_timeout(600); assert where() == expected and p.evaluate('history.state.layer') == n, (n, where())
    ok('back closes the file, then leaves each folder, then returns to Home')
    nav('Tools'); layer(1); p.evaluate("openTool('compress-pdf','Compress PDF')"); layer(2); p.go_back(); layer(1); assert where() == ['tools', '', True, 0]
    p.evaluate("openTool('compare-pdfs','Compare PDFs')"); layer(2); p.frame_locator('#tool-frame').locator('input[type=file]').first.wait_for(state='attached', timeout=30000); p.wait_for_timeout(500); p.go_back(); layer(1); p.wait_for_timeout(600); assert where() == ['tools', '', True, 0]; ok('one step leaves a tool, also one with a page of its own')
    p.get_by_role('button', name='Add files').count(); nav('Home'); p.wait_for_timeout(1200); layer(0); p.evaluate("fileSheet(state.files.find(f=>f.name==='b.pdf'))"); layer(1); p.locator('dialog[open]').get_by_role('button', name='Close').tap(); p.wait_for_timeout(1200); layer(0); nav('Files'); layer(1); p.go_back(); layer(0); assert where()[0] == 'home'; ok('closing with a button leaves nothing behind that a swipe would have to pass')
    # The page is back in its place with the first picture and does not move after that.
    nav('Tools'); layer(1); p.evaluate("scrollTo(0,700)"); p.wait_for_timeout(300); y = p.evaluate('scrollY'); p.evaluate("openTool('compress-pdf','Compress PDF')"); layer(2); p.wait_for_timeout(500)
    seen = p.evaluate('''async()=>{const out=[];let on=false;addEventListener('popstate',()=>{on=true},{once:true});history.back();const end=performance.now()+1500;
      while(performance.now()<end){await new Promise(r=>requestAnimationFrame(r));if(on)out.push(Math.round(scrollY))}return [...new Set(out)]}'''); assert y > 300 and seen == [round(y)] and not p.evaluate("[...document.querySelectorAll('#content,#content *')].some(n=>n.getAnimations().length)"), (y, seen); layer(1); p.go_back(); layer(0); ok('after a swipe the page stands still, where it was')
    # A result nobody saved is never thrown away by a swipe.
    p.evaluate("openTool('compare-pdfs','Compare PDFs')"); layer(1); p.evaluate("addOutput({name:'r.pdf',blob:new Blob(['x'])})"); p.go_back(); sheet = p.get_by_role('dialog', name='Unsaved result'); sheet.wait_for(); layer(1); p.go_back(); p.wait_for_timeout(700); assert sheet.is_visible(); sheet.get_by_role('button', name='Save in Folio').tap(); p.wait_for_function("state.files.some(f=>f.name==='r.pdf')"); p.wait_for_timeout(900); layer(0); ok('an unsaved result asks, and stays until it is answered')
    # Changes in Edit PDF.
    p.evaluate("openFileTool(state.files.find(f=>f.name==='b.pdf'),'edit-pdf','Edit PDF')"); layer(1); p.wait_for_function("async()=>{const r=await document.querySelector('#tool-frame').contentDocument?.querySelector('embedpdf-container')?.registry;return r?.getPlugin('document-manager')?.provides().getDocumentCount()===1}", timeout=60000)
    p.evaluate("()=>{editTouched=async()=>true}"); p.go_back(); sheet = p.get_by_role('dialog', name='Leave without your changes?'); sheet.wait_for(); layer(2); p.go_back(); sheet.wait_for(state='hidden'); layer(1); assert where()[2] is False; p.locator('#back').tap(); sheet.get_by_role('button', name='Leave').tap(); p.wait_for_timeout(1200); layer(0); assert where() == ['home', '', True, 0]; ok('changes in a PDF are not lost by a swipe')
    p.go_forward() if p.evaluate('history.length') > 1 else None; p.wait_for_timeout(1500); assert where() == ['home', '', True, 0] and p.evaluate('history.state.layer') == 0; ok('swiping forward changes nothing'); assert not p.errors, p.errors; ctx.close()
def report(browser):
    """Problem reports and wishes: with screenshots, without an account, and without internet."""
    S, U, kind, device, call = world(browser); c, p = device(); S['reports'] = []; pic = Image.effect_noise((1179, 2556), 60).convert('RGB'); f = io.BytesIO(); pic.save(f, 'PNG')
    p.evaluate("show('home')"); p.get_by_role('button', name=re.compile('Report a problem or suggest')).click(); d = p.get_by_role('dialog', name='Report or suggest'); send = d.get_by_role('button', name='Send', exact=True); assert send.is_disabled()
    d.get_by_label('Your message').fill('The page jumps'); d.locator('input[type=file]').set_input_files([{'name': 'secret name.png', 'mimeType': 'image/png', 'buffer': f.getvalue()}] * 2); p.wait_for_function("document.querySelectorAll('.report-shot').length===2"); d.get_by_role('button', name='Remove screenshot 2').click(); send.click(); p.get_by_text('Thank you').wait_for()
    r = S['reports'][0]; assert r['kind'] == 'problem' and r['message'] == 'The page jumps' and len(r['shots']) == 1 and r['shots'][0].startswith('data:image/jpeg;base64,') and len(r['shots'][0]) <= 420000 and 'secret' not in json.dumps(r) and r['details']['version'] and r['details']['where'] == 'home', r['details']; ok('a report with a screenshot, made small, without file names or an account')
    p.evaluate("openTool('merge-pdf','Merge PDF')"); p.locator('#report').click(); d.wait_for(); d.get_by_role('button', name='Idea').click(); d.get_by_label('Your message').fill('Sort by date'); p.reload(); p.evaluate("show('account')"); p.get_by_role('button', name=re.compile('Report a problem or suggest')).click(); assert d.get_by_label('Your message').input_value() == 'Sort by date' and d.get_by_role('button', name='Idea').get_attribute('aria-pressed') == 'true'; ok('an unfinished report is still there after closing the app')
    c.set_offline(True); d.get_by_role('button', name='Send', exact=True).click(); p.get_by_text('sent when you are back online').wait_for(); assert len(S['reports']) == 1; c.set_offline(False); p.wait_for_timeout(1500); assert len(S['reports']) == 2 and S['reports'][1]['kind'] == 'idea' and p.evaluate("getMeta('reports')") == []; ok('without internet the report waits and is sent later')
    assert not p.errors, p.errors; c.close()
def opening(browser):
    """Opening a file is one movement: the page behind never shows through again, and a second opening is the same."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True); page = open_app(ctx); page.evaluate("async()=>{await storeFile('Notiz.txt',new Blob(['Hallo']));await refresh()}"); page.wait_for_timeout(600)
    for _ in range(2):
        seen = page.evaluate("""async()=>{const d=previewDialog(),out=[],box=[...document.querySelectorAll('.paper')].find(inView).parentElement,end=performance.now()+1300;openFile(state.files[0],box);
          while(performance.now()<end){await new Promise(r=>requestAnimationFrame(r));if(d.open)out.push(+getComputedStyle(d).opacity)}return [out.length,Math.min(...out),d.innerText.includes('Hallo'),document.activeElement===document.querySelector('#preview-close')]}""")
        assert seen[0] > 20 and seen[1] == 1 and seen[2:] == [True, False], seen; page.locator('#preview-close').click(); page.wait_for_timeout(800); assert not page.evaluate('previewDialog().open')
    ok('a file opens in one movement, without the page behind it showing through'); ctx.close()
def everyday(browser):
    """Finding a tool in plain words, sharing, deleting from the list, page sizes when merging, and the app downloads."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}); page = open_app(ctx)
    asked = {'make my pdf smaller': 'compress-pdf', 'put two pdfs together': 'merge-pdf', 'passport photo': 'photo-official', 'Passbild erstellen': 'photo-official', 'remove the background of a picture': 'photo-background', 'Hintergrund entfernen': 'photo-background', 'crop a photo': 'photo-edit', 'edit a word file': 'office-edit', 'PDF verkleinern': 'compress-pdf', 'indian visa photo': 'photo-official', 'export pages as images': 'pdf-to-jpg', 'word to pdf': 'word-to-pdf', 'epub': 'epub-to-pdf', 'পাসপোর্ট ছবি': 'photo-official', 'pasport foto': 'photo-official'}
    wrong = {q: r for q, want in asked.items() if (r := page.evaluate('q=>findTools(q)[0]?.id', q)) != want}; assert not wrong, wrong; ok('plain language finds the tool')
    page.evaluate("async()=>{const {PDFDocument}=await pdfLib(),make=async s=>{const d=await PDFDocument.create();d.addPage(s);return new Blob([await d.save()],{type:'application/pdf'})};await storeFile('small.pdf',await make([300,300]));await storeFile('wide.pdf',await make([800,400]));await refresh();docView='list';show('library')}")
    sizes = page.evaluate("""async()=>{const f=await Promise.all(['small.pdf','wide.pdf'].map(async n=>new File([(await localFile(n)).blob],n))),{PDFDocument}=await pdfLib(),out={};for(const [k,o] of [['keep',{size:'keep'}],['a4',{size:'a4',orientation:'auto'}],['fixed',{size:'a4',orientation:'fixed'}],['first',{size:'first',orientation:'fixed'}],['custom',{size:'custom',width:100,height:200,orientation:'fixed'}]]){const [r]=await executeNative('merge-pdf',f,{...o,ranges:['','']},()=>{});out[k]=(await PDFDocument.load(await r.blob.arrayBuffer())).getPages().map(p=>[Math.round(p.getWidth()),Math.round(p.getHeight())].join('x')).join(' ')}return out}""")
    assert sizes == {'keep': '300x300 800x400', 'a4': '595x842 842x595', 'fixed': '595x842 595x842', 'first': '300x300 300x300', 'custom': '283x567 283x567'}, sizes; ok('merging keeps, unifies or sets the page size')
    page.get_by_role('button', name='Delete small.pdf').click(); page.get_by_text('Deleted small.pdf').wait_for(); assert page.evaluate("state.files.map(f=>f.path).join()") == 'wide.pdf'; page.get_by_role('button', name='Undo').click(); page.get_by_text('Restored small.pdf').wait_for(); assert page.evaluate("state.files.length") == 2; ok('delete in the list, with undo')
    assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"), 'the list is wider than the phone'
    page.evaluate("openPreview(state.files.find(f=>f.path==='wide.pdf'))"); page.locator('#preview-share').click(); d = page.locator('.share-panel'); d.wait_for(); t = d.inner_text(); assert 'Google Drive link' in t and 'Encrypted link' in t and 'Folio user' in t, t; d.get_by_role('button', name='Close').click(); ok('share button on a document')
    page.evaluate("closePreview();show('connect')"); assert page.get_by_role('link', name='Download for Windows').get_attribute('href') == '/downloads/Folio.exe'
    r = page.request.get(BASE + '/downloads/Folio.apk'); assert r.ok and r.body()[:2] == b'PK'; assert page.request.get(BASE + '/downloads/Folio.exe').body()[:2] == b'MZ'; a = page.request.get(BASE + '/.well-known/assetlinks.json'); assert a.json()[0]['target']['package_name'] == 'dev.folio.workspace'; ok('apps for Windows and Android')
    assert not page.errors, page.errors; ctx.close()
def results(browser):
    """A bundled tool shows its result inside Folio. Nothing is downloaded before it is asked for, and leaving does not lose it."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 780}, is_mobile=True, has_touch=True, accept_downloads=True); page = open_app(ctx); got = []; page.on('download', lambda d: got.append(d.suggested_filename))
    pdf = base64.b64decode(page.evaluate("""async()=>{const {PDFDocument,StandardFonts}=await pdfLib(),d=await PDFDocument.create(),f=await d.embedFont('Helvetica');for(let i=0;i<2;i++)d.addPage([595,842]).drawText('Certificate',{x:60,y:700,size:30,font:f});return d.saveAsBase64()}"""))
    name = 'Certificate of Enrollment for the winter term.pdf'; page.evaluate("([b,n])=>openTool('text-color','Change text color',[mk(b,n,'application/pdf')])", [base64.b64encode(pdf).decode(), name]); f = page.frame_locator('#tool-frame'); f.locator('#process-btn').click(timeout=30000)
    bar = page.locator('#output'); bar.wait_for(timeout=60000); page.wait_for_timeout(1500); assert not got, got; ok('a result stays in Folio, the phone screen for downloads does not open')
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"); box = {i: page.locator('#' + i).bounding_box() for i in ('output-text', 'dismiss-output', 'save-output', 'preview-output', 'share-output', 'download-output')}
    assert box['output-text']['height'] < 30 and abs(box['output-text']['y'] + box['output-text']['height'] / 2 - box['dismiss-output']['y'] - box['dismiss-output']['height'] / 2) < 6, box
    assert box['save-output']['width'] > 340 and box['preview-output']['y'] == box['share-output']['y'] == box['download-output']['y'], box; os.getenv('FOLIO_SHOTS') and page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/result.png'); ok('name on one line, one wide button, three equal ones')
    page.locator('#preview-output').click(); page.locator('#preview-stage canvas').first.wait_for(); page.locator('#preview-close').click(); page.locator('#download-output').click(); page.wait_for_timeout(1200); assert len(got) == 1, got; ok('preview, and a download only when asked for')
    page.locator('#back').click(); d = page.locator('.share-dialog'); d.get_by_text('is not saved yet').wait_for(); d.get_by_role('button', name='Save in Folio').click(); page.wait_for_function('state.files.length===1'); ok('leaving with an unsaved result offers to keep it')
    page.evaluate("async()=>openTool('text-color','Change text color',[await blank(1,'c.pdf')])"); page.wait_for_timeout(1500); page.frames[-1].evaluate("()=>{for(const [n,t] of [['a.txt','1'],['a.txt','2'],['b.txt','3']]){const a=document.createElement('a');a.download=n;a.href=URL.createObjectURL(new Blob([t]));n==='b.txt'?a.dispatchEvent(new MouseEvent('click')):a.click();URL.revokeObjectURL(a.href)}}")
    page.get_by_text('3 files are ready').wait_for(); assert page.evaluate("Promise.all(outputs.map(async o=>o.name+'='+await o.blob.text())).then(x=>x.join())") == 'a.txt=1,a (2).txt=2,b.txt=3'; page.locator('#save-output').click(); page.wait_for_function('state.files.length===4'); assert len(got) == 1; ok('several results at once are all kept')
    assert not page.errors, page.errors; ctx.close()
def unfinished(browser):
    """Unfinished work comes back after Folio was closed, a finished result leaves nothing behind, passwords are never kept."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True, accept_downloads=True); ctx.add_init_script("window.blank=async(n,name)=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([595,842]);return new File([await d.save()],name,{type:'application/pdf'})}"); page = open_app(ctx); shots = os.getenv('FOLIO_SHOTS')
    again = lambda: (page.reload(), page.wait_for_function("typeof unfinished!=='undefined'&&state.engine"), page.evaluate('unfinished.ready'))
    stored = "()=>getMeta('unfinished').then(x=>Object.keys(x||{}).join())"; files = "()=>tx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').getAllKeys())).then(k=>k.filter(x=>x.startsWith('unfinished-files')).join())"
    page.evaluate("async()=>openTool('merge-pdf','Merge PDF',[await blank(1,'first.pdf'),await blank(3,'second.pdf')])"); page.locator('.file-pages').nth(1).fill('2-3'); page.locator('.native-config select').first.select_option('a5'); page.wait_for_timeout(900)
    again(); row = page.locator('.unfinished-home .line-row'); row.wait_for(); assert 'Merge PDF' in row.inner_text() and 'first.pdf and 1 more' in row.inner_text(), row.inner_text(); assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"); shots and page.screenshot(path=shots + '/unfinished-home.png')
    page.evaluate("openTool('merge-pdf','Merge PDF')"); card = page.locator('.unfinished'); card.wait_for(); shots and page.screenshot(path=shots + '/unfinished-card.png'); card.get_by_role('button', name='Continue').click(); page.locator('.file-pages').nth(1).wait_for()
    assert page.locator('.file-pages').nth(1).input_value() == '2-3' and page.locator('.native-config select').first.input_value() == 'a5' and not card.is_visible(); ok('files, pages and settings are back after closing Folio')
    page.locator('.native-run').click(); page.locator('.native-results .result-thumb').wait_for(); page.evaluate("show('tools')"); page.wait_for_timeout(300); assert page.evaluate(stored) == 'merge-pdf'; ok('leaving before the result was saved keeps the work')
    page.evaluate("openTool('merge-pdf','Merge PDF',[],false,true)"); page.locator('.native-run').wait_for(); page.wait_for_function("document.querySelectorAll('.file-pages').length===2"); page.locator('.native-run').click(); page.get_by_role('button', name='Save in Folio').click(); page.wait_for_function('state.files.length===1'); page.evaluate("show('tools')"); page.wait_for_timeout(300)
    assert page.evaluate(stored) == '' and page.evaluate(files) == ''; page.evaluate("openTool('merge-pdf','Merge PDF')"); page.wait_for_timeout(300); assert card.count() == 0 and page.locator('.native-drop').is_visible(); ok('after a saved result the tool starts empty')
    page.evaluate("async()=>openTool('protect-pdf','Protect PDF',[await blank(1,'secret.pdf')])"); page.locator('.native-config input[type=password]').fill('hunter2-hunter2'); page.wait_for_timeout(900); assert page.evaluate(stored) == 'protect-pdf' and 'hunter2' not in page.evaluate("getMeta('unfinished').then(x=>JSON.stringify(x))"); again()
    page.evaluate("openTool('protect-pdf','Protect PDF')"); card.get_by_role('button', name='Start new').click(); page.wait_for_function("getMeta('unfinished').then(x=>!x['protect-pdf'])"); page.locator('#toast').get_by_role('button', name='Undo').click(); card.get_by_role('button', name='Continue').click(); page.wait_for_function("document.querySelector('[data-step=set] .native-run')"); assert page.locator('.native-config input[type=password]').input_value() == ''; ok('passwords are not kept; "Start new" can be undone')
    page.locator('.native-files .native-file-row').get_by_role('button', name='Remove secret.pdf').click(); page.wait_for_timeout(900); assert page.evaluate(stored) == ''; ok('taking the last file out leaves nothing behind')
    page.evaluate("async()=>openTool('organize-pdf','Organize pages',[await blank(3,'o.pdf')])"); page.locator('.native-page-preview .scan-card').nth(2).wait_for(); page.get_by_role('button', name='Remove page 1').click(); page.get_by_role('button', name='Turn page 2').click(); H = page.locator('.native-page-preview .history'); H.get_by_role('button', name='Reset all').click(); assert page.locator('.native-page-preview .scan-card').count() == 3; H.get_by_role('button', name='Undo').click(); H.get_by_role('button', name='Undo').click(); assert 'rotate(0deg)' in page.locator('.native-page-preview canvas').nth(1).get_attribute('style'); H.get_by_role('button', name='Redo').click(); page.wait_for_timeout(900); again()
    page.evaluate("openTool('organize-pdf','Organize pages',[],false,true)"); page.locator('.native-page-preview .scan-card').nth(1).wait_for(); assert page.locator('.native-page-preview .scan-card').count() == 2 and [t for t in page.locator('.native-page-preview .scan-number').all_inner_texts()] == ['Page 2', 'Page 3'] and 'rotate(90deg)' in page.locator('.native-page-preview canvas').nth(1).get_attribute('style'); ok('page order, removed and turned pages are back')
    page.evaluate("async()=>openTool('sign-pdf','Sign PDF',[await blank(1,'contract.pdf')])"); pad = page.locator('.signature-pad'); pad.scroll_into_view_if_needed(); b = pad.bounding_box(); page.mouse.move(b['x'] + 30, b['y'] + 30); page.mouse.down(); page.mouse.move(b['x'] + 150, b['y'] + 50, steps=5); page.mouse.up(); surface = page.locator('.tool-page-surface'); surface.scroll_into_view_if_needed(); surface.locator('canvas').click(position={'x': 60, 'y': 50}); page.wait_for_timeout(900); again()
    page.evaluate("()=>{window.real=executeNative;executeNative=async(...a)=>{window.used=a[2];return real(...a)};openTool('sign-pdf','Sign PDF',[],false,true)}"); page.locator('.placement-marker').wait_for(); page.wait_for_timeout(300); assert page.evaluate("()=>{const c=document.querySelector('.signature-pad');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v)}"); page.locator('.native-run').click(); page.wait_for_function('window.used'); assert page.evaluate("used.signature.startsWith('data:image/png')&&used.position.length===2"); ok('a drawn signature and its place are back')
    page.evaluate("()=>tx(['meta'],'readwrite',async t=>{const m=t.objectStore('meta'),x=await reqResult(m.get('unfinished'));for(const e of Object.values(x))e.at-=25*36e5;await reqResult(m.put(x,'unfinished'))})"); again(); assert page.evaluate(stored) == '' and page.evaluate(files) == ''; ok('untouched work goes after a day')
    photo = upload(Image.new('RGB', (600, 800), 'white'), 'p.jpg'); page.evaluate("show('scan')"); page.locator('#scan-input').set_input_files([photo, {**photo, 'name': 'q.jpg'}]); page.wait_for_function('document.querySelectorAll(".scan-card").length===2'); page.wait_for_function("getMeta('scan-draft').then(d=>d?.pages.length===2)"); again(); row.wait_for(); assert '2 pages' in row.inner_text(); row.click(); page.wait_for_function('document.querySelectorAll(".scan-card").length===2'); page.get_by_role('button', name='Delete page 1').click(); page.locator('.scan-flow').get_by_role('button', name='Undo').click(); page.wait_for_function('document.querySelectorAll(".scan-card img[src]").length===2'); assert page.evaluate('scanFlow.pages.map(p=>p.name).join()') == 'p.jpg,q.jpg'; page.wait_for_function("tx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').getAllKeys())).then(k=>k.filter(x=>x.startsWith('scan-page-')).length===2)"); ok('a deleted scan page comes back with Undo')
    # Removing from Home, without opening the tool.
    away = page.locator('.unfinished-home .round'); undo = page.locator('#toast').get_by_role('button', name='Undo'); page.evaluate("async()=>openTool('compress-pdf','Compress PDF',[await blank(1,'big.pdf')])"); page.wait_for_function("getMeta('unfinished').then(x=>x['compress-pdf'])"); page.evaluate("show('home')"); page.wait_for_function("document.querySelectorAll('.unfinished-home .left-row').length===2"); shots and page.screenshot(path=shots + '/unfinished-remove.png'); assert page.evaluate("document.documentElement.scrollWidth<=innerWidth") and min(away.first.bounding_box()[k] for k in ('width', 'height')) >= 44
    page.get_by_role('button', name='Remove Compress PDF').click(); page.wait_for_function("document.querySelectorAll('.unfinished-home .left-row').length===1"); assert page.evaluate(stored) == '' and page.evaluate(files) == ''; undo.click(); page.wait_for_function("document.querySelectorAll('.unfinished-home .left-row').length===2"); assert page.evaluate(stored) == 'compress-pdf' and page.evaluate(files)
    page.evaluate("tx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').delete('unfinished-files-compress-pdf')))"); page.get_by_role('button', name='Remove Compress PDF').click(); page.wait_for_function("document.querySelectorAll('.unfinished-home .left-row').length===1"); assert page.evaluate(stored) == ''; ok('unfinished work can be removed on Home, also when its file is gone')
    page.get_by_role('button', name='Remove Scan').click(); page.locator('.unfinished-home').wait_for(state='hidden'); again(); page.wait_for_timeout(300); assert row.count() == 0; page.evaluate("show('scan')"); page.locator('#scan-input').set_input_files([photo, {**photo, 'name': 'q.jpg'}]); page.wait_for_function('document.querySelectorAll(".scan-card img[src]").length===2'); page.wait_for_timeout(300); page.evaluate("show('home')"); page.get_by_role('button', name='Remove Scan').click(); page.wait_for_function("getMeta('scan-draft').then(d=>!d)"); undo.click(); row.wait_for(); again(); row.wait_for(); row.click(); page.wait_for_function('document.querySelectorAll(".scan-card img[src]").length===2'); ok('an unfinished scan can be removed on Home and brought back')
    page.get_by_role('button', name='Create PDF').click(); page.locator('.native-results').get_by_role('button', name='Download').click(); page.evaluate("show('home')"); page.wait_for_timeout(400); assert row.count() == 0; page.evaluate("show('scan')"); page.get_by_role('button', name='Take a photo').wait_for(); assert page.locator('.scan-card').count() == 0; ok('a downloaded scan is finished, an unfinished one stays')
    page.wait_for_timeout(300); assert page.evaluate("tx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').getAllKeys())).then(k=>k.filter(x=>x.startsWith('scan-')))") == []; assert not page.errors, page.errors; ctx.close()
def excel(browser):
    """Excel files from several programs open as tables, and an edited copy never shows an outdated total. Needs openpyxl."""
    import datetime, zipfile
    from openpyxl import Workbook, load_workbook
    w = Workbook(); s = w.active; s.title = 'Kosten'; s.append(['Datum', 'Posten', 'Menge', 'Preis', 'Anteil', 'Summe'])
    for i in range(1, 700): s.append([datetime.date(2026, 1, 1) + datetime.timedelta(i), 'Posten %d' % i, i, 1234.5 * i, .125, '=C%d*D%d' % (i + 1, i + 1)])
    for r in range(2, 701): s.cell(r, 1).number_format = 'DD.MM.YYYY'; s.cell(r, 4).number_format = '#,##0.00 [$€-407]'; s.cell(r, 5).number_format = '0.0%'
    t = w.create_sheet('বাংলা'); t['B2'] = 'আমার সোনার বাংলা'; h = w.create_sheet('hidden'); h['A1'] = 'x'; h.sheet_state = 'hidden'; out = io.BytesIO(); w.save(out)
    def variant(change, rename=lambda n: n):
        made = io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(out.getvalue())) as z, zipfile.ZipFile(made, 'w', zipfile.ZIP_DEFLATED) as f:
            for n in z.namelist(): f.writestr(rename(n), change(n, z.read(n)))
        return made.getvalue()
    main, rel = b'http://schemas.openxmlformats.org/', b'http://purl.oclc.org/ooxml/'
    def prefixed(n, d):
        if n.startswith('xl/worksheets/'): return re.sub(r'<(/?)([a-zA-Z])', r'<\1x:\2', d.decode().replace('xmlns=', 'xmlns:x=')).encode()
        return d.replace(b'worksheets/sheet1.xml', b'worksheets/first.xml')
    files = {'saved': variant(lambda n, d: re.sub(rb'<f>C2\*D2</f><v ?/>|<f>C2\*D2</f><v></v>', b'<f>C2*D2</f><v>1234.5</v>', d)),
             'strict': variant(lambda n, d: d.replace(main + b'spreadsheetml/2006/main', rel + b'spreadsheetml/main').replace(main + b'officeDocument/2006/relationships', rel + b'officeDocument/relationships')),
             'prefixed': variant(prefixed, lambda n: n.replace('sheet1.xml', 'first.xml')), 'locked': bytes.fromhex('d0cf11e0a1b11ae1') + bytes(3000), 'broken': b'<html>'}
    ctx = browser.new_context(locale='de-DE'); page = open_app(ctx)
    def show(name): page.evaluate("async([n,d])=>{await storeFile(n,mk(d,n),true);await refresh();await openPreview(state.files.find(f=>f.name===n))}", [name + '.xlsx', base64.b64encode(files[name]).decode()]); return page.locator('#preview-stage')
    for name in ['saved', 'strict', 'prefixed']:
        stage = show(name); row = stage.locator('tbody tr').nth(1).inner_text().split('\t'); assert [x.strip().replace('\xa0', ' ') for x in row[1:6]] == ['02.01.2026', 'Posten 1', '1', '1.234,50 €', '12,5%'], (name, row)
        assert stage.locator('.sheet-tabs button').all_inner_texts() == ['Kosten', 'বাংলা'], name
    stage = show('saved'); assert '1234,5' in stage.locator('tbody tr').nth(1).inner_text(); assert stage.locator('tbody tr').count() == 500; page.get_by_role('button', name='Show more rows').click(); page.wait_for_function("document.querySelectorAll('.sheet-table tbody tr').length===700")
    page.get_by_role('button', name='বাংলা').click(); stage.get_by_text('আমার সোনার বাংলা').wait_for(); ok('Excel files from three kinds of programs open with sheet names, dates, money and totals')
    assert 'password' in show('locked').inner_text() and 'not a valid Excel file' in show('broken').inner_text(); ok('a locked or broken Excel file says why it cannot be opened')
    saved = page.evaluate("""async()=>{const f=await localFile('saved.xlsx'),m=await browserOfficeFields(f),c=m.fields.find(x=>x.label.endsWith('· C2'));const r=await browserOfficeSave(f,{digest:m.digest,changes:{[c.id]:'5'}}),b=new Uint8Array(await (await localFile(r.path)).blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=9999)s+=String.fromCharCode(...b.subarray(i,i+9999));return btoa(s)}""")
    values = load_workbook(io.BytesIO(base64.b64decode(saved)), data_only=True)['Kosten']; formulas = load_workbook(io.BytesIO(base64.b64decode(saved))); assert values['C2'].value == 5 and values['F2'].value is None and formulas['Kosten']['F2'].value == '=C2*D2' and formulas.calculation.fullCalcOnLoad, values['F2'].value; ok('an edited copy keeps its formulas and no outdated total'); assert not page.errors, page.errors; ctx.close()
def convert(browser):
    """One tool for everything that becomes a PDF, one for everything that comes out of one."""
    import docx, zipfile; from pypdf import PdfReader
    def word():
        d = docx.Document(); d.add_paragraph('Prüfung আমার সোনার বাংলা'); out = io.BytesIO(); d.save(out); return out.getvalue()
    def book():
        out = io.BytesIO(); z = zipfile.ZipFile(out, 'w'); z.writestr('mimetype', 'application/epub+zip')
        z.writestr('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('c.opf', '<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="i"><metadata/><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>')
        z.writestr('a.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Chapter one</p></body></html>'); z.close(); return out.getvalue()
    table = ('Name;Betrag\n' + '\n'.join('Müller %d;%d,50' % (i, i) for i in range(80))).encode('cp1252'); photo = upload(Image.new('RGB', (300, 200), 'teal'), 'p.jpg')
    def file(name, data): return {'name': name, 'mimeType': 'application/octet-stream', 'buffer': data}
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); page = open_app(ctx); gate = page.locator('.native-gate'); chooser = page.locator('#native-file-input')
    page.evaluate("openTool('jpg-to-pdf','JPG to PDF')"); page.get_by_role('heading', name='Images to PDF').wait_for()
    page.evaluate("openTool('word-to-pdf','Word to PDF')"); page.get_by_role('heading', name='Convert to PDF').wait_for(); chooser.set_input_files(photo); page.wait_for_function("!document.querySelector('.native-run').disabled"); assert gate.inner_text() == ''
    chooser.set_input_files([file('letter.docx', word()), file('plan.vsd', b'x')]); page.get_by_text('Visio: save it as PDF').wait_for(); gate.get_by_text('Office').wait_for(); assert 'e-books' not in gate.inner_text() and page.locator('.native-run').is_disabled(); ok('a photo needs no download, a Word file asks for the Office part only, Visio says what to do')
    chooser.set_input_files([file('table.csv', table), file('note.txt', 'Grüße বাংলা'.encode()), file('book.epub', book())]); gate.get_by_text('e-books').wait_for(); page.screenshot(path=SHOTS + '/convert-gate.png'); gate.get_by_role('button', name='Download').click(); page.wait_for_function("!document.querySelector('.native-run').disabled", timeout=60000)
    def result(name): return PdfReader(io.BytesIO(base64.b64decode(page.evaluate("async name=>{const f=await localFile(name),b=new Uint8Array(await f.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=9999)s+=String.fromCharCode(...b.subarray(i,i+9999));return btoa(s)}", name))))
    page.get_by_text('Everything in one PDF').click(); page.locator('.native-run').click(); page.get_by_role('button', name='Save in Folio').click(timeout=120000); page.get_by_role('button', name='Saved in Folio').wait_for()
    pdf = result('p and 4 more.pdf'); text = [x.extract_text() for x in pdf.pages]; assert len(text) == 6 and 'Prüfung' in text[1] and 'Müller 0' in text[2] and '79,50' in text[3] and 'Name' in text[3] and 'Grüße' in text[4] and 'Chapter one' in text[5], text
    fonts = {str(f.get_object()['/BaseFont']) for f in pdf.pages[1]['/Resources']['/Font'].values()}; assert any('Bengali' in f for f in fonts), fonts; ok('photo, Word, table, text and e-book become one PDF in the order of the list, with Bangla letters')
    page.evaluate("async()=>openTool('to-pdf','Convert to PDF',[new File(['{\"a\":1}'],'a.json')])"); page.wait_for_function("frame.contentWindow.location.pathname.startsWith('/json-to-pdf')"); ok('a type with its own page opens there')
    page.evaluate("async()=>{const f=new File([(await localFile('p and 4 more.pdf')).blob],'all.pdf',{type:'application/pdf'});openTool('pdf-to-word','PDF to Word',[f])}"); kinds = page.locator('.pick-one'); assert kinds.locator('[value=word]').is_checked()
    def make(kind, pages=''):
        kinds.locator('[value=%s]' % kind).check(); box = page.get_by_placeholder('All pages (e.g. 1,3-5)')
        if box.is_visible(): box.fill(pages)
        page.locator('.native-run').click(); page.locator('.result-thumb').first.wait_for(timeout=60000); names = page.locator('.native-results .result-thumb').evaluate_all("l=>l.map(x=>x.getAttribute('aria-label').slice(8))"); page.get_by_role('button', name='Change the settings again').click(); return names
    page.wait_for_function("!document.querySelector('.native-run').disabled"); assert make('word') == ['all.docx'] and make('jpg', '1,3') == ['all-page-1.jpg', 'all-page-3.jpg'] and make('png', '2') == ['all-page-2.png'] and make('text') == ['all.txt'] and make('markdown') == ['all.md']
    said = page.evaluate("async()=>{const f=new File([(await localFile('p and 4 more.pdf')).blob],'all.pdf');const [r]=await executeNative('from-pdf',[f],{kind:'text',pages:'3'},()=>{});return r.blob.text()}"); assert 'Müller 0' in said, said
    kinds.locator('[value=excel]').check(); page.locator('.native-run').click(); page.wait_for_function("frame.contentWindow.location.pathname.startsWith('/pdf-to-excel')"); ok('one PDF becomes Word, pictures, text and Markdown, and Excel opens its page')
    assert not page.errors, page.errors; ctx.close()
def modes(browser):
    """Edit PDF: changing between Mark up and Change text asks nothing and takes the changes along, also text that is still being typed."""
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}); page = open_app(ctx); asked = []; page.on('dialog', lambda d: (asked.append(d.message), d.accept())); frame = page.frame_locator('#tool-frame')
    page.evaluate("async()=>{const {PDFDocument}=await pdfLib(),x=await PDFDocument.create();x.addPage([400,500]).drawText('Hello Folio text',{x:50,y:400,size:20});window.outs=0;addEventListener('message',e=>{if(e.data?.kind==='folio-output')outs++});openTool('edit-pdf','Edit PDF',[new File([await x.save()],'t.pdf',{type:'application/pdf'})])}")
    ready = {'Mark up': '#download-edited-pdf:visible', 'Change text': '#save:not([disabled])'}; frame.locator(ready['Mark up']).wait_for(); page.wait_for_timeout(1500)
    def to(name): page.locator('#edit-modes').get_by_role('button', name=name).click(); page.wait_for_function("n=>!editCarry&&editModes.find(m=>m[1]===n)[0]===active", arg=name); frame.locator(ready[name]).wait_for(); page.wait_for_timeout(2000)
    to('Change text'); assert page.evaluate('outs') == 0 and not asked, asked; ok('nothing changed: the mode changes without a question')
    page.mouse.click(460, 372); page.wait_for_timeout(400); page.mouse.dblclick(460, 372); page.wait_for_timeout(500); page.keyboard.press('End'); page.keyboard.type(' NEU')
    to('Mark up'); assert page.evaluate('outs') == 1 and not asked, asked
    page.evaluate("""async()=>{const r=await frame.contentDocument.querySelector('embedpdf-container').registry;r.getPlugin('annotation').provides().createAnnotation(0,{type:5,id:crypto.randomUUID(),rect:{origin:{x:50,y:200},size:{width:100,height:60}},pageIndex:0,color:'#ff0000',strokeColor:'#ff0000',strokeWidth:3,opacity:1,flags:['print'],strokeStyle:0})}"""); page.wait_for_timeout(800)
    to('Change text'); assert page.evaluate('outs') == 2 and not asked and page.evaluate('outputs.length') == 0, asked
    import base64, io; from pypdf import PdfReader
    p = PdfReader(io.BytesIO(base64.b64decode(page.evaluate("async()=>btoa(String.fromCharCode(...new Uint8Array(await editFile.arrayBuffer())))")))).pages[0]; assert 'NEU' in p.extract_text() and len(p.annotations) == 1, p.extract_text(); ok('changed text and a drawn box survive changing the mode'); assert not page.errors, page.errors; ctx.close()
def choose(browser):
    """Every place that needs a file asks in the same way: from this device, or one from Folio."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True); page = open_app(ctx); own = page.get_by_role('heading', name='From your files')
    page.evaluate("async()=>{for(let i=0;i<14;i++)await storeFile('file '+i+'.pdf',await blank(1,'x.pdf'));await storeFile('face.png',await canvasBlob(Object.assign(document.createElement('canvas'),{width:300,height:400})));await refresh()}")
    page.evaluate("openTool('flatten-pdf','Flatten PDF')"); own.wait_for(); shelf = page.locator('.file-picker .shelf-open'); assert shelf.count() == 12; page.get_by_role('button', name='Show more (2)').click(); assert shelf.count() == 14
    shelf.nth(0).click(); shelf.nth(13).click(); shelf.nth(5).click(); shelf.nth(5).click(); page.screenshot(path=SHOTS + '/choose-many.png'); page.get_by_role('button', name='Continue with 2 files').click(); page.wait_for_function("frame.contentWindow.location.pathname.startsWith('/flatten-pdf')&&/file \\d+\\.pdf[\\s\\S]*file \\d+\\.pdf/.test(frame.contentDocument.body?.innerText)"); ok('a tool of the engine takes several files from Folio')
    page.evaluate("openTool('form-filler','Fill in a form')"); own.wait_for(); page.get_by_role('button', name='Use file 3.pdf').click(); page.wait_for_function("frame.contentWindow.location.pathname.startsWith('/form-filler')")
    for tool in ['photo-edit', 'photo-official']: page.evaluate('t=>show(t)', tool); own.wait_for(); assert page.locator('.file-picker .shelf-open').count() == 1 and page.get_by_role('button', name='Choose a photo').is_visible() and page.get_by_role('button', name='Take a photo').is_visible()
    page.evaluate("show('scan')"); page.get_by_role('button', name='Choose photos').click(); page.get_by_role('dialog', name='Choose photos').get_by_role('button', name='Use face.png').click(); page.get_by_text('Page 1 of 1').wait_for(); ok('photos and scans offer the pictures in Folio')
    page.evaluate("show('share')"); page.get_by_role('button', name='Send a file').click(); page.get_by_role('dialog', name='Which file?').get_by_role('button', name='Choose from this device').wait_for(); page.keyboard.press('Escape')
    said = page.evaluate("""()=>{const bad=[];for(const v of ['home','library','tools','scan','share','photo-edit','photo-official','office-edit','account']){show(v);for(const b of document.querySelectorAll('main button')){const t=b.innerText+' '+(b.getAttribute('aria-label')||'');if(/\\b(import|upload|select)\\b/i.test(t))bad.push(v+': '+t);if(b.offsetParent&&b.getBoundingClientRect().right>innerWidth+1&&!b.closest('.deck,.chips'))bad.push(v+' too wide: '+t)}}return bad}"""); assert not said, said; ok('no Import, Upload or Select anywhere')
    assert not page.errors, page.errors; ctx.close()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for name in PICK: start = time.time(); globals()[name](browser); print('PASS', name, '%.0fs' % (time.time() - start), flush=True)
    browser.close()
