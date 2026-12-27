"""Photo tools: official photos (alignment, checks, sizes, print sheets), editing and background removal.
Needs a build made with --photo-engine. FOLIO_URL points to it. Usage: photo_test.py [official|india|bangladesh|editor|background|offline|undo|kept ...]
The test portrait is NASA's public domain picture of Eileen Collins."""
import base64, io, os, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=40000)
URL = os.environ.get('FOLIO_URL', 'http://127.0.0.1:8788').rstrip('/')
PORTRAIT = Image.open(Path(__file__).parent / 'data/portrait-nasa-public-domain.jpg').convert('RGB')

def jpg(image): out = io.BytesIO(); image.save(out, 'JPEG', quality=94); return out.getvalue()
def tilted(): # An ordinary snapshot: larger picture, head off centre and leaning by nine degrees.
    image = Image.new('RGB', (1500, 1300), (120, 130, 120)); image.paste(PORTRAIT.resize((1000, 1000)), (300, 300)); return image.rotate(9, resample=Image.BICUBIC, fillcolor=(120, 130, 120))

class App:
    def __init__(self, pw, phone=False):
        path = os.environ.get('CHROMIUM_PATH'); self.browser = pw.chromium.launch(**({'executable_path': path} if path else {}), args=['--no-sandbox'])
        size = {'viewport': {'width': 393, 'height': 760}, 'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2} if phone else {'viewport': {'width': 1280, 'height': 860}}
        self.context = self.browser.new_context(**size); self.page = p = self.context.new_page(); p.set_default_timeout(45000); self.errors, self.outside = [], []
        p.on('pageerror', lambda e: self.errors.append(str(e))); p.on('request', lambda r: None if r.url.startswith((URL, 'blob:', 'data:')) or 'supabase' in r.url else self.outside.append(r.url))
        p.goto(URL + '/workspace/'); p.wait_for_function('navigator.serviceWorker.controller!==null')
    def put(self, name, data): self.page.evaluate("async([n,d])=>{await storeFile(n,new Blob([Uint8Array.from(atob(d),x=>x.charCodeAt(0))],{type:'image/jpeg'}),true);await refresh()}", [name, base64.b64encode(data).decode()])
    def official(self, name, kind):
        self.page.evaluate("async([n,k])=>{await openOfficialPhoto(state.files.find(f=>f.path===n),k)}", [name, kind]); expect(self.button('Save')).to_be_enabled()
    def edit(self, name, start=''): self.page.evaluate("async([n,s])=>{await openPhotoEditor(state.files.find(f=>f.path===n),s)}", [name, start])
    def button(self, name): return self.page.locator('.photo-studio').get_by_role('button', name=name, exact=True)
    def field(self, name): return self.page.locator('.photo-panel').get_by_label(name)
    def download(self):
        with self.page.expect_download() as d: self.button('Download').click()
        return Path(d.value.path()).read_bytes(), d.value.suggested_filename
    def report(self): return self.page.locator('.photo-report').inner_text()
    def face(self, data): return self.page.evaluate("async d=>{const c=await imageCanvas(new Blob([Uint8Array.from(atob(d),x=>x.charCodeAt(0))]),3000),f=await photoFace(c);return {roll:f.roll*57.3,x:f.eyes.x/c.width,y:f.eyes.y/c.height,down:f.down/c.height}}", base64.b64encode(data).decode())
    def done(self): assert not self.errors, self.errors; assert not self.outside, self.outside; self.browser.close()

def official(pw):
    a = App(pw); a.put('me.jpg', jpg(tilted())); a.official('me.jpg', 'europe'); data, name = a.download(); image = Image.open(io.BytesIO(data)); assert name == 'me-biometric-photo.jpg' and image.size == (827, 1063) and image.info['dpi'] == (600, 600), (name, image.size, image.info)
    f = a.face(data); assert abs(f['roll']) < 2 and abs(f['x'] - .5) < .04 and .3 < f['y'] < .55, f; assert min(image.getpixel((8, 8))) > 236 and max(image.getpixel((8, 8))) < 248
    r = a.report(); assert 'Eyes are level' in r and 'You are smiling' in r and 'replaced by Folio' in r and 'Head is 34 mm' in r, r
    a.button('Keep mine').click(); expect(a.page.locator('.photo-report')).to_contain_text('background is not plain'); a.page.get_by_label('Light blue').click(); expect(a.page.locator('.photo-report')).to_contain_text('replaced by Folio')
    blue = Image.open(io.BytesIO(a.download()[0])).getpixel((8, 8)); assert all(abs(x - y) < 6 for x, y in zip(blue, (0xcf, 0xe2, 0xf3))), blue
    b = a.page.locator('.photo-official').bounding_box(); a.page.mouse.move(b['x'] + 100, b['y'] + 100); a.page.mouse.down(); a.page.mouse.move(b['x'] + 220, b['y'] + 100, steps=5); a.page.mouse.up(); expect(a.page.locator('.photo-report')).to_contain_text('not in the middle')
    a.button('Align automatically').click(); expect(a.page.locator('.photo-report')).to_contain_text('Face is in the middle')
    a.button('Print sheet, PDF').click(); data, name = a.download(); assert name.endswith('-sheet.pdf') and data.startswith(b'%PDF')
    box = a.page.evaluate("async d=>{const {PDFDocument}=await pdfLib(),p=(await PDFDocument.load(Uint8Array.from(atob(d),x=>x.charCodeAt(0)))).getPage(0);return [p.getWidth(),p.getHeight()].map(v=>Math.round(v/72*25.4)).sort()}", base64.b64encode(data).decode()); assert sorted(box) == [100, 150], box
    a.button('Print sheet, photo').click(); a.field('Paper').select_option('a4'); data, _ = a.download(); assert sorted(Image.open(io.BytesIO(data)).size) == [2480, 3508]
    a.button('Save').click(); expect(a.page.locator('.office-title span')).to_have_text('Saved as me-biometric-photo-sheet.jpg'); a.button('← Back').click(); expect(a.page.locator('.photo-studio')).to_have_count(0)
    a.put('wall.jpg', jpg(Image.new('RGB', (600, 600), 'white'))); a.official('wall.jpg', 'europe'); assert 'No face was found' in a.report(); a.done()
def india(pw):
    a = App(pw); a.put('me.jpg', jpg(PORTRAIT.resize((1400, 1400)))); a.official('me.jpg', 'india'); data, _ = a.download(); image = Image.open(io.BytesIO(data)); assert image.size == (600, 600) and 10e3 < len(data) <= 300 * 1024 and min(image.getpixel((5, 5))) > 250, (image.size, len(data))
    f = a.face(data); r = a.report(); assert abs((1 - f['y']) * 50.8 - 30) < 2 and 'Eyes are 30 mm' in r and 'has enough detail' in r, (f, r)
    a.field('Largest file size in KB (optional)').fill('40'); data, _ = a.download(); assert len(data) <= 40 * 1024, len(data); a.done()
def bangladesh(pw):
    a = App(pw, phone=True); a.put('me.jpg', jpg(PORTRAIT)); a.official('me.jpg', 'bangladesh')
    for i, size in enumerate([(1063, 1299), (945, 1181), (827, 1063), (591, 709), (472, 591)]):
        a.page.locator('.photo-panel select').first.select_option(str(i)); assert Image.open(io.BytesIO(a.download()[0])).size == size, size
    a.page.get_by_text('Custom size', exact=True).click(); a.field('Unit').select_option('px'); a.page.get_by_role('spinbutton', name='Width').fill('300'); a.page.get_by_role('spinbutton', name='Height').fill('300'); assert Image.open(io.BytesIO(a.download()[0])).size == (300, 300)
    assert a.page.evaluate("()=>{const p=document.querySelector('.photo-panel');return p.scrollWidth<=p.clientWidth&&document.querySelector('.photo-studio').scrollWidth<=innerWidth}"); a.page.locator('.photo-badge').click(); a.page.wait_for_timeout(700); assert a.page.locator('.photo-verdict').is_visible(); a.done()
def editor(pw):
    a = App(pw); a.put('holiday.jpg', jpg(PORTRAIT.resize((1200, 900)))); a.edit('holiday.jpg'); a.button('Square').click(); image = Image.open(io.BytesIO(a.download()[0])); assert image.size == (900, 900), image.size
    a.button('Turn right').click(); a.button('Free').click(); assert Image.open(io.BytesIO(a.download()[0])).size == (900, 1200)
    h = a.page.locator('.photo-crop [data-corner=se]').bounding_box(); hb = a.page.locator('.photo-holder').bounding_box(); a.page.mouse.move(h['x'] + 40, h['y'] + 40); a.page.mouse.down(); a.page.mouse.move(h['x'] + 40 - hb['width'] / 2, h['y'] + 40 - hb['height'] / 2, steps=6); a.page.mouse.up(); w, h = Image.open(io.BytesIO(a.download()[0])).size; assert abs(w - 450) < 25 and abs(h - 600) < 25, (w, h)
    a.button('Free').click(); a.field('Brightness').fill('60'); light = Image.open(io.BytesIO(a.download()[0])).convert('L').resize((1, 1)).getpixel((0, 0)); a.button('Reset').click(); dark = Image.open(io.BytesIO(a.download()[0])).convert('L').resize((1, 1)).getpixel((0, 0)); assert light > dark + 15, (light, dark); a.button('Improve automatically').click()
    a.field('Width (pixels)').fill('300'); a.field('Largest file size in KB (optional)').fill('20'); a.field('Format').select_option('image/jpeg'); data, name = a.download(); assert Image.open(io.BytesIO(data)).size == (300, 400) and len(data) <= 20480 and name == 'holiday-edited.jpg'
    a.field('Format').select_option('image/webp'); assert a.download()[1] == 'holiday-edited.webp'; a.button('Save').click(); expect(a.page.locator('.office-title span')).to_have_text('Saved as holiday-edited.webp'); a.done()
def background(pw):
    a = App(pw); a.put('me.jpg', jpg(PORTRAIT)); a.edit('me.jpg', 'background'); expect(a.button('Remove')).to_have_attribute('aria-pressed', 'true', timeout=40000); data, name = a.download(); image = Image.open(io.BytesIO(data)); assert name == 'me-edited.png' and image.mode == 'RGBA' and image.getpixel((20, 20))[3] < 10 and image.getpixel((225, 120))[3] > 245, (name, image.mode, image.getpixel((20, 20)))
    a.button('Erase').click(); a.field('Brush size').fill('60'); b = a.page.locator('.photo-holder').bounding_box(); at = (b['x'] + b['width'] * 225 / 512, b['y'] + b['height'] * 120 / 512); a.page.mouse.click(*at); assert Image.open(io.BytesIO(a.download()[0])).getpixel((225, 120))[3] < 10
    a.button('Bring back').click(); a.page.mouse.click(*at); image = Image.open(io.BytesIO(a.download()[0])); assert image.getpixel((225, 120))[3] > 245
    a.button('Blur').click(); image = Image.open(io.BytesIO(a.download()[0])).convert('RGBA'); assert image.getpixel((20, 20))[3] == 255; a.page.get_by_label('Red', exact=True).click(); r, g, b_ = Image.open(io.BytesIO(a.download()[0])).convert('RGB').getpixel((20, 20)); assert r > 190 and g < 65, (r, g, b_)
    a.button('Save').click(); expect(a.page.locator('.office-title span')).to_have_text('Saved as me-edited.jpg'); a.done()
def offline(pw):
    a = App(pw); a.put('me.jpg', jpg(PORTRAIT)); a.official('me.jpg', 'europe'); a.button('Save').click(); a.button('← Back').click(); a.context.set_offline(True); a.page.reload(); a.page.wait_for_function("typeof state!=='undefined'&&state.files.length"); a.official('me.jpg', 'india'); assert 'Eyes are 30 mm' in a.report() and 'replaced by Folio' in a.report(); a.download(); a.browser.close()
def undo(pw):
    a = App(pw); a.put('me.jpg', jpg(PORTRAIT)); a.edit('me.jpg'); p = a.page;
    a.button('Turn right').click(); p.wait_for_timeout(450); a.button('Square').click(); p.wait_for_timeout(450); a.field('Brightness').fill('60'); p.wait_for_timeout(450); a.button('Undo').click(); assert a.field('Brightness').input_value() == '0'; a.button('Undo').click(); expect(a.button('Free')).to_have_attribute('aria-pressed', 'true'); a.button('Redo').click(); expect(a.button('Square')).to_have_attribute('aria-pressed', 'true')
    p.locator('.photo-studio').press('Control+z'); expect(a.button('Free')).to_have_attribute('aria-pressed', 'true'); a.button('Reset all').click(); expect(a.button('Undo')).to_be_enabled(); a.button('Remove').click(); expect(a.button('Remove')).to_have_attribute('aria-pressed', 'true', timeout=40000)
    clear = lambda x, y: Image.open(io.BytesIO(a.download()[0])).getpixel((x, y))[3]; a.button('Erase').click(); p.wait_for_timeout(450); b = p.locator('.photo-holder').bounding_box(); at = lambda x, y: (b['x'] + b['width'] * x / 512, b['y'] + b['height'] * y / 512)
    for y in (120, 180): p.mouse.move(*at(190, y)); p.mouse.down(); p.mouse.move(*at(260, y), steps=4); p.wait_for_timeout(500); p.mouse.move(*at(280, y), steps=2); p.mouse.up(); p.wait_for_timeout(450)
    r, g, _ = p.evaluate("([x,y])=>{const c=document.querySelector('.photo-view');return [...c.getContext('2d').getImageData(c.width*x/512,c.height*y/512,1,1).data].slice(0,3)}", [225, 120]); assert r > g + 60, (r, g)
    assert clear(225, 120) < 10 and clear(225, 180) < 10; a.button('Undo').click(); assert clear(225, 120) < 10 and clear(225, 180) > 245; a.button('Undo').click(); assert clear(225, 120) > 245; a.button('Redo').click(); assert clear(225, 120) < 10
    a.field('Enlarge').fill('4'); big = p.locator('.photo-holder').bounding_box(); assert abs(big['width'] / b['width'] - 4) < .05; p.mouse.move(*at(256, 256)); p.mouse.down(); p.mouse.up(); p.wait_for_timeout(450); assert clear(256, 256) < 10; a.button('Off').click(); assert abs(p.locator('.photo-holder').bounding_box()['width'] - b['width']) < 1; a.done()
def kept(pw):
    a = App(pw, phone=True); p = a.page; p.set_default_timeout(40000); a.put('me.jpg', jpg(PORTRAIT)); a.edit('me.jpg', 'background'); expect(a.button('Remove')).to_have_attribute('aria-pressed', 'true'); a.button('Mirror').click(); a.button('Erase').click(); b = p.locator('.photo-holder').bounding_box(); p.mouse.click(b['x'] + b['width'] * 287 / 512, b['y'] + b['height'] * 120 / 512); p.wait_for_timeout(1200)
    first = Image.open(io.BytesIO(a.download()[0])); assert first.getpixel((287, 120))[3] < 10; p.mouse.click(b['x'] + b['width'] * 287 / 512, b['y'] + b['height'] * 180 / 512); p.wait_for_timeout(1200); p.reload(); p.locator('.unfinished-home .line-row').click(); expect(a.button('Remove')).to_have_attribute('aria-pressed', 'true'); expect(a.button('Undo')).to_be_enabled()
    again = Image.open(io.BytesIO(a.download()[0])); assert again.getpixel((287, 120))[3] < 10 and again.getpixel((287, 180))[3] < 10 and again.getpixel((225, 260))[3] > 245; a.button('← Back').click(); p.wait_for_timeout(500); assert p.evaluate("getMeta('unfinished').then(x=>Object.keys(x||{}).length)") == 0
    a.official('me.jpg', 'india'); a.button('Print sheet, photo').click(); a.field('Zoom').fill('10'); p.wait_for_timeout(1200); a.button('← Back').click(); p.get_by_text('Kept for a day').wait_for(); p.evaluate("show('photo-official')"); p.get_by_role('button', name='Continue').click(); expect(a.button('Save')).to_be_enabled(); assert a.field('Zoom').input_value() == '10'; expect(a.button('Print sheet, photo')).to_have_attribute('aria-pressed', 'true'); assert p.get_by_label('Indian visa photo').is_checked()
    a.button('Save').click(); expect(p.locator('.office-title span')).to_have_text('Saved as me-indian-visa-photo-sheet.jpg'); p.wait_for_timeout(400); assert p.evaluate("getMeta('unfinished').then(x=>Object.keys(x||{}).length)") == 0
    if os.environ.get('FOLIO_SHOTS'): a.button('← Back').click(); a.edit('me.jpg', 'background'); expect(a.button('Remove')).to_have_attribute('aria-pressed', 'true'); a.button('Erase').click(); b = p.locator('.photo-holder').bounding_box(); p.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); p.wait_for_timeout(700); p.screenshot(path=os.environ['FOLIO_SHOTS'] + '/brush.png')
    a.done()

if __name__ == '__main__':
    with sync_playwright() as pw:
        for name in sys.argv[1:] or ['official', 'india', 'bangladesh', 'editor', 'background', 'offline', 'undo', 'kept']: globals()[name](pw); print(name, 'passed', flush=True)
