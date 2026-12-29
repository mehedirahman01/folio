/* Multi-page scanning: take or choose photos, check each page, then create one PDF.
   An unfinished scan is kept on this device, because iPhones may close Folio while the camera is open. */
const OCR_LANGUAGES=[['eng','English'],['deu','German'],['ben','Bangla']];
const ocrChoice=()=>{try{const v=JSON.parse(localStorage.getItem('folio-ocr-languages'));if(Array.isArray(v)){const known=v.filter(x=>OCR_LANGUAGES.some(l=>l[0]===x));if(known.length)return known}}catch{}return ['eng']};
function languagePicker(onchange){
 const box=el('fieldset','language-picker'),chosen=new Set(ocrChoice());box.append(el('legend','','Languages in the text'));
 for(const [id,name] of OCR_LANGUAGES){const row=el('label'),input=el('input');input.type='checkbox';input.checked=chosen.has(id);input.onchange=()=>{input.checked?chosen.add(id):chosen.delete(id);if(!chosen.size){chosen.add(id);input.checked=true;toast('Choose at least one language.')}const list=OCR_LANGUAGES.map(l=>l[0]).filter(x=>chosen.has(x));localStorage.setItem('folio-ocr-languages',JSON.stringify(list));onchange?.(list)};row.append(input,name);box.append(row)}
 return box
}
const scanFlow=(()=>{
 const root=document.createElement('div'),MAX=50;root.className='scan-flow';let pages=[],editing=null,cropping=false,busy=false,replacing=null,result=null,taken=false,restored=false,serial=0,working=null,status='';
 const options={paper:'a4',name:'',text:false,filter:localStorage.getItem('folio-scan-filter')||'auto'};
 const defaultName=()=>{const d=new Date();return 'Scan '+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const dropMeta=key=>tx(['meta'],'readwrite',t=>reqResult(t.objectStore('meta').delete(key))),recipe=p=>[p.quad,p.rotate,p.wavy?'wavy':'',p.filter].join('|');
 const page=({id,name,quad,sure,rotate,wavy,filter,file,shot})=>({id,name,quad,sure,rotate,wavy,filter,file,shot});
 let made=null;const steps=()=>made||(made=stepHistory(()=>pages.map(page),list=>{
  pages=list.map(s=>{const old=pages.find(p=>p.id===s.id);if(!old||old.shot!==s.shot)saving=saving.then(async()=>saveMeta('scan-page-'+s.id,await freeze(new Blob([s.file],{type:s.file.type})))).catch(()=>{});return Object.assign(old||{},s,{thumbKey:old&&old.shot===s.shot?old.thumbKey:null})});
  working=null;if(!pages.includes(editing))editing=null;cropping=false;result=null;saveDraft();render()}),made.box.lastChild.remove(),made);
 let saving=Promise.resolve();
 const saveDraft=(done=false)=>{taken=done;steps().note();const draft={at:Date.now(),taken,options:{...options},pages:pages.map(({id,name,quad,sure,rotate,wavy,filter})=>({id,name,quad,sure,rotate,wavy,filter}))};saving=saving.then(()=>pages.length||draft.pages.length?saveMeta('scan-draft',draft):dropMeta('scan-draft')).catch(()=>{})};
 async function restore(){
  /* A scan whose PDF was downloaded or shared is finished: coming back starts a new one. */
  if(taken&&!busy){clear();result=null;status='';render()}
  if(restored)return;restored=true;steps().start();render();await unfinished.ready;let draft;try{draft=await getMeta('scan-draft')}catch{}if(!draft?.pages?.length)return;const found=[];
  for(const p of draft.pages){try{const kept=await getMeta('scan-page-'+p.id);if(kept?.blob)found.push({...p,file:kept.blob})}catch{}}
  if(found.length){pages=[...found,...pages];Object.assign(options,draft.options);steps().start();status='Your unfinished scan is still here.';render()}
 }
 async function open(file){try{return await photoBitmap(file)}catch{throw Error('This browser cannot read '+(file.name||'this photo')+'. Save it as JPEG and try again.')}}
 const cut=(source,p,side)=>turnCanvas(isFullQuad(p.quad)?plain(source,side):warpPage(source,p.quad,side),p.rotate);
 /* How the page bends is measured once for each choice of corners. A whole photo stays as it was taken. */
 function bend(source,p){if(isFullQuad(p.quad))return null;const key=[p.shot,p.quad,p.rotate].join('|');if(p.bend?.key!==key)p.bend={key,slope:pageBend(cut(source,p,1200))};return p.bend.slope}
 function build(source,p,side){const slope=bend(source,p);return applyFilter(evenPage(cut(source,p,side),p.wavy?null:slope),p.filter)}
 function plain(source,side){const scale=Math.min(1,side/Math.max(source.width,source.height)),c=el('canvas');c.width=Math.max(1,Math.round(source.width*scale));c.height=Math.max(1,Math.round(source.height*scale));const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(source,0,0,c.width,c.height);return c}
 /* The page being edited keeps one reduced copy, so filters and corners respond at once. */
 async function load(p){if(working?.id===p.id)return working.canvas;const bitmap=await open(p.file);const canvas=plain(bitmap,1600);bitmap.close();if(editing===p)working={id:p.id,canvas};return canvas}
 async function thumb(p){const key=recipe(p);if(p.thumbKey===key)return p.thumb;const canvas=build(await load(p),p,700),blob=await canvasBlob(canvas,'image/jpeg',.8);if(p.thumb)URL.revokeObjectURL(p.thumb);p.thumbKey=key;return p.thumb=URL.createObjectURL(blob)}
 async function add(files){
  if(busy)return;await restore();const target=replacing;replacing=null;result=null;busy=true;let added=null;
  try{for(const file of files.slice(0,target?1:MAX)){
   if(!target&&pages.length>=MAX){toast('A scan can have up to '+MAX+' pages.');break}
   status='Finding the page…';render();await new Promise(r=>setTimeout(r));
   try{const bitmap=await open(file);let found;try{found=await findPage(bitmap)}finally{bitmap.close()}
    const p=target||{id:crypto.randomUUID(),rotate:0,filter:options.filter};if(target){working=null;p.rotate=0}
    Object.assign(p,{shot:crypto.randomUUID(),wavy:false,file,name:file.name||'Photo',quad:found.quad,sure:found.sure,thumbKey:null});if(!target)pages.push(p);added=p;
    try{await saveMeta('scan-page-'+p.id,await freeze(new Blob([file],{type:file.type})))}catch{}
   }catch(e){toast(e.message)}}
  }finally{busy=false;status='';saveDraft()}
  if(added&&(files.length===1||target)){editing=added;cropping=!added.sure}else if(added){editing=null;working=null}render()
 }
 function remove(p){pages=pages.filter(x=>x!==p);if(p.thumb)URL.revokeObjectURL(p.thumb);saving=saving.then(()=>dropMeta('scan-page-'+p.id)).catch(()=>{});if(editing===p){editing=null;working=null}saveDraft();render()}
 function clear(){for(const p of pages){if(p.thumb)URL.revokeObjectURL(p.thumb);saving=saving.then(()=>dropMeta('scan-page-'+p.id)).catch(()=>{})}pages=[];editing=working=null;options.name='';steps().start();saveDraft()}
 async function discard(){await restore();const kept=pages,had={...options};clear();result=null;status='';await saving;return kept.length?async()=>{pages=[...kept,...pages];Object.assign(options,had);for(const p of kept)await saveMeta('scan-page-'+p.id,await freeze(new Blob([p.file],{type:p.file.type})));steps().start();saveDraft();await saving}:null}
 const camera=()=>$('#camera-input').click(),library=()=>fittingFiles(TO_PDF.image).length?pickSheet({title:'Choose photos',types:TO_PDF.image,multi:true,take:add}):$('#scan-input').click();
 function iconButton(name,label,fn,cls='secondary'){const b=button('',fn,cls+' scan-action');b.append(icon(name),el('span','',label));return b}

 function drawEmpty(){
  const p=el('div','drop');p.append(el('h3','','Turn paper into a PDF'),el('p','','Take a photo of each page. Folio finds the edges, straightens the page and removes shadows.'),button('Take a photo',camera,'primary'),' ',button('Choose photos',library));root.append(p);
 }
 function drawPages(){
  const head=el('div','scan-head');head.append(backButton(()=>show('home')),el('strong','',pages.length+(pages.length===1?' page':' pages')),steps().box,button('Start new',async()=>{if(await askFirst('Start a new scan?','The pages you have scanned here are deleted.','Delete and start new',true)){clear();result=null;render()}},'text-button'));root.append(head);
  const grid=el('div','scan-grid');pages.forEach((p,i)=>{
   const card=el('div','scan-card'),tile=button('',()=>{editing=p;cropping=false;result=null;render()},'scan-thumb');tile.setAttribute('aria-label','Edit page '+(i+1));const img=el('img');img.alt='';tile.append(img);thumb(p).then(u=>img.src=u,()=>tile.append(el('span','muted','No preview')));
   const row=el('div','scan-card-row'),move=(label,by,text)=>{const b=button(label,()=>{pages.splice(i+by,0,...pages.splice(i,1));result=null;saveDraft();render()},'secondary');b.setAttribute('aria-label',text+' page '+(i+1));b.disabled=i+by<0||i+by>=pages.length;return b};
   const del=button('×',()=>{result=null;remove(p)},'secondary');del.setAttribute('aria-label','Delete page '+(i+1));row.append(move('←',-1,'Move back'),el('span','scan-number',String(i+1)),move('→',1,'Move forward'),del);card.append(tile,row);if(!p.sure&&isFullQuad(p.quad))card.append(el('small','scan-hint','Edges not found. Tap to check.'));grid.append(card)});
  root.append(grid);const more=el('div','buttons scan-more');more.append(iconButton('scan','Add a page',camera),iconButton('image','Add photos',library));root.append(more);
  const form=el('div','panel scan-finish'),name=el('input');name.value=options.name;name.placeholder=defaultName();name.maxLength=120;name.setAttribute('aria-label','File name');name.oninput=()=>{options.name=name.value;result=null};name.onchange=saveDraft;
  const paper=el('select');for(const [k,label] of [['a4','A4'],['letter','US Letter'],['fit','Same shape as the page']]){const o=el('option','',label);o.value=k;paper.append(o)}paper.value=options.paper;paper.onchange=()=>{options.paper=paper.value;result=null;saveDraft();render()};
  const field=(label,control)=>{const w=el('label','native-field');w.append(el('span','',label),control);return w};form.append(field('File name',name),field('Page size',paper));
  const check=el('label','scan-check'),text=el('input');text.type='checkbox';text.checked=options.text;text.onchange=()=>{options.text=text.checked;result=null;saveDraft();render()};check.append(text,el('span','','Make the text searchable and copyable'));form.append(check);
  if(options.text)form.append(languagePicker(()=>{result=null}),el('p','muted','Best for printed text. Handwriting is often misread. Each page takes a few seconds.'));
  form.append(button('Create PDF',create,'primary native-run'));root.append(form);
  if(result){const box=el('div','panel native-results');box.append(el('h3','','Your PDF'),resultRow(result,folder,'',()=>{clear();status='Saved. The scan was cleared.';result={...result,saved:true};render()},false,()=>saveDraft(true)));root.append(box)}
 }
 function drawEditor(){
  const p=editing,i=pages.indexOf(p),token=++serial,head=el('div','scan-head');head.append(button('← All pages',()=>{editing=null;working=null;render()}),el('strong','','Page '+(i+1)+' of '+pages.length),steps().box);root.append(head);
  const stage=el('div','scan-stage');root.append(stage);const canvas=el('canvas');stage.append(canvas);const alive=()=>token===serial&&editing===p;
  if(cropping){
   root.append(el('p','muted scan-tip',p.sure?'Drag the corners to the edges of the page.':'Folio could not find the page edges. Drag the corners to the page, or use the whole photo.'));let q=(p.sure||!isFullQuad(p.quad)?p.quad:[[.08,.08],[.92,.08],[.92,.92],[.08,.92]]).map(x=>[...x]),active=-1,source=null;
   const c=canvas.getContext('2d');stage.classList.add('is-cropping');canvas.setAttribute('aria-label','Photo with adjustable page corners');
   const draw=()=>{if(!source)return;const w=canvas.width,h=canvas.height,unit=w/Math.max(1,canvas.clientWidth||w),at=q.map(([x,y])=>[x*w,y*h]);c.drawImage(source,0,0,w,h);c.beginPath();c.rect(0,0,w,h);at.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle='#0007';c.fill('evenodd');c.beginPath();at.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.strokeStyle=validQuad(q)?'#ff8067':'#ff6b6b';c.lineWidth=2.5*unit;c.stroke();
    at.forEach(([x,y])=>{c.beginPath();c.arc(x,y,11*unit,0,7);c.fillStyle='#ffffffd9';c.fill();c.strokeStyle='#c93a22';c.lineWidth=3*unit;c.stroke()});
    if(active>=0){ // Magnifier, kept away from the finger.
     const [x,y]=at[active],r=52*unit,left=x<w/2,cx=left?w-r-10*unit:r+10*unit,cy=r+10*unit,z=2.4,sw=source.width/w;c.save();c.beginPath();c.arc(cx,cy,r,0,7);c.clip();c.fillStyle='#222';c.fillRect(cx-r,cy-r,2*r,2*r);c.drawImage(source,(x-r/z)*sw,(y-r/z)*sw,2*r/z*sw,2*r/z*sw,cx-r,cy-r,2*r,2*r);c.strokeStyle='#c93a22';c.lineWidth=1.5*unit;c.beginPath();c.moveTo(cx-r,cy);c.lineTo(cx+r,cy);c.moveTo(cx,cy-r);c.lineTo(cx,cy+r);c.stroke();c.restore();c.beginPath();c.arc(cx,cy,r,0,7);c.strokeStyle='#fff';c.lineWidth=3*unit;c.stroke()}};
   const point=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))]};let grip=[0,0];
   canvas.onpointerdown=e=>{const m=point(e),r=canvas.getBoundingClientRect();let best=70;q.forEach((v,k)=>{const d=Math.hypot((v[0]-m[0])*r.width,(v[1]-m[1])*r.height);if(d<best){best=d;active=k}});if(active<0)return;grip=[q[active][0]-m[0],q[active][1]-m[1]];canvas.setPointerCapture(e.pointerId);draw()};
   canvas.onpointermove=e=>{if(active<0)return;const m=point(e);q[active]=[Math.max(0,Math.min(1,m[0]+grip[0])),Math.max(0,Math.min(1,m[1]+grip[1]))];draw()};canvas.onpointerup=canvas.onpointercancel=()=>{active=-1;draw()};
   load(p).then(s=>{if(!alive())return;source=s;canvas.width=s.width;canvas.height=s.height;draw();requestAnimationFrame(draw)},e=>toast(e.message));
   const bar=el('div','scan-bar');bar.append(iconButton('search','Find edges',async()=>{if(!source)return;const found=await findPage(source);if(!alive())return;if(found.sure){q=found.quad.map(x=>[...x]);draw()}else toast('No clear page edges found. Drag the corners instead.')}),iconButton('image','Whole photo',()=>{q=fullQuad();draw()}));
   const done=button('Apply',()=>{if(!validQuad(q)){toast('Arrange the corners around the page.');return}p.quad=q;p.sure=true;p.thumbKey=null;cropping=false;result=null;saveDraft();render()},'primary native-run');root.append(bar,done);return
  }
  const show=async()=>{try{const s=await load(p);if(!alive())return;const out=build(s,p,1300);if(!alive())return;canvas.width=out.width;canvas.height=out.height;canvas.getContext('2d').drawImage(out,0,0);canvas.dataset.ready=recipe(p);curve.hidden=!p.bend?.slope}catch(e){toast(e.message)}},curve=el('label','scan-curve'),even=el('input');even.type='checkbox';even.checked=!p.wavy;even.onchange=()=>{p.wavy=!even.checked;result=null;saveDraft();render()};curve.append(even,'Straighten the lines');curve.hidden=true;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Scanned page '+(i+1));show();
  const chips=el('div','scan-filters');chips.setAttribute('role','group');chips.setAttribute('aria-label','Filter');
  for(const [id,label] of SCAN_FILTERS){const b=button('',()=>{p.filter=options.filter=id;localStorage.setItem('folio-scan-filter',id);result=null;saveDraft();chips.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));show()},'scan-filter');b.setAttribute('aria-pressed',p.filter===id);const mini=el('canvas');const dots=screenDots(),W=Math.round(54*dots),H=Math.round(70*dots);mini.width=W;mini.height=H;b.append(mini,el('span','',label));chips.append(b);
   load(p).then(s=>{if(!alive())return;const m=build(s,{...p,filter:id},260),k=Math.max(W/m.width,H/m.height),x=mini.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(m,(W-m.width*k)/2,(H-m.height*k)/2,m.width*k,m.height*k)},()=>{})}
  const bar=el('div','scan-bar');bar.append(iconButton('corners','Corners',()=>{cropping=true;render()}),iconButton('turn','Rotate',()=>{p.rotate=(p.rotate+90)%360;result=null;saveDraft();render()}),iconButton('scan','Retake',()=>{replacing=p;camera()}),iconButton('trash','Delete',()=>{result=null;remove(p)}));
  root.append(chips,curve,bar);
  if(pages.length>1){const nav=el('div','scan-nav'),go=(label,by)=>{const b=button(label,()=>{editing=pages[i+by];working=null;render()});b.disabled=!pages[i+by];return b};nav.append(go('← Previous',-1),button('Use this filter on all pages',()=>{pages.forEach(x=>x.filter=p.filter);result=null;saveDraft();toast('Applied to all pages.',true)},'text-button'),go('Next →',1));root.append(nav)}
  const finish=el('div','scan-next');finish.append(button('Add next page',camera,'secondary'),button('Done',()=>{editing=null;working=null;render()},'primary'));root.append(finish);
 }
 function render(){
  serial++;root.replaceChildren();
  if(status||busy){const s=el('p','scan-status',status);s.setAttribute('role','status');root.append(s)}
  if(busy)return;
  if(editing&&pages.includes(editing))drawEditor();else if(pages.length)drawPages();else{drawEmpty();if(result?.saved){const b=button('Open your documents',()=>{result=null;status='';show('library')},'secondary');root.append(b)}}
  if(!editing)status=''
 }
 async function create(){
  if(busy||!pages.length)return;busy=true;const say=t=>{status=t;const s=root.querySelector('.scan-status');if(s)s.textContent=t;else render()};let reader=null;
  try{
   if(options.text&&!(await extraStatus('ocr')).installed){say('Downloading text recognition…');await extraInstall('ocr')}
   say('Preparing…');const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create();if(options.text)reader=await textReader(ocrChoice(),t=>say('Reading text: '+t));
   for(let i=0;i<pages.length;i++){
    say('Page '+(i+1)+' of '+pages.length+'…');await new Promise(r=>setTimeout(r));const p=pages[i],bitmap=await open(p.file);let canvas;try{canvas=build(bitmap,p,3000)}finally{bitmap.close()}
    const image=await doc.embedJpg(await (await canvasBlob(canvas,'image/jpeg',.82)).arrayBuffer()),{page,box}=placeImage(doc,image,options.paper);
    if(reader){const layer=await reader.layer(canvas);if(layer){const [text]=await doc.embedPdf(layer);page.drawPage(text,box)}}canvas.width=canvas.height=1;
   }
   const name=safeName((options.name.trim()||defaultName()).replace(/\.pdf$/i,''))+'.pdf';doc.setTitle(name.slice(0,-4));result={name,blob:new Blob([await doc.save()],{type:'application/pdf'}),note:pages.length+(pages.length===1?' page':' pages')};
  }catch(e){toast(e.message||'The PDF could not be created.')}finally{await reader?.close();busy=false;status='';render();if(result)root.querySelector('.native-results')?.scrollIntoView({block:'center'})}
 }
 return {root,add,render,restore,discard,saved:()=>saving,get pages(){return pages},open:async files=>{show('scan');await add(files)}}
})();
