"""The colour tools keep the text of a PDF: greyscale, inverted, text colour, adjust colours, scanner look.
Compares each result with the picture a plain colour change of the original would give."""
import base64, io, os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject, NumberObject, TextStringObject
from PIL import Image, ImageChops
URL = os.getenv('FOLIO_URL', 'http://127.0.0.1:8898'); SHOTS = Path(os.getenv('FOLIO_SHOTS', '/tmp'))
N, F = NameObject, FloatObject
def stream(data, **entries):
    s = DecodedStreamObject(); s.set_data(data.encode('latin1')); s.update({N('/' + k): v for k, v in entries.items()}); return s
def sample():
    """Four pages turned by 0, 90, 180 and 270 degrees: text in several colours and spaces, a picture, a piece used twice, a filled in field and a link."""
    w = PdfWriter(); font = w._add_object(DictionaryObject({N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/Helvetica')}))
    pic = Image.linear_gradient('L').resize((60, 60)); rgb = Image.merge('RGB', (pic, pic.rotate(90), ImageChops.invert(pic)))
    image = w._add_object(stream(rgb.tobytes().decode('latin1'), Type=N('/XObject'), Subtype=N('/Image'), Width=NumberObject(60), Height=NumberObject(60), ColorSpace=N('/DeviceRGB'), BitsPerComponent=NumberObject(8)))
    res = lambda **more: DictionaryObject({N('/Font'): DictionaryObject({N('/F1'): font}), **{N('/' + k): v for k, v in more.items()}})
    piece = w._add_object(stream('BT /F1 14 Tf 20 60 Td (Piece used twice) Tj ET', Type=N('/XObject'), Subtype=N('/Form'), BBox=ArrayObject(map(F, (0, 0, 300, 400))), Resources=res()))
    look = w._add_object(stream('q 0.9 0.95 1 rg 0 0 120 20 re f Q BT 0 0 0.6 rg /F1 12 Tf 4 6 Td (Filled in) Tj ET', Type=N('/XObject'), Subtype=N('/Form'), BBox=ArrayObject(map(F, (0, 0, 120, 20))), Resources=res()))
    fields = ArrayObject()
    for turn in (0, 90, 180, 270):
        page = w.add_blank_page(300, 400); page[N('/Rotate')] = NumberObject(turn)
        page[N('/Resources')] = res(XObject=DictionaryObject({N('/Im'): image, N('/Fx'): piece}), ColorSpace=DictionaryObject({N('/Ink'): ArrayObject([N('/Separation'), N('/Black'), N('/DeviceGray'), DictionaryObject({N('/FunctionType'): NumberObject(2), N('/Domain'): ArrayObject(map(F, (0, 1))), N('/C0'): ArrayObject([F(1)]), N('/C1'): ArrayObject([F(0)]), N('/N'): NumberObject(1)})])}))
        page[N('/Contents')] = w._add_object(stream(r'''% (a remark
q 0.8 0.1 0.1 rg 20 340 100 40 re f Q q 60 0 0 60 200 320 cm /Im Do Q BT /F1 18 Tf 20 300 Td (Black \(one\) \) text) Tj ET
BT 1 1 1 rg /F1 14 Tf 30 355 Td (White on red) Tj ET BT 0 0.5 0 rg /F1 14 Tf 20 270 Td (Green stays) Tj 0 0 0 1 k 0 -25 Td [(Cmy) -20 (k black)] TJ ET
/Ink cs 1 scn BT /F1 14 Tf 20 215 Td (Ink black) Tj ET 0 0 1 rg 20 190 80 10 re f 0 g 120 190 80 10 re f q BT /F1 14 Tf 1 Tr 20 160 Td (Outline) Tj ET Q
q 4 0 0 4 220 190 cm BI /W 2 /H 1 /CS /RGB /BPC 8 ID ''' + '\xff\x00\x00(\x00)' + ' EI Q /Fx Do'))
        field = w._add_object(DictionaryObject({N('/Type'): N('/Annot'), N('/Subtype'): N('/Widget'), N('/FT'): N('/Tx'), N('/T'): TextStringObject(f'f{turn}'), N('/V'): TextStringObject('Filled in'), N('/F'): NumberObject(4), N('/Rect'): ArrayObject(map(F, (20, 100, 140, 120))), N('/AP'): DictionaryObject({N('/N'): look})})); fields.append(field)
        link = w._add_object(DictionaryObject({N('/Type'): N('/Annot'), N('/Subtype'): N('/Link'), N('/Border'): ArrayObject([NumberObject(0)] * 3), N('/Rect'): ArrayObject(map(F, (20, 300, 140, 320))), N('/A'): DictionaryObject({N('/S'): N('/URI'), N('/URI'): TextStringObject('https://example.org')})}))
        page[N('/Annots')] = ArrayObject([field, link])
    w._root_object[N('/AcroForm')] = DictionaryObject({N('/Fields'): fields}); f = io.BytesIO(); w.write(f); return f.getvalue()
TEXTS = ['Black (one) ) text', 'White on red', 'Green stays', 'Ink black', 'Outline', 'Piece used twice', 'Filled in']
SEEN = """async b=>{const f=new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'x.pdf'),out=[];await rasterPages(f,'',2,async c=>{out.push(c.toDataURL('image/png'))});
 const m=await pdfModule(),d=await m.getDocument({data:new Uint8Array(await f.arrayBuffer()),...libraryPdfOptions}).promise,text=[];for(let i=1;i<=d.numPages;i++)text.push((await (await d.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));return [out,text]}"""
def see(p, data): shots, text = p.evaluate(SEEN, base64.b64encode(data).decode()); return [Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGB') for s in shots], text
def far(a, b):
    """Share of the pixels that differ clearly; the soft edge of a letter does not count."""
    d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 * (v > 40)); return sum(d.histogram()[255:]) / (a.width * a.height)
def tint(im, color):
    r, g, b = im.split(); dark = Image.eval(ImageChops.lighter(ImageChops.lighter(r, g), b), lambda v: 255 * (v < 120)); return Image.composite(Image.new('RGB', im.size, color), im, dark)
LUMA = (.3, .59, .11, 0) * 3
WANT = {'pdf-to-greyscale': lambda im: im.convert('RGB', LUMA), 'invert-colors': ImageChops.invert, 'text-color': None, 'adjust-colors': lambda im: im, 'scanner-effect': None}
def convert(p, tool, data, before=lambda f: None):
    p.evaluate("([id,b])=>{clearOutputs();openTool(id,id,[new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'a.pdf',{type:'application/pdf'})])}", [tool, base64.b64encode(data).decode()])
    f = p.frame_locator('#tool-frame'); f.locator('#process-btn').wait_for(timeout=30000); before(f); f.locator('#process-btn').click(); p.wait_for_function('outputs.length===1', timeout=60000)
    return base64.b64decode(p.evaluate("async()=>{const u=new Uint8Array(await outputs[0].blob.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);clearOutputs();return btoa(s)}"))
def workflow(browser):
    """The same four steps inside the Workflow builder, taken from its own list of steps and run one after the other."""
    c = browser.new_context(service_workers='block'); p = c.new_page(); warned = []; p.on('console', lambda m: warned.append(m.text) if m.type == 'warning' else None); steps = ['GreyscaleNode', 'InvertColorsNode', 'AdjustColorsNode', 'ScannerEffectNode']
    def shown(route):
        r = route.fetch(); code = r.text(); route.fulfill(response=r, body=code + '\nwindow.folioSteps={' + ','.join(n + ':()=>new ' + re.search(n + r':\{label:.{0,200}?factory:\(\)=>new (\w+)', code)[1] for n in steps) + '};')
    p.route('**/assets/pdf-workflow-*.js', shown); p.goto(URL + '/pdf-workflow.html'); p.wait_for_function('window.folioSteps', timeout=30000)
    for names in [[s] for s in steps] + [steps]:
        out = base64.b64decode(p.evaluate("""async([names,b])=>{let pdf={type:'pdf',bytes:Uint8Array.from(atob(b),c=>c.charCodeAt(0)),filename:'a.pdf'};for(const n of names)pdf=(await folioSteps[n]().data({pdf:[pdf]})).pdf;if(pdf.document.getPageCount()!==4)throw Error('Wrong document');let s='';for(const x of pdf.bytes)s+=String.fromCharCode(x);return btoa(s)}""", [names, base64.b64encode(sample()).decode()]))
        for i, page in enumerate(PdfReader(io.BytesIO(out)).pages): text = page.extract_text(); lost = [t for t in TEXTS if t not in text]; assert not lost, (names, i, lost, text, warned); assert (float(page.mediabox.width), page.rotation) == (300, i * 90), (names, page.mediabox)
    assert not warned, warned; print('ok  the Workflow builder keeps the text in all four steps, also one after the other', flush=True); c.close()
def tools(browser):
    p = browser.new_page(viewport={'width': 1100, 'height': 900}); p.on('dialog', lambda d: d.accept()); warned = []; p.on('console', lambda m: warned.append(m.text) if m.type == 'warning' else None)
    p.goto(URL + '/workspace/'); p.wait_for_function("window.navigator.serviceWorker.controller&&typeof state!=='undefined'&&state.engine", timeout=30000); data = sample(); first, words = see(p, data); first[0].save(SHOTS / 'keep-original.png')
    for tool, want in WANT.items():
        out = convert(p, tool, data, (lambda f: f.locator('#text-color-input').evaluate("x=>{x.value='#c000c0';x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))}")) if tool == 'text-color' else lambda f: None)
        r = PdfReader(io.BytesIO(out)); (SHOTS / f'keep-{tool}.pdf').write_bytes(out); shots, text = see(p, out)
        for i, page in enumerate(r.pages):
            assert (float(page.mediabox.width), float(page.mediabox.height), page.rotation) == (300, 400, i * 90), (tool, page.mediabox, page.rotation)
            shots[i].save(SHOTS / f'keep-{tool}-{i}.png'); lost = [t for t in TEXTS if t not in text[i]]; assert not lost, (tool, i, lost, text[i])
            assert [a.get_object()['/Subtype'] for a in page['/Annots']] == ['/Link'], (tool, 'link')
            if want: diff = far(shots[i], want(first[i])); assert diff < (.03 if tool == 'adjust-colors' else .01), (tool, i, diff)
            if tool == 'text-color':
                diff = far(shots[i], first[i]); assert .005 < diff < .06, diff; colours = dict((c, n) for n, c in shots[i].getcolors(1 << 20))
                assert colours.get((192, 0, 192), 0) > 400 and colours.get((0, 0, 0), 0) > 3000 and colours.get((0, 128, 0), 0) + colours.get((0, 127, 0), 0) > 50, 'only dark text changes, not the black bar'
        print('ok ', tool, 'keeps text, links, page size and direction', flush=True)
    assert not warned or not [w for w in warned if 'keep-text' in w or 'Other pages' in w], warned
    # A scan has no text to colour: it is still changed as a picture.
    scan = io.BytesIO(); pic = Image.new('RGB', (600, 800), 'white'); pic.paste('black', (100, 100, 500, 160)); pic.save(scan, 'PDF', resolution=144)
    shots, _ = see(p, convert(p, 'text-color', scan.getvalue(), lambda f: f.locator('#text-color-input').evaluate("x=>{x.value='#c000c0'}"))); c = shots[0].getpixel((shots[0].width // 2, int(shots[0].height * .16))); assert c[0] > 150 and c[1] < 60 and c[2] > 150, c; print('ok  a scan is coloured as a picture')
    p.close()
if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-dev-shm-usage'])
        for name in sys.argv[1:] or ['tools', 'workflow']: globals()[name](b); print('PASS', name, flush=True)
        b.close()
