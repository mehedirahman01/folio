/* Small pictures of the first page. They are drawn once per file and kept in a database of their own, so the
   documents themselves are never touched and the whole store can be thrown away at any time. */
const COVER_WIDTH=560, COVER_LIMIT=30*1024*1024;
const coverStore=new Promise(resolve=>{try{const q=indexedDB.open('folio-covers',1);q.onupgradeneeded=()=>q.result.createObjectStore('covers');q.onsuccess=()=>resolve(q.result);q.onerror=q.onblocked=()=>resolve(null)}catch{resolve(null)}});
async function coverTable(mode,fn){const db=await coverStore;if(!db)return undefined;try{return await reqResult(fn(db.transaction('covers',mode).objectStore('covers')))}catch{return undefined}}
const coverKey=f=>[f.path,f.size,f.modified].join('|');
const coverSeen=new Map();let coverQueue=Promise.resolve();
/* Gives {url,w,h}, or null when a file has no picture. Files wait in line: phones run out of memory otherwise. */
function coverFor(f){
 /* Files that are not saved in Folio leave nothing behind. */
 if(f.blob)return drawCover(f).then(c=>c&&coverUrl(c)).catch(()=>null);
 const key=coverKey(f);if(!coverSeen.has(key))coverSeen.set(key,(async()=>{
  const kept=await coverTable('readonly',s=>s.get(key));if(kept)return kept.none?null:coverUrl(kept);
  if(f.away){coverSeen.delete(key);return null} // no download just for a picture
  const turn=coverQueue.then(()=>drawCover(f).catch(()=>null));coverQueue=turn;const made=await turn;
  await coverTable('readwrite',s=>s.put(made||{none:true},key));return made&&coverUrl(made)
 })());return coverSeen.get(key)
}
const coverUrl=x=>({url:URL.createObjectURL(new Blob([x.data],{type:'image/jpeg'})),w:x.w,h:x.h});
async function forgetOldCovers(){
 const now=new Set(state.files.map(coverKey));for(const [key,made] of coverSeen)if(!now.has(key)){coverSeen.delete(key);made.then(c=>c&&URL.revokeObjectURL(c.url)).catch(()=>{})}
 for(const key of await coverTable('readonly',s=>s.getAllKeys())||[])if(!now.has(key))coverTable('readwrite',s=>s.delete(key))
}
function coverSheet(w,h){const c=el('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);return [c,x]}
async function drawCover(f){
 const ext=extension(f);if(f.size>COVER_LIMIT&&!IMAGE_TYPES.has(ext))return null;let c;
 if(ext==='pdf')c=await pdfCover(f);else if(IMAGE_TYPES.has(ext))c=await pictureCover(f);else if(OFFICE_PREVIEW_TYPES.has(ext)||SHEET_TYPES.has(ext))c=await textCover(f,ext);
 if(!c)return null;const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.84));return {data:await blob.arrayBuffer(),w:c.width,h:c.height}
}
async function pdfCover(f){
 const task=await loadPdf(f);task.onPassword=update=>update(Error('locked'));
 try{const page=await (await task.promise).getPage(1),v=page.getViewport({scale:1}),big=page.getViewport({scale:COVER_WIDTH/v.width}),[c,x]=coverSheet(big.width,Math.min(big.height,COVER_WIDTH*2.4));await page.render({canvasContext:x,viewport:big}).promise;return c}
 finally{task.destroy().catch(()=>{})}
}
async function pictureCover(f){
 const url=URL.createObjectURL(await fileBlob(f)),img=new Image;
 try{img.src=url;await img.decode();const k=Math.min(1,COVER_WIDTH/img.naturalWidth),[c,x]=coverSheet(img.naturalWidth*k,Math.min(img.naturalHeight*k,COVER_WIDTH*2.4));x.imageSmoothingQuality='high';x.drawImage(img,0,0,img.naturalWidth*k,img.naturalHeight*k);return c}
 finally{URL.revokeObjectURL(url)}
}
/* Office files and notes: their own first words or cells, set on a sheet of paper. */
async function textCover(f,ext){
 const {sections}=await browserOfficePreview({path:f.path,blob:await fileBlob(f)}),first=sections.find(s=>s.rows?.length||s.lines?.some(l=>l.trim()));if(!first)return null;
 const wide=ext==='pptx'||!!first.rows,W=COVER_WIDTH,H=Math.round(ext==='pptx'?W*9/16:wide?W*.707:W*1.414),[c,x]=coverSheet(W,H),pad=W*.09;
 const face=(n,bold,serif)=>x.font=(bold?'600 ':'')+n+'px '+(serif?'ui-serif,"New York",Georgia,serif':'-apple-system,BlinkMacSystemFont,Inter,"Segoe UI",sans-serif');x.fillStyle='#22222a';x.textBaseline='top';
 if(first.rows){
  const rows=first.rows.slice(0,14),cols=Math.min(5,Math.max(...rows.map(r=>r.length),1)),step=(W-pad)/cols,line=(H-pad)/14;
  rows.forEach((r,i)=>{const y=pad/2+i*line;if(!i){x.fillStyle='#eef0f1';x.fillRect(pad/2,y,W-pad,line);x.fillStyle='#22222a'}face(17,!i);r.slice(0,cols).forEach((t,k)=>{x.save();x.beginPath();x.rect(pad/2+k*step,y,step-6,line);x.clip();x.fillText(String(t).slice(0,60),pad/2+k*step+7,y+line/2-9);x.restore()});x.fillStyle='#0000001c';x.fillRect(pad/2,y+line,W-pad,1);x.fillStyle='#22222a'});return c
 }
 let y=pad;const lines=(ext==='pptx'?first.lines:sections.flatMap(s=>s.lines||[])).map(l=>l.trim()),start=lines.findIndex(Boolean);
 for(const [i,text] of lines.slice(start,start+60).entries()){
  const head=!i&&text.length<70,n=ext==='pptx'?(head?42:25):head?33:18,lead=n*(head?1.2:1.55);if(y+lead>H-pad*.6)break;if(!text){y+=lead*.6;continue}
  face(n,head,head);let row='';for(const word of text.slice(0,700).split(/\s+/)){const next=row?row+' '+word:word;if(row&&x.measureText(next).width>W-2*pad){x.fillText(row,pad,y);y+=lead;row=word;if(y+lead>H-pad*.6)break}else row=next}
  if(y+lead<=H-pad*.6){x.fillText(row,pad,y);y+=lead}y+=n*(head?.7:.35)
 }
 return c
}
/* A document drawn as a sheet of paper. Without a picture the sheet carries the name. */
function paper(f){
 const box=el('span','paper'),ext=extension(f),plain=el('span','paper-plain');plain.append(el('b','',f.name.replace(/\.[^.]+$/,'')),el('small','',ext.length<6?ext.toUpperCase():''));box.append(plain);
 box.style.setProperty('--ratio',IMAGE_TYPES.has(ext)?'3/4':SHEET_TYPES.has(ext)?'297/210':ext==='pptx'?'16/9':'210/297');
 coverFor(f).then(c=>{if(!c)return;const img=el('img');img.alt='';img.decoding='async';img.draggable=false;img.onload=()=>{box.style.setProperty('--ratio',c.w+'/'+Math.min(c.h,c.w*1.6));if(c.w>c.h*1.08)box.classList.add('wide');box.classList.toggle('photo',IMAGE_TYPES.has(ext));box.replaceChildren(img)};img.src=c.url});
 if(SHEET_TYPES.has(ext)||ext==='pptx')box.classList.add('wide');return box
}
