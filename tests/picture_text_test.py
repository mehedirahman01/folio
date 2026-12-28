"""Changing text in a PDF whose pages are only pictures: reading, tapping a line, the new letters, and everything else staying as it was."""
import base64, io, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image, ImageChops
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, NumberObject
URL = os.getenv('FOLIO_URL', 'http://127.0.0.1:8898'); SHOTS = Path(os.getenv('FOLIO_SHOTS', '/tmp'))
BILL = """<body style="margin:0;width:595px;height:842px;font:11px Arial,'Liberation Sans';background:%s;color:#111"><div style="padding:50px 60px"><h1 style="font-size:22px;font-weight:400;margin:0 0 30px">Your bill for April</h1>
<p>Sample Street 20<br>44147 Sampletown</p><p style="margin-top:40px"><b>Service address: Sample Street 20</b></p><table style="width:100%%;border-collapse:collapse"><tr style="border-bottom:2px solid #000"><th align=left>Service</th><th align=right>Price</th></tr>
<tr><td>Home internet 150</td><td align=right>16,80</td></tr><tr><td>Router rental</td><td align=right>3,35</td></tr></table><p style="color:#b00020;font-size:16px;margin-top:40px">Please pay before Friday</p><p style="font:italic 14px Georgia,'Liberation Serif',serif;font-style:normal">Thank you for your trust in us</p></div></body>"""
def picture_pdf(browser, paper='#fff', turn=0):
    p = browser.new_page(viewport={'width': 595, 'height': 842}, device_scale_factor=2); p.set_content(BILL % paper); im = Image.open(io.BytesIO(p.screenshot())).convert('RGB'); p.close(); f = io.BytesIO(); im.rotate(turn, expand=True).save(f, 'PDF', resolution=144, quality=88)
    w = PdfWriter(clone_from=io.BytesIO(f.getvalue())); w.pages[0][NameObject('/Rotate')] = NumberObject(turn); f = io.BytesIO(); w.write(f); return f.getvalue()
def real(chromium): p = chromium.new_page(); p.set_content(BILL % '#fff'); data = p.pdf(); p.close(); return data
def worn(data):
    """The same page as a photo: a soft shadow from one side, grain, slightly out of focus."""
    import numpy as np; from PIL import ImageFilter; im = PdfReader(io.BytesIO(data)).pages[0].images[0].image.convert('RGB').filter(ImageFilter.GaussianBlur(.7)); a = np.asarray(im).astype(float); h, w = a.shape[:2]
    a *= (np.linspace(.62, .97, w)[None, :, None] * np.linspace(1, .9, h)[:, None, None]); a += np.random.default_rng(1).normal(0, 4, (h, w, 1)); f = io.BytesIO(); Image.fromarray(a.clip(0, 255).astype('uint8')).save(f, 'PDF', resolution=144, quality=85); return f.getvalue()
def app(browser, phone=False):
    c = browser.new_context(**({'viewport': {'width': 360, 'height': 760}, 'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2} if phone else {'viewport': {'width': 1200, 'height': 860}})); c.add_init_script("localStorage.setItem('folio-install-hint','1')"); p = c.new_page(); p.errors = []; p.on('pageerror', lambda e: p.errors.append(str(e))); p.on('dialog', lambda d: d.accept())
    p.goto(URL + '/workspace/'); p.wait_for_function("window.navigator.serviceWorker.controller&&typeof state!=='undefined'&&state.engine", timeout=30000); p.evaluate("installBrowserPack('ocr')"); return p
def start(p, data):
    p.evaluate("b=>openTool('edit-pdf-text','Edit PDF',[new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'bill.pdf',{type:'application/pdf'})])", base64.b64encode(data).decode())
    p.get_by_role('button', name='Change text in the picture').click(timeout=30000); p.get_by_role('button', name='Read the text').click(); p.locator('.picture-line').first.wait_for(timeout=90000); return p.locator('.picture-text')
def change(d, old, new): d.locator('.picture-page').get_by_role('button', name=old).first.click(force=True); box = d.get_by_label('Text of this line'); box.fill(new)
def saved(p, d):
    d.get_by_role('button', name='Save').click(); expect(d.locator('.office-title span')).to_contain_text('Saved as', timeout=30000)
    return base64.b64decode(p.evaluate("async()=>{const f=state.files.find(f=>/bill-edited/.test(f.path)),u=new Uint8Array(await (await localFile(f.path)).blob.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}"))
def shot(p, data): return Image.open(io.BytesIO(base64.b64decode(p.evaluate("async b=>{let u;await rasterPages(new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'x.pdf'),'',2,async c=>{u=c.toDataURL()});return u.split(',')[1]}", base64.b64encode(data).decode())))).convert('RGB')
def check(p, before, after, tag, words):
    a, b = shot(p, before), shot(p, after); a.save(SHOTS / f'{tag}-before.png'); b.save(SHOTS / f'{tag}-after.png'); assert a.size == b.size, (a.size, b.size); text = PdfReader(io.BytesIO(after)).pages[0].extract_text(); assert all(w in text for w in words), text
    d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 * (v > 30)); rows = d.resize((1, d.height), Image.Resampling.BOX).getdata(); share = sum(v > 0 for v in rows) / d.height; assert 0 < share < .09, (tag, 'other parts of the page changed', share)
READ = """async b=>{const r=await textReader(['eng'],()=>{});try{let t='';await rasterPages(new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'x.pdf'),'',2.8,async c=>{t=lineParts(await readable(c,x=>r.lines(x))).map(p=>p.text).join('\\n')});return t}finally{await r.close()}}"""
def edit(browser):
    for tag, phone, paper, turn in (('computer', False, '#fff', 0), ('phone', True, '#f1e9d6', 0), ('turned', False, '#fff', 90), ('photo', False, '#fff', 0)):
        p = app(browser, phone); data = picture_pdf(browser, paper, turn); data = worn(data) if tag == 'photo' else data; d = start(p, data)
        names = p.evaluate("[...document.querySelectorAll('.picture-line')].map(b=>b.getAttribute('aria-label'))"); assert {'Home internet 150', '16,80', 'Please pay before Friday'} <= set(names), names
        change(d, '16,80', '1.118,95'); change(d, 'Please pay before Friday', 'Please pay before Monday'); change(d, 'Service address', 'Service address: Example Road 7')
        look = p.evaluate("()=>{const b=document.querySelector('.picture-panel select');return [b.value,document.querySelector('.picture-bold input').checked]}"); assert look == ['Helvetica', True], look
        p.screenshot(path=str(SHOTS / f'{tag}-screen.png')); wide = p.evaluate("[document.documentElement.scrollWidth,innerWidth]"); assert wide[0] <= wide[1], wide
        out = saved(p, d); check(p, data, out, tag, ['1.118,95', 'Please pay before Monday', 'Service address: Example Road 7']); assert not p.errors, p.errors
        d.get_by_role('button', name='Done', exact=True).click(); expect(d).to_have_count(0); assert p.evaluate('current') == 'home'; read = p.evaluate(READ, base64.b64encode(out).decode()); assert all(t in read for t in ('1.118,95', 'Please pay before Monday', 'Example Road 7', 'Home internet 150', '3,35')) and not any(t in read for t in ('16,80', 'Friday')), read; p.context.close(); print('ok ', tag, flush=True)
def stay(browser):
    """Leaving asks when something is not saved, a line can be put back, other alphabets work, and a PDF with real text is left alone."""
    p = app(browser); data = picture_pdf(browser); d = start(p, data); change(d, '3,35', '4,00'); d.get_by_role('button', name='← Back').click(); ask = p.get_by_role('dialog', name='Leave without your changes?'); ask.get_by_role('button', name='Stay').click()
    d.get_by_role('button', name='Put this line back').click(); assert d.get_by_role('button', name='Save').is_disabled(); assert d.get_by_label('Text of this line').input_value() == '3,35'; ok = 'ok  leaving asks, and a line can be put back'; print(ok, flush=True)
    change(d, 'Router rental', 'বাংলা লেখা'); out = saved(p, d); a, b = shot(p, data), shot(p, out); b.save(SHOTS / 'bangla.png'); assert ImageChops.difference(a, b).getbbox(); print('ok  letters a PDF font does not have are drawn', flush=True); d.get_by_role('button', name='← Back').click()
    p.evaluate("b=>openTool('edit-pdf-text','Edit PDF',[new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'real.pdf',{type:'application/pdf'})])", base64.b64encode(real(browser)).decode()); p.wait_for_timeout(4000); assert p.get_by_role('button', name='Change text in the picture').count() == 0; print('ok  a PDF with real text opens as before', flush=True)
    fades = p.frames[-1].evaluate("[...document.styleSheets].flatMap(s=>[...s.cssRules]).filter(r=>r.cssText.startsWith('@view-transition')).length"); assert p.frames[-1].url.endswith('edit-pdf-text.html') and fades == 0, (p.frames[-1].url, fades); print('ok  the tool brings no page fade of its own, which would be cut off when tools open one after the other'); assert not p.errors, p.errors; p.context.close()
if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-dev-shm-usage'])
        for name in sys.argv[1:] or ['edit', 'stay']: globals()[name](b); print('PASS', name, flush=True)
        b.close()
