/* Encrypted sharing. A file is packed, signed and encrypted here, before anything is sent, and opened only on the other device.
   The encryption is the age format through its author's library (vendor/repaired/age-encryption); signatures are Ed25519 from the
   browser. Nothing in this file is a cipher of our own. If a step fails, nothing is sent or saved: there is no way around it. */
/* A link with a key in it. The key leaves the address bar first of all and is kept in memory only. */
let arrivedLink=null;
const LINK=/^#open=([a-f0-9]{32})\.([a-z0-9]{40,120})$/;
function takeLink(){const m=LINK.exec(location.hash);if(!location.hash.startsWith('#open='))return false;history.replaceState(null,'',location.pathname+location.search);arrivedLink=m?{id:m[1].replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5'),key:m[2]}:{broken:true};return true}
takeLink();window.addEventListener('hashchange',()=>{if(takeLink())linkSheet()});

const text8=new TextEncoder(),plain8=new TextDecoder('utf-8',{fatal:true}),AGE_START='age-encryption.org/v1\n',KEY_START='AGE-SECRET-KEY-PQ-1';
const hexOf=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),digest=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',typeof data==='string'?text8.encode(data):data));
const unbase64url=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
let agePromise=null;
const ageModule=()=>agePromise??=import('/workspace/age.js').catch(e=>{agePromise=null;throw Error('The encryption could not be loaded. Connect to the internet and open Folio again.')});
const tooOld=()=>Error('This browser is too old for encrypted sharing. Update it, then try again.');
/* WebKit on Linux fails at about 1 key in 115 for no reason that concerns the person (measured 2026-12-29); each try makes a new random key. An old browser doesn't know the kind of key at all. */
async function signingKeys(){for(let i=0;;i++)try{return await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])}catch(e){if(e?.name!=='OperationError'||i>=4)throw tooOld()}}
const signText=async(k,text)=>base64url(new Uint8Array(await crypto.subtle.sign('Ed25519',k.sign,text8.encode(text))));
async function signedBy(sign_key,signature,text){try{return await crypto.subtle.verify('Ed25519',await crypto.subtle.importKey('raw',unbase64url(sign_key),'Ed25519',false,['verify']),unbase64url(signature),text8.encode(text))}catch{return false}}

/* ---- the keys of this device, one set per account ---- */
/* now: ask the server at once whether this device still belongs to the account. Otherwise twice a day is enough. */
async function ownKeys(now){
 if(!cloudSession)throw Error('Sign in first');const me=cloudSession.user.id;
 const keys=await withLock('folio-keys',async()=>{
  const all=await getMeta('device-keys')||{};let k=all[me];
  if(!k){
   const {generateHybridIdentity,identityToRecipient}=await ageModule(),pair=await signingKeys();
   const secret=await generateHybridIdentity();k={device:await getMeta('device_id')||crypto.randomUUID(),secret,seal_key:await identityToRecipient(secret),sign:pair.privateKey,sign_key:base64url(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey))),told:0};
   all[me]=k;await saveMeta('device-keys',all);await saveMeta('device_id',k.device);navigator.storage?.persist?.().catch(()=>{})
  }
  if(now||Date.now()-k.told>12*3600000){
   const tell=()=>rpc('folio_device_keys',{device_id:k.device,device_label:deviceLabel(),seal_key:k.seal_key,sign_key:k.sign_key});let r;
   try{r=await tell()}catch(e){if(!/keys of a device cannot change/.test(e.message))throw e;k.device=crypto.randomUUID();await saveMeta('device_id',k.device);r=await tell()}
   if(r.removed){delete all[me];await saveMeta('device-keys',all);await saveMeta('device_id',null);return null}
   k.told=Date.now();await saveMeta('device-keys',all)
  }
  return k
 });
 if(!keys){await dropSession();throw Error('This device was removed from your account. Sign in again to use it.')}
 return keys
}
async function forgetKeys(me){await withLock('folio-keys',async()=>{for(const store of ['device-keys','known-people']){const all=await getMeta(store)||{};delete all[me];await saveMeta(store,all)}})}
function deviceLabel(){const ua=navigator.userAgent,p=navigator.platform||'',on=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)||/Mac/.test(p)&&navigator.maxTouchPoints>1?'iPad':/Android/.test(ua)?'Android':/Mac/.test(p)?'Mac':/Win/.test(p)?'Windows':/Linux/.test(p)?'Linux':'Device',by=/Edg\//.test(ua)?'Edge':/Firefox\/|FxiOS/.test(ua)?'Firefox':/Chrome\/|CriOS/.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'browser';return on+' · '+by}

/* ---- people and their devices ----
   Folio remembers the devices of everyone it has exchanged files with. A device it does not know is only accepted without a question
   if one it does know has signed for it. */
const deviceMark=async(person,d)=>hexOf(await digest(['folio-device-v1',person,d.seal_key,d.sign_key].join('\n')));
const confirmText=(person,mark)=>['folio-confirm-v1',person,mark].join('\n');
const peopleOf=async()=>(await getMeta('known-people')||{})[cloudSession.user.id]||{};
const changePeople=fn=>withLock('folio-people',async()=>{const all=await getMeta('known-people')||{},mine=all[cloudSession.user.id]??={};fn(mine);await saveMeta('known-people',all)});
async function assess(person,own){
 const people=await peopleOf(),known=people[person.id],devices=[];for(const d of person.devices)devices.push({...d,mark:await deviceMark(person.id,d)});
 const trusted=new Set(own?[own.sign_key]:[]),signs=new Set(trusted);for(const [mark,x] of Object.entries(known?.devices||{})){trusted.add(mark);signs.add(x.sign_key)}
 if(own)trusted.add(await deviceMark(person.id,own));
 for(let more=true;more;){more=false;for(const d of devices)if(!trusted.has(d.mark))for(const c of d.confirmations)if(signs.has(c.by)&&await signedBy(c.by,c.signature,confirmText(person.id,d.mark))){trusted.add(d.mark);signs.add(d.sign_key);more=true;break}}
 for(const d of devices)d.trusted=trusted.has(d.mark);
 const fresh=devices.filter(d=>!d.trusted).map(d=>d.mark),was=known?null:Object.values(people).find(p=>p.handle===person.handle);
 const state=!devices.length?'none':was?(was.checked?'blocked':'other'):!known?'first':!fresh.length?'ready':known.checked?'blocked':'new-device';
 return {state,checked:!!known?.checked,devices,fresh,handle:person.handle,id:person.id}
}
/* Called only once the person has agreed, or when there was nothing to ask. */
const remember=(who,checked)=>changePeople(mine=>{
 for(const [id,p] of Object.entries(mine))if(id!==who.id&&p.handle===who.handle)p.handle=null;
 const p=mine[who.id]??={devices:{}};p.handle=who.handle;if(checked!==undefined)p.checked=checked;for(const d of who.devices)p.devices[d.mark]={sign_key:d.sign_key}
});
const personOf=handle=>rpc('folio_person',{handle:String(handle).trim().toLowerCase().replace(/^@/,'')});
/* What the person said yes to has to be what is there now. */
const agreed=(who,accept)=>who.state==='first'||who.state==='ready'||['new-device','other'].includes(who.state)&&who.fresh.every(m=>(accept||[]).includes(m));
const question=who=>({ask:who.state,handle:who.handle,fresh:who.fresh});

/* ---- the package: name, type and contents together, signed, and padded so that its size says little ---- */
function padded(n){n=Math.max(n,16384);const e=Math.floor(Math.log2(n)),step=2**Math.max(0,e-Math.floor(Math.log2(e))-1);return Math.ceil(n/step)*step}
async function pack(blob,info,own){
 const bytes=new Uint8Array(await blob.arrayBuffer()),text=JSON.stringify({v:1,...info,type:blob.type||'',size:bytes.length,hash:hexOf(await digest(bytes))});
 const head=text8.encode(JSON.stringify({info:text,...(own?{by:own.sign_key,signature:await signText(own,'folio-file-v1\n'+text)}:{})})),out=new Uint8Array(padded(4+head.length+bytes.length));
 new DataView(out.buffer).setUint32(0,head.length);out.set(head,4);out.set(bytes,4+head.length);return out
}
const damaged=()=>Error('This file was changed or damaged on the way. It was not saved.');
async function unpack(bytes){
 try{
  const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);if(n>65536)throw 0;const head=JSON.parse(plain8.decode(bytes.subarray(4,4+n))),info=JSON.parse(head.info);
  if(info.v!==1||typeof info.name!=='string'||!Number.isSafeInteger(info.size)||info.size<0||4+n+info.size>bytes.length)throw 0;
  const data=bytes.subarray(4+n,4+n+info.size);if(hexOf(await digest(data))!==info.hash)throw 0;
  return {info,head,name:safeName(info.name),blob:new Blob([data],{type:harmlessType(info.type)})}
 }catch{throw damaged()}
}
/* The type comes from someone else, so nothing that a browser would run as a page is let through. */
const harmlessType=t=>/^(?:image\/(?:png|jpeg|gif|webp|heic|heif|tiff|bmp|avif)|application\/(?:pdf|zip|rtf|msword|vnd\.(?:ms-|openxmlformats-|oasis\.)[\w.-]+)|text\/(?:plain|csv|markdown))$/.test(t)?t:'';
async function encryptFor(recipients,bytes){const {Encrypter}=await ageModule(),e=new Encrypter();if(!recipients.length)throw Error('There is no device to encrypt for. Nothing was sent.');recipients.forEach(r=>e.addRecipient(r));return new Blob([await e.encrypt(bytes)])}
async function decryptWith(secret,blob){const {Decrypter}=await ageModule(),d=new Decrypter();d.addIdentity(secret);return d.decrypt(new Uint8Array(await blob.arrayBuffer()))}

/* ---- to another Folio user ---- */
const storagePath=p=>p.split('/').map(encodeURIComponent).join('/');
const uploadPackage=(path,blob)=>sbCall('/storage/v1/object/folio-transfers/'+storagePath(path),'POST',blob,false,{'Content-Type':'application/octet-stream','x-upsert':'false'});
const removePackage=path=>sbCall('/storage/v1/object/folio-transfers/'+storagePath(path),'DELETE');
const roomHint=e=>{throw /space is full/.test(e.message)?Error(e.message+', or share a Google Drive link instead.'):e};
/* The server never learns the names, so this device keeps them for its own list. */
const noteShared=(id,entry)=>withLock('folio-shared',async()=>{const all=(await getMeta('shared-notes')||[]).filter(x=>x.id!==id&&x.until>Date.now());await saveMeta('shared-notes',[...all,{id,user:cloudSession.user.id,until:Date.now()+49*3600000,...entry}])});
const dropShared=id=>withLock('folio-shared',async()=>saveMeta('shared-notes',(await getMeta('shared-notes')||[]).filter(x=>x.id!==id&&x.until>Date.now())));
const sharedNote=async id=>(await getMeta('shared-notes')||[]).find(x=>x.id===id&&x.user===cloudSession.user.id&&x.until>Date.now());
async function sealedSend(d){
 const file=await sharedFile(d.path);if(file.blob.size>cloudLimit)throw Error('This file is larger than 25 MB. Share it with a Google Drive link instead.');
 const own=await ownKeys(true),who=await assess(await personOf(d.recipient));if(!agreed(who,d.accept))return question(who);
 const id=crypto.randomUUID(),name=filename(file.path),sealed=await encryptFor(who.devices.map(x=>x.seal_key),await pack(file.blob,{id,from:cloudSession.user.id,to:who.id,name},own));
 const r=await rpc('folio_begin_sealed',{transfer_id:id,recipient_handle:who.handle,file_size:sealed.size}).catch(roomHint);
 try{await uploadPackage(r.object_path,sealed);await rpc('folio_finish_transfer',{transfer_id:id})}
 catch(e){try{await rpc('folio_cancel_transfer',{transfer_id:id});await removePackage(r.object_path)}catch{}throw e}
 await remember(who);await noteShared(id,{name});return {id,status:'ready'}
}
async function sealedReceive(d){
 const own=await ownKeys(true),r=await rpc('folio_receive_sealed',{transfer_id:d.id}),sealed=await sbCall('/storage/v1/object/authenticated/folio-transfers/'+storagePath(r.object_path),'GET',null,true);let bytes;
 try{bytes=await decryptWith(own.secret,sealed)}catch(e){throw /no identity matched/i.test(e.message)?Error('This file was not encrypted for this device, probably because the device is newer than the file. Open it on another device of yours, or ask @'+r.from.handle+' to send it again.'):/could not be loaded/.test(e.message)?e:damaged()}
 const {info,head,name,blob}=await unpack(bytes);
 if(info.id!==r.id||info.to!==cloudSession.user.id||info.from!==r.from.id||!head.signature||!await signedBy(head.by,head.signature,'folio-file-v1\n'+head.info))throw Error('Folio cannot confirm that this file comes from @'+r.from.handle+'. It was not saved.');
 const who=await assess(r.from),from=who.devices.find(x=>x.sign_key===head.by);
 if(!from)throw Error('This file comes from a device that does not belong to @'+who.handle+'. It was not saved.');
 // Only the device that sent this file matters here. New ones that sent nothing are asked about when something is sent to them.
 const judged={...who,devices:who.state==='first'?who.devices:who.devices.filter(x=>x===from||x.trusted),fresh:from.trusted?[]:[from.mark]};if(from.trusted&&['blocked','new-device'].includes(who.state))judged.state='ready';
 if(!agreed(judged,d.accept))return question(judged);
 const path=await materializeCloud('Received/'+pathCheck(name),blob,info.hash);await remember(judged);await noteShared(r.id,{name});await rpc('folio_mark_received',{transfer_id:r.id});return {path}
}
async function sharedList(){
 const list=await rpc('folio_transfers',{});for(const t of list){const n=t.sealed&&await sharedNote(t.id);t.known=!!n||!t.sealed;if(n)t.file_name=n.name}return list
}

/* ---- comparing codes ---- */
const HALF='folio-compare-v1\n';
const digitsOf=b=>Array.from({length:6},(_,i)=>String(b.slice(i*5,i*5+5).reduce((n,x)=>n*256+x,0)%100000).padStart(5,'0')).join(' ');
async function codeOf(a,b){const halves=(await Promise.all([a,b].map(x=>digest(HALF+x)))).map(h=>({hex:hexOf(h),digits:digitsOf(h)})).sort((x,y)=>x.hex<y.hex?-1:1);return {digits:halves.map(h=>h.digits),qr:'FOLIO1:'+halves.map(h=>h.hex).join(':')}}
const listText=(id,devices)=>[id,...devices.map(d=>d.mark).sort()].join('\n');
async function ownDevices(){const own=await ownKeys(true),info=await rpc('folio_account_info',{}),me=await assess(info.keys,own);return {own,info,me,mark:await deviceMark(cloudSession.user.id,own)}}
/* With a person: the code covers every device of both. A device of one's own that is not confirmed could be somebody else's, so that comes first. */
async function personCode(handle){
 const {me}=await ownDevices();if(me.fresh.length)return {confirmFirst:me.fresh.length};
 const who=await assess(await personOf(handle));if(who.state==='none')return question(who);return {...await codeOf(listText(me.id,me.devices),listText(who.id,who.devices)),handle:who.handle,who}
}
async function personChecked(d){const now=await personCode(d.handle);if(now.qr!==d.qr)throw Error('Something changed in the meantime. Compare the codes again.');await remember(now.who,true);return {ok:true}}
/* Without the check a changed device is a question again and not a stop. */
async function personUnchecked(handle){const p=await personOf(handle);await changePeople(mine=>{for(const [id,x] of Object.entries(mine))if(id===p.id||x.handle===p.handle)x.checked=false});return {ok:true}}
async function deviceCode(id){const {me,mark}=await ownDevices(),other=me.devices.find(x=>x.id===id);if(!other)throw Error('This device has to open Folio once first.');return {...await codeOf(me.id+'\n'+mark,me.id+'\n'+other.mark),other}}
async function deviceConfirmed(d){
 const now=await deviceCode(d.id);if(now.qr!==d.qr)throw Error('Something changed in the meantime. Compare the codes again.');const own=await ownKeys(),me=cloudSession.user.id;
 await rpc('folio_confirm_device',{device_id:d.id,by_device:own.device,signature:await signText(own,confirmText(me,now.other.mark))});await changePeople(mine=>{(mine[me]??={devices:{}}).devices[now.other.mark]={sign_key:now.other.sign_key}});return {ok:true}
}
async function deviceRemoved(id){const {me}=await ownDevices(),gone=me.devices.find(x=>x.id===id);await rpc('folio_remove_device',{device_id:id});if(gone)await changePeople(mine=>{delete mine[cloudSession.user.id]?.devices[gone.mark]});return {ok:true}}
async function accountInfo(){
 const {own,info,me}=await ownDevices(),by=new Map(me.devices.map(d=>[d.id,d]));
 return {...info,keys:undefined,devices:info.devices.map(d=>({...d,here:d.id===own.device,ready:by.has(d.id),trusted:!!by.get(d.id)?.trusted}))}
}
/* After opening Folio: the keys are ready, and a device that joined the account since the last time is named once. */
async function devicesReady(){
 if(!cloudSession)return {};const {info,me}=await ownDevices(),id=cloudSession.user.id;let joined=[];
 await changePeople(mine=>{const p=mine[id]??={devices:{}},seen=p.seen;joined=seen?me.fresh.filter(m=>!seen.includes(m)):[];p.seen=me.devices.map(d=>d.mark)});
 return {joined:me.devices.filter(d=>joined.includes(d.mark)).map(d=>info.devices.find(x=>x.id===d.id)?.label||'Unknown device')}
}
async function qrPicture(text){const {default:qr}=await import('/workspace/qr.js');return qr(text,'raw',{ecc:'medium',border:3})}
/* Reads the code from a photo, so that no permission for the camera is needed. */
async function qrFromPhoto(file){
 const {readQR}=await import('/workspace/qr.js'),image=await createImageBitmap(file,{imageOrientation:'from-image'});
 for(const most of [1000,1600,600]){const s=Math.min(1,most/Math.max(image.width,image.height)),c=document.createElement('canvas');c.width=Math.round(image.width*s);c.height=Math.round(image.height*s);const x=c.getContext('2d');x.drawImage(image,0,0,c.width,c.height);try{return readQR(x.getImageData(0,0,c.width,c.height),{effort:Infinity,timeLimit:1500})}catch{}}
 throw Error('No code found in the picture. Hold the phone straight and closer, and try again.')
}

/* ---- links that open without an account ---- */
async function sealedLink(d){
 const file=await sharedFile(d.path);if(file.blob.size>cloudLimit)throw Error('This file is larger than 25 MB. Share it with a Google Drive link instead.');
 const {generateHybridIdentity,identityToRecipient,Encrypter}=await ageModule(),secret=await generateHybridIdentity(),id=crypto.randomUUID(),name=filename(file.path);if(!secret.startsWith(KEY_START))throw Error('The key for the link could not be made. Nothing was sent.');
 let bytes=await pack(file.blob,{id,name});
 if(d.password){const e=new Encrypter();e.setScryptWorkFactor(16);e.setPassphrase(d.password.normalize('NFKC'));bytes=await e.encrypt(bytes)}
 const sealed=await encryptFor([await identityToRecipient(secret)],bytes),r=await rpc('folio_begin_link',{link_id:id,file_size:sealed.size,hours:d.hours,max_opened:d.opens}).catch(roomHint);let done;
 try{await uploadPackage(r.object_path,sealed);done=await rpc('folio_finish_link',{link_id:id})}
 catch(e){await cancelLink(id).catch(()=>{});throw e}
 const url=siteAddress+'/workspace/#open='+id.replaceAll('-','')+'.'+secret.slice(KEY_START.length).toLowerCase();await noteShared(id,{name,url,locked:!!d.password});return {url,name,until:done.expires_at}
}
async function sealedLinks(){const list=await rpc('folio_links',{});for(const l of list)l.note=await sharedNote(l.id)||null;return list}
async function cancelLink(id){const r=await rpc('folio_cancel_link',{link_id:id});await dropShared(id);await removePackage(r.object_path);return {ok:true}}
/* The server gets the number of the link and nothing else, not even who is signed in here. */
async function fetchLink(link){
 const {url}=await sbCall('/functions/v1/link','POST',{id:link.id},false,{},false);if(new URL(url).origin!==(await cloudConfig()).url)throw Error('Unexpected address');
 const sealed=await providerFetch(url,{raw:true});let bytes;try{bytes=await decryptWith(KEY_START+link.key.toUpperCase(),sealed)}catch(e){throw /could not be loaded/.test(e.message)?e:/no identity matched/i.test(e.message)||/key|bech32|checksum/i.test(e.message)?Error('The link is not complete. Copy it again, with everything after the #.'):damaged()}
 if(plain8Start(bytes))return {locked:bytes};return checkedLink(link,await unpack(bytes))
}
const plain8Start=b=>b.length>AGE_START.length&&[...AGE_START].every((c,i)=>b[i]===c.charCodeAt(0));
function checkedLink(link,x){if(x.info.id!==link.id)throw damaged();return x}
async function unlockLink(link,locked,password){const {Decrypter}=await ageModule(),d=new Decrypter();d.addPassphrase(password.normalize('NFKC'));let bytes;try{bytes=await d.decrypt(locked)}catch{throw Error('That password is not right.')}return checkedLink(link,await unpack(bytes))}
