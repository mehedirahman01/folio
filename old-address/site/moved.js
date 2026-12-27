/* The page at Folio's old address. Browsers keep files separately for each address, so whatever was stored here can only be saved from here.
   It reads the storage of Folio 1.2 to 1.10 and never changes or deletes a document. */
const NAME='folio-pwa-v12',$=id=>document.getElementById(id);
const answer=r=>new Promise((good,bad)=>{r.onsuccess=()=>good(r.result);r.onerror=()=>bad(r.error)});
const open=()=>new Promise((good,bad)=>{const r=indexedDB.open(NAME);let empty=false;
 r.onupgradeneeded=()=>{empty=true;r.transaction.abort()}; // there was no Folio here: leave nothing behind
 r.onsuccess=()=>good(r.result);r.onerror=e=>{e.preventDefault();empty?good(null):bad(r.error)}});
const blobOf=x=>x?.blob instanceof Blob?x.blob:x?.data?new Blob([x.data],{type:x.type||''}):null;
const size=n=>n<1024?n+' bytes':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
async function stored(){
 const db=await open();if(!db)return [];const has=n=>db.objectStoreNames.contains(n),all=n=>has(n)?answer(db.transaction(n).objectStore(n).getAll()):[],meta=k=>has('meta')?answer(db.transaction('meta').objectStore('meta').get(k)):null,found=[];
 const add=(path,note,x)=>{const blob=blobOf(x);if(blob)found.push({path,note,blob})};
 for(const x of await all('files'))add(x.path,'',x);
 for(const x of await all('trash'))add('Trash/'+x.path,'in the Trash',x);
 const pages=(await meta('scan-draft'))?.pages||[];for(let i=0;i<pages.length;i++){const x=await meta('scan-page-'+pages[i].id),kind=blobOf(x)?.type;add(`Unfinished scan/Page ${i+1}.${kind==='image/png'?'png':kind==='image/webp'?'webp':'jpg'}`,'from an unfinished scan',x)}
 return found
}
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n});
function crc(bytes){let c=~0;for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^c>>>8;return ~c>>>0}
/* A ZIP file without compression. The documents stay on disk except for the one being read. */
async function zip(files,step){
 const parts=[],list=[],names=new Set();let at=0;
 for(const [i,f] of files.entries()){
  step(i+1);let path=f.path;for(let n=2;names.has(path.toLowerCase());n++)path=f.path.replace(/(\.[^./]*)?$/,e=>` (${n})${e}`);names.add(path.toLowerCase());
  const name=new TextEncoder().encode(path),sum=crc(new Uint8Array(await f.blob.arrayBuffer())),head=(central)=>{
   const v=new DataView(new ArrayBuffer(central?46:30));let o=0;const n2=x=>{v.setUint16(o,x,true);o+=2},n4=x=>{v.setUint32(o,x,true);o+=4};
   n4(central?0x02014b50:0x04034b50);if(central)n2(20);n2(20);n2(0x800);n2(0);n2(0);n2(0x21);n4(sum);n4(f.blob.size);n4(f.blob.size);n2(name.length);n2(0);if(central){n2(0);n2(0);n2(0);n4(0);n4(at)}return v.buffer};
  list.push(head(true),name);parts.push(head(false),name,f.blob);at+=30+name.length+f.blob.size
 }
 const length=new Blob(list).size;if(at+length>=2**32||files.length>65535)throw Error('too large');
 const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,length,true);end.setUint32(16,at,true);
 return new Blob([...parts,...list,end.buffer],{type:'application/zip'})
}
/* Phones save through the share sheet: installed on an iPhone, a plain download can end on a page without a way back. */
async function save(blob,name){
 const file=new File([blob],name,{type:blob.type||'application/octet-stream'});
 if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]}))try{await navigator.share({files:[file]});return true}catch(e){if(e.name==='AbortError')return false}
 const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return true
}
function show(files){
 $('left').hidden=false;const many=files.length>1;
 $('about').textContent=(many?`${files.length} files are`:'One file is')+' still stored in this browser at the old address. Save '+(many?'them':'it')+' and add '+(many?'them':'it')+' to the new Folio. Files that you synced are in your Google Drive too.';
 const all=$('all'),state=$('state');all.hidden=!many;let ready;
 all.onclick=async()=>{
  if(ready){if(await save(ready,'Folio files.zip'))state.textContent='Check that the ZIP file is where you saved it. The files stay here as well.';return}
  all.disabled=true;try{ready=await zip(files,n=>state.textContent=`Packing ${n} of ${files.length}…`);all.textContent='Save the ZIP file ('+size(ready.size)+')';state.textContent='The ZIP file is ready.'}
  catch{state.textContent='The files could not be packed together. Save them one by one below.'}all.disabled=false};
 $('files').replaceChildren(...files.map(f=>{const row=document.createElement('li'),text=document.createElement('div'),small=document.createElement('small'),b=document.createElement('button');
  text.textContent=f.path.replace(/^Trash\//,'');small.textContent=size(f.blob.size)+(f.note?', '+f.note:'');text.append(small);b.type='button';b.textContent='Save';b.setAttribute('aria-label','Save '+f.path);
  b.onclick=()=>save(f.blob,f.path.split('/').pop()).catch(()=>{$('state').textContent='This file could not be saved.'});row.append(text,b);return row}))
}
stored().then(files=>{if(files.length)show(files)},()=>{$('left').hidden=false;$('all').hidden=true;$('about').textContent='This browser did not let Folio look for files stored here. Close other Folio windows and open this page again.'});
/* Now that this page is open, the old program files are no longer needed. The documents are not in there. */
(async()=>{for(const r of await navigator.serviceWorker?.getRegistrations()||[])await r.unregister();for(const n of await self.caches?.keys()||[])if(/^folio-(shell|pack)-/.test(n))await caches.delete(n)})().catch(()=>{});
