/* Change text in a page that is only a picture (a scan, a photo, a flattened PDF): the page is read on the device, a tap on a line opens it,
   and only that line is replaced: its place is filled with the colour of the paper and real letters are written over it. The rest stays as it was. */
const LETTER_FACES=[['Helvetica','Arial,Helvetica,sans-serif','Plain, like Arial'],['Times','"Times New Roman",Times,serif','With serifs, like Times'],['Courier','"Courier New",Courier,monospace','Typewriter']];
const PDF_FACE={Helvetica:['Helvetica','Helvetica-Bold'],Times:['Times-Roman','Times-Bold'],Courier:['Courier','Courier-Bold']};
const faceOf=(name,bold,px)=>(bold?'bold ':'')+px+'px '+LETTER_FACES.find(f=>f[0]===name)[1];
/** Is there no text a person can see on any of the first pages? Invisible text from text recognition does not count. */
async function isPicturePdf(file){
 const m=await pdfModule(),task=m.getDocument({data:new Uint8Array(await file.arrayBuffer()),...libraryPdfOptions});
 try{const doc=await task.promise,{OPS}=m;let pictures=0;
  for(let n=1;n<=Math.min(5,doc.numPages);n++){const page=await doc.getPage(n),{fnArray,argsArray}=await page.getOperatorList();let mode=0;
   for(let i=0;i<fnArray.length;i++){if(fnArray[i]===OPS.setTextRenderingMode)mode=argsArray[i][0];else if(fnArray[i]===OPS.showText&&mode!==3&&mode!==7&&argsArray[i][0].some(g=>g?.unicode?.trim()))return false;else if(/Image/.test(Object.keys(OPS).find(k=>OPS[k]===fnArray[i])))pictures++}page.cleanup()}
  return pictures>0
 }catch{return false}finally{await task.destroy().catch(()=>{})}
}
/** Words of one line that belong together. A wide gap is a new column. */
function lineParts(lines){
 const parts=[];
 for(const line of lines){let part=null;
  for(const w of line.words.filter(w=>w.text.trim()&&w.confidence>40).sort((a,b)=>a.bbox.x0-b.bbox.x0)){const {x0,y0,x1,y1}=w.bbox,h=line.bbox.y1-line.bbox.y0;
   if(part&&x0-part.x1<h*1.1){part.text+=' '+w.text;part.x1=Math.max(part.x1,x1);part.y0=Math.min(part.y0,y0);part.y1=Math.max(part.y1,y1)}else parts.push(part={text:w.text,x0,y0,x1,y1})}}
 return parts
}
/** Shadows and the grain of a photo confuse the text recognition, so it gets a cleaned copy of the same size. */
async function readable(canvas,read){
 const c=el('canvas');c.width=canvas.width;c.height=canvas.height;const x=c.getContext('2d',{willReadFrequently:true});if('filter' in x)x.filter='blur(1.2px)';x.drawImage(canvas,0,0);x.filter='none';
 try{return await read(applyFilter(c,'auto'))}finally{c.width=c.height=1}
}
const middle=list=>list.sort((a,b)=>a-b)[list.length>>1];
/** Finds paper, ink, letters and size of one line. */
function studyLine(canvas,part){
 const pad=Math.max(2,Math.round((part.y1-part.y0)*.14)),x=Math.max(0,part.x0-pad),y=Math.max(0,part.y0-pad),w=Math.min(canvas.width,part.x1+pad)-x,h=Math.min(canvas.height,part.y1+pad)-y;
 const shot=canvas.getContext('2d',{willReadFrequently:true}).getImageData(x,y,w,h),d=shot.data,paper=new ImageData(w,h),p=paper.data,at=(cx,cy,c)=>d[(cy*w+cx)*4+c],usual=[0,1,2].map(c=>{const ring=[];for(let i=0;i<w;i++)ring.push(at(i,0,c),at(i,h-1,c));for(let i=0;i<h;i++)ring.push(at(0,i,c),at(w-1,i,c));return middle(ring)});
 /* The paper is taken from the rows just above and below, smoothed, so shadows go on. A line or letter in there does not count as paper. */
 const reach=Math.max(3,h>>1),edge=(row,c)=>{const raw=[];for(let i=0;i<w;i++){const v=at(i,row,c);raw.push(Math.abs(v-usual[c])<40?v:usual[c])}const out=[];let sum=0,n=0;for(let i=-reach;i<w;i++){if(i+reach<w){sum+=raw[i+reach];n++}if(i-reach-1>=0){sum-=raw[i-reach-1];n--}if(i>=0)out.push(sum/n)}return out};
 for(let c=0;c<3;c++){const top=edge(0,c),low=edge(h-1,c);for(let j=0;j<h;j++)for(let i=0;i<w;i++)p[(j*w+i)*4+c]=top[i]+(low[i]-top[i])*j/(h-1)}
 /* Photographed paper has a grain. A perfectly smooth patch would stand out. */
 let grain=0;for(let i=0;i<w;i++){const v=at(i,0,1);if(Math.abs(v-usual[1])<40)grain+=(v-p[i*4+1])**2}grain=Math.min(12,Math.sqrt(grain/w));for(let i=3;i<p.length;i+=4)p[i]=255;const seen=new ImageData(new Uint8ClampedArray(p),w,h);if(grain>1)for(let i=0;i<w*h;i++){const n=(Math.random()+Math.random()+Math.random()-1.5)*2*grain;for(let c=0;c<3;c++)seen.data[i*4+c]=p[i*4+c]+n}
 const far=new Float32Array(w*h);let most=0;for(let i=0;i<w*h;i++){far[i]=Math.abs(d[i*4]-p[i*4])+Math.abs(d[i*4+1]-p[i*4+1])+Math.abs(d[i*4+2]-p[i*4+2]);most=Math.max(most,far[i])}
 let l=w,t=h,r=0,b=0;const ink=[[],[],[]];for(let i=0;i<w*h;i++){if(far[i]>most*.45){const a=i%w,e=i/w|0;l=Math.min(l,a);r=Math.max(r,a+1);t=Math.min(t,e);b=Math.max(b,e+1)}if(far[i]>most*.85)for(let c=0;c<3;c++)ink[c].push(d[i*4+c])}
 const box={x:x+l,y:y+t,w:Math.max(1,r-l),h:Math.max(1,b-t)},color='#'+ink.map(v=>(v.length?middle(v):0).toString(16).padStart(2,'0')).join('');
 let best=null;const probe=el('canvas');probe.width=box.w;probe.height=box.h;const px=probe.getContext('2d',{willReadFrequently:true});
 for(const [name] of LETTER_FACES)for(const bold of [false,true]){
  px.setTransform(1,0,0,1,0,0);px.clearRect(0,0,box.w,box.h);px.font=faceOf(name,bold,100);const m=px.measureText(part.text),up=m.actualBoundingBoxAscent,tall=up+m.actualBoundingBoxDescent,wide=m.actualBoundingBoxLeft+m.actualBoundingBoxRight;if(!tall||!wide)continue;
  px.setTransform(box.w/wide,0,0,box.h/tall,0,0);px.fillText(part.text,m.actualBoundingBoxLeft,up);const q=px.getImageData(0,0,box.w,box.h).data;let off=Math.abs(Math.log((box.w/wide)/(box.h/tall)))*.35*box.w*box.h*.2;
  for(let j=0;j<box.h;j++)for(let i=0;i<box.w;i++)off+=Math.abs(q[(j*box.w+i)*4+3]/255-Math.min(1,far[(j+t)*w+i+l]/most));
  if(!best||off<best.off)best={off,name,bold,size:100*box.h/tall,stretch:Math.max(.8,Math.min(1.25,(box.w/wide)/(box.h/tall))),left:box.x+m.actualBoundingBoxLeft*box.w/wide,base:box.y+up*box.h/tall}
 }
 return {x,y,w,h,paper:seen,color,...best}
}
/** Where a changed line begins. Numbers stand in columns and keep their right edge. */
function lineStart(part){
 const s=part.look,{text,name,bold,size}=part.now;if(!/^[^\p{L}]*\d[^\p{L}]*$/u.test(part.text))return s.left;
 const c=el('canvas').getContext('2d'),wide=(t,...f)=>{c.font=faceOf(...f);return c.measureText(t).width*s.stretch};return s.left+wide(part.text,s.name,s.bold,s.size)-wide(text,name,bold,size)
}
/** Writes a changed line into the picture on the screen. */
function drawLine(c,part){
 const s=part.look,{text,name,bold,size,color}=part.now;c.putImageData(s.paper,s.x,s.y);if(!text.trim())return;
 c.save();c.translate(lineStart(part),s.base);c.scale(s.stretch,1);c.font=faceOf(name,bold,size);c.fillStyle=color;c.fillText(text,0,0);c.restore()
}
/** The original PDF with the changed lines on top. Pages without a change are not touched. */
async function writePictureText(file,pages){
 const lib=await asset('es-CPD-7Unk.js');lib.n();const doc=await lib.l.load(await file.arrayBuffer(),{updateMetadata:false}),fonts={},at=doc.context,num=n=>+n.toFixed(4)+'';
 const png=async(w,h,draw)=>{const c=el('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const image=await doc.embedPng(await (await canvasBlob(c)).arrayBuffer());c.width=c.height=1;return image};
 for(const [n,{width,height,parts}] of pages){
  const changed=parts.filter(p=>p.now);if(!changed.length)continue;const page=doc.getPage(n),{x,y,width:w,height:h}=page.getCropBox(),turn=(page.getRotation().angle%360+360)%360,wide=turn%180?h:w,k=wide/width,tall=height*k;
  const place={0:[1,0,0,1,x,y],90:[0,1,-1,0,x+w,y],180:[-1,0,0,-1,x+w,y+h],270:[0,-1,1,0,x,y+h]}[turn];let code=`q ${place.map(num).join(' ')} cm\n`;page.node.normalize();
  const picture=(image,px,py,pw,ph)=>{code+=`q ${[pw*k,0,0,ph*k,px*k,tall-(py+ph)*k].map(num).join(' ')} cm ${page.node.newXObject('Line',image.ref)} Do Q\n`};
  for(const p of changed){const s=p.look,{text,name,bold,size,color}=p.now,left=lineStart(p);
   picture(await png(s.w,s.h,c=>c.putImageData(s.paper,0,0)),s.x,s.y,s.w,s.h);if(!text.trim())continue;
   const face=PDF_FACE[name][+bold];let shown;try{fonts[face]??=await doc.embedFont(face);shown=fonts[face].encodeText(text)}catch{} // Letters the built-in fonts of a PDF don't have, such as Bangla, are drawn.
   if(shown)code+=`BT ${color.match(/\w\w/g).map(v=>num(parseInt(v,16)/255)).join(' ')} rg ${page.node.newFontDictionary('Letters',fonts[face].ref)} ${num(size*k)} Tf ${num(s.stretch*100)} Tz ${num(left*k)} ${num(tall-s.base*k)} Td ${shown} Tj ET\n`;
   else{const probe=el('canvas').getContext('2d');probe.font=faceOf(name,bold,size);const m=probe.measureText(text),up=Math.ceil(Math.max(size,m.actualBoundingBoxAscent)),low=Math.ceil(Math.max(size*.4,m.actualBoundingBoxDescent)),full=Math.ceil(m.width*s.stretch+size*.4);
    picture(await png(full*3,(up+low)*3,c=>{c.scale(3,3);c.translate(size*.2,up);c.scale(s.stretch,1);c.font=faceOf(name,bold,size);c.fillStyle=color;c.fillText(text,0,0)}),left-size*.2,s.base-up,full,up+low)}
  }
  const put=t=>at.register(at.flateStream(t));page.node.wrapContentStreams(put('q\n'),put('\nQ\n'+code+'Q\n'))
 }
 return new Blob([await doc.save()],{type:'application/pdf'})
}
/** Opening a picture in Change text offers this instead of a page on which nothing can be tapped. */
async function offerPictureText(file){
 const serial=framePage;if(!await isPicturePdf(file)||framePage!==serial||active!=='edit-pdf-text'||screen.hidden)return;
 const d=openSheet('This page is a picture',el('p','muted','Its letters are part of the picture. Folio can read them on this device. Then you tap a line and change it.'),button('Change text in the picture',()=>{d.close();openPictureText(file)},'primary'),button('Not now',()=>d.close(),'secondary'));d.classList.add('ask-sheet')
}
async function openPictureText(file){
 const d=el('dialog','office-editor picture-text'),head=el('header'),titles=el('div','office-title'),status=el('span','muted'),stage=el('div','picture-stage'),sheet=el('div','picture-page'),panel=el('div','picture-panel'),body=el('div','picture-body'),pages=new Map();
 let reader=null,number=0,count=1,chosen=null,original=null,saved=true,busy=false,closed=false,zoom=1;
 const say=t=>{status.textContent=t},view=window.visualViewport,seat=()=>{d.style.height=view.height+'px';d.style.top=view.offsetTop+'px'},shut=async()=>{closed=true;for(const t of ['resize','scroll'])view?.removeEventListener(t,seat);d.close();d.remove();await reader?.close()};
 const leave=()=>{if(saved)return shut();const ask=openSheet('Leave without your changes?',el('p','muted','The lines you changed are not saved yet.'),button('Stay',()=>ask.close(),'primary'),button('Leave',()=>{ask.close();shut()},'secondary'));ask.classList.add('ask-sheet')};
 const save=button('Save',async()=>{if(busy)return;if(saved&&save.textContent==='Done'){await shut();show('home');return}busy=save.disabled=true;say('Saving…');try{const blob=await writePictureText(file,pages),r=await storeFile((folder?folder+'/':'')+safeName(stem(file.name)+'-edited.pdf'),blob,true);saved=true;await refresh();say('Saved as '+filename(r.path));toast('Saved '+r.path+'. Your original is unchanged.',true)}catch(e){say('Not saved');toast(e.message)}finally{busy=save.disabled=false;save.textContent=saved?'Done':'Save'}},'primary');save.disabled=true;
 titles.append(el('strong','',file.name),status);head.append(backButton(leave),titles,save);stage.append(sheet);body.append(stage,panel);d.append(head,body);d.setAttribute('aria-label','Change text in a picture');d.addEventListener('cancel',e=>{e.preventDefault();leave()});
 const paint=()=>{const {canvas,parts}=pages.get(number),c=canvas.getContext('2d');c.drawImage(original,0,0);for(const p of parts)if(p.now)drawLine(c,p);sheet.querySelectorAll('.picture-line').forEach((b,i)=>{b.classList.toggle('changed',!!parts[i].now);b.setAttribute('aria-pressed',String(parts[i]===chosen))})};
 const fit=()=>{sheet.style.width=zoom*100+'%'};
 function pick(part){
  if(chosen===part)return;chosen=part;const view=pages.get(number);part.look??=studyLine(original,part);const s=part.look,now=part.now?{...part.now}:{text:part.text,name:s.name,bold:s.bold,size:s.size,color:s.color};
  const change=()=>{part.now={...now};saved=save.disabled=false;save.textContent='Save';say('Not saved yet');paint()},text=el('input'),wrap=el('label','native-field'),size=photoSlider('Size',60,160,Math.round(now.size/s.size*100),'%',v=>{now.size=s.size*v/100;change()});
  text.value=now.text;text.autocomplete='off';text.spellcheck=false;text.oninput=()=>{now.text=text.value;change()};wrap.append(el('span','','Text of this line'),text);
  const more=el('details','picture-more'),bold=el('label','picture-bold'),tick=el('input'),ink=el('label','native-field'),color=el('input');tick.type='checkbox';tick.checked=now.bold;tick.onchange=()=>{now.bold=tick.checked;change()};bold.append(tick,'Bold');color.type='color';color.value=now.color;color.oninput=()=>{now.color=color.value;change()};ink.append(el('span','','Colour'),color);
  more.append(el('summary','','Font, size and colour'),photoSelect('Kind',LETTER_FACES.map(f=>[f[0],f[2]]),now.name,v=>{now.name=v;change()}),bold,size,ink);
  const back=button('Put this line back',()=>{part.now=null;chosen=null;save.textContent='Save';saved=![...pages.values()].some(v=>v.parts.some(p=>p.now));save.disabled=saved;say('');paint();pick(part)},'secondary');
  panel.replaceChildren(wrap,more,back);paint();const b=sheet.querySelectorAll('.picture-line')[view.parts.indexOf(part)];if(phone.matches)b?.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'});if(!touchOnly)text.focus()
 }
 async function open(n){
  number=n;chosen=null;busy=true;panel.replaceChildren(el('p','muted','One moment…'));
  try{
   const first=!pages.has(n);await rasterPages(file,String(n+1),2.8,async canvas=>{original=el('canvas');original.width=canvas.width;original.height=canvas.height;const c=original.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(canvas,0,0)});if(closed)return;
   const view=pages.get(n)||{width:original.width,height:original.height,parts:[]};pages.set(n,view);view.canvas=el('canvas');view.canvas.width=original.width;view.canvas.height=original.height;view.canvas.getContext('2d').drawImage(original,0,0);sheet.replaceChildren(view.canvas);fit();
   if(first){say('Reading the page…');view.parts=lineParts(await readable(original,c=>reader.lines(c)));say('')}if(closed)return;
   view.parts.forEach(p=>{const b=button('',()=>pick(p),'picture-line');b.setAttribute('aria-label',p.text);b.style.cssText=`left:${p.x0/view.width*100}%;top:${p.y0/view.height*100}%;width:${(p.x1-p.x0)/view.width*100}%;height:${(p.y1-p.y0)/view.height*100}%`;sheet.append(b)});
   paint();panel.replaceChildren(el('p','muted',view.parts.length?'Tap a line to change it.':'No text was found on this page. A sharper scan or another language may help.'))
  }catch(e){if(!closed){pages.delete(n);panel.replaceChildren(el('p','',e.message),button('Try again',()=>open(n),'secondary'))}}finally{busy=false}
 }
 /* A finger is bigger than a small line: the nearest one counts. */
 sheet.addEventListener('click',e=>{if(e.target.closest('.picture-line')||busy)return;const box=sheet.getBoundingClientRect(),view=pages.get(number);if(!view)return;const k=view.width/box.width,x=(e.clientX-box.left)*k,y=(e.clientY-box.top)*k,gap=p=>Math.hypot(Math.max(p.x0-x,0,x-p.x1),Math.max(p.y0-y,0,y-p.y1)),near=[...view.parts].sort((a,b)=>gap(a)-gap(b))[0];if(near&&gap(near)<22*k)pick(near)});
 const bar=()=>{const row=el('div','picture-bar'),label=el('span','muted'),turn=by=>{if(busy)return;const n=Math.max(0,Math.min(count-1,number+by));if(n!==number)open(n).then(show)},show=()=>{label.textContent='Page '+(number+1)+' of '+count},step=(t,name,run)=>{const b=button(t,run,'secondary');b.setAttribute('aria-label',name);return b};if(count>1)row.append(step('‹','Page before',()=>turn(-1)),label,step('›','Next page',()=>turn(1)));row.append(step('−','Smaller',()=>{zoom=Math.max(1,zoom-.5);fit()}),step('+','Larger',()=>{zoom=Math.min(4,zoom+.5);fit()}));show();stage.before(row)};
 const start=button('Read the text',async()=>{
  start.disabled=true;try{if(!(await extraStatus('ocr')).installed){say('Downloading text recognition…');await extraInstall('ocr')}
   const m=await pdfModule(),task=m.getDocument({data:new Uint8Array(await file.arrayBuffer()),...libraryPdfOptions});count=(await task.promise).numPages;await task.destroy();reader=await textReader(ocrChoice(),t=>{if(!closed&&busy)say(t)});if(closed){await reader.close();return}bar();await open(0)
  }catch(e){say('');start.disabled=false;toast(e.message)}},'primary');
 panel.append(languagePicker(()=>{}),start);document.body.append(d);d.showModal();for(const t of ['resize','scroll'])view?.addEventListener(t,seat) // An iPhone's keyboard lies over the page instead of making it smaller.
}
