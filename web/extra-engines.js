const EXTRA_PACKS={
 'ocr-pdf':{id:'ocr',name:'Text recognition',desc:'English, German and Bangla, offline'},
 'deskew-pdf':{id:'advanced',name:'Advanced PDF engine',desc:'Automatic deskew and editable Word conversion'},
 'pdf-to-word':{id:'advanced',name:'Advanced PDF engine',desc:'Automatic deskew and editable Word conversion'}
};
async function extraStatus(id){const r=await fetch('/workspace-api/'+id+'-pack',{cache:'no-store'});if(!r.ok)throw Error('Module status unavailable');return r.json()}
async function extraInstall(id){if(!confirm('Download this optional processing module into Folio? No separate app will be installed.'))throw Error('Download cancelled');return request('/workspace-api/'+id+'-pack?action=install')}
let muPromise;
async function muEngine(){
 if(!(await extraStatus('advanced')).installed)throw Error('Download the advanced PDF module first.');
 return muPromise??=(async()=>{const {PyMuPDF}=await import('/folio-advanced/pymupdf/dist/index.js');const mu=new PyMuPDF({assetPath:'/folio-advanced/pymupdf/assets/'});await mu.load();return mu})().catch(e=>{muPromise=null;throw e});
}
const libraryPdfOptions={cMapUrl:'/pdfjs-viewer/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs-viewer/standard_fonts/',wasmUrl:'/pdfjs-viewer/wasm/',iccUrl:'/pdfjs-viewer/iccs/',isEvalSupported:false,enableXfa:false};
async function rasterPages(file,indices,scale,consume){
 const m=await pdfModule();const task=m.getDocument({data:new Uint8Array(await file.arrayBuffer()),...libraryPdfOptions});
 try{const doc=await task.promise;for(const index of pageOrder(indices||'',doc.numPages)){
  const page=await doc.getPage(index+1);const original=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(scale,4096/Math.max(original.width,original.height))});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;await consume(canvas,index,original);page.cleanup();canvas.width=1;canvas.height=1;
 }}finally{await task.destroy().catch(()=>{})}
}
function canvasBlob(canvas,type='image/png',quality=.92){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),type,quality))}
async function textPng(doc,text,italic){
 const px=96,font=(italic?'italic ':'')+px+'px system-ui,sans-serif',canvas=document.createElement('canvas');let c=canvas.getContext('2d');c.font=font;canvas.width=Math.min(4096,Math.ceil(c.measureText(text).width)+16);canvas.height=Math.ceil(px*1.5);
 c=canvas.getContext('2d');c.font=font;c.fillStyle='#262626';c.textBaseline='middle';c.fillText(text,8,canvas.height/2,canvas.width-16);return doc.embedPng(await (await canvasBlob(canvas)).arrayBuffer())
}
let ocrBusy=false;
/* Text recognition for one job. layer() returns a PDF page holding only invisible, selectable text. */
async function textReader(languages,progress){
 if(ocrBusy)throw Error('Another text recognition task is already running');
 ocrBusy=true;let worker;
 try{
  const {t:createWorker}=await asset('tesseract-runtime-BFCY0uWC.js');const env={VITE_TESSERACT_WORKER_URL:location.origin+'/folio-ocr/worker.min.js',VITE_TESSERACT_CORE_URL:location.origin+'/folio-ocr/core',VITE_TESSERACT_LANG_URL:location.origin+'/folio-ocr/lang'};
  // The first language wins close calls; with English first, ü and ö come out as ii and o.
  const order=['deu','ben','eng'],wanted=[...(languages.length?languages:['eng'])].sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  worker=await createWorker(wanted,1,m=>progress(m.status+' '+Math.round((m.progress||0)*100)+'%'),env);
 }catch(e){ocrBusy=false;throw e}
 return {text:'',async layer(canvas){const {data}=await worker.recognize(canvas,{pdfTextOnly:true},{text:true,pdf:true});this.text=data.text||'';return data.pdf?.length?new Uint8Array(data.pdf):null},async close(){await worker.terminate().catch(()=>{});ocrBusy=false}}
}
async function runOcr(file,options,progress){
 if(!(await extraStatus('ocr')).installed)throw Error('Download the text recognition module first');
 const reader=await textReader(options.languages||ocrChoice(),progress);
 try{
  const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create(),strings=[];
  await rasterPages(file,options.pages,Number(options.resolution)||2.4,async(canvas,index,dim)=>{
   progress('Recognizing page '+(index+1)+'…');const layer=await reader.layer(canvas),box={x:0,y:0,width:dim.width,height:dim.height};
   const image=await doc.embedPng(await (await canvasBlob(canvas)).arrayBuffer()),page=doc.addPage([dim.width,dim.height]);page.drawImage(image,box);if(layer){const [text]=await doc.embedPdf(layer);page.drawPage(text,box)}
   strings.push(reader.text);
  });
  return [{name:stem(file.name)+'-searchable.pdf',blob:new Blob([await doc.save()],{type:'application/pdf'}),note:'Page images with a searchable text layer'},{name:stem(file.name)+'.txt',blob:new Blob([strings.join('\n\n')],{type:'text/plain'})}];
 }finally{await reader.close()}
}
/* Draws one centred mark, a mark at the chosen point, or a repeating pattern. */
function watermarkPage(lib,p,b,{text,font,textImage,picture},opt,grow){
 const image=picture||textImage,angle=Number(opt.angle||0)*Math.PI/180,opacity=Number(opt.opacity||28)/100,rgb=(opt.color||'#262626').match(/\w\w/g).map(x=>parseInt(x,16)/255);let w,h,fontSize;
 if(image){const ratio=image.width/image.height;w=Math.min((picture?b.width*.4:58*ratio)*grow,b.width*1.2);h=w/ratio}else{fontSize=Math.min(42,b.width/Math.max(text.length*.6,8))*grow;w=font.widthOfTextAtSize(text,fontSize);h=fontSize*.72}
 const at=(cx,cy)=>{const x=cx-w/2*Math.cos(angle)+h/2*Math.sin(angle),y=cy-w/2*Math.sin(angle)-h/2*Math.cos(angle),rotate=lib.Yn(Number(opt.angle||0));if(image)p.drawImage(image,{x,y,width:w,height:h,opacity,rotate});else p.drawText(text,{x,y,size:fontSize,font,color:lib.Ht(...rgb),opacity,rotate})};
 if(opt.layout==='tiled'){const reach=Math.hypot(w,h)*.55,dx=Math.max(90,w*Math.cos(angle)+60,reach),dy=Math.max(80,Math.abs(w*Math.sin(angle))+h+50);let row=0;for(let y=b.y+dy/2;y<b.y+b.height+dy/2;y+=dy,row++)for(let x=b.x+(row%2?0:dx/2);x<b.x+b.width+dx/2;x+=dx)at(x,y)}
 else if(opt.position)at(b.x+opt.position[0]*b.width,b.y+(1-opt.position[1])*b.height);else at(b.x+b.width/2,b.y+b.height/2)
}
async function executeExtra(id,files,opt,progress){
 const file=files[0];
 if(id==='deskew-pdf'||id==='pdf-to-word'){
  progress('Loading optional engine…');const mu=await muEngine();const results=[];
  for(const f of files){progress('Processing '+f.name+'…');if(id==='deskew-pdf'){const result=await mu.deskewPdf(f,{threshold:.5,dpi:150});results.push({name:stem(f.name)+'-deskewed.pdf',blob:result.pdf})}else{results.push({name:stem(f.name)+'.docx',blob:await mu.pdfToDocx(f)})}}
  return results;
 }
 if(id==='ocr-pdf')return runOcr(file,opt,progress);
 if(id==='pdf-to-jpg'){
  const results=[];await rasterPages(file,opt.pages,Number(opt.quality||1.5),async(canvas,index)=>{progress('Rendering page '+(index+1));results.push({name:stem(file.name)+'-page-'+(index+1)+'.jpg',blob:await canvasBlob(canvas,'image/jpeg')})});return results;
 }
 if(id==='protect-pdf'){
  if(!opt.password)throw Error('Enter a password');progress('Encrypting using qpdf…');const {C:initialize}=await asset('ui-C7IuVkb9.js');const q=await initialize();const key=crypto.randomUUID(),input='/'+key+'.pdf',out='/'+key+'-out.pdf';
  try{q.FS.writeFile(input,new Uint8Array(await file.arrayBuffer()));q.callMain([input,'--encrypt',opt.password,opt.password,'256','--',out]);return[resultPDF(stem(file.name)+'-protected.pdf',new Uint8Array(q.FS.readFile(out,{encoding:'binary'})))]}finally{for(const path of [input,out])try{q.FS.unlink(path)}catch{}}
 }
 const lib=await asset('es-CPD-7Unk.js');lib.n();const doc=await lib.l.load(await file.arrayBuffer(),{updateMetadata:false}), indices=pageOrder(opt.pages||'',doc.getPageCount());
 if(id==='crop-pdf'){
  const m=opt.margins||[opt.margin,opt.margin,opt.margin,opt.margin].map(Number);if(m.some(v=>!(v>=0))||!m.some(v=>v>0))throw Error('Enter how much to trim from at least one side.');
  for(const i of new Set(indices)){const p=doc.getPage(i),b=p.getCropBox();if(b.width<=m[1]+m[3]+10||b.height<=m[0]+m[2]+10)throw Error('That would trim away the whole page.');p.setCropBox(b.x+m[3],b.y+m[2],b.width-m[1]-m[3],b.height-m[0]-m[2])}
 }else if(id==='add-watermark'||id==='sign-pdf'){
  const text=(opt.text||'').trim();if(!text&&!(id==='sign-pdf'?opt.signature:opt.image))throw Error(id==='sign-pdf'?'Type your name, draw a signature or choose a photo of one.':'Enter the watermark text or choose an image.');
  const font=await doc.embedFont(id==='sign-pdf'?lib.y.TimesRomanItalic:lib.y.Helvetica);
  // Built-in PDF fonts cover Western European text only; draw other scripts with the device's own fonts.
  let textImage=null;if(!opt.signature&&!opt.image){try{font.encodeText(text)}catch{textImage=await textPng(doc,text,id==='sign-pdf')}}
  const signature=opt.signature?await doc.embedPng(opt.signature):null,picture=opt.image?await doc.embedPng(opt.image):null,grow=Number(opt.scale||100)/100;
  for(const i of new Set(indices)){
   const p=doc.getPage(i),b=p.getCropBox();if(signature){const dims=signature.scale(Math.min(180,b.width*.4)*grow/signature.width);const x=opt.position?b.x+Math.max(0,Math.min(b.width-dims.width,opt.position[0]*b.width)):b.x+b.width-dims.width-24,y=opt.position?b.y+Math.max(0,Math.min(b.height-dims.height,(1-opt.position[1])*b.height)):b.y+24;p.drawImage(signature,{x,y,...dims});continue}
   if(id==='add-watermark'){watermarkPage(lib,p,b,{text,font,textImage,picture},opt,grow);continue}
   if(textImage){const ratio=textImage.width/textImage.height,w=Math.min(22*grow*ratio,b.width*.8),h=w/ratio,x=opt.position?b.x+Math.max(0,Math.min(b.width-w,opt.position[0]*b.width)):b.x+24,y=opt.position?b.y+Math.max(0,Math.min(b.height-h,(1-opt.position[1])*b.height)):b.y+24;p.drawImage(textImage,{x,y,width:w,height:h});continue}
   const fontSize=Math.min(16*grow,b.width/Math.max(text.length*.55,8)),width=font.widthOfTextAtSize(text,fontSize),x=opt.position?b.x+Math.max(0,Math.min(b.width-width,opt.position[0]*b.width)):b.x+24,y=opt.position?b.y+Math.max(0,Math.min(b.height-fontSize,(1-opt.position[1])*b.height)):b.y+24;
   p.drawText(text,{x,y,size:fontSize,font,color:lib.Ht(.15,.15,.15)});
  }
 }else throw Error('Unsupported tool');
 return[resultPDF(stem(file.name)+'-'+({ 'add-watermark':'watermarked','sign-pdf':'signed','crop-pdf':'cropped'}[id])+'.pdf',await doc.save())]
}
