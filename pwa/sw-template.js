/* Generated catalog below. Never cache user data or API calls.
   Engine packs are cached under a content hash, so an app update keeps downloaded engines. */
const C=__CATALOG__;
const shellCache='folio-shell-'+C.version;
const packCache=id=>'folio-pack-'+C.packs[id].hash+'-'+id;
const map=new Map();
for(const [id,p] of Object.entries(C.packs))for(const f of p.files)map.set(f,id);
const shellSet=new Set(C.shell);
const headers={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'};
/* Static hosts such as Cloudflare Pages redirect /x.html to /x. Browsers reject a stored
   redirected response for page loads, so keep only its body and headers. */
const plain=r=>r.redirected?new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers}):r;
async function store(cache,path){
 const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Could not download '+path);await cache.put(path,plain(r))
}
self.addEventListener('install',e=>e.waitUntil((async()=>{const cache=await caches.open(shellCache);await Promise.all(C.shell.map(p=>store(cache,p)));await self.skipWaiting()})()));
async function removeOldCaches(){
 // Someone who keeps the PDF tools offline gets the new ones too: startup.js sees this mark and downloads them.
 for(const name of await caches.keys())if(name.endsWith('-core')&&name!==packCache('core')&&await(await caches.open(name)).match('/__folio_pack_ready__/core'))await(await caches.open(shellCache)).put('/__folio_renew__/core',new Response(''));
 const keep=new Set([shellCache,...Object.keys(C.packs).map(packCache)]);
 for(const name of await caches.keys())if(/^folio-(shell|pack)-/.test(name)&&!keep.has(name))await caches.delete(name)
}
self.addEventListener('activate',e=>e.waitUntil(removeOldCaches().then(()=>self.clients.claim())));
async function cachedAsset(path,id,req){
 const cache=await caches.open(id?packCache(id):shellCache),hit=await cache.match(path);if(hit)return hit;
 const r=plain(await fetch(path,{cache:'no-store'}));if(r.ok&&!req?.headers.has('range'))await cache.put(path,r.clone());return r
}
async function large(path){
 const entry=C.chunks[path],parts=[];for(const p of entry.parts){const r=await cachedAsset(p,map.get(p));if(!r.ok)throw Error('Missing engine chunk');parts.push(await r.blob())}
 const blob=new Blob(parts,{type:entry.type});if(blob.size!==entry.bytes)throw Error('Incomplete engine file');
 return new Response(blob,{headers:{...headers,'Content-Type':entry.type,'Content-Length':String(blob.size)}})
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);let p=u.pathname;
 if(e.request.method!=='GET'||u.origin!==self.location.origin||p.startsWith('/workspace-api/')||p==='/cloud-config.json')return;
 if(e.request.mode==='navigate'&&['/','/workspace','/workspace/','/workspace/index.html'].includes(p)){e.respondWith(cachedAsset('/workspace/index.html',null));return}
 if(u.search&&!p.startsWith('/office-editor/'))return;
 if(C.chunks[p]){e.respondWith(large(p).catch(()=>new Response('Engine data unavailable; download module again',{status:503})));return}
 if(!map.has(p)&&map.has(p+'.html'))p+='.html';
 if(shellSet.has(p)||map.has(p)){
  if(e.request.headers.has('range'))return;
  e.respondWith(cachedAsset(p,map.get(p),e.request));return
 }
});
