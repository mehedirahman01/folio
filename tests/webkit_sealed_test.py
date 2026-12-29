"""Encrypted sharing in Safari's rendering engine (WebKitGTK), not a substitute for an iPhone. Run under xvfb-run.
Two accounts in one browser, with a stand-in for the server inside the page: keys, sending, receiving, codes, links and keys after a reload."""
import glob, os, time
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
o = Options(); o.binary_location = glob.glob('/usr/lib/*/webkit2gtk*/MiniBrowser')[0]; o.add_argument('--automation')
d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver')); d.set_script_timeout(60)
SERVER = """const people=JSON.parse(localStorage.server||'{}'),objects=window.objects??=new Map(),sent={};const keep=()=>localStorage.server=JSON.stringify(people);
const person=w=>({id:w,handle:w,devices:Object.entries(people[w]||{}).map(([id,v])=>({id,...v,confirmations:[]}))}),as=w=>{cloudSession={user:{id:w}}};
sbCall=async(path,method,data)=>{const who=cloudSession?.user.id,f=path.split('/').pop();
 if(path.startsWith('/storage/')){const id=f;if(method==='POST'){objects.set(id,data);return {}}return objects.get(id)}
 if(f==='folio_device_keys'){(people[who]??={})[data.device_id]={seal_key:data.seal_key,sign_key:data.sign_key};keep();return {removed:false}}
 if(f==='folio_person')return person(data.handle);if(f==='folio_account_info')return {keys:person(who),devices:[]};
 if(f==='folio_begin_sealed'){sent[data.transfer_id]=who;return {object_path:who+'/'+data.transfer_id}}
 if(f==='folio_begin_link')return {object_path:who+'/link-'+data.link_id};
 if(f==='folio_receive_sealed')return {id:data.transfer_id,object_path:'x/'+data.transfer_id,from:person(sent[data.transfer_id])};return {expires_at:'2099-01-01'}};
"""
def run(body): return d.execute_async_script('const cb=arguments[0];(async()=>{' + SERVER + body + '})().then(cb,e=>cb({error:String(e.message||e)}))')
try:
    d.get(os.environ['FOLIO_URL'] + '/workspace/'); time.sleep(3); d.refresh(); time.sleep(2); d.execute_script('localStorage.removeItem("server")')
    r = run("""as('ann');await storeFile('note.txt',new Blob(['otter'],{type:'text/plain'}));await ownKeys();as('ben');await ownKeys();as('ann');
      const s=await sealedSend({path:'note.txt',recipient:'ben'});as('ben');const got=await sealedReceive({id:s.id}),text=await (await localFile(got.path)).blob.text();
      objects.set(s.id,new Blob([(await objects.get(s.id).arrayBuffer()).slice(0,-50)]));const cut=await sealedReceive({id:s.id}).catch(e=>e.message);
      const b=await personCode('ann');as('ann');const a=await personCode('ben'),k=Object.values(await getMeta('device-keys'))[0];return {path:got.path,text,cut,same:a.qr===b.qr,locked:!k.sign.extractable,key:k.sign_key}""")
    assert 'error' not in r, r; assert r['path'] == 'Received/note.txt' and r['text'] == 'otter' and 'changed or damaged' in r['cut'] and r['same'] and r['locked'], r; print('ok  keys, sending, receiving, refusal of a cut file, equal codes')
    q = run("const real=crypto.subtle.generateKey.bind(crypto.subtle);let n=0;const fail=(name,times)=>{n=0;crypto.subtle.generateKey=(...x)=>++n<=times?Promise.reject(new DOMException('x',name)):real(...x)};fail('OperationError',2);const k=(await signingKeys()).privateKey.type,tries=n;fail('NotSupportedError',99);const old=await signingKeys().catch(e=>e.message);const once=n;fail('OperationError',99);const never=await signingKeys().catch(e=>e.message);return {k,tries,old,once,never,last:n}")
    assert q['k'] == 'private' and q['tries'] == 3 and 'too old' in q['old'] and q['once'] == 1 and 'too old' in q['never'] and q['last'] == 5, q; print('ok  a key that fails by chance is made again, an old browser is told at once')
    d.refresh(); time.sleep(2); r2 = run("as('ann');const k=await ownKeys();return {key:k.sign_key,works:await signedBy(k.sign_key,await signText(k,'x'),'x')}"); assert r2 == {'key': r['key'], 'works': True}, r2; print('ok  the keys are still there after opening Folio again')
    r = run("""as('ann');const m=await qrPicture('FOLIO1:x'),c=document.createElement('canvas');c.width=c.height=m.length*8;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.width);x.fillStyle='#000';m.forEach((r,i)=>r.forEach((o,j)=>o&&x.fillRect(j*8,i*8,8,8)));
      const l=await sealedLink({path:'note.txt',hours:1,opens:1,password:'long enough'}),[id,key]=l.url.split('#open=')[1].split('.'),sealed=[...objects.values()].pop(),inner=await decryptWith(KEY_START+key.toUpperCase(),sealed),link={id:id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5')};
      const wrong=await unlockLink(link,inner,'wrong one').catch(e=>e.message),right=await unlockLink(link,inner,'long enough');return {qr:await qrFromPhoto(await canvasBlob(c)),wrong,text:await right.blob.text()}""")
    assert r == {'qr': 'FOLIO1:x', 'wrong': 'That password is not right.', 'text': 'otter'}, r; print('ok  codes as pictures, links with a password')
finally: d.quit()
