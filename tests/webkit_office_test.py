"""The phone screens of Word, Excel and PowerPoint in WebKitGTK, which shares Safari's engine: open, format, type, save, read the file.
No substitute for an iPhone: touch, its keyboard and its memory limits are not covered. Run under xvfb-run -a, needs what webkit_test.py needs. Usage: webkit_office_test.py [docx|xlsx|pptx ...]"""
import base64, glob, io, os, sys, time, zipfile
from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
from office_editor_test import sample
SHOTS = os.getenv('FOLIO_SHOTS', '/tmp')

def run(ext):
    o = Options(); o.binary_location = glob.glob('/usr/lib/*/webkit2gtk*/MiniBrowser')[0]; o.add_argument('--automation')
    d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); d.set_script_timeout(60); d.set_window_size(400, 860)
    js = d.execute_script; later = lambda code, *a: d.execute_async_script("const a=[...arguments],cb=a.pop();(async()=>{" + code + "})().then(cb,e=>cb('ERROR '+e.message))", *a)
    kind = {'docx': 'DOCX', 'xlsx': 'XLSX', 'pptx': 'PPTX'}[ext]; inside = "const {w,api}=editorInside(document.querySelector('.office-editor iframe'),'%s');" % kind
    def until(code, what, limit=60):
        end = time.time() + limit
        while time.time() < end:
            try:
                if js('return ' + code): return
            except Exception: pass
            time.sleep(.4)
        d.save_screenshot(f'{SHOTS}/webkit-fail-{ext}.png'); raise AssertionError(f'{ext}: {what}. On the page: ' + js("return document.body.innerText.slice(-400)"))
    def tap(*names):
        for n in names:
            assert js("const b=[...document.querySelectorAll('.office-editor button')].find(b=>(b.getAttribute('aria-label')||b.textContent.trim())===arguments[0]&&b.getClientRects().length);if(!b)return false;b.click();return true", n), f'{ext}: no button {n}'
            time.sleep(.5)
    def keys(text): ActionChains(d, duration=20).send_keys(text).perform(); time.sleep(.5)
    try:
        d.get(os.environ['FOLIO_URL'] + '/workspace/'); time.sleep(3); d.refresh(); time.sleep(2)
        r = later("await storeFile(a[0],new Blob([Uint8Array.from(atob(a[1]),x=>x.charCodeAt(0))]),true);await refresh();openOfficeEditor(state.files[0]);return 'ok'", 'a.' + ext, base64.b64encode(sample(ext)).decode()); assert r == 'ok', r
        until("!!document.querySelector('.office-bar-row button')&&!document.querySelector('.office-bar-row').hidden", 'the phone screen did not appear', 150); time.sleep(2); d.save_screenshot(f'{SHOTS}/webkit-{ext}.png')
        high, wide, end, frame, part, small = js("const b=document.querySelector('.office-bar').getBoundingClientRect(),f=document.querySelector('.office-editor iframe').getBoundingClientRect();return [innerHeight,innerWidth,b.bottom,f.width,f.height,[...document.querySelectorAll('.office-bar-row button')].map(b=>b.getBoundingClientRect()).filter(r=>r.left<0||r.right>innerWidth||r.height<43.9).map(r=>[r.left,r.right,r.height])]")
        assert abs(end - high) < 2 and abs(frame - wide) < 2 and part > high * .6 and not small, (high, wide, end, frame, part, small)
        if ext == 'docx':
            assert js(inside + "return api.WordControl.m_oLogicDocument.Pages[0].Width") < 120; tap('Edit'); js(inside + "api.WordControl.m_oLogicDocument.MoveCursorToEndPos();api.WordControl.m_oLogicDocument.Document_UpdateInterfaceState();api.WordControl.m_oLogicDocument.Document_UpdateSelectionState()"); time.sleep(1); tap('Text', 'Bold', 'Text'); keys(' NEU'); tap('Insert', 'Table', 'Insert table')
        elif ext == 'xlsx': js(inside + "api.wb.getWorksheet().setSelection(api.wbModel.getActiveWs().getRange2('B1').bbox)"); tap('Format', 'Bold', 'Format', 'Edit cell'); keys('NEU'); tap('Done', 'Add sheet')
        else: tap('Insert', 'Text box'); keys('NEU'); tap('Add slide')
        time.sleep(.7); d.save_screenshot(f'{SHOTS}/webkit-{ext}-edited.png'); js("const b=document.querySelector('.office-save');b.disabled?document.querySelector('.office-editor')._save():b.click()"); until("document.querySelector('.office-title span').textContent==='Saved'", 'not saved')
        data = later("const b=new Uint8Array(await (await localFile(a[0])).blob.arrayBuffer());let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)", f'a.{ext}'); assert not data.startswith('ERROR'), data; z = zipfile.ZipFile(io.BytesIO(base64.b64decode(data)))
        if ext == 'docx': x = z.read('word/document.xml').decode(); assert 'NEU' in x and '<w:b/>' in x and '<w:tbl>' in x and 'গান' in x, x[:3000]
        elif ext == 'xlsx': import openpyxl; w = openpyxl.load_workbook(io.BytesIO(base64.b64decode(data))); s = w.worksheets[0]; assert s['B1'].value == 'NEU' and s['B1'].font.b and s['A3'].value == '=A1+A2' and len(w.worksheets) == 2, s['B1'].value
        else: import pptx; p = pptx.Presentation(io.BytesIO(base64.b64decode(data))); assert len(p.slides) == 2 and any(x.has_text_frame and x.text_frame.text == 'NEU' for x in p.slides[0].shapes), [x.name for x in p.slides[0].shapes]
        print('ok ', ext, flush=True)
    finally: d.quit()

if __name__ == '__main__':
    for ext in sys.argv[1:] or ['docx', 'xlsx', 'pptx']: run(ext)
