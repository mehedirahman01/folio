/* IndexedDB-backed workspace API adapter. The browser does not need Python.
   Files remain local; no API response or document is written to HTTP caches. */
const PWA_MODE=true;
const originalFetch=window.fetch.bind(window);
const DB_NAME='folio-pwa-v12', MAX_FILE=150*1024*1024;
const dbReady=new Promise((resolve,reject)=>{
 const req=indexedDB.open(DB_NAME,1);
 req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('files',{keyPath:'path'});db.createObjectStore('folders',{keyPath:'path'});db.createObjectStore('trash',{keyPath:'id'});db.createObjectStore('meta')};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('Local document storage could not be opened'));
});
const reqResult=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function bareTx(stores,mode,fn){const db=await dbReady,t=db.transaction(stores,mode);
 const done=new Promise((res,rej)=>{t.oncomplete=res;t.onabort=t.onerror=()=>rej(t.error||Error('Local storage transaction failed'))});
 try{const r=await fn(t);await done;return r}catch(e){try{t.abort()}catch{}await done.catch(()=>{});throw e}}
/* Safari private tabs cannot keep Blobs in IndexedDB, so files are stored there as plain bytes.
   Never write and delete the same Blob in one transaction: Safari then deletes first and writes afterwards, the leftover keeps
   its number, and the next stored file silently gets the leftover's content after a restart. Folio 1.3 to 1.16 did that here
   with one byte. The sweep takes the numbers such leftovers may sit on once and frees them again, in two transactions. */
const SAFARI=/^Apple/.test(navigator.vendor),SWEEP=1000;
const blobsWork=(async()=>{
 const put=n=>bareTx(['meta'],'readwrite',async t=>{const m=t.objectStore('meta');for(let i=1;i<n;i++)m.put(new Blob(['x']),'blob-check-'+i);await reqResult(m.put(new Blob(['x']),'blob-check'))});
 const drop=()=>bareTx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').delete(IDBKeyRange.bound('blob-check','blob-check-\uffff'))));
 const swept=!SAFARI||await bareTx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').get('blobs-swept')));
 await drop();await put(swept?1:SWEEP);await drop();if(!swept)await bareTx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').put(true,'blobs-swept')));return true
})().catch(()=>false);
async function tx(stores,mode,fn){if(mode==='readwrite')await blobsWork;return bareTx(stores,mode,fn)}
/* The size is kept beside the file: a file that comes back as one byte is then known to be damaged. */
const freeze=async blob=>await blobsWork?{blob,size:blob.size}:{data:await blob.arrayBuffer(),type:blob.type};
/* Damaged by the mistake above: nothing but its "x" is left. Safari may go on naming the old size, so the content is read. */
const isDamaged=async x=>{
 if(!x?.blob?.size)return false;const more=(x.size??x.blob.size)>1;if(!more&&(!SAFARI||x.size!=null)&&/\.(txt|csv|md)$/i.test(x.path))return false;
 return await x.blob.slice(0,2).text()==='x'};
const thaw=x=>{if(!x?.data)return x;const {data,type,...rest}=x;return {...rest,blob:new Blob([data],{type})}};
const byteSize=x=>x.cloud?x.cloud.size:x.blob?x.blob.size:x.data.byteLength;
const listStore=name=>tx([name],'readonly',t=>reqResult(t.objectStore(name).getAll())).then(r=>r.map(thaw));
const getStore=(name,key)=>tx([name],'readonly',t=>reqResult(t.objectStore(name).get(key))).then(thaw);
const saveMeta=(key,val)=>tx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').put(val,key)));
const getMeta=key=>getStore('meta',key);
const pathCheck=p=>{
 if(typeof p!=='string'||!p||p.length>512||p.includes('\\')||p.split('/').some(s=>!s||s.startsWith('.')||/[\x00-\x1f<>:"|?*]/.test(s)||/[. ]$/.test(s)||/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s)))throw Error('Use a valid portable document or folder name');
 return p;
};
/* Make an imported file name portable instead of rejecting it. */
const safeName=n=>{let s=String(n).normalize('NFC').replace(/[\x00-\x1f<>:"|?*\\/]/g,'-').replace(/^\.+/,'').replace(/[. ]+$/,'');if(s.length>200){const i=s.lastIndexOf('.'),ext=i>0&&s.length-i<12?s.slice(i):'';s=s.slice(0,200-ext.length)+ext}if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s))s='_'+s;return s||'Document'};
const parentPath=p=>p.split('/').slice(0,-1).join('/');
const filename=p=>p.split('/').pop();
const uniquePath=(p,n)=>{const parent=parentPath(p),name=filename(p),i=name.lastIndexOf('.');return (parent?parent+'/':'')+(i>0?name.slice(0,i):name)+' ('+n+')'+(i>0?name.slice(i):'')};
async function ensureFolders(t,p){const parts=parentPath(p).split('/').filter(Boolean),f=t.objectStore('folders'),docs=t.objectStore('files');let x='';for(const part of parts){x=x?x+'/'+part:part;if(await reqResult(docs.get(x)))throw Error('A document occupies this folder path');await reqResult(f.put({path:x}))}}
/* Names of files kept only in Drive are taken too (see sync.js). */
async function availablePath(t,p){const s=t.objectStore('files'),f=t.objectStore('folders'),inDrive=new Set(Object.values(await reqResult(t.objectStore('meta').get('cloud-files'))||{}).map(x=>x.path));for(let i=1;i<10000;i++){const c=i===1?p:uniquePath(p,i);if(!await reqResult(s.get(c))&&!await reqResult(f.get(c))&&!inDrive.has(c))return c}throw Error('Too many duplicate documents')}
async function storeFile(p,blob,createParents=false){p=pathCheck(p);if(!(blob instanceof Blob)||blob.size>MAX_FILE)throw Error('Maximum file size is 150 MiB');const stored=await freeze(blob);
 const r=await tx(['files','folders','meta'],'readwrite',async t=>{if(createParents)await ensureFolders(t,p);else if(parentPath(p)&&!await reqResult(t.objectStore('folders').get(parentPath(p))))throw Error('Folder does not exist');
 const path=await availablePath(t,p);await reqResult(t.objectStore('files').add({path,...stored,modified:Date.now()/1000}));return {path,ok:true}});touched();return r
}
/* Stores a newer version under the same path. With "keep" the version so far stays beside it: the original and the last one, for 30 days. */
const KEEP_DAYS=30,versionOf=({blob,data,type,size,modified})=>({...(data?{data,type}:{blob,size}),modified,kept:Date.now()/1000});
const withVersion=x=>{const v=versionOf(x);return x.versions?.length?[x.versions[0],v]:[v]};
async function replaceFile(p,blob,keep=false){p=pathCheck(p);if(!(blob instanceof Blob)||blob.size>MAX_FILE)throw Error('Maximum file size is 150 MiB');const stored=await freeze(blob);if(keep&&await isDamaged(await getStore('files',p)))keep=false;
 const r=await tx(['files','folders','meta'],'readwrite',async t=>{await ensureFolders(t,p);
  const s=t.objectStore('files'),m=t.objectStore('meta'),old=await reqResult(s.get(p)),all=await reqResult(m.get('cloud-files'))||{},hit=Object.keys(all).find(id=>all[id].path===p),place=old?.place||(hit&&all[hit].place);
  if(hit){delete all[hit];await reqResult(m.put(all,'cloud-files'))}
  const versions=keep&&old?withVersion(old):old?.versions;
  await reqResult(s.put({path:p,...stored,modified:Date.now()/1000,...(place?{place}:{}),...(old?.link?{link:old.link}:{}),...(versions?{versions}:{})}));return {path:p,ok:true}});touched();return r
}
async function fileVersions(p){return ((await getStore('files',pathCheck(p)))?.versions||[]).map(v=>({modified:v.modified,size:v.data?v.data.byteLength:v.size??v.blob.size}))}
/* Going back keeps the version that is left, so it can be undone the same way. */
async function restoreVersion(p,modified){p=pathCheck(p);
 await tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),x=await reqResult(s.get(p)),v=x?.versions?.find(v=>v.modified===modified);if(!v)throw Error('This version is no longer there');
  const {kept,modified:_,...content}=v,{path,place,link}=x;await reqResult(s.put({path,...(place?{place}:{}),...(link?{link}:{}),...content,modified:Date.now()/1000,versions:withVersion(x)}))});touched();return {path:p,ok:true}
}
async function dropOldVersions(){const limit=Date.now()/1000-KEEP_DAYS*86400,old=x=>x.versions?.some(v=>v.kept<limit);
 for(const {path} of (await listStore('files')).filter(old))await tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),x=await reqResult(s.get(path));if(!x||!old(x))return;const {versions,...rest}=x,left=versions.filter(v=>v.kept>=limit);await reqResult(s.put({...rest,...(left.length?{versions:left}:{})}))})}
setTimeout(()=>dropOldVersions().catch(()=>{}),20000);
async function localFile(p){const v=await getStore('files',pathCheck(p))||await cloudFile(p);if(!v)throw Error('Document not found');if(await isDamaged(v))throw Error('This file is damaged: an earlier version of Folio saved it wrongly. '+(cloudEnabled?'Sync looks for a good version in Google Drive.':'If you have it in Google Drive or shared it, get it from there.'));return v}
async function browserState(){const rules=await placeRules(),who=cloudSession?.user.id;return tx(['files','folders','meta'],'readonly',async t=>{
 const files=await reqResult(t.objectStore('files').getAll()),folders=await reqResult(t.objectStore('folders').getAll());
 const drive=Object.values(await reqResult(t.objectStore('meta').get('cloud-files'))||{}).filter(x=>!who||x.account===who).map(x=>({path:x.path,name:filename(x.path),size:x.size,modified:x.modified,place:'drive',away:true}));
 return {files:files.map(x=>({path:x.path,name:filename(x.path),size:byteSize(x),modified:x.modified,...(x.versions?{versions:x.versions.length}:{}),...(cloudEnabled?{place:placeOf(x.path,x.place,rules)}:{})})).concat(drive).sort((a,b)=>b.modified-a.modified),folders:folders.map(x=>x.path).sort(),sync:cloudEnabled,syncMode:rules.mode,library:'On this device · browser storage',engine:true,token:'browser-local'}
})}
async function localManage(q){const mode=q.get('action');
 if(mode==='duplicate'&&!await getStore('files',pathCheck(q.get('path')))){const x=await localFile(q.get('path'));return storeFile(x.path,x.blob,true)}
 const r=await tx(['files','folders','trash','meta'],'readwrite',async t=>{
 const f=t.objectStore('files'),trash=t.objectStore('trash'),meta=t.objectStore('meta');
 if(mode==='purge'){if(q.get('id'))await reqResult(trash.delete(q.get('id')));else await reqResult(trash.clear());return {ok:true}}
 if(mode==='restore'){const item=await reqResult(trash.get(q.get('id')));if(!item)throw Error('Trash item not found');const path=await availablePath(t,item.path);await ensureFolders(t,path);const {id,deleted,cloud,...kept}=item;
  if(cloud){const {id:driveId,...entry}=cloud,all=await reqResult(meta.get('cloud-files'))||{};all[driveId]={...entry,path};await reqResult(meta.put(all,'cloud-files'));await reqResult(trash.delete(item.id));return {path,ok:true}}
  await reqResult(f.add({...kept,path,modified:Date.now()/1000}));await reqResult(trash.delete(item.id));return {path,ok:true}}
 const p=pathCheck(q.get('path')),item=await reqResult(f.get(p));
 if(!item){ // kept only in Drive: the entry moves, sync does the rest
  const all=await reqResult(meta.get('cloud-files'))||{},driveId=Object.keys(all).find(id=>all[id].path===p),x=all[driveId];if(!x)throw Error('Document not found');
  if(mode==='trash'){const id=crypto.randomUUID();delete all[driveId];await reqResult(trash.add({id,path:p,modified:x.modified,deleted:Date.now()/1000,cloud:{...x,id:driveId}}));await reqResult(meta.put(all,'cloud-files'));return {path:p,id,ok:true}}
  if(mode!=='move')throw Error('Unknown document operation');const to=pathCheck(q.get('dest'));if(parentPath(to)&&!await reqResult(t.objectStore('folders').get(parentPath(to))))throw Error('Folder does not exist');
  if(to===p)return {path:p,ok:true};x.path=await availablePath(t,to);await reqResult(meta.put(all,'cloud-files'));return {path:x.path,ok:true}
 }
 if(mode==='trash'){const id=crypto.randomUUID();await reqResult(trash.add({...item,id,deleted:Date.now()/1000}));await reqResult(f.delete(p));return {path:p,id,ok:true}}
 if(!['move','duplicate'].includes(mode))throw Error('Unknown document operation');
 const dest=mode==='duplicate'?p:pathCheck(q.get('dest'));if(parentPath(dest)&&!await reqResult(t.objectStore('folders').get(parentPath(dest))))throw Error('Folder does not exist');
 if(mode==='move'&&p===dest)return {path:p,ok:true};
 const path=await availablePath(t,dest);if(mode==='duplicate'){delete item.versions;delete item.link}await reqResult(f.add({...item,path,modified:Date.now()/1000}));if(mode==='move')await reqResult(f.delete(p));return {path,ok:true}
});if(mode!=='purge')touched();return r}
async function downloadBrowserFile(f){try{const item=await localFile(f.path),url=URL.createObjectURL(item.blob),a=document.createElement('a');a.href=url;a.download=filename(item.path);a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(e){toast(e.message)}}
async function exportBrowserFile(f){const item=await localFile(f.path);const file=new File([item.blob],filename(item.path),{type:item.blob.type||'application/octet-stream'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:file.name})}else await downloadBrowserFile(f)}
const jsonResponse=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
let moduleCatalog=null;
async function catalog(){if(!moduleCatalog){const r=await originalFetch('/pwa-catalog.json');if(!r.ok)throw Error('Engine catalog unavailable');moduleCatalog=await r.json()}return moduleCatalog}
function packName(id,c){return 'folio-pack-'+c.packs[id].hash+'-'+id}
async function packState(id){const c=await catalog(),pack=c.packs[id];if(!pack)return {installed:false,available:false,bytes:0};const cache=await caches.open(packName(id,c));const installed=!!await cache.match('/__folio_pack_ready__/'+id)&&!(await Promise.all(pack.files.map(p=>cache.match(p)))).some(x=>!x);return {installed,available:true,bytes:pack.bytes}}
async function installBrowserPack(id,progress=()=>{}){
 if(!('serviceWorker' in navigator))throw Error('This browser does not support offline modules');
 if(!navigator.serviceWorker.controller)throw Error('Reload Folio once to activate its offline worker, then retry');
 const c=await catalog(),pack=c.packs[id];if(!pack)throw Error('This optional engine was not included in this deployment');
 const cache=await caches.open(packName(id,c));let count=0;
 for(const p of pack.files){if(!await cache.match(p)){const r=await originalFetch(p,{cache:'no-store'});if(!r.ok)throw Error('Module download interrupted. Retry to resume.');await cache.put(p,r.redirected?new Response(r.body,{status:r.status,headers:r.headers}):r)}progress(++count,pack.files.length)}
 await cache.put('/__folio_pack_ready__/'+id,new Response('ready'));return packState(id)
}
async function removeBrowserPack(id){const c=await catalog();await caches.delete(packName(id,c));return packState(id)}
async function browserApi(url,init={}){
 const q=url.searchParams,op=url.pathname.split('/').pop(),method=(init.method||'GET').toUpperCase();
 try{
  if(op==='state')return jsonResponse(await browserState());
  if(op==='file'){const x=await localFile(q.get('path'));return new Response(x.blob,{headers:{'Content-Type':x.blob.type||'application/octet-stream'}})}
  if(op==='trash')return jsonResponse((await listStore('trash')).map(x=>({id:x.id,path:x.path,deleted:x.deleted,size:byteSize(x),away:!!x.cloud})));
  if(op==='sync')return jsonResponse({mode:'unconfigured'});
  if(op==='share')return jsonResponse({addresses:[],transfer:null});
  if(op.endsWith('-pack')){
   const id=op.slice(0,-5);
   if(method==='POST')return jsonResponse(q.get('action')==='install'?await installBrowserPack(id):q.get('action')==='remove'?await removeBrowserPack(id):(()=>{throw Error('Unknown module action')})());
   return jsonResponse(await packState(id))
  }
  if(op==='office-preview')return jsonResponse(await browserOfficePreview((await localFile(q.get('path')))));
  if(op==='edit-office'&&method==='GET')return jsonResponse(await browserOfficeFields(await localFile(q.get('path'))));
  if(method!=='POST')throw Error('Unknown browser operation');
  if(op==='import')return jsonResponse(await storeFile(q.get('path'),init.body));
  if(op==='folder'){const p=pathCheck(q.get('path'));await tx(['folders','files'],'readwrite',async t=>{const f=t.objectStore('folders');if(await reqResult(t.objectStore('files').get(p))||await reqResult(f.get(p)))throw Error('Name already exists');if(parentPath(p)&&!await reqResult(f.get(parentPath(p))))throw Error('Folder does not exist');await reqResult(f.add({path:p}))});return jsonResponse({ok:true})}
  if(op==='manage')return jsonResponse(await localManage(q));
  if(op==='edit-office'){const item=await localFile(q.get('path')),data=JSON.parse(init.body);return jsonResponse(await browserOfficeSave(item,data))}
  if(op==='connected')return jsonResponse(await browserConnected(JSON.parse(init.body)));
  throw Error('This desktop-only action is unavailable in the browser');
 }catch(e){return jsonResponse({error:e.message||'Operation failed'},400)}
}
window.fetch=function(input,init){const raw=typeof input==='string'?input:input instanceof URL?input.href:input.url;const u=new URL(raw,location.href);return u.origin===location.origin&&u.pathname.startsWith('/workspace-api/')?browserApi(u,init):originalFetch(input,init)};
