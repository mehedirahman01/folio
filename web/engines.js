/* Pinned BentoPDF 2.8.12 engine adapters. No external Office installation.
   Identifiers are version-specific exports from the verified upstream assets. */
const OFFICE_CONVERT_TYPES=new Set(['doc','docx','odt','rtf','xls','xlsx','ods','csv','tsv','ppt','pptx','odp','odg']);
/* The same engine prints these too, but they are not Office files. */
const OFFICE_TEXT_TYPES=['txt','html','htm'];
const asset=(file)=>import('/assets/'+file);
let officeQueue=Promise.resolve();
async function packStatus(){const r=await fetch('/workspace-api/office-pack',{cache:'no-store'});if(!r.ok)throw Error('Office module status unavailable');return r.json()}
function officeBytes(file,progress=()=>{}){
 const task=officeQueue.then(async()=>{
  const ext=file.name.split('.').pop().toLowerCase();if(!OFFICE_CONVERT_TYPES.has(ext)&&!OFFICE_TEXT_TYPES.includes(ext))throw Error('Unsupported Office format');
  if(file.size>150*1024*1024)throw Error('File exceeds the 150 MB limit');
  if(!(await packStatus()).installed)throw Error('Download the Office conversion module first.');
  if(!crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw Error('Office conversion requires browser support for cross-origin isolation and SharedArrayBuffer. Check deployment headers or use Folio desktop.');
  progress('Loading Office engine…');
  const {t:getConverter}=await asset('libreoffice-loader-DStrW2e-.js');
  const {guardOffice}=await import('/workspace/office-guard.js');
  const engine=guardOffice(getConverter('/libreoffice-wasm/'));
  {
   await engine.initialize(p=>progress(p.message));
   progress('Converting '+file.name+'…');
   const blob=await engine.convertToPdf(['csv','tsv'].includes(ext)?await tableFile(file):ext==='txt'?new File(['\uFEFF',(await textOf(file)).replace(/^\uFEFF/,'')],file.name):file);
   if(!blob.size||blob.size>150*1024*1024||!(await blob.slice(0,5).text()).startsWith('%PDF-'))throw Error('Invalid or oversized PDF output');
   return blob;
  } // Keep the worker alive for the workspace session; upstream destroy can hang.
 });
 officeQueue=task.catch(()=>{});return task;
}
let pdfLibPromise;
async function pdfLib(){return pdfLibPromise??=asset('es-CPD-7Unk.js').then(m=>{m.n();return {PDFDocument:m.l,degrees:m.Yn,PDFName:m.xa,PDFArray:m.Ta,PDFNumber:m.Da}})}
const stem=name=>name.replace(/\.[^.]+$/,'');
const resultPDF=(name,data)=>({name,blob:new Blob([data],{type:'application/pdf'})});
function pageOrder(text,count){
 const raw=text.trim();if(!raw)return Array.from({length:count},(_,i)=>i);
 const out=[];
 for(const item of raw.split(',')){
  const m=item.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw Error('Use page numbers or ranges, e.g. 1,3-5.');
  const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b<1||a>count||b>count||out.length+Math.abs(a-b)+1>2000)throw Error('Page number is outside this document or range is too large.');
  for(let i=a;;i+=a<=b?1:-1){out.push(i-1);if(i===b)break}
 }
 return out;
}
/* EXIF orientation tag (1 = upright). PDF viewers ignore this tag, so rotated photos must be redrawn. */
function jpegOrientation(data){
 try{const v=new DataView(data);if(v.getUint16(0)!==0xffd8)return 1;
  for(let p=2;p+4<v.byteLength&&v.getUint8(p)===0xff;){const marker=v.getUint8(p+1);if(marker===0xda)break;
   if(marker===0xe1&&v.getUint32(p+4)===0x45786966){const t=p+10,le=v.getUint16(t)===0x4949,ifd=t+v.getUint32(t+4,le);
    for(let i=0,n=v.getUint16(ifd,le);i<n;i++)if(v.getUint16(ifd+2+i*12,le)===0x0112){const o=v.getUint16(ifd+10+i*12,le);return o>=1&&o<=8?o:1}return 1}
   p+=2+v.getUint16(p+2)}
 }catch{}return 1
}
/* Photos of an iPhone. Safari reads them itself, other browsers need this converter, which takes a few seconds. */
const heicCopies=new WeakMap();
async function photoBitmap(file){
 try{return await createImageBitmap(file)}catch(e){
  if(!/\.hei[cf]$/i.test(file.name||'')&&!/hei[cf]/.test(file.type))throw e;
  if(!heicCopies.has(file))heicCopies.set(file,asset('heic2any-C1Zf-smx.js').then(m=>m.t()({blob:new Blob([file],{type:'image/heic'}),toType:'image/jpeg',quality:.92})).then(r=>[r].flat()[0]));
  return createImageBitmap(await heicCopies.get(file))
 }
}
const MAX_SCAN_SIDE=3000; // About 250 dpi on A4, and within the canvas limits of older iPhones.
const IMAGE_QUALITY={high:[3000,.9],balanced:[2200,.8],small:[1500,.62]};
async function scanCanvas(file,quad,options){
 const side=options.quality?IMAGE_QUALITY[options.quality][0]:MAX_SCAN_SIDE;
 let bitmap;try{bitmap=await photoBitmap(file)}catch{throw Error('This browser cannot read '+file.name+'. Save the photo as JPEG and try again.')}
 try{
  const source=quad?warpPage(bitmap,quad,side):bitmap,ratio=Math.max(0,Math.min(.2,Number(options.trim||0)/100)),x=Math.floor(source.width*ratio),y=Math.floor(source.height*ratio),sw=source.width-2*x,sh=source.height-2*y,scale=Math.min(1,side/Math.max(sw,sh));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
  const c=canvas.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(source,x,y,sw,sh,0,0,canvas.width,canvas.height);
  return applyFilter(canvas,options.enhance)
 }finally{bitmap.close()}
}
async function embedCanvas(doc,canvas,quality=.88){const image=await doc.embedJpg(await (await canvasBlob(canvas,'image/jpeg',quality)).arrayBuffer());canvas.width=canvas.height=1;return image}
const PAPER={a3:[841.89,1190.55],a4:[595.28,841.89],a5:[419.53,595.28],letter:[612,792],legal:[612,1008]};
/* Adds a page of the chosen size and centres the image on it. Shapes within 10% of the paper fill it. */
function placeImage(doc,image,paper){
 const ratio=image.width/image.height;let size=PAPER[paper];if(size){if(ratio>1)size=[size[1],size[0]]}else{const k=Math.min(1,1440/Math.max(image.width,image.height));size=[image.width*k,image.height*k]}
 const want=size[0]/size[1];let width=size[0],height=size[1];if(Math.abs(ratio/want-1)>.1){if(ratio>want)height=width/ratio;else width=height*ratio}
 const page=doc.addPage(size),box={x:(size[0]-width)/2,y:(size[1]-height)/2,width,height};page.drawImage(image,box);return {page,box}
}
/* The paper that merged pages should get, or nothing to keep each page as it is. */
function mergePaper(options,first){
 if(!options.size||options.size==='keep')return null;
 if(options.size==='first')return first;
 if(options.size!=='custom')return PAPER[options.size];
 const size=[options.width,options.height].map(v=>Number(String(v??'').replace(',','.'))/25.4*72);
 if(!size.every(v=>v>=28&&v<=14400))throw Error('Enter a width and height between 10 and 5000 mm.');return size
}
const pageLooks=page=>{const b=page.getCropBox(),turned=page.getRotation().angle%180!==0;return turned?[b.height,b.width]:[b.width,b.height]};
/* Puts a page on paper of another size: scaled as a whole, centred, with its links and form fields moved along. */
function fitPage(page,paper,orientation,{PDFName,PDFArray,PDFNumber}){
 const looks=pageLooks(page),wide=looks[0]>looks[1];let [w,h]=paper;
 if(orientation==='auto'&&looks[0]!==looks[1]&&w!==h&&wide!==(w>h))[w,h]=[h,w];
 if(page.getRotation().angle%180!==0)[w,h]=[h,w];
 const box=page.getCropBox();if(Math.abs(box.width-w)<.5&&Math.abs(box.height-h)<.5)return;
 const k=Math.min(w/box.width,h/box.height),dx=(w-box.width*k)/2-box.x*k,dy=(h-box.height*k)/2-box.y*k;
 page.translateContent(-box.x,-box.y);page.scaleContent(k,k);page.translateContent((w-box.width*k)/2,(h-box.height*k)/2);
 const move=list=>{for(let i=0;i<list.size();i++){const v=list.lookup(i);if(v instanceof PDFArray)move(v);else if(v instanceof PDFNumber)list.set(i,PDFNumber.of(v.asNumber()*k+(i%2?dy:dx)))}};
 const notes=page.node.Annots();if(notes)for(let i=0;i<notes.size();i++){const note=notes.lookup(i);for(const key of ['Rect','QuadPoints','Vertices','InkList','L','CL']){const list=note.lookup?.(PDFName.of(key));if(list instanceof PDFArray)move(list)}}
 for(const key of ['BleedBox','TrimBox','ArtBox'])page.node.delete(PDFName.of(key));
 page.setMediaBox(0,0,w,h);page.setCropBox(0,0,w,h)
}
async function pdfExport(id,files,options,progress){
 const {PDFDocument,degrees}=await pdfLib();
 const load=async file=>PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});
 const copy=async (target,source,indices)=>{for(const p of await target.copyPages(source,indices))target.addPage(p)};
 if(id==='merge-pdf'){
  const dest=await PDFDocument.create();mergePaper({...options,size:options.size==='first'?'':options.size});
  for(const [i,file] of files.entries()){progress('Adding '+file.name+'…');const src=await load(file);await copy(dest,src,pageOrder(options.ranges?.[i]||'',src.getPageCount()))}
  const lib=await pdfLib(),first=dest.getPageCount()?pageLooks(dest.getPage(0)):null,paper=mergePaper(options,first);
  if(paper)for(const page of dest.getPages())fitPage(page,paper,options.orientation||'auto',lib);
  return [resultPDF('merged.pdf',await dest.save())];
 }
 if(id==='image-to-pdf'){
  const dest=await PDFDocument.create();
  for(const file of files){
   progress('Adding '+file.name+'…');const data=await file.arrayBuffer();const quad=options.quads?.[scanKey(file)];
   const edited=quad||options.enhance&&options.enhance!=='none'||Number(options.trim)>0||!!options.quality;let image;
   if(!edited&&/\.png$/i.test(file.name))image=await dest.embedPng(data);
   else if(!edited&&/\.jpe?g$/i.test(file.name)&&jpegOrientation(data)===1)image=await dest.embedJpg(data);
   else image=await embedCanvas(dest,await scanCanvas(file,quad,options),IMAGE_QUALITY[options.quality]?.[1]);
   placeImage(dest,image,options.paper);
  }
  return [resultPDF('images_to_pdf.pdf',await dest.save())];
 }
 const src=await load(files[0]), indices=pageOrder(options.pages||'',src.getPageCount());
 if(id==='rotate-pdf'){for(const i of new Set(indices)){const page=src.getPage(i);page.setRotation(degrees(page.getRotation().angle+Number(options.rotation)))}return [resultPDF(stem(files[0].name)+'-rotated.pdf',await src.save())]}
 if(id==='split-pdf'&&options.mode&&options.mode!=='pages'){
  const count=src.getPageCount(),all=src.getPageIndices(),n=Math.floor(Number(options.every));let parts;
  if(options.mode==='each')parts=all.map(i=>[[i],'page '+(i+1)]);
  else if(options.mode==='every'){if(!(n>=1))throw Error('Enter how many pages each PDF should have.');parts=[];for(let i=0;i<count;i+=n){const part=all.slice(i,i+n);parts.push([part,'pages '+(i+1)+'-'+(i+part.length)])}}
  else if(options.mode==='ranges'){if(!(options.pages||'').trim())throw Error('Enter the page ranges, for example 1-3, 4-6.');parts=options.pages.split(',').map(x=>x.trim()).filter(Boolean).map(x=>[pageOrder(x,count),'pages '+x.replace(/\s/g,'')])}
  else parts=[[all.filter(i=>i%2===(options.mode==='odd'?0:1)),options.mode+' pages']];
  if(parts.length>200)throw Error('That would create more than 200 files. Use larger parts.');if(parts.some(p=>!p[0].length))throw Error('There are no pages to extract.');
  const results=[];for(const [part,label] of parts){progress('Creating '+label+'…');const d=await PDFDocument.create();await copy(d,src,part);results.push(resultPDF(stem(files[0].name)+' '+label+'.pdf',await d.save()))}return results
 }
 const dest=await PDFDocument.create();
 if(options.order){if(!options.order.length)throw Error('Keep at least one page.');for(const {index,rotate} of options.order){const [page]=await dest.copyPages(src,[index]);if(rotate)page.setRotation(degrees(page.getRotation().angle+rotate));dest.addPage(page)}}
 else await copy(dest,src,indices);
 return [resultPDF(stem(files[0].name)+(id==='split-pdf'?'-extracted':'-organized')+'.pdf',await dest.save())];
}
async function executeNative(id,files,options,progress){
 if(['crop-pdf','add-watermark','protect-pdf','sign-pdf','deskew-pdf','ocr-pdf'].includes(id))return executeExtra(id,files,options,progress);
 if(id==='to-pdf')return toPdf(files,options,progress);if(id==='from-pdf')return fromPdf(files,options,progress);
 if(id==='compress-pdf'){
  const c=await asset('compress-D35sJ7VD.js'),results=[];
  for(const f of files){progress('Compressing '+f.name+'…');
   const r=await c.n(await f.arrayBuffer(),{options:c.u(c.l[options.level]),password:options.password||'',...(Number(options.target)>0?{targetSizeBytes:Math.floor(Number(options.target)*1048576)}:{})});
   if(r.signed)throw Error('Digitally signed PDF left unchanged. Compression could invalidate its signature.');
   const blob=new Blob([new Uint8Array(r.data)],{type:'application/pdf'});
   if(blob.size>=f.size){results.push({name:f.name,blob:f,note:'Already optimized; original bytes preserved.'})}else results.push({name:stem(f.name)+'-compressed.pdf',blob,note:size(f.size)+' → '+size(blob.size)+(r.metTarget===false?' · the smallest this PDF can get':'')});
  }return results;
 }
 return pdfExport(id,files,options,progress);
}
