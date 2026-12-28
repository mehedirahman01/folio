"""The screen side of the desktop app, in Chromium with a stand-in for the native part, which keeps "files of the computer" in the page.
The native part has its own tests: cargo test in apps/desktop. What only real Macs and Windows computers show is not covered. Usage: desktop_test.py [opening|saving|closing|printing|folder|chance|signing ...]"""
import hashlib, io, json, os, sys, time
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright
URL = os.environ.get('FOLIO_URL', 'http://127.0.0.1:8788').rstrip('/'); CODE = {n: (Path(__file__).resolve().parent.parent / 'apps/desktop' / n).read_text(encoding='utf-8') for n in ('desktop.js', 'folder.js')}
NATIVE = '''(()=>{const disk=new Map(),links=new Map(),seen=new Map();let waiting=[],last=0,time=0;
 const put=(name,data)=>disk.set(name,{data:new Uint8Array(data),time:++time}),idOf=name=>{for(const [i,n] of links)if(n===name)return i;links.set(++last,name);return last};
 const file=name=>{const id=idOf(name),d=disk.get(name);return {id,name,size:d.data.length,changed:seen.get(id)!==d.time}};
 const name=h=>new TextDecoder().decode(new Uint8Array(h.match(/../g).map(x=>parseInt(x,16))));
 const say={trial:()=>({test:false}),choose:()=>window.fake.pick.map(file),arrived:()=>[waiting.splice(0).map(file),[]],
  read:({id})=>{const d=disk.get(links.get(id));seen.set(id,d.time);return d.data.slice().buffer},
  save:(data,{headers})=>{const n=name(headers.name);window.fake.saved.push(n);if(window.fake.cancel)return null;put(n,data);const id=idOf(n);seen.set(id,time);return id},
  update:(data,{headers})=>{const id=+headers.id,n=links.get(id),d=disk.get(n);window.fake.updates++;if(!d)return 'gone';if(headers.over!=='yes'&&seen.get(id)!==d.time)return 'changed';put(n,data);seen.set(id,time);return 'saved'},
  leave:({now})=>{window.fake.left.push(now)},print:()=>{window.fake.prints=(window.fake.prints||0)+1},returned:()=>{const a=window.fake.answer;window.fake.answer=null;return a}};
 /* The chosen folder: names that begin with "F/". */
 const inF=n=>n.startsWith('F/')&&!n.startsWith('F/Folio Trash/'),free=n=>{if(!disk.has(n))return n;for(let i=2;;i++){const m=n.replace(/([.][^.]*)?$/,x=>' ('+i+')'+x);if(!disk.has(m))return m}},rename=(id,to)=>{const n=links.get(id),t=free('F/'+to);if(!disk.has(n))throw 'Gone';disk.set(t,disk.get(n));disk.delete(n);links.set(id,t)};
 Object.assign(say,{folder:()=>{const s=window.fake.folder;if(s==='away')throw 'Your Folio folder is not there.';if(!s)return null;window.fake.looks++;const files=[...disk.keys()].filter(inF).map(n=>{const f=file(n);return {id:f.id,path:n.slice(2),size:f.size,changed:f.changed,fresh:window.fake.fresh.includes(n)}});return {name:'Folio',files,outside:[...links].filter(([,n])=>!n.startsWith('F/')).map(([i])=>i),too_large:[]}},
  folder_choose:()=>{window.fake.folder='here';return true},folder_leave:()=>{window.fake.folder=null},folder_new:(data,{headers})=>{const n=free('F/'+name(headers.name));put(n,data);const id=idOf(n);seen.set(id,time);return id},folder_move:({id,path})=>rename(id,path),folder_away:({id})=>{rename(id,'Folio Trash/'+links.get(id).split('/').pop());links.delete(id)}});
 window.fake={folder:null,looks:0,fresh:[],pick:[],saved:[],left:[],updates:0,cancel:false,put,disk,arrive:(...names)=>{waiting.push(...names);window.desktopMenu('arrived')}};
 window.__TAURI_INTERNALS__={invoke:async(c,data,o)=>{if(!say[c])throw 'Unknown command '+c;return say[c](data,o)}}})()'''
def ok(text): print('ok  ' + text, flush=True)

def word(text):
    import docx
    d = docx.Document(); d.add_paragraph(text); out = io.BytesIO(); d.save(out); return list(out.getvalue())
def pdf():
    from pypdf import PdfWriter
    w = PdfWriter(); w.add_blank_page(300, 400); out = io.BytesIO(); w.write(out); return list(out.getvalue())

def start(browser, wide=1280):
    # The page with the app's script at its end, as prepare.py builds it.
    c = browser.new_context(viewport={'width': wide, 'height': 800}, locale='en-GB', service_workers='block'); c.add_init_script('if(top===window)' + NATIVE); p = c.new_page(); p.set_default_timeout(60000); p.errors = []; p.on('pageerror', lambda e: p.errors.append(str(e)))
    def page(route): r = route.fetch(); route.fulfill(response=r, body=r.text().replace('</body>', '<script src="/workspace/desktop.js" defer></script><script src="/workspace/folder.js" defer></script></body>'))
    c.route('**/workspace/', page); [c.route('**/workspace/' + n, lambda r: r.fulfill(body=CODE[r.request.url.split('/')[-1]], content_type='text/javascript')) for n in CODE]; p.goto(URL + '/workspace/'); p.wait_for_function("typeof folderSheet==='function'"); return c, p
def done(c, p): assert not p.errors, p.errors; c.close()
def editing(p): p.wait_for_function("document.querySelector('.office-editor')?.dataset.opened===''&&!document.querySelector('.office-wait')&&!!editorInside(document.querySelector('.office-editor iframe'),'DOCX')?.api"); p.wait_for_timeout(1500)
def typing(p, text): p.evaluate("t=>editorInside(document.querySelector('.office-editor iframe'),'DOCX').api.asc_enterText([...t].map(c=>c.codePointAt(0)))", text); p.wait_for_timeout(600)
def on_disk(p, name):
    import docx
    return ' '.join(x.text for x in docx.Document(io.BytesIO(bytes(p.evaluate('n=>[...fake.disk.get(n).data]', name)))).paragraphs)

def opening(browser):
    c, p = start(browser); p.evaluate("d=>{fake.put('Bill.pdf',d);fake.put('b.pdf',d);fake.arrive('Bill.pdf')}", pdf()); p.locator('#document-preview[open]').wait_for(); ok('a PDF opened from the computer is shown')
    p.keyboard.press('Escape'); p.locator('#document-preview').wait_for(state='hidden'); p.evaluate("fake.arrive('Bill.pdf')"); p.locator('#document-preview[open]').wait_for(); assert p.evaluate('state.files.map(f=>f.name)') == ['Bill.pdf']; ok('opening it again shows the same file and makes no second one')
    p.keyboard.press('Escape'); p.locator('#document-preview').wait_for(state='hidden'); p.evaluate("d=>{fake.put('Bill.pdf',[...d,10]);fake.arrive('Bill.pdf')}", pdf()); p.locator('#document-preview[open]').wait_for(); assert p.evaluate("(async()=>[(await localFile('Bill.pdf')).blob.size,(await fileVersions('Bill.pdf')).length,state.files.length])()") == [len(pdf()) + 1, 1, 1]; ok('changed by another program: the new content is shown, the old one stays under earlier versions')
    p.evaluate("d=>{fake.put('Next.pdf',d);fake.arrive('Next.pdf')}", pdf()); p.locator('#document-preview[open]').get_by_text('Next.pdf').first.wait_for(); assert p.locator('dialog[open]').count() == 1; ok('the next file takes the place of one that was only looked at')
    p.keyboard.press('Escape'); p.locator('#document-preview').wait_for(state='hidden'); p.evaluate("fake.pick=['Bill.pdf','b.pdf'];desktopMenu('open')"); p.wait_for_function("state.files.length===3&&current==='library'"); ok('two files at once are added and listed')
    p.evaluate("desktopMenu('home')"); p.wait_for_function("current==='home'"); p.evaluate("desktopMenu('about')"); p.get_by_text('About Folio').first.wait_for(); ok('the menu leads to the pages'); done(c, p)

def saving(browser):
    c, p = start(browser); p.evaluate("d=>{fake.put('Letter.docx',d);fake.arrive('Letter.docx')}", word('Hallo')); editing(p); typing(p, 'Neu '); p.evaluate("desktopMenu('save')"); p.wait_for_function('fake.updates===1'); p.wait_for_function("document.querySelector('.office-save').textContent==='Saved'"); t = on_disk(p, 'Letter.docx'); assert 'Neu' in t and 'Hallo' in t, t; ok('a Word file opens in the editor, and saving changes the file on the computer')
    p.evaluate("d=>fake.put('Letter.docx',d)", word('From elsewhere')); typing(p, 'Zwei '); p.evaluate("desktopMenu('save')"); ask = p.get_by_role('dialog', name='Changed in another program'); ask.wait_for(); assert on_disk(p, 'Letter.docx') == 'From elsewhere'; ok('what another program wrote is not replaced without asking')
    ask.get_by_role('button', name='Replace the other version').click(); ask.wait_for(state='hidden'); p.wait_for_function('fake.updates===3'); p.wait_for_timeout(300); assert 'Zwei' in on_disk(p, 'Letter.docx'); ok('after the answer it is')
    p.evaluate("desktopMenu('copy')"); p.wait_for_function("fake.saved.includes('Letter.docx')"); ok('a copy can be saved')
    p.evaluate("fake.disk.delete('Letter.docx')"); typing(p, 'Drei '); p.evaluate("desktopMenu('save')"); p.get_by_text('was moved or deleted').wait_for(); assert p.evaluate("(async()=>(await getStore('files','Letter.docx')).link===undefined)()"); ok('a deleted original is not brought back, the work stays in Folio')
    p.evaluate("(async()=>{fake.put('x.pdf',[1,2]);const id=(await __TAURI_INTERNALS__.invoke('choose',fake.pick=['x.pdf']))[0].id;await storeFile('x.pdf',new Blob([1]));await setLink('x.pdf',id);await localManage(new URLSearchParams({action:'move',path:'x.pdf',dest:'y.pdf'}));await localManage(new URLSearchParams({action:'duplicate',path:'y.pdf'}));window.links=[await linkOf('y.pdf')===id,await linkOf('y (2).pdf')]})()"); assert p.evaluate('links.map(x=>x??null)') == [True, None]; ok('a renamed file keeps its original, a duplicate has none'); done(c, p)

def closing(browser):
    c, p = start(browser); p.evaluate("desktopMenu('close')"); p.wait_for_function('fake.left.join()==="false,true"'); ok('nothing open: Folio closes')
    p.evaluate("d=>{fake.left=[];fake.put('Letter.docx',d);fake.arrive('Letter.docx')}", word('Hallo')); editing(p); typing(p, 'Schluss '); p.evaluate("desktopMenu('close')"); p.wait_for_function('fake.left.includes(true)'); assert 'Schluss' in on_disk(p, 'Letter.docx'); ok('closing in the middle of a document saves it first'); done(c, p)
    c, p = start(browser); p.evaluate("show('tools');openTool('compare-pdfs','Compare PDFs');addOutput({name:'r.pdf',blob:new Blob(['x'])});desktopMenu('close')"); ask = p.get_by_role('dialog', name='Close without saving?'); ask.wait_for(); assert p.evaluate('fake.left') == [False]; ask.get_by_role('button', name='Stay').click(); ask.wait_for(state='hidden'); assert p.evaluate('outputs.length') == 1; ok('an unsaved result asks, and staying keeps it')
    p.evaluate("desktopMenu('copy')"); p.wait_for_function("fake.saved.join()==='r.pdf'"); ok('a result can be saved to the computer'); done(c, p)

def printed(p, name):
    p.wait_for_function(f'(fake.prints||0)==={name}', timeout=150000)
    from pypdf import PdfReader
    return PdfReader(io.BytesIO(p.pdf(prefer_css_page_size=True, format='A4', print_background=True)))
def printing(browser):
    """What reaches the paper is looked at by printing to a PDF. Real print windows are not covered."""
    from pypdf import PdfWriter
    w = PdfWriter(); w.add_blank_page(595, 842); w.add_blank_page(842, 595); w.add_blank_page(300, 400); out = io.BytesIO(); w.write(out)
    c, p = start(browser); p.evaluate("desktopMenu('print')"); p.get_by_text('Open a file first').wait_for(); assert not p.evaluate('fake.prints'); ok('nothing open, nothing printed')
    p.evaluate("d=>{fake.put('Three.pdf',d);fake.arrive('Three.pdf')}", list(out.getvalue())); p.locator('#document-preview[open]').wait_for(); p.evaluate("desktopMenu('print');desktopMenu('print')")
    paper = printed(p, 1); assert len(paper.pages) == 3 and not ''.join(x.extract_text() for x in paper.pages).strip(), len(paper.pages); ok('a PDF of three pages gives three sheets and nothing of the screen')
    assert not p.locator('#print-pages').is_visible() and p.locator('#document-preview').is_visible(); p.keyboard.press('Escape')
    p.evaluate("d=>{fake.put('Letter.docx',d);fake.arrive('Letter.docx')}", word('Hallo')); editing(p); typing(p, 'Druck ')
    # The converter's large files are in the app, not in this test's site. That the app converts is part of its own test on real computers.
    p.evaluate("()=>{officeBytes=async f=>{fake.converted=[f.name,f.size];const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();d.addPage([595,842]).drawText('Druck Hallo',{x:60,y:700,size:40});return new Blob([await d.save()])}}"); p.evaluate("desktopMenu('print')"); paper = printed(p, 2); assert len(paper.pages) == 1 and 'Druck' in on_disk(p, 'Letter.docx')
    dark = p.evaluate("""async()=>{const i=document.querySelector('#print-pages img'),c=el('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,c.width,c.height).data.filter((v,n)=>n%4===0&&v<90).length}"""); assert dark > 300 and p.evaluate('fake.converted')[0] == 'Letter.docx', dark; ok('an open letter is saved, handed to the converter and printed'); done(c, p)

MATCH = """(()=>{window.txt=s=>[...new TextEncoder().encode(s)];window.onDisk=()=>Object.fromEntries([...fake.disk].map(([n,d])=>[n,new TextDecoder().decode(d.data)]));
 window.inFolio=async()=>Object.fromEntries(await Promise.all((await listStore('files')).map(async r=>[r.path,await (await localFile(r.path)).blob.text()])));
 window.match=async()=>{for(let i=0;i<4;i++){while(folderBusy)await new Promise(r=>setTimeout(r,20));folderMissing.forEach((v,k)=>folderMissing.set(k,1));await matchFolder()}while(folderBusy)await new Promise(r=>setTimeout(r,20))};
 window.write=(p,t)=>replaceFile(p,new Blob([t]),true);window.act=(action,path,dest='')=>localManage(new URLSearchParams({action,path,dest}))})()"""
def folder(browser):
    """The chosen folder and Folio match, whichever side changes, and nothing gets lost."""
    c, p = start(browser); p.evaluate(MATCH); both = lambda: (p.evaluate('onDisk()'), p.evaluate('inFolio()'))
    p.evaluate("(async()=>{await storeFile('a.txt',new Blob(['a1']));fake.put('F/sub/b.txt',txt('b1'));fake.put('F/same.txt',txt('same'));await storeFile('same.txt',new Blob(['same']));fake.put('Desk.txt',txt('desk'));fake.arrive('Desk.txt')})()"); p.wait_for_function("state.files.some(f=>f.name==='Desk.txt')"); p.wait_for_timeout(500); p.evaluate('closePreview()')
    p.evaluate("desktopMenu('folder')"); p.get_by_role('button', name='Choose a folder').click(); p.get_by_text('Your files are in the folder now').wait_for(); p.evaluate('match()'); disk, inside = both()
    assert disk == {'F/a.txt': 'a1', 'F/sub/b.txt': 'b1', 'F/same.txt': 'same', 'Desk.txt': 'desk'} and inside == {'a.txt': 'a1', 'sub/b.txt': 'b1', 'same.txt': 'same', 'Desk.txt': 'desk'}, both(); ok('both sides have everything once, and a file from another place stays there')
    p.evaluate("(async()=>{fake.put('F/sub/b.txt',txt('b2'));await write('a.txt','a2');await match()})()"); disk, inside = both(); assert disk['F/a.txt'] == 'a2' and inside['sub/b.txt'] == 'b2' and p.evaluate("(async()=>(await fileVersions('sub/b.txt')).length)()") == 1; ok('changes go both ways, and Folio keeps the version before')
    p.evaluate("(async()=>{fake.put('F/a.txt',txt('from Word'));const r=await getStore('files','a.txt');await plainReplace('a.txt',new Blob(['from Folio']),true);await match()})()"); disk, inside = both(); assert inside['a.txt'] == 'from Folio' == disk['F/a.txt'] and inside['a (from the folder).txt'] == 'from Word' == disk['F/a (from the folder).txt'], both(); ok('changed on both sides: both are kept')
    p.evaluate("(async()=>{await act('move','a.txt','New.txt');fake.disk.set('F/other/c.txt',fake.disk.get('F/sub/b.txt'));fake.disk.delete('F/sub/b.txt');await match()})()"); disk, inside = both(); assert 'F/New.txt' in disk and 'F/a.txt' not in disk and inside['other/c.txt'] == 'b2' and 'sub/b.txt' not in inside and p.evaluate("(async()=>(await fileVersions('other/c.txt')).length)()") == 1, both(); ok('new names and places go both ways, with the earlier versions')
    trash = p.evaluate("(async()=>{const {id}=await act('trash','New.txt');await match();return id})()"); disk, inside = both(); assert disk['F/Folio Trash/New.txt'] == 'from Folio' and 'F/New.txt' not in disk
    p.evaluate("async id=>{await localManage(new URLSearchParams({action:'restore',id}));await match()}", trash); disk, inside = both(); assert disk['F/New.txt'] == 'from Folio' == inside['New.txt']; ok('deleted in Folio: the file goes to Folio Trash, and restoring brings it back')
    p.evaluate("(async()=>{fake.disk.delete('F/New.txt');await matchFolder()})()"); assert 'New.txt' in both()[1]; p.evaluate('match()'); disk, inside = both(); assert 'New.txt' not in inside and 'F/New.txt' not in disk and p.evaluate("(async()=>(await listStore('trash')).some(x=>x.path==='New.txt'))()"); ok('deleted in the folder: not at once, then into the trash')
    before = both(); p.evaluate("(async()=>{fake.folder='away';await match()})()"); assert both() == before; p.evaluate("fake.folder='here'"); ok('a folder that is not there changes nothing')
    p.evaluate("(async()=>{for(let i=0;i<9;i++)await storeFile('m'+i+'.txt',new Blob(['m'+i]));await match();for(const n of [...fake.disk.keys()])if(n.startsWith('F/m'))fake.disk.delete(n);match()})()"); p.get_by_role('button', name='Put them back').click(); p.wait_for_function("fake.disk.has('F/m8.txt')&&fake.disk.has('F/m0.txt')"); assert 'm3.txt' in both()[1]; ok('many missing files: Folio asks, and can put them back')
    p.evaluate("(async()=>{await match();const all=IDBObjectStore.prototype.getAll;window.reads=0;IDBObjectStore.prototype.getAll=function(...a){if(this.name==='files')reads++;return all.apply(this,a)}})()"); p.wait_for_timeout(2500); p.evaluate("(async()=>{reads=0;fake.looks=0;for(let i=0;i<3;i++)await matchFolder()})()"); assert p.evaluate('[fake.looks,reads]') == [3, 0], p.evaluate('[fake.looks,reads]'); ok('nothing changed: the library is not read again')
    before = both(); p.evaluate("desktopMenu('folder')"); p.get_by_role('button', name='Stop using the folder').click(); p.get_by_text('stay in both places').wait_for(); p.evaluate("(async()=>{await write('m1.txt','only here');await match()})()"); disk, inside = both(); assert disk == before[0] and inside['m1.txt'] == 'only here'; ok('stopping leaves everything where it is'); done(c, p)

def chance(browser):
    """Hundreds of random changes on both sides. Whatever a person has written and not replaced themselves must be somewhere at the end."""
    c, p = start(browser); p.evaluate(MATCH); seed = int(os.getenv('FOLIO_SEED', time.time())); print('   seed', seed)
    lost = p.evaluate("""async seed=>{let s=seed%2147483647||1,n=0;const rnd=k=>(s=s*48271%2147483647)%k,pick=a=>a[rnd(a.length)],live=new Set(),fresh=()=>{const t='text '+ ++n;live.add(t);return t},names=['a.txt','b.txt','x/a.txt','x/c.txt','y/d.txt'];
      fake.folder='here';await match();
      for(let i=0;i<400;i++){const disk=onDisk(),there=Object.keys(disk).filter(k=>k.startsWith('F/')&&!k.startsWith('F/Folio Trash/')),here=await inFolio(),mine=Object.keys(here),name=pick(names);
       switch(rnd(9)){
        case 0:if(!disk['F/'+name])fake.put('F/'+name,txt(fresh()));break;
        case 1:if(there.length){const k=pick(there);live.delete(disk[k]);fake.put(k,txt(fresh()))}break;
        case 2:if(there.length){const k=pick(there);live.delete(disk[k]);fake.disk.delete(k)}break;
        case 3:if(there.length&&!disk['F/z/'+name]){const k=pick(there);fake.disk.set('F/z/'+name,fake.disk.get(k));fake.disk.delete(k)}break;
        case 4:await storeFile(name,new Blob([fresh()]),true);break;
        case 5:if(mine.length){const k=pick(mine);live.delete(here[k]);await plainReplace(k,new Blob([fresh()]),true)}break;
        case 6:if(mine.length)await act('trash',pick(mine));break;
        case 7:if(mine.length)await act('move',pick(mine),pick(mine).replace(/[^/]*$/,'')+'n'+i+'.txt');break;
        case 8:if(rnd(3)===0)await match();else await matchFolder()}
       if(folderAsking){document.querySelector('.ask-sheet button.secondary').click();await new Promise(r=>setTimeout(r,300))}}
      await match();await match();const left=new Set(Object.values(onDisk()));for(const r of [...await listStore('files'),...await listStore('trash')])for(const v of [r,...(r.versions||[])])left.add(await (v.blob||new Blob([v.data])).text());
      const disk=onDisk(),inside=await inFolio(),d=Object.entries(disk).filter(([k])=>k.startsWith('F/')&&!k.startsWith('F/Folio Trash/')).map(x=>x[1]).sort(),f=Object.values(inside).sort();
      return {lost:[...live].filter(t=>!left.has(t)),live:live.size,same:d.join()===f.join(),d,f,trouble:[...folderTrouble]}}""", seed)
    assert not lost['lost'] and lost['same'] and not lost['trouble'], (seed, lost); ok(f"400 random changes: {lost['live']} texts all still there, both sides equal"); done(c, p)

def signing(browser):
    """Google opens in the person's own browser: the app's window stays where it is, and only the answer comes back."""
    c, p = start(browser); base = json.loads(c.request.get(URL + '/cloud-config.json').text())['url']; asked, calls, linked = [], [], []
    def google(route): asked.append(parse_qs(urlparse(route.request.url).query)); route.fulfill(status=204)  # what the native part does: the window doesn't move
    def server(route):
        q = route.request; u = urlparse(q.url); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'}; body = q.post_data_json if q.method == 'POST' and q.post_data else {}; calls.append((u.path, body)); send = lambda d, status=200: route.fulfill(status=status, headers=H, content_type='application/json', body=json.dumps(d))
        if q.method == 'OPTIONS': return route.fulfill(status=204, headers=H)
        if u.path == '/auth/v1/token': return send({'access_token': 'at', 'refresh_token': 'rt', 'expires_in': 3600, 'user': {'id': 'nora', 'email': 'nora@example.com', 'user_metadata': {}}}) if hashlib.sha256(body['nonce'].encode()).hexdigest() == asked[-1]['nonce'][0] else send({'msg': 'bad nonce'}, 400)
        if u.path == '/auth/v1/settings': return send({'external': {'google': True}})
        if u.path == '/rest/v1/rpc/folio_account_info': return send({'handle': 'nora'})
        if u.path == '/functions/v1/drive':
            if body['action'] == 'complete': linked.append(body); return send({'connected': True})
            return send({'connected': bool(linked)} if body['action'] == 'status' else {'url': 'https://accounts.google.com/o/oauth2/v2/auth?state=drive.0123456789abcdef01234'} if body['action'] == 'connect' else {'error': 'no'}, 200 if body['action'] in ('status', 'connect') else 400)
        send({} if 'rpc' in u.path else [])
    c.route(base + '/**', server); c.route('https://accounts.google.com/**', google); c.route('**/cloud-config.json', lambda r: r.fulfill(json={'url': base, 'anon_key': 'sb_publishable_test', 'google_client_id': 'test.apps'})); p.reload(); p.wait_for_function("typeof desktopMenu==='function'")
    p.evaluate("show('account')"); p.get_by_role('button', name='Continue with Google').click()
    while not asked: p.wait_for_timeout(100)
    p.wait_for_timeout(500); assert asked[0]['redirect_uri'] == [URL + '/workspace/'] and p.evaluate("typeof desktopMenu==='function'&&current") == 'account'; ok('Google is asked with the app\'s own address, and the window stays')
    p.evaluate("s=>{fake.answer='id_token=google-says-nora&state='+encodeURIComponent(s);desktopMenu('returned')}", asked[0]['state'][0]); p.get_by_text('nora@example.com').first.wait_for(); assert [b['id_token'] for n, b in calls if n == '/auth/v1/token'] == ['google-says-nora']; ok('the answer signs the person in')
    p.get_by_role('button', name='Connect Google Drive').first.click()
    while len(asked) < 2: p.wait_for_timeout(100)
    p.evaluate("()=>{fake.answer='code=c1&state=drive.0123456789abcdef01234';desktopMenu('returned')}"); p.get_by_text('Google Drive connected').first.wait_for(); assert linked[0]['code'] == 'c1' and linked[0]['state'].startswith('drive.'); ok('Drive is connected the same way')
    assert p.evaluate('siteAddress') == 'https://foliospace.pages.dev'; ok('links for other people lead to the website'); done(c, p)

if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        for name in sys.argv[1:] or ['opening', 'saving', 'closing', 'printing', 'folder', 'chance', 'signing']: t = time.time(); globals()[name](b); print(f'PASS {name} {time.time() - t:.0f}s', flush=True)
