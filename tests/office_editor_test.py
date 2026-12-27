"""Word, Excel and PowerPoint editing: type, save, reopen, new files and offline use.
Needs a build made with --office-editor. FOLIO_URL points to it. Usage: office_editor_test.py [word|excel|slides|toolbar|sheetbar|slidebar|keyboard|western|new|offline|early ...]"""
import base64, io, os, re, sys, zipfile
from playwright.sync_api import sync_playwright, expect
URL = os.environ.get('FOLIO_URL', 'http://127.0.0.1:8788').rstrip('/')
CHROMIUM = os.environ.get('CHROMIUM_PATH')

def sample(kind):
    out = io.BytesIO()
    if kind == 'docx':
        import docx
        d = docx.Document(); d.add_heading('Seminararbeit', 1); d.add_paragraph('Dies ist normal. আমি বাংলায় গান গাই.'); d.save(out)
    elif kind == 'xlsx':
        import openpyxl
        w = openpyxl.Workbook(); s = w.active; s['A1'], s['A2'], s['A3'] = 2, 3, '=A1+A2'; w.save(out)
    else:
        import pptx
        p = pptx.Presentation(); s = p.slides.add_slide(p.slide_layouts[1]); s.shapes.title.text = 'Mein Vortrag'; p.save(out)
    return out.getvalue()

class App:
    def __init__(self, pw, phone=False, locale='de-DE'):
        self.browser = pw.chromium.launch(**({'executable_path': CHROMIUM} if CHROMIUM else {}), args=['--no-sandbox'])
        size = {'viewport': {'width': 393, 'height': 760}, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': {'width': 1280, 'height': 800}}
        self.context = self.browser.new_context(locale=locale, **size); self.page = p = self.context.new_page(); p.set_default_timeout(40000)
        self.errors, self.outside = [], []
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.on('request', lambda r: None if r.url.startswith((URL, 'blob:', 'data:')) or 'supabase' in r.url else self.outside.append(r.url))
        p.goto(URL + '/workspace/'); p.wait_for_function('navigator.serviceWorker.controller!==null')
    def put(self, name, data):
        self.page.evaluate("async([n,d])=>{await storeFile(n,new Blob([Uint8Array.from(atob(d),x=>x.charCodeAt(0))]),true);await refresh()}", [name, base64.b64encode(data).decode()])
    def get(self, name):
        return base64.b64decode(self.page.evaluate("async n=>{const b=new Uint8Array(await (await localFile(n)).blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=9999)s+=String.fromCharCode(...b.subarray(i,i+9999));return btoa(s)}", name))
    def open(self, name):
        self.page.evaluate("n=>{openOfficeEditor(state.files.find(f=>f.path===n))}", name); self.ready()
    def ready(self):
        self.inner().locator('#id_main_view, #editor_sdk, #ws-canvas').first.wait_for()
        expect(self.button('Save')).to_be_enabled(timeout=40000)
        # The editing surface takes input once its own loading mask is gone.
        self.page.wait_for_function("()=>{const w=document.querySelector('.office-editor iframe').contentWindow.document.querySelector('iframe')?.contentWindow;const d=w?.document;return d&&d.querySelector('canvas')&&!d.querySelector('#loading-mask,.loadmask,.asc-loadmask')}"); self.page.wait_for_timeout(1500)
    def inner(self): return self.page.frame_locator('.office-editor iframe').frame_locator('iframe')
    def button(self, name): return self.page.locator('.office-editor > header').get_by_role('button', name=name)
    def click(self, x, y):
        b = self.page.locator('.office-editor iframe').bounding_box(); self.page.mouse.click(b['x'] + b['width'] * x, b['y'] + b['height'] * y); self.page.wait_for_timeout(300)
    def save(self):
        self.button('Save').click(); expect(self.page.locator('.office-title span')).to_have_text('Saved', timeout=40000)
    def back(self): self.button('Back').click(); expect(self.page.locator('.office-editor')).to_have_count(0)
    def done(self):
        assert not self.outside, self.outside; assert not self.errors, self.errors; self.browser.close()

def text(data, part): return re.sub('<[^>]+>', '', zipfile.ZipFile(io.BytesIO(data)).read(part).decode())

def word(pw):
    a = App(pw); original = sample('docx'); a.put('a.docx', original); a.open('a.docx')
    a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('HALLO WELT'); expect(a.page.locator('.office-title span')).to_have_text('Not saved yet')
    a.save(); t = text(a.get('a-edited.docx'), 'word/document.xml'); assert 'HALLO WELT' in t and 'গান' in t, t; assert a.get('a.docx') == original
    a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('!'); a.back()  # Leaving saves what was typed last.
    a.open('a-edited.docx'); a.save(); assert 'HALLO WELT!' in text(a.get('a-edited.docx'), 'word/document.xml')
    assert a.page.evaluate("state.files.map(f=>f.path).sort().join()") == 'a-edited.docx,a.docx'; a.done()
def excel(pw):
    a = App(pw, phone=True); a.put('a.xlsx', sample('xlsx')); a.open('a.xlsx'); a.page.keyboard.type('40'); a.page.keyboard.press('Enter'); a.page.wait_for_timeout(500); a.save()
    x = zipfile.ZipFile(io.BytesIO(a.get('a-edited.xlsx'))).read('xl/worksheets/sheet1.xml').decode(); assert '<v>40</v>' in x and '<v>43</v>' in x and 'A1+A2' in x, x; a.done()
def slides(pw):
    a = App(pw); a.put('a.pptx', sample('pptx')); a.open('a.pptx'); a.click(.6, .3); a.page.mouse.dblclick(760, 270); a.page.keyboard.press('End'); a.page.keyboard.type(' NEU'); a.page.wait_for_timeout(500); a.save()
    t = text(a.get('a-edited.pptx'), 'ppt/slides/slide1.xml'); assert 'NEU' in t and 'Mein Vortrag'[:4] in t, t; a.done()
def toolbar(pw):
    """The short toolbar on phones: formatting lands in the file, all menus stay reachable, the text is large enough to read."""
    a = App(pw, phone=True); a.page.set_viewport_size({'width': 360, 'height': 700}); a.put('a.docx', sample('docx')); a.open('a.docx'); bar = a.page.locator('.office-bar'); bar.wait_for(); a.page.wait_for_timeout(1500)
    tap = lambda name: (bar.get_by_role('button', name=name, exact=True).tap(), a.page.wait_for_timeout(300)); on = lambda name: expect(bar.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-pressed', 'true')
    ribbon = a.inner().locator('#toolbar'); expect(ribbon).to_be_hidden(); zoom = a.page.evaluate("editorInside(document.querySelector('.office-editor iframe')).api.WordControl.m_nZoomValue"); assert zoom >= 50, zoom
    a.click(.4, .4); a.page.keyboard.press('Control+End'); a.page.keyboard.press('Enter'); a.page.keyboard.type('Neue Zeile'); a.page.keyboard.press('Shift+Home')
    for name in ('Bold', 'Italic', 'Underline'): tap(name); on(name)
    tap('Italic'); tap('Font, size and colour'); bar.get_by_label('Font', exact=True).select_option('Courier New'); bar.get_by_label('Size', exact=True).select_option('20'); tap('Red')
    for b in bar.locator('button:visible, select:visible').all(): box = b.bounding_box(); assert box['height'] >= 44 and box['x'] >= 0 and box['x'] + box['width'] <= 360, box
    tap('Alignment and lists'); tap('Centre'); on('Centre'); tap('Bullet list'); on('Bullet list'); tap('Numbered list'); on('Numbered list'); tap('Undo'); on('Bullet list'); tap('Redo'); on('Numbered list')
    tap('More'); tap('All menus'); expect(ribbon).to_be_visible(); tap('Simple toolbar'); expect(ribbon).to_be_hidden(); a.page.keyboard.press('End'); a.page.keyboard.type(' ENDE'); a.save()
    x = zipfile.ZipFile(io.BytesIO(a.get('a-edited.docx'))).read('word/document.xml').decode(); last = x[:x.index('Neue Zeile')].split('<w:p>')[-1]
    assert all(t in last for t in ('Courier New', '<w:b/>', '<w:u ', 'w:val="c00000"', '<w:sz w:val="40"', 'w:val="center"', '<w:numPr>')) and '<w:i/>' not in last.split('<w:r>')[-1] and 'ENDE' in x, last; a.done()
    a = App(pw); a.put('a.docx', sample('docx')); a.open('a.docx'); a.page.wait_for_timeout(1500); expect(a.page.locator('.office-bar')).to_be_hidden(); expect(a.inner().locator('#toolbar')).to_be_visible(); a.done()
KEYBOARD = """(()=>{const real=window.visualViewport,v=new EventTarget();let h=0;Object.defineProperties(v,{height:{get:()=>innerHeight-h},offsetTop:{get:()=>0},offsetLeft:{get:()=>0},width:{get:()=>innerWidth},scale:{get:()=>1},pageTop:{get:()=>0},pageLeft:{get:()=>0}});
Object.defineProperty(window,'visualViewport',{value:v,configurable:true});window.keyboard=on=>{h=on?320:0;v.dispatchEvent(new Event('resize'))}})()"""
def keyboard(pw):
    """An iPhone's keyboard lies over the page instead of making it smaller. Nothing of the page behind may show, and the full menus make room while writing."""
    for ext in ('docx', 'xlsx', 'pptx'):
        a = App(pw, phone=True); a.context.add_init_script('if(window===top)' + KEYBOARD); a.page.reload(); a.page.wait_for_function("typeof state!=='undefined'&&state.token"); a.put('a.' + ext, sample(ext)); a.open('a.' + ext)
        bar = a.page.locator('.office-bar'); bar.wait_for(); a.page.wait_for_timeout(1500); d = a.page.locator('.office-editor'); keys = lambda on: (a.page.evaluate('on=>keyboard(on)', on), a.page.wait_for_timeout(500)); ribbon = a.inner().locator('#toolbar')
        end = lambda: (lambda b: b['y'] + b['height'])(bar.bounding_box()); full = lambda: (lambda b: (b['y'], b['height']))(d.bounding_box())
        a.click(.5, .4); a.page.keyboard.press('Control+End'); keys(True); assert full() == (0, 760) and abs(end() - 440) < 2, (full(), end()); expect(ribbon).to_be_hidden()
        if ext == 'docx': a.page.keyboard.type('Zeile\n' * 30); a.page.wait_for_timeout(600); keys(False); keys(True); c = a.inner().locator('#id_target_cursor').bounding_box(); assert 60 < c['y'] < bar.bounding_box()['y'], c
        if os.environ.get('FOLIO_SHOTS'): a.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/keyboard-' + ext + '.png')
        keys(False); assert abs(end() - 760) < 2; bar.get_by_role('button', name='More', exact=True).tap(); bar.get_by_role('button', name='All menus').tap(); expect(ribbon).to_be_visible(); a.page.wait_for_timeout(400)
        a.click(.55, .3); keys(True); expect(ribbon).to_be_hidden(); expect(bar.get_by_role('button', name='Bold', exact=True)).to_be_visible(); keys(False); expect(ribbon).to_be_visible(); bar.get_by_role('button', name='Simple toolbar').tap(); expect(ribbon).to_be_hidden(); a.done()
def sheetbar(pw):
    a = App(pw, phone=True); a.page.set_viewport_size({'width': 360, 'height': 700}); a.put('a.xlsx', sample('xlsx')); a.open('a.xlsx'); bar = a.page.locator('.office-bar'); bar.wait_for(); a.page.wait_for_timeout(1200)
    tap = lambda name: (bar.get_by_role('button', name=name, exact=True).tap(), a.page.wait_for_timeout(300)); on = lambda name: expect(bar.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-pressed', 'true')
    tap('Bold'); on('Bold'); tap('Font, size and colour'); bar.get_by_label('Font', exact=True).select_option('Courier New'); bar.get_by_label('Size', exact=True).select_option('20'); tap('Red'); tap('Alignment'); tap('Centre'); on('Centre'); tap('Wrap text'); on('Wrap text')
    if os.environ.get('FOLIO_SHOTS'): a.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/sheetbar.png')
    tap('Italic'); on('Italic'); tap('Undo'); expect(bar.get_by_role('button', name='Italic', exact=True)).to_have_attribute('aria-pressed', 'false')
    a.page.keyboard.press('ArrowRight'); expect(bar.get_by_role('button', name='Bold', exact=True)).to_have_attribute('aria-pressed', 'false'); a.page.keyboard.type('7'); a.page.keyboard.press('Enter'); a.page.keyboard.type('8'); a.page.keyboard.press('Enter'); tap('More'); tap('Add up (sum)'); a.page.keyboard.press('Enter'); a.page.wait_for_timeout(500); a.save()
    import openpyxl
    s = openpyxl.load_workbook(io.BytesIO(a.get('a-edited.xlsx'))).active; c = s['A1']; assert c.font.b and not c.font.i and c.font.name == 'Courier New' and c.font.sz == 20 and c.font.color.rgb == 'FFC00000' and c.alignment.horizontal == 'center' and c.alignment.wrap_text, c.font; assert s['B3'].value == '=SUM(B1:B2)' and s['A3'].value == '=A1+A2', s['B3'].value; a.done()
def slidebar(pw):
    a = App(pw, phone=True); a.page.set_viewport_size({'width': 360, 'height': 700}); a.page.evaluate("()=>{newOfficeDocument('pptx')}"); a.ready(); bar = a.page.locator('.office-bar'); bar.wait_for(); a.page.wait_for_timeout(1200)
    tap = lambda name: (bar.get_by_role('button', name=name, exact=True).tap(), a.page.wait_for_timeout(300)); on = lambda name: expect(bar.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-pressed', 'true')
    b = a.page.locator('.office-editor iframe').bounding_box(); a.page.mouse.dblclick(b['width'] * .5, b['y'] + b['height'] * .46); a.page.wait_for_timeout(300); a.page.keyboard.type('Titel'); a.page.keyboard.press('Control+a'); a.page.wait_for_timeout(300)
    tap('Italic'); on('Italic'); tap('Font, size and colour'); bar.get_by_label('Font', exact=True).select_option('Arial'); bar.get_by_label('Size', exact=True).select_option('48'); tap('Blue'); tap('Alignment and lists'); tap('Align right'); on('Align right'); tap('Bullet list'); on('Bullet list'); tap('Numbered list'); on('Numbered list')
    if os.environ.get('FOLIO_SHOTS'): a.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/slidebar.png')
    tap('More'); tap('Add slide'); a.page.wait_for_timeout(400); a.save(); import pptx
    p = pptx.Presentation(io.BytesIO(a.get(a.page.evaluate("state.files[0].path")))); assert len(p.slides) == 2; t = p.slides[0].shapes[0].text_frame.paragraphs[0]; r = t.runs[0]; assert r.text == 'Titel' and r.font.italic and r.font.name == 'Arial' and r.font.size.pt == 48 and str(r.font.color.rgb) == '1F4E9B' and 'buAutoNum' in t._p.xml and 'algn="r"' in t._p.xml, t._p.xml; a.done()
def western(pw):
    """New files hold no Chinese: not as a font, a name or the language of the text."""
    for locale in ('en-US', 'de-DE', 'bn-BD'):
        a = App(pw, locale=locale)
        for ext in ('docx', 'xlsx', 'pptx'):
            a.page.evaluate('e=>{newOfficeDocument(e)}', ext); a.ready(); a.save(); name = a.page.locator('.office-title strong').inner_text(); a.back(); z = zipfile.ZipFile(io.BytesIO(a.get(name)))
            x = re.sub('<a:font script=[^>]*>', '', '\n'.join(z.read(n).decode() for n in z.namelist() if n.endswith('.xml'))).replace('<w:themeFontLang w:val="en-US" w:eastAsia="zh-CN" />', '')  # The editor adds this to every Word file; it only matters for Chinese, Japanese and Korean letters.
            assert not re.search('[\u3000-\u9fff]|zh-CN', x), re.findall('.{40}(?:[\u3000-\u9fff]|zh-CN).{20}', x)[:3]; assert 'Calibri' in x
            if ext == 'pptx': assert ('de-DE' if locale == 'de-DE' else 'en-US') in x, (locale, ext, set(re.findall('[a-z]{2}-[A-Z]{2}', x)))
        a.done()
def new(pw):
    a = App(pw, locale='en-US')
    for ext, part in (('docx', 'word/document.xml'), ('xlsx', 'xl/workbook.xml'), ('pptx', 'ppt/presentation.xml')):
        a.page.evaluate('e=>{newOfficeDocument(e)}', ext); a.ready()
        if ext == 'docx': a.click(.45, .4); a.page.keyboard.type('First words')
        a.save(); name = a.page.locator('.office-title strong').inner_text(); a.back(); z = a.get(name); assert part in zipfile.ZipFile(io.BytesIO(z)).namelist(), name
        if ext == 'docx': assert 'First words' in text(z, part)
    a.done()
def offline(pw):
    a = App(pw); a.put('a.docx', sample('docx')); a.open('a.docx'); a.save(); a.back(); a.context.set_offline(True); a.page.reload(); a.page.wait_for_function("window.state?.files?.length||typeof state!=='undefined'&&state.files.length")
    a.open('a-edited.docx'); a.click(.45, .43); a.page.keyboard.type('OFFLINE'); a.save(); assert 'OFFLINE' in text(a.get('a-edited.docx'), 'word/document.xml'); a.back()
    a.page.evaluate("()=>{newOfficeDocument('docx')}"); a.ready(); a.save(); a.browser.close()
def early(pw):
    """Saving in the first moment must not store an empty document."""
    a = App(pw); a.put('a.docx', sample('docx')); a.page.evaluate("openOfficeEditor(state.files[0])"); b = a.button('Save'); expect(b).to_be_enabled(timeout=40000); b.click()
    expect(a.page.locator('.office-title span')).to_have_text(re.compile('^(Saved|Not saved)$'), timeout=40000)
    if a.page.locator('.office-title span').inner_text() == 'Saved': assert 'Seminararbeit' in text(a.get('a-edited.docx'), 'word/document.xml')
    a.browser.close()

def phone(pw):
    """What makes an iPhone zoom in and stay there: small text fields and a free page scale. Also saves by itself while typing."""
    a = App(pw, phone=True); a.put('a.docx', sample('docx')); view = "document.querySelector('meta[name=viewport]').content"; before = a.page.evaluate(view); a.open('a.docx'); assert 'maximum-scale=1' in a.page.evaluate(view)
    small = a.inner().locator('body').evaluate("b=>[...b.querySelectorAll('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]')].filter(x=>parseFloat(getComputedStyle(x).fontSize)<16).map(x=>x.outerHTML.slice(0,120))"); assert not small, small[:5]
    if os.environ.get('FOLIO_SHOTS'): a.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/office-phone.png')
    a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('HALLO'); expect(a.page.locator('.office-title span')).to_have_text('Saved', timeout=25000); assert 'HALLO' in text(a.get('a-edited.docx'), 'word/document.xml')
    a.page.keyboard.type(' WELT'); a.back(); assert 'HALLO WELT' in text(a.get('a-edited.docx'), 'word/document.xml'); assert a.page.evaluate(view) == before; a.done()

if __name__ == '__main__':
    with sync_playwright() as pw:
        for name in sys.argv[1:] or ['word', 'excel', 'slides', 'new', 'offline', 'early', 'phone', 'toolbar', 'sheetbar', 'slidebar', 'keyboard', 'western']: globals()[name](pw); print(name, 'passed', flush=True)
