"""Opening and reading a file on a phone, the lens (Folio's floating bar) and the menu. Chromium with the size and the touch screen of a phone, not a real one.
Usage: reading_test.py [pages|fingers|lens|editor|other|calm]"""
import base64, io, os, sys, time, zipfile
from playwright.sync_api import sync_playwright
BASE, SHOTS = os.getenv('FOLIO_URL', 'http://127.0.0.1:8788'), os.getenv('FOLIO_SHOTS', '/tmp')
PICK = sys.argv[1:] or ['pages', 'fingers', 'lens', 'editor', 'other', 'calm']
def ok(what): print('ok ', what, flush=True)
def open_app(ctx):
    page = ctx.new_page(); page.errors = []; page.on('pageerror', lambda e: 'Transition was' in str(e) or page.errors.append(str(e))); page.on('dialog', lambda d: (d.type == 'beforeunload' or page.errors.append('A box of the browser: ' + d.message), d.accept()))
    page.goto(BASE + '/workspace/'); page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000); return page
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
FILL = """async()=>{for(const [n,c] of [['Long.pdf',30],['Short.pdf',1]]){const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=0;i<c;i++)d.addPage(i===3?[842,595]:[595,842]).drawText('Page '+(i+1),{x:60,y:400,size:40});await storeFile(n,new Blob([await d.save()],{type:'application/pdf'}))}
  const cv=document.createElement('canvas');cv.width=600;cv.height=900;const x=cv.getContext('2d');x.fillStyle='#2f5c8f';x.fillRect(0,0,600,900);await storeFile('Photo.png',await new Promise(r=>cv.toBlob(r)));await storeFile('Note.txt',new Blob(['Hello']));
  await storeFile('Letter.docx',await (await fetch('/workspace/blank/en.docx')).blob());await refresh();show('library')}"""
STILL = "()=>!document.querySelector('.flyer,.flying,.still,.on-top')&&!document.getAnimations().some(a=>a.playState==='running'&&a.effect.getComputedTiming().endTime<9e4)"
def phone(browser, w=390, h=844, **more):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, **more); p = open_app(ctx); p.set_default_timeout(9000); p.evaluate(FILL); p.wait_for_function("state.files.length===5"); p.wait_for_function(STILL); cdp = ctx.new_cdp_session(p)
    p.touch = lambda kind, *pts: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    p.card = lambda name: p.locator(f'#content [data-file="{name}"]').first; p.still = lambda: p.wait_for_function(STILL); return ctx, p
def open_(p, name):
    p.card(name).tap(); p.locator('#document-preview[open]').wait_for(); p.wait_for_function("reader.on&&!document.querySelector('.flying')"); p.still()
    if name.endswith('.pdf'): p.wait_for_function("document.querySelector('.reader-body .muted')||leaves.many>0&&document.querySelectorAll('.pdf-leaf').length===leaves.many"); p.still()  # The first page is there before the others: nobody can scroll yet. A damaged file has a sentence instead.
def words(p, name):
    data = p.evaluate("async n=>{const b=new Uint8Array(await (await localFile(n)).blob.arrayBuffer());let s='';for(const c of b)s+=String.fromCharCode(c);return btoa(s)}", name); return zipfile.ZipFile(io.BytesIO(base64.b64decode(data))).read('word/document.xml').decode()
def closed(p): p.wait_for_function("!document.querySelector('#document-preview').open"); p.still()
def clean(p):
    left = p.evaluate("[document.querySelectorAll('.flyer').length,content.style.transform,[...document.querySelectorAll('.paper')].filter(n=>n.style.visibility).length,document.querySelector('.pwa-bottom').parentNode===lens.home,lens.state.name]"); assert left == [0, '', 0, True, 'menu'], left; assert not p.errors, p.errors
def drag(p, a, b, steps=8, wait=16, lift=True):
    p.touch('touchStart', a)
    for i in range(1, steps + 1): p.touch('touchMove', (a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps)); p.wait_for_timeout(wait)
    if lift: p.touch('touchEnd')
def pages(browser):
    """All pages lie below each other, are drawn when they come near, and give their memory back."""
    ctx, p = phone(browser, device_scale_factor=3); open_(p, 'Long.pdf'); drawn = "()=>[...document.querySelectorAll('.pdf-leaf canvas')].map(c=>c.parentNode.no)"
    p.wait_for_function("document.querySelector('.pdf-leaf canvas')"); assert p.locator('.pdf-leaf').count() == 30; p.wait_for_function("document.querySelectorAll('.pdf-leaf canvas').length>=2"); assert len(p.evaluate(drawn)) < 6; ok('30 pages, only the near ones drawn')
    assert p.evaluate("(()=>{const c=document.querySelector('.pdf-leaf canvas');return c.width/c.getBoundingClientRect().width})()") > 2.7; ok('as sharp as the screen')
    p.evaluate("leaves.go(20)"); p.wait_for_function("document.querySelectorAll('.pdf-leaf')[19].querySelector('canvas')"); p.wait_for_function("!document.querySelectorAll('.pdf-leaf')[0].querySelector('canvas')"); assert p.evaluate('pageNumber') == 20 and all(abs(n - 20) < 5 for n in p.evaluate(drawn)); ok('far pages are given back')
    y = p.evaluate("document.querySelectorAll('.pdf-leaf')[19].getBoundingClientRect().top"); assert 40 < y < 90, y; p.locator('#preview-close').tap(); closed(p); clean(p); open_(p, 'Long.pdf'); assert p.evaluate('pageNumber') == 20; ok('opens again at the page where it was left')
    p.evaluate("leaves.go(1)"); p.wait_for_function("document.querySelectorAll('.pdf-leaf')[3].querySelector('canvas')||(leaves.go(3),false)"); r = p.evaluate("(()=>{const b=document.querySelectorAll('.pdf-leaf')[3].getBoundingClientRect();return b.width/b.height})()"); assert 1.3 < r < 1.5, r; ok('a page of another shape gets its own')
    # Size: two fingers, two taps, and buttons for everybody else.
    p.evaluate("leaves.go(1)"); p.still(); p.touch('touchStart', (170, 400), (220, 400))
    for i in range(1, 9): p.touch('touchMove', (170 - i * 8, 400), (220 + i * 8, 400)); p.wait_for_timeout(16)
    p.touch('touchEnd'); z = p.evaluate('zoomScale'); assert 2.5 < z <= 4, z; p.wait_for_function("(()=>{const c=[...document.querySelectorAll('.pdf-leaf')].find(l=>l.near&&l.canvas)?.canvas;return c&&c.width/c.getBoundingClientRect().width>1.2})()"); ok('two fingers make it larger, and it is drawn again')
    drag(p, (200, 300), (200, 420)); assert p.evaluate('reader.on'); p.touchscreen.tap(200, 400); p.wait_for_timeout(60); p.touchscreen.tap(200, 400); p.wait_for_function('zoomScale===1'); p.touchscreen.tap(200, 400); p.wait_for_timeout(60); p.touchscreen.tap(200, 400); p.wait_for_function('zoomScale>2'); p.evaluate('leaves.zoom(1)'); ok('two taps go in and out')
    p.wait_for_function("(()=>{const now=lens.state.name+$('#preview-stage').scrollTop+zoomScale;if(window.seen!==now){seen=now;since=performance.now()}return performance.now()-since>500})()"); p.still()  # The size has just changed and the page still settles; the lens follows it, and a button on its way out can't be pressed.
    p.locator('.lens').get_by_role('button', name='More').tap() if p.evaluate("lens.state.name") == 'read' else p.locator('.lens-item.words').tap()
    sheet = p.locator('dialog.sheet[open]'); sheet.wait_for(); p.still()
    if sheet.get_attribute('aria-label') == 'Actions': sheet.get_by_role('button', name='Pages and size').tap(); sheet = p.get_by_role('dialog', name='Pages'); sheet.wait_for()
    p.still(); sheet.get_by_role('button', name='Larger').tap(); assert p.evaluate('zoomScale') == 1.5; sheet.get_by_role('button', name='Smaller').tap(); p.wait_for_function("document.querySelectorAll('.thumb-wall canvas').length===30"); sheet.get_by_role('button', name='Page 12', exact=True).tap(); sheet.wait_for(state='detached'); p.wait_for_function('pageNumber===12'); ok('a panel with all pages and buttons for the size'); assert not p.errors, p.errors; ctx.close()
def fingers(browser):
    """The paper can be caught, pulled and thrown at any moment, and always ends where it belongs."""
    ctx, p = phone(browser, user_agent=IPHONE); at = "()=>{const m=new DOMMatrix(getComputedStyle(document.querySelector('.flyer-leaf')).transform);return [m.a,m.e,m.f]}"
    open_(p, 'Short.pdf'); drag(p, (200, 300), (230, 420), lift=False); s, x, y = p.evaluate(at); assert s < 1 and y > 50, (s, x, y); assert p.card('Short.pdf').locator('.paper').evaluate("n=>n.style.visibility") == 'hidden'; p.screenshot(path=SHOTS + '/reading-pull.png')
    p.touch('touchMove', (205, 305)); p.wait_for_timeout(150); p.touch('touchMove', (204, 304)); p.touch('touchEnd'); p.still(); assert p.evaluate('reader.on&&!document.querySelector(".flying")') and p.evaluate(at)[0] == 1; ok('pulled a little and let go: it stays open')
    drag(p, (200, 200), (210, 520)); closed(p); clean(p); ok('pulled down: it goes home'); layer = p.evaluate('depthNow()'); p.wait_for_function('n=>history.state.layer===n', arg=layer)
    open_(p, 'Long.pdf'); p.evaluate("leaves.go(5)"); p.still(); drag(p, (200, 400), (200, 640)); p.wait_for_timeout(300); assert p.evaluate('reader.on'); ok('further down in a document pulling only scrolls'); drag(p, (6, 400), (320, 420)); closed(p); clean(p); ok('from the left edge it goes home, from any page')
    open_(p, 'Short.pdf'); b = p.locator('#preview-close').bounding_box(); p.touch('touchStart', (b['x'] + 4, b['y'] + 20)); p.touch('touchEnd'); closed(p); clean(p); ok('a tap at the edge still presses Back')
    # Caught on the way in, and opened again on the way out.
    p.card('Photo.png').tap(); p.wait_for_function("document.querySelector('.flying')"); p.touch('touchStart', (200, 400)); a = p.evaluate(at); p.wait_for_timeout(250); assert p.evaluate(at) == a, 'it moved on under the finger'; p.touch('touchEnd'); p.wait_for_function("reader.on&&!document.querySelector('.flying')"); p.still(); assert p.evaluate("!!document.querySelector('.pdf-leaf img.image-preview')"); ok('caught in flight it stops, and goes on')
    p.locator('#preview-close').tap(); p.evaluate("openFile(state.files.find(f=>f.name==='Photo.png'),content.querySelector('[data-file=\"Photo.png\"]'))"); assert p.locator('.flyer').count() == 0; p.wait_for_function("reader.on&&!document.querySelector('.flying')"); p.still()
    p.evaluate("leaveFile()"); p.evaluate("show('tools')"); closed(p); clean(p); p.evaluate("show('library')"); p.still(); ok('opening it again on its way home, and leaving the page meanwhile')
    for i in range(6): p.evaluate("n=>{const f=state.files.find(f=>f.name===n);openFile(f,content.querySelector('[data-file=\"'+n+'\"]'))}", ['Long.pdf', 'Note.txt', 'Photo.png'][i % 3]); p.wait_for_timeout(70 + 60 * i); p.evaluate('leaveFile()'); p.wait_for_timeout(40 * i)
    closed(p); p.wait_for_timeout(500); clean(p); ok('six files opened and closed in a hurry leave nothing behind')
    open_(p, 'Short.pdf'); p.go_back(); closed(p); clean(p); assert p.evaluate("[current,depthNow()]") == ['library', 1]; ok('the way back of the browser does the same'); ctx.close()
def lens(browser):
    """One bar: the menu, the tools of a file, the page number, and panels that grow out of it."""
    for w in (360, 390):
        ctx, p = phone(browser, w, 740); inside = "()=>[...document.querySelectorAll('.pwa-bottom button')].filter(b=>!b.inert).every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.height>=44&&r.width>=44&&r.bottom<=innerHeight})"; names = lambda: p.evaluate("[...document.querySelectorAll('.pwa-bottom button')].filter(b=>!b.inert).map(b=>b.getAttribute('aria-label')||b.textContent)")
        assert names() == ['Home', 'Files', 'Tools', 'Shared', 'Scan'] and p.evaluate(inside), names(); nav = p.get_by_role('navigation', name='Main menu'); assert nav.get_by_role('button', name='Files').get_attribute('aria-current') == 'page'
        open_(p, 'Long.pdf'); assert names() == ['Edit', 'Sign', 'Share', 'More'] and p.evaluate(inside), names(); p.evaluate("$('#preview-stage').scrollBy(0,300)"); p.wait_for_function("lens.state.name==='page'"); p.still(); assert p.evaluate(inside) and '1 of 30' in p.locator('.lens').inner_text() or '2 of 30' in p.locator('.lens').inner_text()
        p.evaluate("$('#preview-stage').scrollBy(0,-120)"); p.wait_for_function("lens.state.name==='read'"); p.still(); p.locator('.lens').get_by_role('button', name='More').tap(); sheet = p.get_by_role('dialog', name='Actions'); sheet.wait_for(); p.still(); b = sheet.bounding_box(); assert b['x'] >= 0 and b['x'] + b['width'] <= w and b['y'] + b['height'] <= 740, b
        sheet.get_by_role('button', name='Close').tap(); sheet.wait_for(state='detached'); p.still(); p.locator('.lens').get_by_role('button', name='Share', exact=True).tap(); p.locator('.share-panel').wait_for(); p.go_back(); p.locator('.share-panel').wait_for(state='detached'); assert p.evaluate('reader.on'); p.locator('#preview-close').tap(); closed(p); clean(p)
        p.locator('.account-key').tap(); p.get_by_role('heading', name='Account', exact=True).wait_for(); p.still(); p.get_by_role('group', name='Floating controls').get_by_role('button', name='Solid').tap(); assert p.evaluate("getComputedStyle(document.querySelector('.lens')).backdropFilter") == 'none'; p.get_by_role('button', name='Glass', exact=True).tap(); p.go_back(); p.wait_for_function("current==='library'"); ok(f'{w} px: everything fits and is in reach')
        # A finger slides along the menu and lifts where it wants to go.
        a, z = p.locator('.lens [data-view=library]').bounding_box(), p.locator('.lens [data-view=tools]').bounding_box(); drag(p, (a['x'] + 25, a['y'] + 25), (z['x'] + 25, z['y'] + 25)); p.wait_for_function("current==='tools'"); ok('sliding along the menu'); assert not p.errors, p.errors; ctx.close()
    ctx, p = phone(browser); p.evaluate("()=>{window.saved=0;previewUnsaved(new Blob(['x']),'r.txt',[['Save in Folio',e=>{e.currentTarget.disabled=true;saved++},'primary'],['Download',()=>{},'secondary']])}"); p.locator('.pwa-bottom').get_by_role('button', name='Save in Folio').tap(); assert p.evaluate('saved') == 1 and p.locator('.scan-key').is_disabled(); p.locator('#preview-close').tap(); closed(p); clean(p); assert p.locator('.scan-key').is_enabled(); p.locator('.scan-key').tap(); p.wait_for_function("current==='scan'"); ok('a result that is not saved yet has its own buttons there, and the red one is Scan again afterwards'); ctx.close()
def editor(browser):
    """From the paper into the Office editor: something is on the screen all the time."""
    ctx, p = phone(browser); open_(p, 'Letter.docx'); p.wait_for_function("document.querySelector('.reader-body')"); p.locator('.scan-key').tap(); d = p.locator('.office-editor[open]'); d.wait_for(); assert d.locator('.office-wait .paper').count() == 1 and p.evaluate("getComputedStyle(document.querySelector('.office-editor')).animationName") == 'none'; p.screenshot(path=SHOTS + '/reading-editor.png'); assert not p.evaluate("document.querySelector('#document-preview').open")
    p.locator('.office-editor[data-opened]').wait_for(timeout=90000); p.locator('.office-wait').wait_for(state='detached'); ok('the paper stays until the editor shows the document')
    # Whoever tapped Edit doesn't have to tap it a second time.
    bar = p.locator('.office-bar'); bar.get_by_role('button', name='Insert', exact=True).wait_for(); assert bar.get_by_role('button', name='Edit', exact=True).count() == 0 and not p.evaluate("document.querySelector('.office-editor').hasAttribute('data-reading')")
    p.wait_for_timeout(1200); p.touchscreen.tap(180, 300); p.keyboard.type('One tap'); p.locator('.office-editor .back-button').tap(); d.wait_for(state='detached', timeout=20000); p.still(); clean(p)
    assert 'One tap' in words(p, 'Letter.docx'); ok('one tap on Edit is enough to write')
    p.evaluate("fileSheet(state.files.find(f=>f.name==='Letter.docx'))"); p.get_by_role('dialog', name='Actions').get_by_role('button', name='Edit').first.tap(); p.locator('.office-bar').get_by_role('button', name='Insert', exact=True).wait_for(timeout=90000); ok('the same from the menu of a file'); ctx.close()
def other(browser):
    """Pictures, text, damaged and unknown files, a list drawn anew, and a computer."""
    ctx, p = phone(browser); open_(p, 'Photo.png'); p.wait_for_function("document.querySelector('.pdf-leaf img.image-preview')"); r = p.locator('.pdf-leaf').bounding_box(); assert abs(r['width'] / r['height'] - 600 / 900) < .02 and r['y'] > 50; p.evaluate("closePreview()"); closed(p); clean(p)
    open_(p, 'Note.txt'); p.get_by_text('Hello').wait_for(); drag(p, (200, 300), (200, 620)); closed(p); clean(p); ok('a picture and a text')
    p.evaluate("async()=>{await storeFile('Bad.pdf',new Blob(['not a pdf']));await storeFile('Odd.xyz',new Blob(['?']));await refresh()}"); open_(p, 'Bad.pdf'); p.locator('.reader-body .muted').wait_for(); p.locator('#preview-close').tap(); closed(p); clean(p); open_(p, 'Odd.xyz'); p.get_by_text('Preview unavailable for this format').wait_for(); p.evaluate("refresh().then(()=>render())"); p.wait_for_timeout(200); p.locator('#preview-close').tap(); closed(p); clean(p); ok('a damaged and an unknown file say so, and a list that was drawn anew takes the paper back')
    p.evaluate("()=>{docView='list';show('library')}"); p.still(); open_(p, 'Long.pdf'); p.locator('#preview-close').tap(); closed(p); clean(p); p.evaluate("show('home')"); p.still(); p.locator('.deck-card').first.tap(); p.wait_for_function("reader.on&&!document.querySelector('.flying')"); p.locator('#preview-close').tap(); closed(p); clean(p); ok('the same from the list and from Home')
    open_file = "openPreview(state.files.find(f=>f.name==='Long.pdf'))"; p.evaluate(open_file); p.wait_for_function("reader.on&&!document.querySelector('.flying')"); p.set_viewport_size({'width': 844, 'height': 390}); p.wait_for_function("!reader.on&&document.querySelector('#document-preview').open"); p.locator('#preview-actions').get_by_role('button', name='Edit PDF').wait_for(); p.set_viewport_size({'width': 390, 'height': 844}); p.wait_for_function('reader.on'); p.wait_for_function("!document.querySelector('.flying')"); p.locator('#preview-close').tap(); closed(p); clean(p); ok('turning the phone keeps the file open'); ctx.close()
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}); p = open_app(ctx); p.evaluate(FILL); p.locator('[data-file="Long.pdf"]').first.click(); p.wait_for_function("document.querySelectorAll('#preview-thumbs button').length===30&&document.querySelector('.pdf-leaf canvas')"); p.locator('#next-page').click(); p.wait_for_function("document.querySelector('#page-readout').textContent==='2 / 30'"); p.locator('#zoom-in').click(); p.wait_for_function("document.querySelector('#zoom-readout').textContent==='125%'"); p.locator('#preview-thumbs').get_by_role('button', name='Page 9', exact=True).click(); p.wait_for_function("pageNumber===9")
    assert not p.locator('.lens').is_visible() and p.locator('#preview-actions').get_by_role('button', name='Share', exact=True).is_visible(); p.keyboard.press('Escape'); p.wait_for_function("!document.querySelector('#document-preview').open"); assert not p.errors, p.errors; ok('a computer keeps its window, and scrolls through the pages too'); ctx.close()
def calm(browser):
    """People who want less motion: the same without flights."""
    ctx, p = phone(browser, reduced_motion='reduce'); p.card('Long.pdf').tap(); p.wait_for_function("document.querySelector('.pdf-leaf canvas')"); assert p.locator('.flying').count() == 0; p.locator('.lens').get_by_role('button', name='More').tap(); p.locator('dialog.sheet').get_by_role('button', name='Close').tap(); p.locator('#preview-close').tap(); p.wait_for_function("!document.querySelector('#document-preview').open"); assert p.locator('.flyer').count() == 0; p.wait_for_timeout(200); clean(p); ok('no flights with less motion'); ctx.close()
if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        for name in PICK: t = time.time(); globals()[name](b); print(f'PASS {name} {time.time() - t:.0f}s', flush=True)
