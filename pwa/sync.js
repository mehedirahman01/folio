/* Two-way sync with the visible "Folio" folder in the user's Google Drive.
   Rule above all others: no case may lose a file. When unsure, both versions stay.

   A Drive file is known by its id. For every id Folio remembers the path and the checksum of the last sync ("links").
   Comparing that memory with this device and with Drive tells who changed what. Nothing remembered means nothing deleted:
   when a browser clears its storage, the memory is gone too and every file simply arrives again.

   Where a file is kept (place): 'synced' in Drive and on every device, 'device' only here, 'drive' only in Drive and
   fetched when opened. A file's own choice wins over its folder's, the folder's over the general one ("sync-mode").
   Files kept only in Drive have no record among the files; they are listed in the meta entry "cloud-files", by Drive id. */
const FETCH_ALL_LIMIT=500*1024*1024,MANY_DELETED=10;
const heldPaths=new Set(); // Files open in an editor. Sync leaves them alone until they are closed.
const syncKey=()=>'sync:'+cfg.url+':'+cloudSession.user.id+':'+cloudConnection;
const extended=(path,add)=>{const name=filename(path),i=name.lastIndexOf('.');return (parentPath(path)?parentPath(path)+'/':'')+(i>0?name.slice(0,i):name)+add+(i>0?name.slice(i):'')};
const thisDevice=()=>{const a=navigator.userAgent;return /iPhone/.test(a)?'iPhone':/iPad/.test(a)||/Mac/.test(a)&&navigator.maxTouchPoints>1?'iPad':/Android/.test(a)?'Android':/Mac/.test(a)?'Mac':/Windows/.test(a)?'Windows':'a computer'};
function placeOf(path,own,rules){if(own)return own;for(let p=parentPath(path);p;p=parentPath(p))if(rules.folders[p])return rules.folders[p];return rules.mode==='chosen'?'device':'synced'}
async function placeRules(){return {folders:await getMeta('places')||{},mode:await getMeta('sync-mode')||'all'}}
const changeCloudFiles=fn=>tx(['meta'],'readwrite',async t=>{const s=t.objectStore('meta'),all=await reqResult(s.get('cloud-files'))||{};fn(all);await reqResult(s.put(all,'cloud-files'))});

/* ---- choices ---- */
async function setPlace(path,place){
 if(!['synced','device','drive'].includes(place))throw Error('Unknown place');
 await tx(['files','meta'],'readwrite',async t=>{
  const f=t.objectStore('files'),rec=await reqResult(f.get(path));if(rec){await reqResult(f.put({...rec,place}));return}
  const m=t.objectStore('meta'),all=await reqResult(m.get('cloud-files'))||{},entry=Object.values(all).find(x=>x.path===path);if(!entry)throw Error('Document not found');entry.place=place;await reqResult(m.put(all,'cloud-files'))});
 touched(0);return {ok:true}
}
/* A folder's choice counts for everything in it, so earlier choices inside are dropped. */
async function setFolderPlace(folder,place){
 pathCheck(folder);if(!['synced','device','drive'].includes(place))throw Error('Unknown place');const inside=p=>p.startsWith(folder+'/');
 await tx(['files','meta'],'readwrite',async t=>{
  const f=t.objectStore('files'),m=t.objectStore('meta'),places=await reqResult(m.get('places'))||{},all=await reqResult(m.get('cloud-files'))||{};
  for(const p of Object.keys(places))if(inside(p))delete places[p];places[folder]=place;await reqResult(m.put(places,'places'));
  for(const x of Object.values(all))if(inside(x.path))delete x.place;await reqResult(m.put(all,'cloud-files'));
  for(const rec of await reqResult(f.getAll()))if(rec.place&&inside(rec.path)){const {place:_,...rest}=rec;await reqResult(f.put(rest))}});
 touched(0);return {ok:true}
}

async function keepSynced(l){
 if(l.id)await changeCloudFiles(all=>{if(all[l.id])all[l.id].place='synced'});
 else await tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),rec=await reqResult(s.get(l.path));if(rec&&!rec.place)await reqResult(s.put({...rec,place:'synced'}))});
 l.place='synced'
}

/* ---- files kept only in Drive ---- */
const fetchedFiles=new Map(); // The last few opened ones, until the page closes.
async function cloudFile(path){
 await restoreSession();const all=await getMeta('cloud-files')||{},hit=Object.entries(all).find(([,x])=>x.path===path&&(!cloudSession||x.account===cloudSession.user.id));if(!hit)return null;
 const [id,x]=hit,key=id+x.hash;if(fetchedFiles.has(key))return {path,blob:fetchedFiles.get(key),modified:x.modified};
 if(!cloudSession)throw Error('This file is only in Google Drive. Sign in to open it.');if(!navigator.onLine)throw Error('This file is only in Google Drive. Connect to the internet to open it.');
 const blob=await driveContent((await driveAccess()).access_token,{id,hash:x.hash,path});fetchedFiles.set(key,blob);if(fetchedFiles.size>4)fetchedFiles.delete(fetchedFiles.keys().next().value);return {path,blob,modified:x.modified}
}
async function driveContent(token,item){
 const b=await driveFetch(token,driveApi+'/'+encodeURIComponent(item.id)+'?alt=media',{raw:true});
 if(await sha(b)!==item.hash)throw Error('“'+filename(item.path)+'” arrived damaged from Google Drive. Folio will try again.');return typed(b,item.path)
}
/* Drive hands back what it was told; the ending decides when that is missing. */
const TYPES={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain'};
const typed=(b,path)=>{const t=TYPES[path.split('.').pop().toLowerCase()];return t&&b.type!==t?new Blob([b],{type:t}):b};

/* ---- changing files on this device. Each step looks first whether the file is still what sync saw. ---- */
const taken=async(t,path)=>!!(await reqResult(t.objectStore('files').get(path))||await reqResult(t.objectStore('folders').get(path))||Object.values(await reqResult(t.objectStore('meta').get('cloud-files'))||{}).some(x=>x.path===path));
async function putSynced(path,blob,{expect=null,place,modified,entry}={}){
 const stored=await freeze(blob);
 return tx(['files','folders','meta'],'readwrite',async t=>{
  const s=t.objectStore('files'),m=t.objectStore('meta'),cur=await reqResult(s.get(path)),all=await reqResult(m.get('cloud-files'))||{};
  if(entry){if(!all[entry]||all[entry].path!==path)return false;delete all[entry];await reqResult(m.put(all,'cloud-files'))}
  else if(expect===null?await taken(t,path):cur?.modified!==expect)return false;
  await ensureFolders(t,path);const own=place||(cur?.place);await reqResult(s.put({path,...stored,modified:modified||Date.now()/1000,...(own?{place:own}:{}),...(cur?.link?{link:cur.link}:{}),...(cur?.versions?{versions:cur.versions}:{})}));return true})
}
/* Finds a free name near the wanted one and moves a file or a Drive-only entry there. Returns the path, or '' if the file changed. */
async function moveSynced(l,to){return tx(['files','folders','meta'],'readwrite',async t=>{
 const s=t.objectStore('files'),m=t.objectStore('meta');let path=to;for(let i=2;await taken(t,path);i++)path=uniquePath(to,i);await ensureFolders(t,path);
 if(l.id){const all=await reqResult(m.get('cloud-files'))||{};if(all[l.id]?.path!==l.path)return '';all[l.id].path=path;await reqResult(m.put(all,'cloud-files'));return path}
 const rec=await reqResult(s.get(l.path));if(rec?.modified!==l.modified)return '';await reqResult(s.put({...rec,path}));await reqResult(s.delete(l.path));return path
})}
async function trashSynced(l){return tx(['files','trash','meta'],'readwrite',async t=>{
 const s=t.objectStore('files'),m=t.objectStore('meta'),bin={id:crypto.randomUUID(),deleted:Date.now()/1000};
 if(l.id){const all=await reqResult(m.get('cloud-files'))||{},x=all[l.id];if(!x)return true;delete all[l.id];await reqResult(m.put(all,'cloud-files'));await reqResult(t.objectStore('trash').add({...bin,path:x.path,modified:x.modified,cloud:{...x,id:l.id}}));return true}
 const rec=await reqResult(s.get(l.path));if(rec?.modified!==l.modified)return false;await reqResult(t.objectStore('trash').add({...rec,...bin}));await reqResult(s.delete(l.path));return true
})}
/* The copy here goes only after Drive has shown the same checksum. */
async function toDriveOnly(id,l,hash){return tx(['files','meta'],'readwrite',async t=>{
 const s=t.objectStore('files'),m=t.objectStore('meta'),rec=await reqResult(s.get(l.path));if(rec?.modified!==l.modified)return false;
 const all=await reqResult(m.get('cloud-files'))||{};all[id]={path:l.path,hash,size:byteSize(rec),modified:rec.modified,account:cloudSession.user.id,...(rec.place?{place:rec.place}:{})};await reqResult(m.put(all,'cloud-files'));await reqResult(s.delete(l.path));return true
})}
const listInDrive=(r,place)=>changeCloudFiles(all=>{all[r.id]={path:r.path,hash:r.hash,size:r.size,modified:r.modified,account:cloudSession.user.id,...(place?{place}:{})}});

/* ---- Drive ---- */
const REMOTE_FIELDS='id,name,description,createdTime,modifiedTime,size,sha256Checksum,parents,trashed';
function readRemoteFile(f){try{
 const m=JSON.parse(f.description),hash=f.sha256Checksum||m.hash,size=Number(f.size);let path=pathCheck(m.path);
 if(f.name&&f.name!==filename(path))try{path=pathCheck((parentPath(path)?parentPath(path)+'/':'')+safeName(f.name))}catch{} // renamed in the Drive app
 return /^[a-f0-9]{64}$/.test(hash)&&Number.isFinite(size)?{id:f.id,path,hash,size,parents:f.parents||[],created:f.createdTime||'',modified:Date.parse(f.modifiedTime||f.createdTime)/1000||Date.now()/1000}:null
}catch{return null}}
const inTrash=(token,id,trashed=true)=>drivePost(token,driveApi+'/'+encodeURIComponent(id),{trashed},'PATCH').catch(e=>{if(e.status!==404)throw e});
const about=(path,hash)=>({name:filename(path),description:JSON.stringify({path,hash}),appProperties:{folio:'synced'}});
async function moveInDrive(token,r,path,folders){
 const to=await driveFolder(token,parentPath(path),folders),q=parentPath(r.path)===parentPath(path)||r.parents.includes(to)?'':'?'+new URLSearchParams({addParents:to,...(r.parents.length?{removeParents:r.parents.join(',')}:{})});
 await drivePost(token,driveApi+'/'+encodeURIComponent(r.id)+q,about(path,r.hash),'PATCH')
}

/* ---- the first sync after version 1.9, which only ever added files ---- */
async function firstState(remote,L){
 const who=syncKey().slice(5),old=await getMeta('drive:'+who),state={links:{},old:[]};if(!old)return state;
 const base=old.base||{},seen=new Set(old.seen||[]),used=new Set();
 for(const r of remote){
  const l=L.get(r.path);if(l&&!used.has(l.path)&&(l.hash===r.hash||base[r.path]===r.hash)){state.links[r.id]={path:r.path,hash:r.hash};used.add(l.path);continue}
  const other=[...L.values()].find(x=>!used.has(x.path)&&base[x.path]===r.hash&&x.path!==r.path&&!remote.some(y=>y.path===x.path));
  if(other){state.links[r.id]={path:other.path,hash:r.hash};used.add(other.path);continue}
  if(seen.has(r.path+'\n'+r.hash))state.old.push({id:r.id,path:r.path})
 }
 for(const l of L.values())if(!used.has(l.path)&&base[l.path]===l.hash&&!remote.some(r=>r.path===l.path))state.old.push({path:l.path,hash:l.hash});
 return state
}

/* ---- files damaged by Folio 1.3 to 1.16 (see storage.js) ---- */
const DAMAGED='2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'; // the letter "x"
const damagedThere=r=>r.hash===DAMAGED&&!/\.(txt|csv|md)$/i.test(r.path);
/* Google Drive keeps earlier versions for about 30 days. The newest good one becomes the current one again. */
async function reviveInDrive(token,r){
 const at=driveApi+'/'+encodeURIComponent(r.id)+'/revisions',list=(await driveFetch(token,at+'?'+new URLSearchParams({fields:'revisions(id,modifiedTime,size)',pageSize:'1000'}))).revisions||[];
 for(const v of list.filter(v=>Number(v.size)>1).sort((a,b)=>b.modifiedTime.localeCompare(a.modifiedTime))){
  const b=await driveFetch(token,at+'/'+encodeURIComponent(v.id)+'?alt=media',{raw:true});if(b.size!==Number(v.size))continue;
  await driveUpload(token,about(r.path,await sha(b)),typed(b,r.path),r.id);return true}
 return false
}

/* ---- one round ---- */
const hashes=new Map();
async function localHash(rec){const key=rec.path+'|'+rec.blob.size+'|'+rec.modified;let h=hashes.get(key);if(!h){h=await sha(rec.blob);hashes.set(key,h)}return h}
const isFull=e=>e.reason==='storageQuotaExceeded'||e.reason==='teamDriveFileLimitExceeded',deviceFull=e=>e?.name==='QuotaExceededError';
function browserSync(answer){return navigator.locks?navigator.locks.request('folio-sync',{ifAvailable:true},lock=>{if(!lock)throw Error('Sync is already running in another tab');return syncRounds(answer)}):syncRounds(answer)}
async function syncRounds(answer){
 if(!cloudEnabled||!cloudSession)throw Error('Enable sync first');if(cloudBusy)throw Error('Sync already running');
 cloudBusy=true;const sum={uploaded:0,downloaded:0,deleted:0,moved:0};
 try{for(let i=0;i<4;i++){const r=await syncPass(answer);answer=null;for(const k in sum)sum[k]+=r[k];cloudLast={...r,...sum,at:Date.now()};if(!r.again)break}cloudError=null;return cloudLast}
 finally{cloudBusy=false;cloudProgress=null}
}
async function syncPass(answer){
 const access=await driveAccess(),token=access.access_token,me=cloudSession.user.id;if(access.connection_id!==cloudConnection){cloudEnabled=false;await saveSyncChoice();throw Error('Drive connection changed; review and enable sync again')}
 const out={uploaded:0,downloaded:0,deleted:0,moved:0,again:false,problems:[],ask:null},folders=new Map(),rules=await placeRules();
 cloudProgress={done:0,total:0};
 // What is in Drive. Two copies of the same version (two devices were first at once): the oldest stays.
 const listed=(await driveQuery(token,labelled('synced'),REMOTE_FIELDS).catch(needsShareAccess)).map(readRemoteFile).filter(Boolean).sort((a,b)=>a.created.localeCompare(b.created)||a.id.localeCompare(b.id));
 const R=new Map(),twins=new Map(),byContent=new Map();for(const r of listed){const k=r.path+'\n'+r.hash;if(byContent.has(k))twins.set(r.id,byContent.get(k));else{byContent.set(k,r);R.set(r.id,r)}}
 // What is here.
 const L=new Map(),mine=Object.entries(await getMeta('cloud-files')||{}).filter(([,x])=>x.account===me),entries=new Map(mine.map(([id,x])=>[id,{...x,id}]));
 for(const rec of await listStore('files')){const hash=await localHash(rec);L.set(rec.path,{path:rec.path,hash,size:rec.blob.size,modified:rec.modified,place:rec.place,damaged:hash===DAMAGED&&await isDamaged(rec)})}
 const key=syncKey(),state=await getMeta(key)||await firstState([...R.values()],L),links=state.links,save=()=>saveMeta(key,state);
 if(answer?.kind==='old'){for(const o of state.old){if(answer.choice!=='delete')continue;if(o.id){if(R.has(o.id)){await inTrash(token,o.id);R.delete(o.id);out.deleted++}}else{const l=L.get(o.path);if(l&&l.hash===o.hash&&await trashSynced(l)){L.delete(o.path);out.deleted++}}}state.old=[]}
 state.old=state.old.filter(o=>o.id?R.has(o.id):L.get(o.path)?.hash===o.hash);
 for(const [id,keep] of twins){if(links[id]){links[keep.id]??=links[id];delete links[id]}if(entries.has(id)){await changeCloudFiles(all=>{if(!all[keep.id])all[keep.id]=all[id];delete all[id]});out.again=true}}
 for(const r of R.values())if(damagedThere(r)&&!state.lost?.[r.id]&&!heldPaths.has(r.path)){const back=await reviveInDrive(token,r).catch(e=>{if(e.status===403||e.status===404)return null;throw e});if(back)out.again=true;else if(back===false)(state.lost??={})[r.id]=true}
 await save();if(out.again)return {...out,total:R.size};
 const place=l=>placeOf(l.path,l.place,rules),jobs=[],dels=[],waiting=new Set(state.old.flatMap(o=>o.id||[])),waitingHere=new Set(state.old.flatMap(o=>o.id?[]:o.path));
 for(const id of twins.keys())jobs.push(()=>inTrash(token,id));
 const linkedPaths=new Set(Object.values(links).map(k=>k.path)),claimed=new Set(),strays=new Set([...L.values()].filter(x=>x.damaged&&!linkedPaths.has(x.path)).map(x=>x.path.split('.').pop().toLowerCase())),problem=(path,why)=>out.problems.push({path,why});
 const held=l=>l&&heldPaths.has(l.path);

 const upload=async(l,id='')=>{
  if(l.size>driveLimit){problem(l.path,'large');return null}
  const rec=await getStore('files',l.path);if(rec?.modified!==l.modified){out.again=true;return null}
  try{const sent=await driveUpload(token,id?about(l.path,l.hash):{...about(l.path,l.hash),parents:[await driveFolder(token,parentPath(l.path),folders)]},rec.blob,id);out.uploaded++;return {id:sent.id||id,same:sent.sha256Checksum===l.hash}}
  catch(e){if(isFull(e)){problem(l.path,'full');return null}throw e}
 };
 const fetchTo=async(r,path,opts)=>{const b=await driveContent(token,r);if(!await putSynced(path,b,{modified:r.modified,...opts})){out.again=true;return false}out.downloaded++;return true};

 // 1. Files both sides know.
 for(const [id,k] of Object.entries(links)){
  let r=R.get(id)||null;
  if(!r){const twin=byContent.get(k.path+'\n'+k.hash);if(twin&&!links[twin.id]){links[twin.id]=k;delete links[id];out.again=true;continue}
   // Google's list can lag behind. Ask for this one file before believing it is gone.
   const f=await driveFetch(token,driveApi+'/'+encodeURIComponent(id)+'?'+new URLSearchParams({fields:REMOTE_FIELDS})).catch(e=>{if(e.status===404)return null;throw e});if(f&&!f.trashed)r=readRemoteFile(f)}
  let l=entries.get(id)||L.get(k.path);if(l&&!l.id&&claimed.has(l.path))l=null;
  if(!l){const same=[...L.values()].filter(x=>x.hash===k.hash&&!linkedPaths.has(x.path)&&!claimed.has(x.path));l=same.find(x=>filename(x.path)===filename(k.path))||same[0]}
  if(l&&!l.id)claimed.add(l.path);
  if(!l&&!r){delete links[id];continue}
  if(!l&&state.gap){delete links[id];out.again=true;continue} // Deleted while sync was off: that was meant for this device only.
  // Perhaps not deleted but damaged and then renamed: the good one stays in Drive and comes back.
  if(!l&&strays.has(k.path.split('.').pop().toLowerCase())){delete links[id];out.again=true;continue}
  if(!l){if(r.hash===k.hash)dels.push({id,path:r.path,where:'drive',run:async()=>{await inTrash(token,id);delete links[id]},keep:()=>{delete links[id]}});else{delete links[id];out.again=true}continue}
  if(held(l))continue;
  // A damaged file never goes to Drive. The good one from there takes its place.
  if(l.damaged){
   if(!r){delete links[id];claimed.delete(l.path);continue}
   if(damagedThere(r)){problem(l.path,'damaged');continue}
   jobs.push(async()=>{if(await fetchTo(r,l.path,{expect:l.modified,place:l.place})){links[id]={path:k.path,hash:r.hash};out.again=true}});continue
  }
  if(!r){
   if(!l.id&&(l.hash!==k.hash||l.path!==k.path)){delete links[id];claimed.delete(l.path);continue} // changed here: it is uploaded again below
   dels.push({id,path:l.path,where:'here',run:async()=>{if(await trashSynced(l))delete links[id];else out.again=true},keep:async()=>{delete links[id];if(l.id)await inTrash(token,id,false)}});continue
  }
  // A linked file was chosen once. "Only the ones I choose" is for new files and never takes it out of Drive.
  if(place(l)==='device'&&!l.place&&placeOf(l.path,undefined,{...rules,mode:'all'})==='synced')await keepSynced(l);
  const want=place(l),target=r.path!==k.path?r.path:l.path,settled=l.path===r.path&&l.hash===r.hash;
  if(settled&&(want==='synced'&&!l.id||want==='drive'&&l.id)){if(k.path!==r.path||k.hash!==r.hash)links[id]={path:r.path,hash:r.hash};continue}
  jobs.push(async()=>{
   if(want==='device'){
    if(l.id&&!await fetchTo({...r,hash:r.hash},l.path,{entry:id,place:l.place}))return;
    await inTrash(token,id);delete links[id];out.deleted++;return
   }
   let path=l.path,modified=l.modified;
   if(target!==path){const to=await moveSynced(l,target);if(!to){out.again=true;return}path=to;out.moved++;l={...l,path}}
   if(path!==r.path){await moveInDrive(token,r,path,folders);out.moved++}
   links[id]={path,hash:k.hash};
   const here=l.hash!==k.hash,there=r.hash!==k.hash;let hash=r.hash,sure=l.hash===r.hash;
   if(l.id){if(l.hash!==r.hash)await listInDrive({...r,path},l.place);links[id].hash=r.hash;if(want!=='drive')await bring(id,{...r,path},l);return}
   if(l.hash!==r.hash){
    if(here&&there){
     const copy=await moveSynced({...l,path},extended(path,' (edited on '+thisDevice()+')'));if(!copy){out.again=true;return}
     if(!await fetchTo(r,path,{place:l.place}))return;out.again=true;links[id].hash=r.hash;return
    }
    if(here){const sent=await upload({...l,path},id);if(!sent)return;hash=l.hash;sure=sent.same}
    else{if(!await fetchTo(r,path,{expect:modified}))return;links[id].hash=r.hash;if(want==='drive')out.again=true;return}
   }
   links[id].hash=hash;if(want==='drive'&&sure&&await toDriveOnly(id,{...l,path},hash))out.moved++
  });
 }
 if(state.gap){delete state.gap;await save()}
 // A Drive-only file that is wanted here. A full device keeps it in Drive and says so.
 const bring=async(id,r,l)=>{try{await fetchTo(r,r.path,{entry:id,place:l.place==='drive'?undefined:l.place})}catch(e){if(!deviceFull(e))throw e;problem(r.path,'device-full')}};

 // 2. Drive-only entries without a link: restored from the Trash, or Drive was connected anew.
 for(const [id,x] of entries)if(!links[id])jobs.push(async()=>{
  let r=R.get(id);if(!r){const f=await driveFetch(token,driveApi+'/'+encodeURIComponent(id)+'?'+new URLSearchParams({fields:REMOTE_FIELDS})).catch(e=>{if(e.status===404)return null;throw e});if(!f){await changeCloudFiles(all=>{delete all[id]});problem(x.path,'gone');return}if(f.trashed)await inTrash(token,id,false);r=readRemoteFile(f)}
  if(r){links[id]={path:x.path,hash:x.hash};if(r.path!==x.path||r.hash!==x.hash)out.again=true}
 });

 // 3. New in Drive.
 const fresh=[...R.values()].filter(r=>!links[r.id]&&!entries.has(r.id)&&!waiting.has(r.id)&&!dels.some(d=>d.id===r.id)),bytes=fresh.reduce((n,r)=>n+r.size,0);
 const browse=state.incoming==='drive'||!Object.keys(links).length&&bytes>FETCH_ALL_LIMIT;if(browse&&!state.incoming)state.askNew=true;
 for(const r of fresh){
  const l=L.get(r.path);if(l&&!claimed.has(l.path)&&l.hash===r.hash){claimed.add(l.path);waitingHere.delete(l.path);links[r.id]={path:r.path,hash:r.hash};if(place(l)!=='synced')out.again=true;continue}
  if(held(l))continue;
  jobs.push(async()=>{
   const rule=placeOf(r.path,undefined,rules),own=rule==='device'?'synced':undefined;let path=r.path;
   const free=await tx(['files','folders','meta'],'readonly',async t=>{for(let i=2;await taken(t,path);i++)path=uniquePath(r.path,i);return path});
   if(free!==r.path)await moveInDrive(token,r,free,folders);
   if(browse||rule==='drive')await listInDrive({...r,path:free},browse?'drive':own);
   else try{if(!await fetchTo(r,free,{place:own}))return}catch(e){if(!deviceFull(e))throw e;await listInDrive({...r,path:free},'drive');problem(free,'device-full')}
   links[r.id]={path:free,hash:r.hash}
  })
 }

 // 4. New here. Files that another account synced from this device are not uploaded without asking.
 const others=new Set(),keys=await tx(['meta'],'readonly',t=>reqResult(t.objectStore('meta').getAllKeys()));
 for(const other of keys)if(/^(sync|drive):/.test(other)&&!String(other).includes(':'+me+':')){const s=await getMeta(other);for(const k of Object.values(s?.links||{}))others.add(k.path);for(const p of Object.keys(s?.base||{}))others.add(p)}
 const foreign=[];
 for(const l of L.values()){
  if(claimed.has(l.path)||waitingHere.has(l.path)||held(l)||place(l)==='device')continue;
  if(l.damaged){problem(l.path,'damaged');continue}
  if(l.size>driveLimit){problem(l.path,'large');continue}
  // The answer is remembered for this account only: the first account's own choices for its files stay as they are.
  if(others.has(l.path)){if(answer?.kind==='foreign')(state.foreign??={})[l.path]=answer.choice==='add'?'add':'leave';const said=state.foreign?.[l.path];if(!said)foreign.push(l.path);if(said!=='add')continue}
  jobs.push(async()=>{const sent=await upload(l);if(!sent)return;links[sent.id]={path:l.path,hash:l.hash};if(place(l)==='drive'&&sent.same)await toDriveOnly(sent.id,l,l.hash)})
 }

 // 5. Deletions. A few just happen, many wait for a yes.
 const known=Object.keys(links).length,many=dels.length>MANY_DELETED||dels.length>=3&&dels.length*2>=known;
 if(many&&answer?.kind!=='many')out.ask={kind:'many',here:dels.filter(d=>d.where==='here').length,drive:dels.filter(d=>d.where==='drive').length,names:dels.slice(0,3).map(d=>filename(d.path))};
 else for(const d of dels)jobs.push(async()=>{if(many&&answer.choice==='keep'){await d.keep();out.again=true}else{await d.run();out.deleted++}});

 // Do it. One broken file does not stop the others; a lost connection or Google saying "slow down" does.
 cloudProgress={done:0,total:jobs.length};let failed=null;
 for(const job of jobs){
  if(!cloudEnabled)throw Error('Paused');
  try{await job()}catch(e){if(!e.message?.includes('arrived damaged')&&e.name!=='QuotaExceededError')throw e;failed??=e}
  cloudProgress={done:cloudProgress.done+1,total:jobs.length};await save()
 }
 await save();
 if(!out.ask&&state.old.length)out.ask={kind:'old',drive:state.old.filter(o=>o.id).length,here:state.old.filter(o=>!o.id).length,names:state.old.slice(0,3).map(o=>filename(o.path))};
 if(!out.ask&&foreign.length)out.ask={kind:'foreign',count:foreign.length,names:foreign.slice(0,3).map(filename)};
 if(!out.ask&&state.askNew)out.ask={kind:'new',count:entries.size+fresh.length,bytes:bytes||[...entries.values()].reduce((n,x)=>n+x.size,0)};
 if(failed&&!out.again)throw failed;return {...out,total:Object.keys(links).length}
}
async function answerSync({kind,choice}){
 if(kind==='new'){const key=syncKey(),state=await getMeta(key);if(state){delete state.askNew;state.incoming=choice==='all'?'here':'drive';await saveMeta(key,state)}if(choice==='all')await changeCloudFiles(all=>{for(const x of Object.values(all))if(x.account===cloudSession.user.id)delete x.place});return browserSync()}
 return browserSync({kind,choice})
}
/* Sync was off for a while. What is missing here since then comes back; it is not deleted elsewhere. */
async function markGap(){const key=syncKey(),state=await getMeta(key);if(state)await saveMeta(key,{...state,gap:true})}
/* Leaving a shared device: remove what is safely in Drive. The memory of this device goes first, so none of it counts as deleted. */
async function forgetSynced(){
 await browserSync();const key=syncKey(),links=Object.values((await getMeta(key))?.links||{}),safe=new Map(links.map(k=>[k.path,k.hash])),gone=[];
 for(const rec of await listStore('files'))if(safe.get(rec.path)===await localHash(rec)&&!heldPaths.has(rec.path))gone.push([rec.path,rec.modified]);
 cloudEnabled=false;await saveSyncChoice();
 return tx(['files','folders','meta'],'readwrite',async t=>{
  const f=t.objectStore('files'),d=t.objectStore('folders');await reqResult(t.objectStore('meta').delete(key));let removed=0;
  for(const [path,modified] of gone)if((await reqResult(f.get(path)))?.modified===modified){await reqResult(f.delete(path));removed++}
  const left=await reqResult(f.getAllKeys());for(const p of await reqResult(d.getAllKeys()))if(gone.some(([g])=>g.startsWith(p+'/'))&&!left.some(x=>x.startsWith(p+'/')))await reqResult(d.delete(p));
  return {removed,left:left.length}})
}
/* Free space in the user's Drive. No limit means an unlimited account. */
async function driveSpace(){const q=(await driveFetch((await driveAccess()).access_token,'https://www.googleapis.com/drive/v3/about?fields=storageQuota')).storageQuota||{};return {limit:Number(q.limit)||0,used:Number(q.usage)||0}}
/* Before sync is switched off for good: bring everything here that is only in Drive. */
async function fetchDriveOnly(){
 const token=(await driveAccess()).access_token;let n=0;
 for(const [id,x] of Object.entries(await getMeta('cloud-files')||{}))if(x.account===cloudSession.user.id){const b=await driveContent(token,{id,hash:x.hash,path:x.path});if(await putSynced(x.path,b,{entry:id,modified:x.modified,place:x.place==='drive'?undefined:x.place}))n++}
 return {fetched:n}
}

/* ---- when: on opening Folio, a few seconds after a change, and every minute while Folio is open and visible ---- */
let syncedAt=0,changedHere=false,soon=0;
function touched(wait=5000){changedHere=true;clearTimeout(soon);soon=setTimeout(autoSync,wait)}
async function autoSync(){
 await restoreSession();if(!cloudEnabled||document.hidden||!navigator.onLine)return;if(cloudBusy){clearTimeout(soon);soon=setTimeout(autoSync,3000);return}
 if(!changedHere&&Date.now()-syncedAt<60000)return;syncedAt=Date.now();changedHere=false;
 try{await browserSync()}catch(e){cloudError=/another tab/.test(e.message)?null:e.message}
 if(typeof refresh==='function')refresh()
}
setInterval(autoSync,15000);window.addEventListener('online',()=>{syncedAt=0;autoSync()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-syncedAt>10000)syncedAt=0;autoSync()});
