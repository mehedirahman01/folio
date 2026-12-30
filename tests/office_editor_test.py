"""Word, Excel and PowerPoint editing: type, save, reopen, new files and offline use.
Needs a build made with --office-editor. FOLIO_URL points to it. Usage: office_editor_test.py [word|excel|slides|toolbar|sheetbar|slidebar|keyboard|western|new|offline|early ...]"""
import base64, io, os, re, sys, time, zipfile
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
    def old(self, name, n):
        return base64.b64decode(self.page.evaluate("async([p,n])=>{const x=thaw((await getStore('files',p)).versions[n]),b=new Uint8Array(await x.blob.arrayBuffer());let s='';for(const c of b)s+=String.fromCharCode(c);return btoa(s)}", [name, n]))
    def open(self, name):
        self.page.evaluate("n=>{openOfficeEditor(state.files.find(f=>f.path===n))}", name); self.ready()
    def ready(self):
        self.inner().locator('#id_main_view, #editor_sdk, #ws-canvas').first.wait_for()
        expect(self.page.locator('.office-editor[data-opened]')).to_have_count(1, timeout=40000)
        # The editing surface takes input once its own loading mask is gone.
        self.page.wait_for_function("()=>{const w=document.querySelector('.office-editor iframe').contentWindow.document.querySelector('iframe')?.contentWindow;const d=w?.document;return d&&d.querySelector('canvas')&&!d.querySelector('#loading-mask,.loadmask,.asc-loadmask')}"); self.page.wait_for_timeout(1500)
    def inner(self): return self.page.frame_locator('.office-editor iframe').frame_locator('iframe')
    def button(self, name): return self.page.locator('.office-editor > header').get_by_role('button', name=name)
    def click(self, x, y):
        b = self.page.locator('.office-editor iframe').bounding_box(); self.page.mouse.click(b['x'] + b['width'] * x, b['y'] + b['height'] * y); self.page.wait_for_timeout(300)
    def save(self):
        """The button is only there for changes; without any, the same saving is started directly."""
        self.page.evaluate("()=>{const d=document.querySelector('.office-editor'),b=d.querySelector('.office-save');b.disabled?d._save(true):b.click();document.querySelector('.name-sheet .primary')?.click()}"); expect(self.page.locator('.office-title span')).to_have_text('Saved', timeout=40000)
    def back(self): self.button('Back').click(); expect(self.page.locator('.office-editor')).to_have_count(0)
    def done(self):
        assert not self.outside, self.outside; assert not self.errors, self.errors; self.browser.close()

def text(data, part): return re.sub('<[^>]+>', '', zipfile.ZipFile(io.BytesIO(data)).read(part).decode())

def word(pw):
    a = App(pw); original = sample('docx'); a.put('a.docx', original); a.open('a.docx'); expect(a.inner().locator('#header-logo')).to_be_visible()  # ONLYOFFICE asks for its logo to stay
    a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('HALLO WELT'); expect(a.page.locator('.office-title span')).to_have_text('Not saved yet')
    a.save(); t = text(a.get('a.docx'), 'word/document.xml'); assert 'HALLO WELT' in t and 'গান' in t, t
    a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('!'); a.back()  # Leaving saves what was typed last.
    a.open('a.docx'); a.save(); assert 'HALLO WELT!' in text(a.get('a.docx'), 'word/document.xml')
    assert a.page.evaluate("state.files.map(f=>f.path).join()") == 'a.docx'; a.back()
    assert a.old('a.docx', 0) == original and 'HALLO WELT!' in text(a.old('a.docx', 1), 'word/document.xml'); a.done()
def excel(pw):
    a = App(pw, phone=True); a.put('a.xlsx', sample('xlsx')); a.open('a.xlsx'); a.page.keyboard.type('40'); a.page.keyboard.press('Enter'); a.page.wait_for_timeout(500); a.save()
    x = zipfile.ZipFile(io.BytesIO(a.get('a.xlsx'))).read('xl/worksheets/sheet1.xml').decode(); assert '<v>40</v>' in x and '<v>43</v>' in x and 'A1+A2' in x, x; a.done()
def slides(pw):
    a = App(pw); a.put('a.pptx', sample('pptx')); a.open('a.pptx'); a.click(.6, .3); a.page.mouse.dblclick(760, 270); a.page.keyboard.press('End'); a.page.keyboard.type(' NEU'); a.page.wait_for_timeout(500); a.save()
    t = text(a.get('a.pptx'), 'ppt/slides/slide1.xml'); assert 'NEU' in t and 'Mein Vortrag'[:4] in t, t; a.done()
class Phone(App):
    """A small phone, used by touch. Buttons are found by the name a screen reader says."""
    def __init__(self, pw, name=None, data=None, size=(360, 700), init=None):
        super().__init__(pw, phone=True); self.page.set_viewport_size({'width': size[0], 'height': size[1]}); self.kind = name and name.split('.')[-1]; self.touches = self.context.new_cdp_session(self.page)
        if init: self.context.add_init_script(init); self.page.reload(); self.page.wait_for_function("typeof state!=='undefined'&&state.token")
        if data: self.put(name, data); self.open(name)
        elif name: self.page.evaluate('e=>{newOfficeDocument(e)}', self.kind); self.ready()
        self.bar = self.page.locator('.office-bar'); self.bar.wait_for(); self.page.wait_for_timeout(1200)
    def find(self, name): return self.page.locator('.office-editor').get_by_role('button', name=name, exact=True).first
    def tap(self, *names):
        for name in names: self.find(name).tap(); self.page.wait_for_timeout(350)
    def tool(self, name):
        """A tool is in the bar when it fits what is selected, and always under More."""
        if not self.page.locator('.office-bar-row').get_by_role('button', name=name, exact=True).count(): self.tap('More')
        self.tap(name)
    def five(self, *names): expect(self.page.locator('.office-bar-row > button > span:last-child')).to_have_text(list(names))
    def on(self, name, yes=True): expect(self.find(name)).to_have_attribute('aria-pressed', 'true' if yes else 'false')
    def pick(self, label, value): self.bar.get_by_label(label, exact=True).select_option(value); self.page.wait_for_timeout(300)
    def field(self, label, value): self.bar.get_by_role('textbox', name=label, exact=True).fill(value)
    def type(self, text): self.page.keyboard.type(text, delay=40 if len(text) < 60 else 0); self.page.wait_for_timeout(300)
    def press(self, *keys):
        for key in keys: self.page.keyboard.press(key); self.page.wait_for_timeout(150)
    def ask(self, js): return self.page.evaluate("js=>{const {w,api}=editorInside(document.querySelector('.office-editor iframe'),{docx:'DOCX',xlsx:'XLSX',pptx:'PPTX'}[js[1]]);return new Function('w','api',js[0])(w,api)}", [js, self.kind])
    def soon(self, js, fits, seconds=20):
        """The editor moves and lays out its page a moment after it was asked to, later on a busy computer. What must be there in the end stays the same."""
        end = time.time() + seconds
        while not fits(self.ask(js)): assert time.time() < end, (js, self.ask(js)); self.page.wait_for_timeout(50)
    def touch(self, x, y, ms=40, then=600):
        self.touches.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]}); self.page.wait_for_timeout(ms); self.touches.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); self.page.wait_for_timeout(then)
    def picture(self):
        from PIL import Image
        out = io.BytesIO(); Image.new('RGB', (2600, 1300), 'orange').save(out, 'JPEG')
        with self.page.expect_file_chooser() as c: self.find('Picture').tap()
        c.value.set_files({'name': 'photo.jpg', 'mimeType': 'image/jpeg', 'buffer': out.getvalue()}); self.page.wait_for_timeout(1500); self.tap('Close') if self.find('Close').count() else None
    def fits(self):
        """Nothing sticks out at the sides, and a thumb can hit it. Rows that scroll sideways may be longer."""
        wide = self.page.viewport_size['width']; title = self.page.locator('.office-title'); assert not title.is_visible() or title.evaluate('t=>[...t.children].every(c=>c.getBoundingClientRect().top>=0&&c.getBoundingClientRect().height<26)'), 'the name stays whole'
        for b in self.bar.locator('button:visible, select:visible, input:visible').all():
            if b.evaluate("b=>!!b.closest('.office-signs,.office-tabs,.office-slides')"): continue
            box = b.bounding_box(); assert box['height'] >= 40 and box['width'] >= 32 and box['x'] >= -1 and box['x'] + box['width'] <= wide + 1, (b.evaluate('b=>b.outerHTML.slice(0,120)'), box)
    def result(self): self.save(); return self.get(self.page.evaluate("state.files[0].path"))
    def shot(self, name):
        if os.environ.get('FOLIO_SHOTS'): self.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/' + name + '.png')

def reading(pw):
    """A Word file opens for reading: larger text in lines as wide as the phone, no keyboard, nothing changes by accident."""
    import docx; d = docx.Document(); d.add_heading('Anfang', 1)
    for n in range(40): d.add_paragraph('Dies ist ein längerer Absatz, der auf dem Telefon umbrochen werden muss. ' * 3)
    d.add_heading('Schluss', 1); d.add_paragraph('Das Ende.'); out = io.BytesIO(); d.save(out); a = Phone(pw, 'a.docx', out.getvalue()); a.fits(); a.shot('reading')
    count = "return api.WordControl.m_oLogicDocument.Pages[0].Width"; a.soon(count, lambda n: n < 110)
    a.touch(180, 300); a.type('ABC'); expect(a.page.locator('.office-title span')).not_to_have_text('Not saved yet'); assert not a.ask("return api.asc_getCanUndo?.()||false")
    where = 'return api.WordControl.m_dScrollY'; assert a.ask(where) < 50; a.tap('Contents'); a.fits(); a.find('Schluss').tap(); a.soon(where, lambda y: y > 1000)
    a.tap('Search'); a.fits(); a.field('Search', 'Anfang'); expect(a.bar.get_by_text('1 of 1')).to_be_visible(); a.soon(where, lambda y: y < 200); a.tap('Close'); a.tap('View', 'Paper'); a.soon(count, lambda n: n > 200); a.shot('paper')
    a.tap('View', 'Fit to screen'); a.page.wait_for_timeout(600); a.tap('Edit'); a.fits(); a.press('Control+End'); a.type(' Und Schluss.'); out = docx.Document(io.BytesIO(a.result())); assert out.paragraphs[-1].text == 'Das Ende. Und Schluss.' and [p.text for p in out.paragraphs][:-1] == [p.text for p in d.paragraphs][:-1]
    assert (out.sections[0].page_width, out.sections[0].left_margin, len(out.sections)) == (d.sections[0].page_width, d.sections[0].left_margin, 1); a.done()
def toolbar(pw):
    """The short toolbar on phones: formatting lands in the file. The menus of a computer appear on a computer only."""
    a = Phone(pw, 'a.docx', sample('docx')); ribbon = a.inner().locator('#toolbar'); expect(ribbon).to_be_hidden(); a.tap('Edit')
    a.press('Control+End', 'Enter'); a.type('Neue Zeile'); a.press('Shift+Home')
    a.five('Insert', 'Bold', 'Text', 'Comment', 'More'); a.fits(); a.tap('Bold'); a.on('Bold'); a.tap('Text')
    for name in ('Italic', 'Underline'): a.tap(name); a.on(name)
    a.tap('Italic'); a.on('Italic', False); a.fits(); a.pick('Font', 'Courier New'); a.pick('Size', '20'); a.tap('Red'); a.tap('Strikethrough'); a.on('Strikethrough'); a.shot('toolbar')
    a.tap('Text'); a.tool('Paragraph'); a.fits(); a.tap('Centre'); a.on('Centre'); a.tap('Bullet list'); a.on('Bullet list'); a.tap('Numbered list'); a.on('Numbered list'); a.tap('Undo'); a.on('Bullet list'); a.tap('Redo'); a.on('Numbered list'); a.pick('Line spacing', '2'); a.tap('Close')
    a.tap('More'); a.fits(); expect(a.find('All menus')).to_have_count(0); a.tap('Close'); expect(ribbon).to_be_hidden(); a.press('End'); a.type(' ENDE'); a.press('Control+Home'); a.five('Insert', 'Text', 'Paragraph', 'Page', 'More'); a.tap('Paragraph'); expect(a.bar.get_by_label('Style')).to_have_value('Heading 1')
    x = zipfile.ZipFile(io.BytesIO(a.result())).read('word/document.xml').decode(); last = x[:x.index('Neue Zeile')].split('<w:p>')[-1]
    assert all(t in last for t in ('Courier New', '<w:b/>', '<w:u ', 'w:val="c00000"', '<w:sz w:val="40"', '<w:strike', 'w:val="center"', '<w:numPr>', 'w:line="480"')) and '<w:i/>' not in last.split('<w:r>')[-1] and 'ENDE' in x, last; a.done()
    a = App(pw); a.put('a.docx', sample('docx')); a.open('a.docx'); a.page.wait_for_timeout(1500); expect(a.page.locator('.office-bar')).to_be_hidden(); expect(a.inner().locator('#toolbar')).to_be_visible(); assert a.page.evaluate("editorInside(document.querySelector('.office-editor iframe')).api.WordControl.m_oLogicDocument.Pages[0].Width") > 200; a.done()
def insert(pw):
    """Word on a phone: styles, table, picture, shape, link, page number, search and replace, then open the saved file again."""
    import docx; a = Phone(pw, 'new.docx'); a.type('Mein Titel'); a.tap('Paragraph'); a.pick('Style', 'Heading 1'); a.tap('Paragraph'); a.press('End', 'Enter'); a.type('Text Text ohne Ende'); a.press('Enter')
    a.tap('Insert'); a.fits(); a.shot('insert'); a.tap('Link'); a.field('Address', 'javascript:alert(1)'); a.bar.locator('form button[type=submit]').tap(); expect(a.bar.get_by_label('Address')).to_be_visible(); a.field('Address', 'example.org/a?b=1'); a.field('Text', 'Hier'); a.fits(); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500); a.press('End', 'Enter')
    a.tap('Insert', 'Table', 'Fewer: Rows', 'More: Columns'); a.fits(); a.tap('Insert table'); a.type('Zelle'); a.five('Insert', 'Table', 'Text', 'Paragraph', 'More'); a.tap('Table'); a.fits(); a.tap('Row below'); a.tap('Yellow'); a.tap('Close'); a.press('Control+End', 'Enter'); a.tap('Insert'); a.picture(); a.press('Control+End'); a.tap('Insert', 'Shape'); a.fits(); a.tap('Star'); a.page.wait_for_timeout(700); expect(a.find('Picture or shape')).to_be_visible(); a.five('Insert', 'Shape', 'Text', 'Paragraph', 'More'); a.tap('Picture or shape'); a.fits(); a.tap('Green'); a.tap('Close')
    a.press('Escape', 'Escape', 'Control+Home'); a.tap('Insert', 'Page numbers'); a.tap('More', 'Search'); a.field('Search', 'Text'); expect(a.bar.get_by_text('1 of 2')).to_be_visible(); a.fits(); a.shot('search'); a.field('Replace with', 'Wort'); a.tap('All'); a.page.wait_for_timeout(500); a.tap('Close'); data = a.result(); d = docx.Document(io.BytesIO(data)); x = zipfile.ZipFile(io.BytesIO(data)); body = x.read('word/document.xml').decode()
    assert d.paragraphs[0].style.name == 'Heading 1' and d.paragraphs[1].text == 'Wort Wort ohne Ende', [p.text for p in d.paragraphs]; t = d.tables[0]; assert (len(t.rows), len(t.columns)) == (3, 4) and t.cell(0, 0).text == 'Zelle' and 'ffff00' in t._tbl.xml.lower(), t._tbl.xml[:900]
    assert any(r.target_ref == 'https://example.org/a?b=1' for r in d.part.rels.values() if r.is_external) and 'star5' in body and any(n.startswith('word/media/') for n in x.namelist()) and any('PAGE' in x.read(n).decode() for n in x.namelist() if re.match('word/(header|footer)', n)), x.namelist()
    from PIL import Image; assert max(Image.open(io.BytesIO(x.read(next(n for n in x.namelist() if n.startswith('word/media/'))))).size) == 1800
    a.back(); a.page.evaluate("()=>{openOfficeEditor(state.files[0])}"); a.ready(); a.page.wait_for_timeout(1200); expect(a.find('Edit')).to_be_visible(); a.soon("return api.WordControl.m_oLogicDocument.GetAllTables().length", lambda n: n == 1); a.shot('reopened'); a.done()
KEYBOARD = """(()=>{if(window!==top)return;const v=new EventTarget();let h=0;Object.defineProperties(v,{height:{get:()=>innerHeight-h},offsetTop:{get:()=>0},offsetLeft:{get:()=>0},width:{get:()=>innerWidth},scale:{get:()=>1},pageTop:{get:()=>0},pageLeft:{get:()=>0}});
Object.defineProperty(window,'visualViewport',{value:v,configurable:true});window.keyboard=on=>{h=on?320:0;v.dispatchEvent(new Event('resize'))}})()"""
def focus(pw):
    """On an iPhone a focused text field alone brings a bar with arrows and a tick that covers Folio's buttons. No focus while nothing can be typed."""
    iphone = "Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1'})"
    held = lambda a: a.ask("return w.document.activeElement?.id==='area_id'")
    a = Phone(pw, 'a.docx', sample('docx'), (393, 760), iphone); assert not held(a); a.touch(180, 300); assert not held(a); a.touch(120, 200); assert not held(a); a.tap('View', 'Paper'); a.touch(180, 300); assert not held(a)
    a.tap('Edit'); a.touch(180, 200); assert held(a); a.press('Control+End'); a.type(' NEU'); assert 'NEU' in text(a.result(), 'word/document.xml'); a.done()
    a = Phone(pw, 'a.xlsx', sample('xlsx'), (393, 760), iphone); assert not held(a); a.touch(120, 160, then=900); assert not held(a); a.tap('Edit cell'); a.page.wait_for_timeout(500); assert held(a); a.type('77'); a.tap('Done'); a.page.wait_for_timeout(600); assert not held(a); assert '<v>77</v>' in zipfile.ZipFile(io.BytesIO(a.result())).read('xl/worksheets/sheet1.xml').decode(); a.done()
    a = Phone(pw, 'a.pptx', sample('pptx'), (393, 760), iphone); a.page.wait_for_timeout(500); assert not held(a); b = a.page.locator('.office-editor iframe').bounding_box(); a.page.mouse.dblclick(b['width'] * .5, b['y'] + b['height'] * .4); a.page.wait_for_timeout(700); assert held(a), 'text on a slide can be written'; a.type('NEU'); assert 'NEU' in text(a.result(), 'ppt/slides/slide1.xml'); a.done()
def keyboard(pw):
    """An iPhone's keyboard lies over the page instead of making it smaller. Nothing of the page behind may show, and the menus of a computer never appear."""
    for ext in ('docx', 'xlsx', 'pptx'):
        a = Phone(pw, 'a.' + ext, sample(ext), (393, 760), KEYBOARD); d = a.page.locator('.office-editor'); keys = lambda on: (a.page.evaluate('on=>keyboard(on)', on), a.page.wait_for_timeout(500)); ribbon = a.inner().locator('#toolbar'); bar = a.bar
        end = lambda: (lambda b: b['y'] + b['height'])(bar.bounding_box()); full = lambda: (lambda b: (b['y'], b['height']))(d.bounding_box())
        if ext == 'docx': a.tap('Edit')
        if ext == 'xlsx': assert a.ask("return w.document.getElementById('area_id').inputMode") == 'none'; a.tap('Edit cell'); a.soon("return w.document.getElementById('area_id').inputMode", lambda m: m == 'text'); a.fits()
        elif ext == 'docx': a.touch(190, 330); a.press('Control+End')
        keys(True); assert full() == (0, 760) and abs(end() - 440) < 2, (full(), end()); expect(ribbon).to_be_hidden()
        if ext == 'docx': a.type('Zeile\n' * 30); a.page.wait_for_timeout(600); keys(False); keys(True); c = a.inner().locator('#id_target_cursor').bounding_box(); assert 60 < c['y'] < bar.bounding_box()['y'], c
        a.shot('keyboard-' + ext)
        if ext == 'xlsx': a.tap('Leave the cell as it was')
        keys(False); assert abs(end() - 760) < 2; a.page.wait_for_timeout(400)
        a.click(.5, .7) if ext == 'pptx' else a.click(.55, .3); keys(True); expect(ribbon).to_be_hidden(); expect(a.find('More')).to_be_visible(); keys(False); expect(ribbon).to_be_hidden(); expect(a.find('More')).to_be_visible(); a.done()
def turn(pw):
    """Upright, sideways and back, light and dark: the page stays large, everything stays inside the screen, a computer keeps its own colours."""
    for ext in ('docx', 'xlsx', 'pptx'):
        a = Phone(pw, 'a.' + ext, sample(ext)); kept = a.page.evaluate("JSON.stringify(localStorage)"); part = lambda: (lambda b: b['height'] / a.page.viewport_size['height'])(a.page.locator('.office-editor iframe').bounding_box())
        assert part() > .66, part(); a.page.set_viewport_size({'width': 740, 'height': 360}); a.page.wait_for_timeout(900); a.fits(); assert part() > .5, part(); a.shot('wide-' + ext)
        if ext == 'docx': a.tap('Edit'); a.fits(); a.tap('Insert'); a.fits(); a.tap('Close')
        a.page.evaluate("document.documentElement.classList.add('dark')"); a.soon("return w.Common.UI.Themes.isDarkTheme()", bool); a.page.wait_for_timeout(800); a.page.set_viewport_size({'width': 360, 'height': 700}); a.page.wait_for_timeout(900); a.fits(); a.shot('dark-' + ext)
        if ext == 'docx': b = a.page.locator('.office-editor iframe').bounding_box(); from PIL import Image; assert max(Image.open(io.BytesIO(a.page.screenshot())).convert('RGB').getpixel((int(b['width'] / 2), int(b['y'] + b['height'] * .8)))) < 110, 'the page stays dark while editing'
        assert a.page.evaluate("['ui-theme-id','ui-theme','content-theme'].map(k=>localStorage.getItem(k)).join()") == a.page.evaluate("s=>{s=JSON.parse(s);return ['ui-theme-id','ui-theme','content-theme'].map(k=>s[k]??null).join()}", kept); a.done()
def review(pw):
    """Word on a phone: comments with answers, tracked changes one by one, all of it in the file and with the typed name."""
    a = Phone(pw, 'a.docx', sample('docx')); a.tap('Edit'); a.press('Control+End'); send = lambda: (a.bar.locator('form button[type=submit]').tap(), a.page.wait_for_timeout(600)); file = lambda: (lambda z: {n: z.read(n).decode() for n in z.namelist() if n.startswith('word/') and n.endswith('.xml')})(zipfile.ZipFile(io.BytesIO(a.result())))
    a.tap('Insert', 'Comment'); a.fits(); a.field('Comment', 'Stimmt das?'); a.field('Your name, saved in the file', 'Mia'); a.shot('comment'); send(); a.tap('More', 'Comments'); a.fits(); expect(a.bar.get_by_text('Stimmt das?')).to_be_visible(); expect(a.bar.get_by_text('Mia')).to_be_visible()
    assert not a.inner().locator('.comments-popover').is_visible(), 'only one window for a comment'
    a.tap('Answer'); a.field('Answer', 'Ja, geprüft.'); expect(a.bar.get_by_label('Your name, saved in the file')).to_have_count(0); send(); expect(a.bar.get_by_text('Ja, geprüft.')).to_be_visible(); a.shot('comments'); a.fits(); a.tap('Done'); expect(a.find('Open again')).to_be_visible(); a.tap('Close')
    x = file(); assert 'Stimmt das?' in x['word/comments.xml'] and 'Ja, geprüft.' in x['word/comments.xml'] and 'w:author="Mia"' in x['word/comments.xml'] and 'commentRangeStart' in x['word/document.xml'], list(x); assert any('w15:done="1"' in t for t in x.values())
    a.tap('More', 'Changes'); a.fits(); expect(a.bar.get_by_text('No changes are waiting.')).to_be_visible(); a.tap('Track changes from now on', 'Close'); a.press('Control+End'); a.type(' Eins'); a.press('Control+Home'); a.type('Zwei '); x = file(); d = x['word/document.xml']; assert d.count('<w:ins ') >= 2 and 'w:author="Mia"' in d, d[-1500:]
    a.tap('More', 'Changes (on)'); a.fits(); a.shot('changes'); expect(a.bar.get_by_text('Added')).to_be_visible(); first = a.bar.locator('.office-said').inner_text(); assert first in ('Zwei', 'Eins'), first; a.tap('Reject'); a.page.wait_for_timeout(400); expect(a.bar.locator('.office-said')).to_have_text('Zwei' if first == 'Eins' else 'Eins'); a.tap('Accept'); a.page.wait_for_timeout(400); expect(a.bar.get_by_text('No changes are waiting.')).to_be_visible(); a.tap('Stop tracking changes', 'Close')
    d = file()['word/document.xml']; assert '<w:ins ' not in d and first not in d and ('Zwei' if first == 'Eins' else 'Eins') in d
    a.tap('More', 'Comments', 'Delete'); expect(a.bar.get_by_text('There are no comments.')).to_be_visible(); a.tap('Close'); assert 'commentRangeStart' not in file()['word/document.xml']; a.done()
    import docx; d = docx.Document(); d.add_heading('Bericht', 1); p = d.add_paragraph('Vorher. '); d.add_comment(p.add_run('Diese Stelle ist wichtig.'), text='Bitte belegen.', author='Dr. Weber', initials='W'); out = io.BytesIO(); d.save(out)
    a = Phone(pw, 'b.docx', out.getvalue()); a.fits(); a.tap('Comments'); expect(a.bar.get_by_text('Bitte belegen.')).to_be_visible(); expect(a.find('Delete')).to_have_count(0); a.tap('Close', 'Edit'); a.touch(150, 168); a.tap('Show comment'); expect(a.bar.get_by_text('Dr. Weber')).to_be_visible(); assert not a.inner().locator('.comments-popover').is_visible(); a.done()
def paper(pw):
    """Word on a phone: paper, direction, margins, columns, top and bottom of the page, footnote, list of contents, space between paragraphs."""
    import docx; a = Phone(pw, 'a.docx', sample('docx')); a.tap('Edit'); a.press('Control+End'); a.tap('Page'); a.fits(); a.shot('page'); a.tap('A5'); a.page.wait_for_timeout(300); a.on('A5'); a.tap('Sideways'); a.page.wait_for_timeout(300); a.on('Sideways'); a.tap('Narrow'); a.page.wait_for_timeout(300); a.on('Narrow'); a.tap('2'); a.page.wait_for_timeout(300)
    a.tap('Own …'); a.fits(); a.field('Top (cm)', 'x'); a.bar.locator('form button[type=submit]').tap(); a.field('Top (cm)', '2,5'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500)
    a.press('Control+End'); a.tap('Paragraph'); a.fits(); expect(a.bar.get_by_label('Space below', exact=True)).to_have_value('10'); expect(a.bar.get_by_label('Line spacing', exact=True)).to_have_value('1.15'); a.pick('Space below', '18'); a.tap('Paragraph'); a.tap('Insert'); a.fits(); a.tap('Top of page'); a.page.wait_for_timeout(700); expect(a.find('Back to the text')).to_be_visible(); a.type('Oben'); a.shot('header'); a.tap('Back to the text'); a.page.wait_for_timeout(500); expect(a.find('Back to the text')).to_have_count(0)
    a.tap('Insert', 'Bottom of page'); a.page.wait_for_timeout(700); a.type('Unten'); a.tap('Back to the text'); a.page.wait_for_timeout(500); a.press('Control+End'); a.type(' Schluss'); a.tap('Insert', 'Footnote'); a.page.wait_for_timeout(500); a.type('Quelle'); a.shot('footnote'); a.page.wait_for_timeout(300)
    data = a.result(); d = docx.Document(io.BytesIO(data)); s = d.sections[0]; mm = lambda v: round(v.mm); assert (mm(s.page_width), mm(s.page_height), mm(s.left_margin), mm(s.top_margin), len(d.sections)) == (210, 148, 13, 25, 1), (mm(s.page_width), mm(s.page_height), mm(s.left_margin), mm(s.top_margin)); z = zipfile.ZipFile(io.BytesIO(data)); body = z.read('word/document.xml').decode()
    assert s.header.paragraphs[0].text == 'Oben' and s.footer.paragraphs[0].text == 'Unten' and 'w:num="2"' in body and 'Quelle' in z.read('word/footnotes.xml').decode() and 'footnoteReference' in body and d.paragraphs[-1].text.endswith('Schluss') and d.paragraphs[-1].paragraph_format.space_after.pt == 18, [p.text for p in d.paragraphs]
    a = Phone(pw, 'b.docx', sample('docx')); a.tap('Edit'); a.press('Control+Home', 'Enter', 'ArrowUp'); a.tap('Insert', 'List of contents'); a.page.wait_for_timeout(900); body = zipfile.ZipFile(io.BytesIO(a.result())).read('word/document.xml').decode(); assert 'TOC ' in body and body.count('Seminararbeit') == 2, body[:3000]; a.done()
def sheetmore(pw):
    """Excel on a phone: chart, comment, size of cells, lines, the page for printing."""
    import openpyxl; a = Phone(pw, 'a.xlsx', sample('xlsx')); a.five('Edit', 'Functions', 'Format', 'Rows', 'More'); a.tool('Insert'); a.tap('Chart'); a.fits(); a.tap('Columns'); expect(a.page.get_by_text('First select the cells')).to_be_visible()
    a.ask("api.asc_findCell('A1:A3');return 1"); a.page.wait_for_timeout(400); a.five('Edit', 'Sum', 'Format', 'Sort', 'More'); a.tap('Format', 'Cell'); a.fits(); a.tap('In the middle'); a.on('In the middle'); a.tap('Line around the outside', 'Format'); a.tool('Rows'); a.tap('Set size'); a.fits(); a.field('Column width', '20'); a.field('Row height', '30,0'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(400)
    a.tool('Insert'); a.tap('Chart', 'Columns'); a.page.wait_for_timeout(900); a.shot('chart'); a.press('Escape', 'Escape'); a.ask("api.asc_findCell('A2');return 1"); a.page.wait_for_timeout(300)
    a.tool('Insert'); a.tap('Comment'); a.field('Comment', 'Bitte prüfen'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500); a.tool('Insert'); a.tap('Comment'); expect(a.bar.get_by_text('Bitte prüfen')).to_be_visible(); expect(a.bar.get_by_text('Guest')).to_be_visible(); a.fits(); a.tap('Close')
    a.tap('More'); a.fits(); a.tap('Page'); a.fits(); a.shot('sheetpage'); a.tap('Sideways'); a.page.wait_for_timeout(250); a.on('Sideways'); a.tap('A5', 'Narrow', 'One page wide'); a.page.wait_for_timeout(250); a.on('One page wide'); a.on('A5'); a.tap('Only these cells', 'Close'); a.tap('More', 'Hide grid')
    s = openpyxl.load_workbook(io.BytesIO(a.result())).active; p = s.page_setup; assert p.orientation == 'landscape' and str(p.paperSize) == '11' and s.sheet_properties.pageSetUpPr.fitToPage and p.fitToWidth in (1, None) and p.fitToHeight == 0 and s.page_margins.left < .3, (p.orientation, p.paperSize, p.fitToWidth, p.fitToHeight, s.page_margins.left)
    assert len(s._charts) == 1 and 'Bitte prüfen' in s['A2'].comment.text and 'A$2' in str(s.print_area) and not s.sheet_view.showGridLines and s['A1'].alignment.vertical == 'center' and s['A1'].border.top.style == 'thin' and not s['A2'].border.top.style and s.row_dimensions[1].height == 30 and 19 < s.column_dimensions['A'].width < 22, (s.print_area, s.row_dimensions[1].height, s.column_dimensions['A'].width); a.done()
def talk(pw):
    """PowerPoint on a phone: notes for the speaker, background, transition, slide numbers, shape of the slides, comments."""
    import pptx; a = Phone(pw, 'a.pptx', sample('pptx'))
    a.tap('More', 'Notes'); a.fits(); a.field('Only you see these while you speak', 'Erst grüßen.\nDann <b>anfangen</b>.'); a.shot('notes'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500); a.tap('More', 'Notes'); expect(a.bar.get_by_label('Only you see these while you speak')).to_have_value('Erst grüßen.\nDann <b>anfangen</b>.'); a.field('Only you see these while you speak', 'Kurz grüßen.\nDann anfangen.'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500)
    a.tap('More', 'This slide'); a.fits(); a.tap('Background'); a.fits(); a.tap('Dark blue'); a.page.wait_for_timeout(500); a.shot('background'); a.tap('Close', 'More', 'This slide', 'Transition'); a.fits(); a.tap('Fade'); a.on('Fade'); a.tap('Close', 'Insert', 'Comment'); a.field('Comment', 'Größer?'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500); a.tap('More', 'Comments'); expect(a.bar.get_by_text('Größer?')).to_be_visible(); a.tap('Close')
    a.tap('More'); a.fits(); a.tap('All slides'); a.fits(); a.on('Older, 4:3'); a.tap('Wide, 16:9'); a.page.wait_for_timeout(700); a.on('Wide, 16:9'); a.tap('Show', 'Close'); a.page.wait_for_timeout(500); a.shot('talk')
    data = a.result(); p = pptx.Presentation(io.BytesIO(data)); s = p.slides[0]; z = zipfile.ZipFile(io.BytesIO(data)); x = z.read('ppt/slides/slide1.xml').decode(); assert s.notes_slide.notes_text_frame.text.replace('\v', '\n') == 'Kurz grüßen.\nDann anfangen.', s.notes_slide.notes_text_frame.text
    assert '<p:bg>' in x and '1f3864' in x.lower() and '<p:fade' in x and 'type="sldNum"' in x and round(p.slide_width / p.slide_height, 2) == 1.78 and any('Größer?' in z.read(n).decode() for n in z.namelist() if 'comments/' in n), x[:3000]; a.done()
def find(pw):
    """The search under More finds every tool by its name or by another word, and what was used last stands first."""
    for ext, word, name, field in (('docx', 'header', 'Top of page', None), ('xlsx', 'diagram', 'Chart', None), ('pptx', 'image', 'Picture', None)):
        a = Phone(pw, 'a.' + ext, sample(ext)); a.tap('Edit') if ext == 'docx' else None; row = a.page.locator('.office-bar-row > button'); assert row.count() == 5; ends = lambda: (row.first.bounding_box(), row.last.bounding_box()); before = ends()
        a.tap('More'); a.fits(); a.shot('more-' + ext); a.field('Find a tool', word); expect(a.bar.locator('.office-found .office-tiles button')).to_have_text([name]); a.fits(); a.field('Find a tool', 'zzz'); expect(a.bar.get_by_text('Nothing found')).to_be_visible(); a.field('Find a tool', 'comm'); a.tap('Comments'); expect(a.bar.get_by_text('There are no comments.')).to_be_visible(); a.tap('Close')
        a.tap('More'); expect(a.bar.get_by_text('Used last')).to_be_visible(); expect(a.bar.locator('.office-found .office-tiles').first.get_by_role('button')).to_have_text(['Comments']); a.shot('used-' + ext)
        for tool in a.bar.locator('.office-tiles').last.get_by_role('button').all_inner_texts(): a.field('Find a tool', tool); expect(a.bar.locator('.office-found .office-tiles').get_by_role('button', name=tool, exact=True)).to_have_count(1)
        a.tap('Close'); assert ends() == before, (ends(), before); a.done()
def sheetbar(pw):
    a = Phone(pw, 'a.xlsx', sample('xlsx')); a.fits()
    a.tap('Format', 'Bold'); a.on('Bold'); a.fits(); a.pick('Font', 'Courier New'); a.pick('Size', '20'); a.tap('Red'); a.tap('Cell'); a.fits(); a.tap('Centre'); a.on('Centre'); a.tap('Wrap text'); a.on('Wrap text'); a.tap('Yellow', 'Lines around cells'); a.shot('sheetbar'); a.tap('Number'); a.fits(); a.tap('12.50 %')
    a.tap('Text', 'Strikethrough'); a.on('Strikethrough'); a.tap('Undo'); a.on('Strikethrough', False)
    a.press('ArrowRight'); a.on('Bold', False); a.tap('Format'); a.type('7'); a.press('Enter'); a.type('8'); a.press('Enter'); a.tap('Functions'); a.fits(); a.tap('Sum'); a.press('Enter'); a.page.wait_for_timeout(500)
    import openpyxl; data = a.result(); s = openpyxl.load_workbook(io.BytesIO(data)).active; c = s['A1']; assert c.font.b and not c.font.strike and c.font.name == 'Courier New' and c.font.sz == 20 and c.font.color.rgb == 'FFC00000' and c.alignment.horizontal == 'center' and c.alignment.wrap_text and (c.fill.fgColor.rgb == 'FFFFFF00' or c.fill.fgColor.indexed in (5, 13)) and c.border.left.style == 'thin' and c.number_format == '0.00%', (c.number_format, c.fill, c.border.left.style, s['B1'].value, c.alignment.horizontal, c.alignment.wrap_text, c.font); assert s['B3'].value == '=SUM(B1:B2)' and s['A3'].value == '=A1+A2', s['B3'].value
    assert openpyxl.load_workbook(io.BytesIO(data), data_only=True).active['B3'].value == 15; a.done()
def sheets(pw):
    """Excel on a phone, by touch: choosing and editing cells, formulas from taps, rows, sorting, sheets."""
    import openpyxl; w = openpyxl.Workbook(); s = w.active; s.title = 'Kosten'; s.append(['Posten', 'Preis', 'Doppelt'])
    for n, v in (('Miete', 700), ('Essen', 250), ('Bahn', 90)): s.append([n, v])
    s['C3'], s['C4'] = '=B3*2', '=B4*2'; w.create_sheet('Notizen')['A1'] = 'hallo'; out = io.BytesIO(); w.save(out); a = Phone(pw, 'a.xlsx', out.getvalue()); text = lambda: a.ask('return api.asc_getCellInfo().asc_getText()'); shown = lambda: a.ask('const s=api.wbModel.getActiveWs(),c=s.selectionRange.activeCell;return s.getCell3(c.row,c.col).getValue()'); at = lambda c, r: a.touch(26 + 64 * c + 30, 60 + 44 + 19 + 19 * r + 10)
    at(1, 1); assert text() == '700', text(); at(2, 1); a.tap('Edit cell', 'Equals'); at(1, 1); a.tap('Times'); a.type('2'); a.shot('formula'); a.tap('Done'); assert (text(), shown()) == ('=B2*2', '1400'), (text(), shown())
    at(4, 5); a.tap('Functions'); a.field('Search all functions', 'wenn'); a.fits(); a.tap('WENN'); a.type('B3>100;"viel";"wenig"'); a.tap('Done'); assert shown() == 'viel', (text(), shown()); at(2, 5); a.tap('Edit cell'); a.type('weg'); a.tap('Leave the cell as it was'); assert text() == ''
    a.ask("api.asc_findCell('A1');return 1"); a.page.wait_for_timeout(400)  # The sheet had moved a row to keep the cell above the keyboard's place in sight.
    at(1, 2); a.tool('Sort'); a.fits(); a.tap('Sort A to Z'); at(3, 6); at(0, 1); assert text() == 'Bahn', text(); a.tap('Rows'); a.fits(); a.tap('Insert row'); assert text() == ''; a.tap('Undo'); a.page.wait_for_timeout(400)
    at(0, 1); a.touch(26 + 40, 60 + 44 + 19 + 19 + 10, 900); a.tap('Copy'); at(0, 6); a.touch(26 + 40, 60 + 44 + 19 + 19 * 6 + 10, 900); a.shot('hold'); a.tap('Paste'); a.page.wait_for_timeout(500); assert text() == 'Bahn', text()
    tab = lambda n: (a.bar.get_by_role('tab', name=n, exact=True).tap(), a.page.wait_for_timeout(500)); tab('Notizen'); at(0, 0); assert text() == 'hallo'; tab('Notizen'); a.fits(); a.tap('Rename'); a.field('Name', 'Kosten'); a.bar.locator('form button[type=submit]').tap(); a.field('Name', 'Ideen'); a.bar.locator('form button[type=submit]').tap(); a.page.wait_for_timeout(500); tab('Ideen'); a.tap('Duplicate'); a.page.wait_for_timeout(400); tab('Ideen (2)') if a.bar.get_by_role('tab', name='Ideen (2)').get_attribute('aria-selected') != 'true' else None; tab('Ideen (2)'); a.tap('Move left'); a.tap('Add sheet'); a.page.wait_for_timeout(400)
    data = a.result(); w = openpyxl.load_workbook(io.BytesIO(data)); names = w.sheetnames; assert len(names) == 4 and [n for n in names if not n.startswith('Blatt')] == ['Kosten', 'Ideen (2)', 'Ideen'], names; s = w['Kosten']; rows = [[c.value for c in r[:3]] for r in s['A1:C4']]; assert [r[0] for r in rows] == ['Posten', 'Bahn', 'Essen', 'Miete'] and s['A7'].value == 'Bahn' and w['Ideen (2)']['A1'].value == 'hallo', rows
    assert [r[2] for r in rows[1:]] == ['=B2*2', '=B3*2', '=B4*2'] and str(s['E6'].value).startswith('=IF('), rows; a.done()
def slidebar(pw):
    a = Phone(pw, 'new.pptx'); a.fits(); a.five('Insert', 'New slide', 'Layout', 'Notes', 'More'); b = a.page.locator('.office-editor iframe').bounding_box(); a.page.mouse.dblclick(b['width'] * .5, b['y'] + b['height'] * .46); a.page.wait_for_timeout(400); a.type('Titel'); a.press('Control+a')
    a.five('Insert', 'Bold', 'Text', 'Align', 'More'); a.tap('Text', 'Italic'); a.on('Italic'); a.fits(); a.pick('Font', 'Arial'); a.pick('Size', '48'); a.tap('Blue'); a.tap('Align'); a.fits(); a.tap('Align right'); a.on('Align right'); a.tap('Bullet list'); a.on('Bullet list'); a.tap('Numbered list'); a.on('Numbered list'); a.shot('slidebar'); a.tap('Align')
    a.tap('Add slide'); a.page.wait_for_timeout(500); data = a.result(); import pptx
    p = pptx.Presentation(io.BytesIO(data)); assert len(p.slides) == 2; t = p.slides[0].shapes[0].text_frame.paragraphs[0]; r = t.runs[0]; assert r.text == 'Titel' and r.font.italic and r.font.name == 'Arial' and r.font.size.pt == 48 and str(r.font.color.rgb) == '1F4E9B' and 'buAutoNum' in t._p.xml and 'algn="r"' in t._p.xml, t._p.xml; a.done()
def deck(pw):
    """PowerPoint on a phone, by touch: slides, shapes, pictures, tables."""
    import pptx; from pptx.util import Inches; p = pptx.Presentation()
    for n in 'ABC': p.slides.add_slide(p.slide_layouts[5]).shapes.title.text = n
    p.slides[1].shapes.add_shape(1, Inches(3), Inches(3), Inches(3), Inches(2)); out = io.BytesIO(); p.save(out); a = Phone(pw, 'a.pptx', out.getvalue()); slide = lambda n: (a.bar.get_by_role('option', name='Slide %d' % n, exact=True).tap(), a.page.wait_for_timeout(600))
    expect(a.bar.locator('.office-slides img[src^=data]')).to_have_count(3); slide(3); slide(3); a.fits(); a.tap('Move earlier'); a.page.wait_for_timeout(500); slide(1); slide(1); a.tap('Duplicate'); a.page.wait_for_timeout(600); expect(a.bar.get_by_role('option')).to_have_count(4); slide(4); b = a.page.locator('.office-editor iframe').bounding_box(); high = 360 * .75; a.touch(162, b['y'] + b['height'] / 2 + high * (4 / 7.5 - .5)); expect(a.find('Picture or shape')).to_be_visible()
    a.tap('Picture or shape'); a.fits(); a.tap('Purple', 'Bigger', 'Turn'); a.shot('deck'); a.tap('Duplicate'); a.page.wait_for_timeout(900); slide(1); a.tap('Insert'); a.fits(); a.picture(); slide(2); a.tap('Insert', 'Table', 'Insert table'); a.page.wait_for_timeout(500); expect(a.find('Table')).to_be_visible(); slide(3); a.tap('Insert', 'Text box'); a.page.wait_for_timeout(400); a.type('Notiz'); slide(3); a.tap('Skip in talk'); a.page.wait_for_timeout(300)
    slide(1); a.tap('Insert', 'Slide'); a.bar.locator('.office-list button').nth(1).tap(); a.page.wait_for_timeout(800); middle = b['y'] + b['height'] / 2 + high * (2.92 / 7.5 - .5 + .08); a.shot('empty'); a.touch(135, middle); a.fits(); a.tap('Insert table'); a.page.wait_for_timeout(500); expect(a.find('Table')).to_be_visible(); a.shot('spot'); a.tap('Undo'); a.tap('Undo')
    out = pptx.Presentation(io.BytesIO(a.result())); s = out.slides; assert [x.shapes.title.text for x in s] == ['A', 'A', 'C', 'B'], [x.shapes.title.text for x in s]; assert any(x.shape_type == 13 for x in s[0].shapes) and any(x.has_table for x in s[1].shapes) and any(x.has_text_frame and x.text_frame.text == 'Notiz' for x in s[2].shapes) and s[2]._element.get('show') == '0', [[x.name for x in y.shapes] for y in s]
    boxes = [x for x in s[3].shapes if not x.is_placeholder]; assert len(boxes) == 2 and all('7030a0' in x._element.xml.lower() and x.width > Inches(3.2) and x.rotation == 90 for x in boxes), [(x.width, x.rotation) for x in boxes]; a.done()
def export(pw):
    """What was edited on a phone becomes a PDF in Folio."""
    from pypdf import PdfReader
    a = Phone(pw, 'a.docx', sample('docx')); a.page.evaluate("async()=>{await installBrowserPack('office');await installBrowserPack('core')}")
    for ext in ('docx', 'xlsx', 'pptx'):
        name = 'a.' + ext
        if ext != 'docx': a.kind = ext; a.put(name, sample(ext)); a.open(name); a.page.wait_for_timeout(1200)
        if ext == 'docx': a.tap('Edit'); a.press('Control+End'); a.type(' NEU')
        elif ext == 'xlsx': a.press('ArrowRight'); a.type('NEU'); a.press('Enter')
        else: a.tap('Insert', 'Text box'); a.page.wait_for_timeout(400); a.type('NEU')
        a.save(); a.back(); pdf = a.page.evaluate("""async n=>{const f=await localFile(n),b=new Uint8Array(await (await officeBytes(new File([f.blob],n),()=>{})).arrayBuffer());let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)}""", 'a.' + ext)
        t = ' '.join(p.extract_text() for p in PdfReader(io.BytesIO(base64.b64decode(pdf))).pages); assert 'NEU' in t, (ext, t)
    a.browser.close()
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
    old, out = zipfile.ZipFile(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/blank/en.pptx')), io.BytesIO()  # As Folio made them up to 1.12, with the editor's own names inside.
    with zipfile.ZipFile(out, 'w') as z:
        for n in old.namelist(): z.writestr(n, old.read(n).replace(b'cSld name="Title Slide"', 'cSld name="标题幻灯片"'.encode()).replace(b'cSld name="Two Content"', 'cSld name="两栏内容"'.encode()))
    a = Phone(pw, 'a.pptx', out.getvalue()); a.tap('Insert', 'Slide'); seen = a.page.locator('.office-editor').inner_text(); assert 'Title Slide' in seen and 'Two Content' in seen and not re.search('[\u3000-\u9fff]', seen), seen; a.done()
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
    a.open('a.docx'); a.click(.45, .43); a.page.keyboard.type('OFFLINE'); a.save(); assert 'OFFLINE' in text(a.get('a.docx'), 'word/document.xml'); a.back()
    a.page.evaluate("()=>{newOfficeDocument('docx')}"); a.ready(); a.save(); a.browser.close()
def broken(pw):
    """The editor may hand back something that is no presentation (a phone short of memory). A good file is never replaced by it."""
    a = App(pw, phone=True); a.put('a.pptx', sample('pptx')); a.page.evaluate("""()=>{window.spoil=0;window.asked=0;window.addEventListener('message',e=>{
      if(e.data?.type!=='document:saved'||e.data.spoilt!==undefined)return;asked++;if(!spoil)return;spoil--;e.stopImmediatePropagation();
      window.dispatchEvent(new MessageEvent('message',{source:e.source,origin:e.origin,data:{...e.data,spoilt:true,payload:{...e.data.payload,file:new File(['x'],'a.pptx')}}}))})}""")
    a.open('a.pptx'); a.save(); good = a.get('a.pptx'); a.page.evaluate('()=>{spoil=2;asked=0}'); a.page.evaluate("()=>{document.querySelector('.office-editor')._save().catch(()=>{})}"); expect(a.page.locator('.office-title span')).to_have_text('Not saved', timeout=40000)
    assert a.get('a.pptx') == good and a.page.evaluate('asked') == 2; a.page.evaluate('()=>{spoil=1;asked=0}'); a.save(); assert a.page.evaluate('asked') == 2 and 'Mein Vortrag' in text(a.get('a.pptx'), 'ppt/slides/slide1.xml'); a.back()
    for name in ('b.pptx', 'b.docx', 'b.xlsx'):  # A damaged file gets a plain answer instead of an editor that could save over it.
        a.put(name, b'x'); a.page.evaluate("n=>{openOfficeEditor(state.files.find(f=>f.path===n))}", name); expect(a.page.locator('.office-wait')).to_contain_text('is damaged'); assert a.button('Save').is_disabled(); a.page.locator('.office-wait').get_by_role('button', name='Close').click()
    whole = a.page.evaluate("async()=>{const b=await (await localFile('a.pptx')).blob.arrayBuffer();return [officeFileWhole(b,'pptx'),officeFileWhole(b,'docx'),officeFileWhole(b.slice(0,b.byteLength-9),'pptx'),officeFileWhole(new ArrayBuffer(0),'xlsx')]}"); assert whole == [True, False, False, False], whole
    a.done()
def overlap(pw):
    """Letters typed while an automatic save is still running are not lost, by Back or by Save."""
    a = App(pw); a.put('a.docx', sample('docx')); a.page.evaluate("""()=>{window.held=null;window.hold=false;window.addEventListener('message',e=>{
      if(e.data?.type!=='document:saved'||e.data.again||!hold)return;hold=false;e.stopImmediatePropagation();held=()=>{held=null;window.dispatchEvent(new MessageEvent('message',{source:e.source,origin:e.origin,data:{...e.data,again:true}}))}})}""")
    for word, leave in (('DANACH', lambda: a.button('Back').click()), ('ZULETZT', lambda: a.button('Save').click())):
        a.open('a.docx'); a.click(.45, .43); a.page.keyboard.press('Control+End'); a.page.keyboard.type('VORHER '); a.page.wait_for_timeout(600); a.page.evaluate("()=>{hold=true;document.querySelector('.office-editor')._save().catch(()=>{})}"); a.page.wait_for_function('!!held')
        a.page.keyboard.type(word); a.page.wait_for_timeout(700); leave(); a.page.wait_for_timeout(300); a.page.evaluate('held()')
        if word == 'ZULETZT': expect(a.page.locator('.office-title span')).to_have_text('Saved', timeout=40000)
        else: expect(a.page.locator('.office-editor')).to_have_count(0, timeout=40000)
        assert word in text(a.get('a.docx'), 'word/document.xml')
    a.back(); a.done()
def onefile(pw):
    """A file stays one file, with a way back. A new document exists only after a change, and leaving never asks."""
    a = App(pw, phone=True); names = lambda: a.page.evaluate("async()=>{await refresh();return state.files.map(f=>f.path).sort()}"); part = lambda n='a.docx': text(a.get(n), 'word/document.xml'); toast = a.page.locator('#toast'); undo = lambda label: (toast.get_by_role('button', name=label).click(), a.page.wait_for_timeout(700))
    write = lambda t: (a.page.locator('.office-bar').get_by_role('button', name='Edit', exact=True).tap() if a.page.locator('.office-bar').get_by_role('button', name='Edit', exact=True).count() else None, a.page.wait_for_timeout(400), a.page.keyboard.press('Control+End'), a.page.keyboard.type(t), a.page.wait_for_timeout(400))
    a.page.evaluate("()=>{newOfficeDocument('docx')}"); a.ready(); assert a.button('Save').is_enabled(); a.back(); assert names() == [] and not toast.is_visible()  # Only looked.
    original = sample('docx'); a.put('a.docx', original); a.open('a.docx'); a.page.locator('.office-bar').wait_for(); a.page.wait_for_timeout(1200); expect(a.page.locator('.office-save')).to_have_text('Saved'); expect(a.page.locator('.office-title span')).to_have_text('Autosave is on'); a.back(); assert a.get('a.docx') == original and not toast.is_visible()
    a.open('a.docx'); a.page.wait_for_timeout(1500); write(' EINS'); expect(a.button('Save')).to_have_text('Save'); a.save(); expect(a.page.locator('.office-save')).to_be_disabled(); write(' ZWEI'); a.back(); assert names() == ['a.docx'] and 'EINS ZWEI' in part(); expect(toast).to_contain_text('Saved'); a.put('b.txt', b'b')
    a.open('a.docx'); a.page.wait_for_timeout(1500); write(' DREI'); a.back(); assert 'DREI' in part(); undo('Undo changes'); assert 'ZWEI' in part() and 'DREI' not in part() and names() == ['a.docx', 'b.txt']
    a.page.evaluate("async()=>{await refresh();fileSheet(state.files.find(f=>f.path==='a.docx'))}"); a.page.get_by_role('button', name='Earlier versions').click(); a.page.wait_for_timeout(400); a.page.screenshot(path=os.environ.get('FOLIO_SHOTS', '/tmp') + '/versions.png'); a.page.get_by_role('button', name='Original').click(); a.page.wait_for_timeout(700); assert a.get('a.docx') == original and 'ZWEI' in text(a.old('a.docx', 1), 'word/document.xml')
    a.page.evaluate("()=>localManage(new URLSearchParams({action:'move',path:'a.docx',dest:'c.docx'}))"); assert len(a.page.evaluate("fileVersions('c.docx')")) == 2; a.page.evaluate("tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),x=await reqResult(s.get('c.docx'));x.versions[0].kept-=31*86400;await reqResult(s.put(x))})"); a.page.evaluate('dropOldVersions()'); assert len(a.page.evaluate("fileVersions('c.docx')")) == 1
    assert a.page.evaluate("async()=>{const x=(await getStore('files','c.docx'));return await putSynced('c.docx',new Blob(['from another device']),{expect:x.modified})&&(await fileVersions('c.docx')).length}") == 1  # Sync keeps them.
    sheet = a.page.locator('.name-sheet'); title = a.page.locator('.office-title'); new = lambda t: (a.page.evaluate("()=>{newOfficeDocument('docx')}"), a.ready(), a.page.locator('.office-bar').wait_for(), a.page.wait_for_timeout(1200), write(t))
    new('nur Test'); a.button('Back').click(); expect(sheet).to_contain_text('Keep this document?'); a.page.wait_for_timeout(500); a.page.screenshot(path=os.environ.get('FOLIO_SHOTS', '/tmp') + '/name.png'); sheet.get_by_role('button', name='Close').click(); assert a.page.locator('.office-editor').count() == 1  # Closing the question goes on writing.
    a.button('Back').click(); sheet.get_by_role('button', name='Discard').click(); a.page.locator('.office-editor').wait_for(state='detached', timeout=40000); assert names() == ['b.txt', 'c.docx']
    new('Entwurf'); expect(title).to_contain_text('Draft kept', timeout=60000); assert len(names()) == 3; a.button('Back').click(); sheet.get_by_role('button', name='Discard').click(); a.page.locator('.office-editor').wait_for(state='detached', timeout=40000); assert names() == ['b.txt', 'c.docx'] and a.page.evaluate("async()=>(await listStore('trash')).length") == 1
    new('Brief'); a.button('Save').click(); assert sheet.get_by_role('button', name='Discard').count() == 0; sheet.locator('input').fill('An Oma.docx'); sheet.get_by_role('button', name='Save').click(); expect(title).to_contain_text('An Oma.docx'); a.page.wait_for_timeout(500); write(' MEHR'); expect(title).to_contain_text('Saved automatically', timeout=60000); a.page.screenshot(path=os.environ.get('FOLIO_SHOTS', '/tmp') + '/auto.png'); a.back(); assert names() == ['An Oma.docx', 'b.txt', 'c.docx'] and 'Brief MEHR' in part('An Oma.docx')
    undo('Undo changes'); assert 'Brief' in part('An Oma.docx') and 'MEHR' not in part('An Oma.docx')
    new('Zwei'); a.button('Back').click(); sheet.locator('input').fill('An Oma'); sheet.get_by_role('button', name='Save').click(); a.page.locator('.office-editor').wait_for(state='detached', timeout=40000); assert len(names()) == 4 and 'Brief' in part('An Oma.docx'), names()  # The same name never replaces another file.
    a.done()
def early(pw):
    """Saving in the first moment must not store an empty document."""
    a = App(pw); a.put('a.docx', sample('docx')); a.page.evaluate("openOfficeEditor(state.files[0])"); expect(a.page.locator('.office-editor[data-opened]')).to_have_count(1, timeout=40000); a.page.evaluate("()=>{document.querySelector('.office-editor')._save()}")
    expect(a.page.locator('.office-title span')).to_have_text(re.compile('^(Saved.*|Not saved)$'), timeout=40000)
    if a.page.locator('.office-title span').inner_text().startswith('Saved'): assert 'Seminararbeit' in text(a.get('a.docx'), 'word/document.xml')
    a.browser.close()

def phone(pw):
    """What makes an iPhone zoom in and stay there: small text fields and a free page scale. Also saves by itself while typing."""
    a = App(pw, phone=True); a.put('a.docx', sample('docx')); view = "document.querySelector('meta[name=viewport]').content"; before = a.page.evaluate(view); a.open('a.docx'); assert 'maximum-scale=1' in a.page.evaluate(view)
    small = a.inner().locator('body').evaluate("b=>[...b.querySelectorAll('input:not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]')].filter(x=>parseFloat(getComputedStyle(x).fontSize)<16).map(x=>x.outerHTML.slice(0,120))"); assert not small, small[:5]
    if os.environ.get('FOLIO_SHOTS'): a.page.screenshot(path=os.environ['FOLIO_SHOTS'] + '/office-phone.png')
    a.page.wait_for_timeout(1200); a.page.locator('.office-bar').get_by_role('button', name='Edit', exact=True).tap(); a.page.wait_for_timeout(400); a.page.keyboard.press('Control+End'); a.page.keyboard.type('HALLO'); expect(a.page.locator('.office-title span')).to_have_text('Saved automatically', timeout=25000); assert 'HALLO' in text(a.get('a.docx'), 'word/document.xml')
    a.page.keyboard.type(' WELT'); a.back(); assert 'HALLO WELT' in text(a.get('a.docx'), 'word/document.xml'); assert a.page.evaluate(view) == before; a.done()
def blankbar(pw):
    """Keep the phone opening screen up until the real toolbar has replaced the desktop menus."""
    a = App(pw, phone=True)
    a.page.evaluate("""()=>{
      const inside=editorInside;
      editorInside=(...args)=>window.delayBar?null:inside(...args);
    }""")
    for ext in ('docx', 'xlsx', 'pptx'):
        a.page.evaluate('ext=>{window.delayBar=true;newOfficeDocument(ext)}', ext)
        a.ready()
        wait = a.page.locator('.office-wait')
        ribbon = a.inner().locator('#toolbar')
        expect(ribbon).to_be_visible()  # The underlying editor has already drawn the PC menus.
        assert wait.is_visible(), ext
        assert a.page.evaluate("""()=>{
          const frame=document.querySelector('.office-editor iframe').getBoundingClientRect();
          return [frame.top+1,frame.top+48,frame.bottom-2].every(y=>document.elementFromPoint(frame.left+30,y)?.closest('.office-wait'))
        }"""), ext
        a.page.evaluate('window.delayBar=false')
        a.page.locator('.office-editor[data-short] .office-bar').wait_for()
        wait.wait_for(state='detached')
        expect(ribbon).to_be_hidden()
        assert a.inner().locator('html.folio-simple').count() == 1, ext
        a.back()
    a.done()

def slow(pw):
    """A slow phone: the editor takes commands only long after the file has opened. The phone screen still appears."""
    a = App(pw, phone=True); a.put('a.docx', sample('docx')); a.page.evaluate("()=>{const real=editorInside,wait=setTimeout;window.asked=0;editorInside=(...x)=>++asked<=100?null:real(...x);window.setTimeout=(f,ms,...x)=>wait(f,ms===250?20:ms,...x)}")
    a.page.evaluate("()=>{openOfficeEditor(state.files[0])}"); a.page.locator('.office-bar').get_by_role('button', name='Edit', exact=True).wait_for(timeout=60000); assert a.page.evaluate('asked') > 100; a.done()

if __name__ == '__main__':
    with sync_playwright() as pw:
        for name in sys.argv[1:] or ['word', 'excel', 'slides', 'new', 'offline', 'early', 'onefile', 'broken', 'western', 'phone', 'slow', 'blankbar', 'reading', 'toolbar', 'insert', 'find', 'review', 'paper', 'sheetbar', 'sheets', 'sheetmore', 'slidebar', 'deck', 'talk', 'focus', 'keyboard', 'turn', 'export']: globals()[name](pw); print(name, 'passed', flush=True)
