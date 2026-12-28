"""The libraries replaced in build_pwa.py (vendor/repaired): the published attacks fail and the tools still do their work.
Usage: repaired_test.py [csv sanitizer certificates signing chain xml tables diagrams absent photos python]. FOLIO_URL points to a build. An unrepaired build fails csv, sanitizer, certificates, chain and absent."""
import datetime, io, json, os, re, sys, time
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter
URL = os.getenv('FOLIO_URL', 'http://127.0.0.1:8898'); PASSWORD = 'test-password'
def pdf():
    w = PdfWriter(); w.add_blank_page(300, 300); b = io.BytesIO(); w.write(b); return b.getvalue()
def tool(browser, name):
    c = browser.new_context(accept_downloads=True); c.add_init_script("localStorage.setItem('folio-install-hint','1')"); p = c.new_page(); p.errors = []
    p.on('pageerror', lambda e: p.errors.append(str(e))); p.goto(f'{URL}/{name}.html', wait_until='load'); p.wait_for_timeout(1000); return p
def give(p, box, name, data, kind='application/octet-stream'): p.locator(box).set_input_files([{'name': name, 'mimeType': kind, 'buffer': data}])
def module(p, name):
    """The address of a library file, taken from what the page really loaded."""
    found = p.evaluate("n=>performance.getEntriesByType('resource').map(e=>e.name).filter(u=>new RegExp('/assets/'+n+'-[^/]*\\.js$').test(u))", name); assert len(found) == 1, (name, found); return found[0]

def parse_csv(p, text):
    """Runs the parser inside the CSV to PDF tool in a worker, so a frozen one can be stopped."""
    return p.evaluate("""async([text,limit])=>{const at=performance.getEntriesByType('resource').map(e=>e.name).find(u=>/\\/assets\\/csv-to-pdf-B[^/]*\\.js$/.test(u)),code=await(await fetch(at)).text();
      const [,from]=code.match(/(var a=)(?:e\\(t|\\{default)/),start=code.indexOf(from),end=code.indexOf('async function o(',start),runtime=new URL(code.match(/from"(\\.\\/rolldown-runtime[^"]*)"/)[1],at).href;
      const worker=new Worker(URL.createObjectURL(new Blob([`import{o as e,t}from${JSON.stringify(runtime)};${code.slice(start,end)};onmessage=m=>{const t=performance.now(),r=a.default.parse(m.data);postMessage({rows:r.data.length,first:r.data[0],ms:performance.now()-t})}`],{type:'text/javascript'})),{type:'module'});
      try{return await new Promise((good,bad)=>{worker.onmessage=m=>good(m.data);worker.onerror=e=>bad(Error(e.message||'worker'));setTimeout(()=>good({stopped:limit}),limit);worker.postMessage(text)})}finally{worker.terminate()}}""", [text, 20000])
def csv(browser):
    p = tool(browser, 'csv-to-pdf'); give(p, '#file-input', 'list.csv', 'Name;Ort;Note\n"Müller; Anna";Köln;"sagt ""Hallo"""\nReza;ঢাকা;2\n'.encode(), 'text/csv')
    with p.expect_download(timeout=60000) as d: p.locator('#process-btn').click()
    text = PdfReader(d.value.path()).pages[0].extract_text(); assert 'Müller; Anna' in text and 'sagt "Hallo"' in text and 'Reza' in text, text
    r = parse_csv(p, 'a,b\n"x,1",2\n'); assert r.get('rows') == 3 and r['first'] == ['a', 'b'], r
    small, large = (parse_csv(p, '"a"\n' * n) for n in (50000, 1500000)); print('   one column in quotes:', small, large)
    assert large.get('rows', 0) >= 1500000 and large['ms'] < 8000, ('CVE-2026-127056: the parser freezes', large)

def sanitizer(browser):
    p = tool(browser, 'markdown-to-pdf'); at = p.evaluate("()=>performance.getEntriesByType('resource').map(e=>e.name).find(u=>/\\/assets\\/purify\\.es-B[^/]*\\.js$/.test(u))"); assert at, 'DOMPurify was not loaded'
    r = p.evaluate("""async at=>{const {t:purify}=await import(at),clean=(s,o)=>purify.sanitize(s,o);return{version:purify.version,
      split:clean("<form><div>{</form><form>{constructor.constructor('alert(1)')()}</form>}",{SAFE_FOR_TEMPLATES:true}),
      script:clean('<p>a<img src=x onerror=alert(1)><script>alert(1)<\\/script><a href="javascript:alert(1)">b</a></p>'),normal:clean('<h1 id="t">T</h1><table><tbody><tr><td>1</td></tr></tbody></table><b>ä</b>')}}""", at); print('  ', r)
    assert r['script'] == '<p>a<img src="x"><a>b</a></p>' and r['normal'] == '<h1 id="t">T</h1><table><tbody><tr><td>1</td></tr></tbody></table><b>ä</b>', r
    assert '{{' not in p.evaluate("h=>{const d=new DOMParser().parseFromString(h,'text/html');return d.body.textContent}", r['split']), ('CVE-2026-144292: a template survives', r['split'])

FORGE = "const f=(await import(at)).t();const f0=f.default||f;"
def certificates(browser):
    p = tool(browser, 'digital-sign-pdf'); at = module(p, 'lib')
    key = p.evaluate("async at=>{" + FORGE + "try{return f0.pkcs12.generateKey('any password',f0.util.createBuffer('salt'),3,0,20).toHex()}catch(e){return 'refused: '+e.message}}", at); print('   key from zero rounds:', key)
    nested = p.evaluate("async at=>{" + FORGE + """const a=f0.asn1;let der=a.toDer(a.create(a.Class.UNIVERSAL,a.Type.NULL,false,'')).getBytes();
      const len=n=>n<128?String.fromCharCode(n):n<256?'\\x81'+String.fromCharCode(n):'\\x82'+String.fromCharCode(n>>8,n&255);for(let i=0;i<200;i++)der='\\x03'+len(der.length+1)+'\\x00'+der;
      let depth=0,o=a.fromDer(der);while(o&&o.type===a.Type.BITSTRING){depth++;o=Array.isArray(o.value)?o.value[0]:null}return depth}""", at); print('   bit strings opened inside each other:', nested)
    ms = p.evaluate("async at=>{" + FORGE + "const pem=' -----BEGIN I-----G-----END B'.repeat(400)+'\\x00',t=performance.now();try{f0.pki.certificateFromPem(pem)}catch{}return performance.now()-t}", at); print('   12 KB of broken PEM: %d ms' % ms)
    wrong = [n for n, bad in [('CVE-2026-118782', not key.startswith('refused')), ('CVE-2026-119191', nested > 2), ('CVE-2026-118779', ms > 300)] if bad]
    assert not wrong, ('still open', wrong)

def certificate(name, issuer=None, issuer_key=None, ca=False, old_field=False):
    key = rsa.generate_private_key(65537, 2048); n = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, name)]); now = datetime.datetime.now(datetime.timezone.utc)
    b = x509.CertificateBuilder().subject_name(n).issuer_name(issuer.subject if issuer else n).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(1)).not_valid_after(now + datetime.timedelta(90))
    if old_field: b = b.add_extension(x509.UnrecognizedExtension(x509.ObjectIdentifier('2.5.29.10'), bytes.fromhex('30030101ff')), False)
    return b.add_extension(x509.BasicConstraints(ca, None), True).sign(issuer_key or key, hashes.SHA256()), key
def sign(browser, cert, key, chain=(), as_pem=False):
    p = tool(browser, 'digital-sign-pdf'); give(p, '#file-input', 'contract.pdf', pdf(), 'application/pdf'); p.locator('#certificate-section').wait_for(state='visible')
    if as_pem: give(p, '#cert-input', 'me.pem', cert.public_bytes(ser.Encoding.PEM) + key.private_bytes(ser.Encoding.PEM, ser.PrivateFormat.TraditionalOpenSSL, ser.NoEncryption()))
    else:
        give(p, '#cert-input', 'me.p12', pkcs12.serialize_key_and_certificates(b'me', key, cert, list(chain) or None, ser.BestAvailableEncryption(PASSWORD.encode())))
        p.locator('#cert-password').fill('wrong'); p.wait_for_timeout(1500); assert not p.locator('#cert-info').is_visible(), 'a wrong password was accepted'
        p.locator('#cert-password').fill(PASSWORD)
    p.locator('#cert-info').wait_for(state='visible', timeout=30000); assert p.locator('#cert-subject').inner_text() == cert.subject.rfc4514_string()[3:]
    with p.expect_download(timeout=60000) as d: p.locator('#process-btn').click()
    data = open(d.value.path(), 'rb').read(); assert b'/ByteRange' in data and not p.errors, p.errors; p.context.close(); return data
def validate(browser, signed, trusted=None):
    p = tool(browser, 'validate-signature-pdf'); give(p, '#file-input', 'contract.pdf', signed, 'application/pdf'); p.locator('#results-section').wait_for(state='visible', timeout=30000)
    if trusted: give(p, '#cert-input', 'root.pem', trusted.public_bytes(ser.Encoding.PEM)); p.wait_for_timeout(2500)
    p.wait_for_timeout(1000); text = p.locator('#results-container').inner_text(); assert not p.errors, p.errors; p.context.close(); return text

def signing(browser):
    root, root_key = certificate('Folio test root', ca=True); me, key = certificate('Anna Test', root, root_key)
    signed = sign(browser, me, key, [root]); text = validate(browser, signed, root); print('   signed with a P12 file:', text.replace('\n', ' | ')[:600]); assert 'Anna Test' in text
    good = text; changed = bytearray(signed); at = signed.index(b'/MediaBox'); changed[at + 1:at + 9] = b'mediaBox'; bad = validate(browser, bytes(changed), root); print('   after a change:', bad.replace('\n', ' | ')[:300]); assert bad.splitlines()[:4] != good.splitlines()[:4], 'a changed file looks the same'
    pem = validate(browser, sign(browser, me, key, as_pem=True)); assert 'Anna Test' in pem

def chain(browser):
    """Someone with an ordinary certificate signs a certificate for another name. Only the outdated field claims that they may."""
    root, root_key = certificate('Folio test root', ca=True); office, office_key = certificate('Real office', root, root_key, ca=True); me, key = certificate('Anna Test', office, office_key)
    person, person_key = certificate('Ordinary person', root, root_key, old_field=True); fake, fake_key = certificate('Bank director', person, person_key)
    real = validate(browser, sign(browser, me, key, [office, root]), root); forged = validate(browser, sign(browser, fake, fake_key, [person, root]), root)
    print('   real:', real.replace('\n', ' | ')[:400]); print('   forged:', forged.replace('\n', ' | ')[:400])
    trusted = lambda t: 'Trusted' in t and 'Not in trust' not in t and 'Untrusted' not in t
    assert trusted(real), 'a real chain is no longer trusted'; assert not trusted(forged), 'CVE-2026-119190: a certificate without the right to issue others was accepted'

def base64(browser):
    """CVE-2026-161164: a "=" in the middle of a certificate's text changed its content without breaking its signature. The library must refuse it."""
    import glob; name = os.path.basename(glob.glob(os.path.join(os.path.dirname(__file__), '../dist-web/assets/lib-*.js'))[0]); p = tool(browser, 'validate-signature-pdf')
    said = p.evaluate("""async name=>{const forge=(await import('/assets/'+name)).t(),read=s=>{try{return forge.util.decode64(s)}catch(e){return 'refused'}};return ['QUJD','QUI=','QU=JDREVG','QUJD=REVG'].map(read)}""", name)
    assert said == ['ABC', 'AB', 'refused', 'refused'], said; p.context.close()

def xml(browser):
    """Another XML reader and the library behind the engine's own texts: the page looks and works as before."""
    p = tool(browser, 'xml-to-pdf'); assert p.evaluate("performance.getEntriesByType('resource').filter(e=>/\\/assets\\/(fast-xml-parser|i18next)-[\\d.]+\\.js$/.test(e.name)).length") == 2
    text = p.locator('body').inner_text(); assert 'XML' in text and not re.search(r'\b(tools|common):|\b\w+\.\w+\.(title|subtitle|name)\b', text), text[:600]
    data = '<?xml version="1.0"?><!-- note --><liste stand="heute"><person id="1"><name>M&#252;ller &amp; Sohn</name><ort>K\u00f6ln</ort></person><person id="2"><name><![CDATA[A < B]]></name><ort> Berlin </ort></person></liste>'
    give(p, '#file-input', 'list.xml', data.encode(), 'text/xml')
    with p.expect_download(timeout=60000) as d: p.locator('#process-btn').click()
    words = PdfReader(d.value.path()).pages[0].extract_text(); assert all(w in words for w in ('M\u00fcller & Sohn', 'K\u00f6ln', 'A < B', 'Berlin')), words; print('  ', words.replace('\n', ' | ')[:200])
    slow = parse_xml(p, '<a><script>' + '<script' * 60000); print('   60,000 unfinished tags: %d ms' % slow); assert slow < 3000 and not p.errors, (slow, p.errors)
def parse_xml(p, text): return p.evaluate("async t=>{const at=performance.getEntriesByType('resource').map(e=>e.name).find(u=>/fast-xml-parser-/.test(u)),{XMLParser}=await import(at),s=performance.now();try{new XMLParser({ignoreAttributes:false,stopNodes:['a.script']}).parse(t)}catch{}return performance.now()-s}", text)

def tables(browser):
    """The Office editor's own table reader (SheetJS), run the way the editor runs it."""
    p = tool(browser, 'csv-to-pdf')
    r = p.evaluate("""async()=>{const run=(operation,data)=>new Promise((good,bad)=>{const w=new Worker('/office-editor/libs/sheetjs/convert.worker.js'),t=performance.now(),end=v=>{w.terminate();good({...v,ms:performance.now()-t})};
        w.onmessage=e=>end(e.data);w.onerror=e=>bad(Error(e.message));setTimeout(()=>end({stopped:true}),20000);w.postMessage({operation,data})});
      const book=await run('csv-to-xlsx','Name,Zahl\\nM\u00fcller,1.5\\n\u09a2\u09be\u0995\u09be,"a,b"\\n'),text=await run('xlsx-to-csv',book.data),html=await run('html-to-xlsx','<table><tr><td>\u00e4</td><td>2</td></tr></table>');
      return{text:new TextDecoder().decode(text.data),html:html.ok,attack:(await run('csv-to-xlsx','<?xml version="1.0"?><Workbook>'+'<!--'.repeat(80000))).ms}}""")
    print('  ', r); assert r['text'].strip() == 'Name,Zahl\nM\u00fcller,1.5\n\u09a2\u09be\u0995\u09be,"a,b"' and r['html'], r; assert r['attack'] < 3000, 'CVE-2024-22363: a prepared table freezes the editor'

DIAGRAMS = {
    'flow': ('flowchart LR\n subgraph Haus\n A[Übersicht] -->|weiter| B{ঢাকা}\n end\n B --> C((Ende))\n classDef x fill:#f99,color:#111;\n class A x', ['Übersicht', 'ঢাকা', 'Ende']),
    'sequence': ('sequenceDiagram\n Anna->>Ben: Hallo\n Note over Ben: denkt\n Ben-->>Anna: Ja', ['Anna', 'Hallo', 'denkt']),
    'class': ('classDiagram\n Tier <|-- Hund\n Tier : +name', ['Tier', 'Hund', 'name']), 'state': ('stateDiagram-v2\n [*] --> Offen\n Offen --> Zu', ['Offen', 'Zu']),
    'er': ('erDiagram\n KUNDE ||--o{ AUFTRAG : hat', ['KUNDE', 'AUFTRAG', 'hat']), 'gantt': ('gantt\n dateFormat YYYY-MM-DD\n section Bau\n Dach :a, 2026-01-01, 5d', ['Bau', 'Dach']),
    'pie': ('pie title Kosten\n "Miete" : 60\n "Rest" : 40', ['Kosten', 'Miete', '60%']), 'git': ('gitGraph\n commit id: "eins"\n branch neu\n commit id: "zwei"', ['eins', 'neu', 'zwei']),
    'journey': ('journey\n title Tag\n section Früh\n Kaffee: 5: Ich', ['Tag', 'Kaffee']), 'mindmap': ('mindmap\n  root((Mitte))\n    Links\n    Rechts', ['Mitte', 'Links']),
    'timeline': ('timeline\n title Jahre\n 2025 : Start\n 2026 : Ziel', ['Jahre', 'Start']), 'quadrant': ('quadrantChart\n title Lage\n x-axis Wenig --> Viel\n Punkt: [0.3, 0.6]', ['Lage', 'Punkt']),
    'xy': ('xychart-beta\n title "Umsatz"\n x-axis [Jan, Feb]\n bar [3, 5]', ['Umsatz', 'Jan']), 'sankey': ('sankey-beta\n\nKohle,Strom,10\nWind,Strom,5', ['Kohle', 'Strom']),
    'block': ('block-beta\n columns 2\n a["Eins"] b["Zwei"]\n block:gruppe:2\n  c["Drei"] d["Vier"]\n end\n a --> c\n style b fill:#9cf', ['Eins', 'Zwei', 'Drei', 'Vier']),
    'packet': ('packet-beta\n 0-7: "Kopf"\n 8-15: "Rest"', ['Kopf']), 'architecture': ('architecture-beta\n group g(cloud)[Netz]\n service s(server)[Rechner] in g', ['Netz', 'Rechner'])}
def drawn(p):
    """Every kind of diagram, drawn by the Mermaid that the Markdown tool loads."""
    at = p.evaluate("async()=>{const u=performance.getEntriesByType('resource').map(e=>e.name).filter(u=>/\\/assets\\/.*\\.js$/.test(u));for(const x of u){const m=(await(await fetch(x)).text()).match(/mermaid\\.core-[\\w-]+\\.js/);if(m)return new URL(m[0],x).href}}"); assert at, 'Mermaid was not found'
    return p.evaluate("""async([at,all])=>{const m=Object.values(await import(at)).find(x=>x?.render)||(await import(at)).default;m.initialize({startOnLoad:false,theme:'neutral',deterministicIds:true,deterministicIDSeed:'x',suppressErrorRendering:true,flowchart:{curve:'basis'}});const r={};
      for(const [k,t] of Object.entries(all)){try{r[k]=(await m.render('d-'+k,t)).svg}catch(e){r[k]='ERROR '+(e?.stack||e)}}return r}""", [at, {k: v[0] for k, v in DIAGRAMS.items()}])
def diagrams(browser):
    p = tool(browser, 'markdown-to-pdf'); made = drawn(p)
    if os.getenv('FOLIO_SHOTS'): open(os.path.join(os.environ['FOLIO_SHOTS'], 'diagrams.json'), 'w').write(json.dumps(made))
    text = {k: p.evaluate("s=>new DOMParser().parseFromString(s,'text/html').body.textContent", v) for k, v in made.items()}
    wrong = {k: made[k][:300] for k, (_, words) in DIAGRAMS.items() if not made[k].startswith('<svg') or any(w not in text[k] for w in words)}; assert not wrong, wrong; print('   drawn:', *made)

def absent(browser):
    """CVE-2026-144776 is in es-toolkit's text template function. Neither it nor the rest of the old es-toolkit may be in the site."""
    site = os.path.join(os.path.dirname(__file__), '../dist-web/assets'); marks = ['__p +=', 'templateSettings', 'sourceURL=${', 'templateSource[', 'Object.getOwnPropertyDescriptor(e,Symbol.toStringTag)?.writable']
    found = [(f, m) for f in os.listdir(site) if f.endswith(('.js', '.mjs')) for m in marks if m in open(os.path.join(site, f), encoding='utf-8', errors='replace').read()]; assert not found, found

def photos(browser):
    """HEIC photos go through libheif in a worker. The picture is red, green, blue and white."""
    photo = open(os.path.join(os.path.dirname(__file__), 'data/photo.heic'), 'rb').read(); p = tool(browser, 'heic-to-pdf'); give(p, '#file-input', 'IMG_1.HEIC', photo, 'image/heic')
    with p.expect_download(timeout=60000) as d: p.locator('#process-btn').click()
    page = PdfReader(d.value.path()).pages[0]; assert (page.mediabox.width, page.mediabox.height) == (640, 480), page.mediabox
    c = browser.new_context(); q = c.new_page(); q.goto(URL + '/workspace/'); q.wait_for_function("typeof photoBitmap==='function'")
    r = q.evaluate("""async bytes=>{const make=b=>new File([new Uint8Array(b)],'a.heic',{type:'image/heic'}),b=await photoBitmap(make(bytes)),c=new OffscreenCanvas(b.width,b.height).getContext('2d');c.drawImage(b,0,0);
      const at=(x,y)=>[...c.getImageData(x,y,1,1).data],bad={};
      for(const [k,v] of Object.entries({cut:bytes.slice(0,900),empty:[],text:[...new TextEncoder().encode('no photo')],flipped:bytes.map((x,i)=>i>600&&i%7===0?x^255:x)})){const t=performance.now();try{await photoBitmap(make(v));bad[k]='read'}catch(e){bad[k]=String(e.message)}bad[k]+=' '+Math.round(performance.now()-t)+' ms'}
      return{size:[b.width,b.height],red:at(100,100),green:at(500,100),blue:at(100,400),white:at(500,400),bad}}""", list(photo)); print('  ', r)
    near = lambda a, b: all(abs(x - y) < 12 for x, y in zip(a, b, strict=False)); assert r['size'] == [640, 480] and near(r['red'], (255, 0, 0)) and near(r['green'], (0, 128, 0)) and near(r['blue'], (0, 0, 255)) and near(r['white'], (255, 255, 255)), r
    assert all(k in r['bad'] and not r['bad'][k].startswith('read') for k in ('cut', 'empty', 'text')), r

def python(browser):
    """The Python packages: MuPDF is the repaired one, and each kind of work still gives a right result."""
    c = browser.new_context(); p = c.new_page(); p.goto(URL + '/workspace/')
    r = p.evaluate("""async()=>{const at='/folio-advanced/pymupdf/',{PyMuPDF}=await import(at+'dist/index.js'),mu=new PyMuPDF({assetPath:at+'assets/'});await mu.load();
      const file=(b,n)=>new File([b],n),version=mu.pyodide.runPython('import pymupdf,fontTools;[pymupdf.VersionBind,pymupdf.VersionFitz,fontTools.version]').toJs();
      const pdf=file(await mu.htmlToPdf('<h1>Rechnung Größe</h1><table border="1"><tr><td>Apfel</td><td>12.50</td></tr><tr><td>Birne</td><td>7.00</td></tr></table>',{}),'a.pdf');
      const word=await mu.pdfToDocx(pdf),flat=await mu.rasterizePdf(pdf,{dpi:100}),small=await mu.compressPdf(pdf,{}),book=await mu.convertToPdf(file('<?xml version="1.0"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><body><section><p>Hello book</p></section></body></FictionBook>','b.fb2'),{filetype:'fb2'});
      const start=async b=>new TextDecoder().decode((await (b.blob||b).arrayBuffer()).slice(0,4)),doc=await mu.open(pdf),layer=doc.addOCG('Notes')!=null;doc.close();
      return{version,text:await mu.pdfToText(pdf),markdown:await mu.pdfToMarkdown(pdf),word:await start(word),flat:await start(flat),flatText:await mu.pdfToText(file(flat,'f.pdf')),small:await start(small),book:await mu.pdfToText(file(book,'c.pdf')),straight:JSON.stringify(Object.keys(await mu.deskewPdf(pdf,{}))),layer}}"""); print('  ', r)
    assert r['version'] == ['1.28.2', '1.28.2', '4.69.1'], r['version']; assert 'Rechnung Größe' in r['text'] and '12.50' in r['text'] and 'Rechnung Größe' in r['markdown'] and 'Birne' in r['markdown'], r
    assert r['word'].startswith('PK') and r['flat'] == r['small'] == '%PDF' and not r['flatText'].strip() and 'Hello book' in r['book'] and r['layer'], r

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        for name in sys.argv[1:] or ['csv', 'sanitizer', 'certificates', 'signing', 'chain', 'xml', 'tables', 'diagrams', 'absent', 'photos', 'python']: start = time.time(); globals()[name](browser); print('PASS', name, '%.0fs' % (time.time() - start), flush=True)
        browser.close()
