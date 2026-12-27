"""Word, Excel and PowerPoint editing: type, save, reopen, new files and offline use.
Needs a build made with --office-editor. FOLIO_URL points to it. Usage: office_editor_test.py [word|excel|slides|new|offline|early ...]"""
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
    a.open('a-edited.docx'); a.click(.45, .43); a.page.keyboard.type('OFFLINE'); a.save(); assert 'OFFLINE' in text(a.get('a-edited.docx'), 'word/document.xml'); a.browser.close()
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
        for name in sys.argv[1:] or ['word', 'excel', 'slides', 'new', 'offline', 'early', 'phone']: globals()[name](pw); print(name, 'passed', flush=True)
