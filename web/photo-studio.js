/* The photo pages: one for editing any picture, one for official photos. Both show every option next to the picture. */
const PHOTO_ACCEPT='.jpg,.jpeg,.png,.webp,.bmp,.gif,.heic,.heif';
const photoSource=async file=>{try{return await imageCanvas(await fileBlob(file),3200)}catch{throw Error('This picture cannot be opened here. Try a JPEG or PNG.')}};
const photoBase=name=>name.replace(/\.[^.]+$/,'')||'photo';
/* The frame both pages share: header with Back, Share and Save, the picture, and the settings beside or below it. */
function photoFrame(name,make){
 const d=el('dialog','office-editor photo-studio'),head=el('header'),titles=el('div','office-title'),status=el('span','muted'),stage=el('div','photo-stage'),panel=el('div','photo-panel'),body=el('div','photo-body');let saved=true,busy=false;
 const run=async(b,work)=>{if(busy)return;busy=true;b.disabled=true;const old=status.textContent;status.textContent='Working…';try{await work(await make());}catch(e){toast(e.message)}finally{busy=false;b.disabled=false;if(status.textContent==='Working…')status.textContent=old}};
 const store=async({blob,name})=>{const r=await storeFile((folder?folder+'/':'')+safeName(name),blob,true);saved=true;await refresh();status.textContent='Saved as '+filename(r.path);ui.taken();toast('Saved '+r.path,true)};
 const save=button('Save',()=>run(save,store),'primary'),share=button('Share',()=>run(share,async f=>shareDocument(f.blob,f.name,'',()=>ui.taken())),'secondary'),download=button('Download',()=>run(download,async f=>{downloadBlob(f.blob,f.name);ui.taken()}),'secondary');
 const shut=()=>{ui.steps?.note();const kept=ui.own;d.close();d.remove();document.removeEventListener('visibilitychange',hidden);if(kept){toast('Not saved yet. Kept for a day under “Unfinished”.');if(screen.hidden)render()}return true},hidden=()=>{if(document.hidden)ui.steps?.note()};document.addEventListener('visibilitychange',hidden);
 titles.append(el('strong','',name),status);head.append(backButton(()=>shut(),'secondary'),titles,share,save);body.append(stage,panel);d.append(head,body);d.addEventListener('cancel',e=>{e.preventDefault();shut()});d._leaveForShare=()=>{d.close();d.remove()};
 const section=(label,...nodes)=>{const s=el('section');s.append(el('h3','',label),...nodes);panel.append(s);return s};
 const ui={d,stage,panel,status,section,save,share,download,shut,taken:()=>{if(ui.id&&ui.own){ui.own=false;unfinished.drop(ui.id)}},changed:()=>{saved=false;if(/^Saved/.test(status.textContent))status.textContent='';ui.steps?.touch()},open:()=>{document.body.append(d);d.tabIndex=-1;d.showModal();d.focus()},
  /* Undo for this photo, and the same steps kept as unfinished work until the photo was saved, downloaded or shared. */
  track(id,read,write,files){ui.id=id;ui.steps=stepHistory(read,write,{area:d,changed:()=>{if(ui.steps.original){ui.taken();return}ui.own=true;const [list,value]=files(ui.steps.value);unfinished.save(id,name,list,value)}});stage.append(ui.steps.box);return ui.steps}};return ui
}
const photoOriginal=async file=>{const blob=await fileBlob(file);return new File([blob],file.name,{type:blob.type,lastModified:Math.round((file.modified||0)*1000)})};
async function resumePhoto(id){const kept=await unfinished.load(id);if(!kept){toast('This unfinished work is no longer here.');return}const [f]=kept.files,file={name:f.name,path:f.name,size:f.size,modified:f.lastModified/1000,blob:f};return id==='photo-official'?openOfficialPhoto(file,'europe',kept):openPhotoEditor(file,PHOTO_TOOLS[id],kept)}
function photoSlider(label,min,max,value,unit,change){const wrap=el('label','native-field'),top=el('span','',label+' '),out=el('span','muted',value+unit),v=el('input');v.type='range';v.min=min;v.max=max;v.value=value;v.step=unit==='°'?.5:1;v.oninput=()=>{out.textContent=v.value+unit;change(Number(v.value))};top.append(out);wrap.append(top,v);wrap.set=n=>{v.value=n;out.textContent=v.value+unit};return wrap}
function photoSelect(label,list,value,change){const wrap=el('label','native-field'),v=el('select');for(const [k,t] of list){const o=el('option','',t);o.value=k;v.append(o)}v.value=value;v.onchange=()=>change(v.value);wrap.append(el('span','',label),v);wrap.control=v;return wrap}
function photoNumber(label,value,change,min=1,max=10000){const wrap=el('label','native-field'),v=el('input');v.type='number';v.min=min;v.max=max;v.step='any';v.value=value;v.oninput=()=>change(v.value===''?0:Number(v.value));wrap.append(el('span','',label),v);wrap.control=v;return wrap}
function photoChips(label,list,value,change){const row=el('div','photo-chips');row.setAttribute('role','group');row.setAttribute('aria-label',label);const mark=v=>{for(const b of row.children)b.setAttribute('aria-pressed',String(b.dataset.value===v))};for(const [k,t] of list){const b=button(t,()=>{mark(k);change(k)},'secondary');b.dataset.value=k;row.append(b)}mark(value);row.mark=mark;return row}
/* Colour dots, a free colour, and further choices such as "Keep". */
function photoBackChoice(extra,value,change){
 const row=el('div','photo-colours');row.setAttribute('role','group');row.setAttribute('aria-label','Background');const all=[],mark=v=>all.forEach(([k,b])=>b.setAttribute('aria-pressed',String(k===v))),add=(k,b)=>{all.push([k,b]);row.append(b)};
 for(const [k,t] of extra)add(k,button(t,()=>change(k),'secondary'));
 for(const [k,t] of PHOTO_BACKS){const b=button('',()=>change(k),'photo-dot');b.style.setProperty('--dot',k);b.title=t;b.setAttribute('aria-label',t);add(k,b)}
 const own=el('label','photo-own'),input=el('input');input.type='color';input.value='#9fc5e8';input.setAttribute('aria-label','Own colour');input.oninput=()=>change(input.value);own.append(input,el('span','','Own colour'));row.append(own);row.mark=mark;mark(value);return row
}
function photoAdjustments(section,adjust,change,auto){
 const names=[['light','Brightness'],['contrast','Contrast'],['colour','Colour strength'],['warmth','Warmth'],['sharp','Sharpness']],sliders={};for(const [k,label] of names)sliders[k]=photoSlider(label,k==='sharp'?0:-100,100,0,'',v=>{adjust[k]=v;change()});
 const set=values=>{for(const [k] of names){adjust[k]=values[k]??adjust[k]??0;sliders[k].set(adjust[k])}change()},row=el('div','buttons');row.append(button('Improve automatically',()=>set(auto()),'secondary'),button('Reset',()=>set({light:0,contrast:0,colour:0,warmth:0,sharp:0}),'secondary'));section('Light and colour',row,...Object.values(sliders));return ()=>{for(const [k] of names)sliders[k].set(adjust[k]||0)}
}
/* Paint over places where the outline is wrong: bring the photo back or take it away. Strokes are kept as lines in the
   photo's own pixels, so they can be undone and repeated. While painting the picture can be enlarged. */
function photoBrush(getCut,source,holder,redraw){
 let mode='',width=30,strokes=[],now=null,near=1,pan=[0,0];
 const ready=()=>{const c=getCut();if(!c)return null;if(!c.full){const copy=draw=>{const n=el('canvas');n.width=c.canvas.width;n.height=c.canvas.height;draw(n.getContext('2d'),n);return n};c.full=copy((x,n)=>x.drawImage(source,c.x,c.y,c.w,c.h,0,0,n.width,n.height));c.first=copy(x=>x.drawImage(c.canvas,0,0))}return c};
 const line=(c,s,from=0)=>{
  const k=c.canvas.width/c.w,x=c.canvas.getContext('2d'),at=i=>[(s.points[i][0]-c.x)*k,(s.points[i][1]-c.y)*k];x.save();x.lineCap=x.lineJoin='round';x.lineWidth=Math.max(1,s.size*k);
  if(s.mode==='erase')x.globalCompositeOperation='destination-out';else x.strokeStyle=x.createPattern(c.full,'no-repeat');x.beginPath();const [a,b]=at(from);x.moveTo(a,b);x.lineTo(a+.01,b);for(let i=from+1;i<s.points.length;i++)x.lineTo(...at(i));x.stroke();x.restore()};
 const again=()=>{const c=getCut();if(!c?.first)return;const x=c.canvas.getContext('2d');x.clearRect(0,0,c.canvas.width,c.canvas.height);x.drawImage(c.first,0,0);for(const s of strokes)line(c,s)};
 const place=()=>{const [w,h]=[holder.offsetWidth,holder.offsetHeight].map(v=>v*(near-1)/2);pan=[Math.max(-w,Math.min(w,pan[0])),Math.max(-h,Math.min(h,pan[1]))];holder.style.transform=near>1?`translate(${pan[0]}px,${pan[1]}px) scale(${near})`:''};
 const zoom=(f,px,py)=>{const to=Math.max(1,Math.min(8,near*f)),b=holder.getBoundingClientRect(),dx=px===undefined?-pan[0]:px-b.left-b.width/2,dy=py===undefined?-pan[1]:py-b.top-b.height/2;f=to/near;pan=[pan[0]+dx*(1-f),pan[1]+dy*(1-f)];near=to;enlarge.set(near);place()};
 const box=el('div','photo-brush'),chips=photoChips('Correct the outline',[['','Off'],['restore','Bring back'],['erase','Erase']],'',v=>{mode=v;tools.hidden=!v;if(!v){near=1;enlarge.set(1);place()}box.dispatchEvent(new Event('mode'))}),enlarge=photoSlider('Enlarge',1,8,1,'×',v=>zoom(v/near)),tools=el('div','photo-brush');
 tools.hidden=true;tools.append(photoSlider('Brush size',5,120,30,'',v=>width=v),enlarge,el('p','muted',touchOnly?'Red is cut away. Enlarge and move the picture with two fingers.':'Red is cut away. Enlarge with the mouse wheel.'));box.append(el('p','muted','Outline not right? Paint over it in the picture.'),chips,tools);box.hidden=true;
 return {box,zoom,get active(){return !!mode},pan(dx,dy){pan=[pan[0]+dx,pan[1]+dy];place()},
  show(on){box.hidden=!on;if(!on&&mode)chips.firstChild.click()},
  begin(p,scale){const c=ready();if(!c)return;now={mode,size:Math.round(width*scale*10)/10,points:[[Math.round(p.x*10)/10,Math.round(p.y*10)/10]]};strokes=[...strokes,now];line(c,now);redraw()},
  paint(p){if(!now)return;now.points.push([Math.round(p.x*10)/10,Math.round(p.y*10)/10]);line(getCut(),now,now.points.length-2);redraw()},
  cancel(){if(!now)return;strokes=strokes.filter(s=>s!==now);now=null;again();redraw()},
  get strokes(){return strokes.map(s=>({...s,points:[...s.points]}))},set strokes(list){now=null;if(JSON.stringify(list)===JSON.stringify(strokes))return;strokes=list.map(s=>({...s,points:[...s.points]}));if(ready())again()}}
}
/* What stays and, in red, what is cut away. */
function photoOutline({source,cut,matrix,w,h}){const under=photoDraw({source,cut:null,matrix,w,h,adjust:{},back:''}),x=under.getContext('2d');x.globalCompositeOperation='source-atop';x.fillStyle='#e0301ea0';x.fillRect(0,0,w,h);x.globalCompositeOperation='source-over';x.drawImage(photoDraw({source,cut,matrix,w,h,adjust:{},back:'none'}),0,0);return under}
/* On phones the undo buttons have their own strip above the picture (padding in the style sheet). */
function photoRoom(stage){const b=stage.getBoundingClientRect();return {width:b.width,height:b.height-(parseFloat(getComputedStyle(stage).paddingTop)||0)}}
/* One finger moves, two fingers or the wheel zoom. */
function photoGestures(node,{start,move,zoom,end,second}){
 const points=new Map();let gap=0;
 node.addEventListener('pointerdown',e=>{if(e.button)return;node.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===1)start?.(e);else{second?.();const [a,b]=[...points.values()];gap=Math.hypot(a.x-b.x,a.y-b.y)}});
 node.addEventListener('pointermove',e=>{const p=points.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(points.size===1)move(dx,dy,e);else if(points.size===2){const [a,b]=[...points.values()],now=Math.hypot(a.x-b.x,a.y-b.y);if(gap)zoom?.(now/gap,(a.x+b.x)/2,(a.y+b.y)/2);gap=now;move(dx/2,dy/2,e,true)}});
 for(const t of ['pointerup','pointercancel'])node.addEventListener(t,e=>{if(points.delete(e.pointerId)&&!points.size)end?.()});
 if(zoom)node.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY/500),e.clientX,e.clientY)},{passive:false})
}
/* Redraws at most once per frame. */
function photoPainter(draw){let waiting=false;return ()=>{if(waiting)return;waiting=true;requestAnimationFrame(()=>{waiting=false;draw()})}}

/* ---- Any picture: crop, turn, light, background, size and format ---- */
async function openPhotoEditor(file,start='',kept=null){
 if(document.querySelector('.photo-studio'))return;let source,original;try{original=await photoOriginal(file);source=await photoSource(file)}catch(e){toast(e.message);return}
 const engine=await photoReady(),adjust={},crop={x:0,y:0,w:1,h:1},out={w:0,h:0,type:'auto',maxKB:0};let turn=0,flip=false,tilt=0,shape='free',back='',picture=-1,cut=null,cutting=null;const pictures=[];
 const upright=()=>turn%2?[source.height,source.width]:[source.width,source.height];
 const ui=photoFrame(file.name,finish),view=el('canvas','photo-view'),holder=el('div','photo-holder'),frame=el('div','photo-crop');for(const c of ['nw','ne','sw','se']){const h=el('i');h.dataset.corner=c;frame.append(h)}holder.append(view,frame);ui.stage.append(holder);
 const base=()=>{const [w,h]=upright(),t=Math.abs(tilt)*Math.PI/180,cover=Math.max(Math.cos(t)+h/w*Math.sin(t),Math.cos(t)+w/h*Math.sin(t));return new DOMMatrix().translate(w/2,h/2).rotate(tilt).scale(cover).scale(flip?-1:1,1).rotate(turn*90).translate(-source.width/2,-source.height/2)};
 const realBack=()=>back==='picture'?pictures[picture].canvas:back,draw=()=>{
  const [w,h]=upright(),room=photoRoom(ui.stage),k=Math.min((room.width-28)/w,(room.height-28)/h),cw=Math.max(40,w*k),ch=Math.max(40,h*k),dots=Math.min(2,screenDots(),1400/Math.max(cw,ch));holder.style.width=cw+'px';holder.style.height=ch+'px';
  const W=Math.max(1,Math.round(cw*dots)),H=Math.max(1,Math.round(ch*dots)),matrix=new DOMMatrix().scale(W/w,H/h).multiply(base()),c=brush.active&&cut?photoOutline({source,cut,matrix,w:W,h:H}):photoDraw({source,cut,matrix,w:W,h:H,adjust,back:cut?realBack():''});view.width=W;view.height=H;view.getContext('2d').drawImage(c,0,0);
  Object.assign(frame.style,{left:crop.x*100+'%',top:crop.y*100+'%',width:crop.w*100+'%',height:crop.h*100+'%'});frame.hidden=brush.active;const [pw,ph]=pixels();sizeNote.textContent=`Now ${pw} × ${ph} pixels`
 },paint=photoPainter(draw),change=()=>{ui.changed();paint()};
 const pixels=()=>{const [w,h]=upright(),cw=crop.w*w,ch=crop.h*h;if(out.w&&out.h)return [Math.round(out.w),Math.round(out.h)];if(out.w)return [Math.round(out.w),Math.max(1,Math.round(out.w*ch/cw))];if(out.h)return [Math.max(1,Math.round(out.h*cw/ch)),Math.round(out.h)];return [Math.max(1,Math.round(cw)),Math.max(1,Math.round(ch))]};
 const ratio=()=>{const [w,h]=upright();return shape==='free'?0:shape==='original'?1:Number(shape)*h/w}; // width:height, measured in parts of the picture
 function fit(){const r=ratio();if(!r)return;let w=crop.w,h=w/r;if(h>1||h<=0){h=1;w=r}if(w>1){w=1;h=1/r}const cx=crop.x+crop.w/2,cy=crop.y+crop.h/2;Object.assign(crop,{w,h,x:Math.min(1-w,Math.max(0,cx-w/2)),y:Math.min(1-h,Math.max(0,cy-h/2))})}
 const whole=()=>Object.assign(crop,{x:0,y:0,w:1,h:1});
 /* Crop */
 const shapes=photoChips('Shape',[['free','Free'],['original','Original'],['1','Square'],[String(4/5),'4:5'],[String(3/4),'3:4'],[String(2/3),'2:3'],[String(9/16),'9:16'],[String(4/3),'4:3'],[String(16/9),'16:9']],'free',v=>{shape=v;whole();fit();change()}),turns=el('div','buttons');
 turns.append(button('Turn left',()=>{turn=(turn+3)%4;whole();fit();change()},'secondary'),button('Turn right',()=>{turn=(turn+1)%4;whole();fit();change()},'secondary'),button('Mirror',()=>{flip=!flip;change()},'secondary'));
 const level=photoSlider('Straighten',-45,45,0,'°',v=>{tilt=v;change()});ui.section('Crop and turn',el('p','muted','Pull the corners in the picture, or choose a shape.'),shapes,turns,level);
 const showLight=photoAdjustments(ui.section,adjust,change,()=>photoAutoLight(view));
 /* Background */
 const brush=photoBrush(()=>cut,source,holder,()=>change()),backs=photoBackChoice([['','Keep'],['none','Remove'],['blur','Blur'],['picture','Own picture…']],'',v=>chooseBack(v)),backInput=el('input');backInput.type='file';backInput.accept=PHOTO_ACCEPT;backInput.hidden=true;brush.box.hidden=true;brush.box.addEventListener('mode',paint);
 backInput.onchange=async()=>{const f=backInput.files[0];backInput.value='';if(!f)return;try{pictures.push({canvas:await imageCanvas(f,2400),file:f});picture=pictures.length-1;await setBack('picture')}catch{toast('This picture cannot be opened here. Try a JPEG or PNG.')}};
 const chooseBack=v=>v==='picture'?backInput.click():setBack(v);
 async function setBack(v){
  if(v&&!cut){
   if(!cutting){ui.status.textContent='Finding the person…';ui.stage.classList.add('photo-busy');cutting=photoCutout(source,{x:0,y:0,w:source.width,h:source.height}).finally(()=>{cutting=null;ui.stage.classList.remove('photo-busy');if(ui.status.textContent==='Finding the person…')ui.status.textContent=''})}
   try{const c=await cutting;if(c.covered<.005){toast('No person was found in this picture. Removing the background only works for people.');return}cut=c}catch(e){toast(e.message);return}
  }back=v;backs.mark(v);brush.show(!!v);change()
 }
 if(engine)ui.section('Background',el('p','muted','Works for people. The first time, about 25 MB are downloaded and kept on this device.'),backs,backInput,brush.box);
 /* Size and file */
 const webp=el('canvas').toDataURL('image/webp').startsWith('data:image/webp'); // Safari reads WebP but does not write it.
 const sizeNote=el('p','muted'),sides=el('div','native-sides'),wide=photoNumber('Width (pixels)','',v=>{out.w=Math.min(8000,v);change()}),high=photoNumber('Height (pixels)','',v=>{out.h=Math.min(8000,v);change()});wide.control.placeholder=high.control.placeholder='Automatic';sides.append(wide,high);
 const quick=photoChips('Quick sizes',[['','Full size'],['2000','Large'],['1200','Medium'],['600','Small']],'',v=>{const [w,h]=upright(),side=crop.w*w>=crop.h*h;out.w=v&&side?Math.min(Number(v),Math.round(crop.w*w)):0;out.h=v&&!side?Math.min(Number(v),Math.round(crop.h*h)):0;wide.control.value=out.w||'';high.control.value=out.h||'';change()});
 const limit=photoNumber('Largest file size in KB (optional)','',v=>{out.maxKB=v;ui.changed()});limit.control.placeholder='No limit';
 const format=photoSelect('Format',[['auto','Automatic'],['image/jpeg','JPEG'],['image/png','PNG'],...(webp?[['image/webp','WebP']]:[])],'auto',v=>{out.type=v;ui.changed()});ui.section('Size and file',sizeNote,quick,sides,format,limit,ui.download);
 async function finish(){
  const [w,h]=upright(),[W,H]=pixels();if(W*H>50e6)throw Error('That size is too large. Choose fewer pixels.');const matrix=new DOMMatrix().scale(W/(crop.w*w),H/(crop.h*h)).translate(-crop.x*w,-crop.y*h).multiply(base()),clear=cut&&back==='none',png=extension(file)==='png',type=out.type==='auto'?(clear||png?'image/png':'image/jpeg'):out.type;
  if(clear&&type==='image/jpeg')toast('JPEG has no see-through background, so it becomes white.');
  const blob=await photoFile(photoDraw({source,cut,matrix,w:W,h:H,adjust,back:cut?realBack():''}),{type,maxKB:out.maxKB});return {blob,name:photoBase(file.name)+'-edited.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[type]}
 }
 let grab='';photoGestures(holder,{start:e=>{grab=brush.active?'brush':e.target.dataset.corner||(e.target===frame?'move':'');if(grab==='brush')brush.begin(...toSource(e))},second:()=>brush.cancel(),zoom:(f,x,y)=>{if(brush.active)brush.zoom(f,x,y)},move:(dx,dy,e,two)=>{
  if(grab==='brush'){two?brush.pan(dx,dy):brush.paint(...toSource(e));return}const b=holder.getBoundingClientRect(),x=dx/b.width,y=dy/b.height;if(!grab)return;
  if(grab==='move'){crop.x=Math.min(1-crop.w,Math.max(0,crop.x+x));crop.y=Math.min(1-crop.h,Math.max(0,crop.y+y));change();return}
  let l=crop.x,t=crop.y,r=l+crop.w,o=t+crop.h;const min=.04,k=ratio(),west=grab.includes('w'),north=grab.includes('n');if(west)l=Math.min(r-min,Math.max(0,l+x));else r=Math.max(l+min,Math.min(1,r+x));
  if(k){let h=(r-l)/k;const room=north?o:1-t;if(h>room){h=room;if(west)l=r-h*k;else r=l+h*k}if(north)t=o-h;else o=t+h}else if(north)t=Math.min(o-min,Math.max(0,t+y));else o=Math.max(t+min,Math.min(1,o+y));
  Object.assign(crop,{x:l,y:t,w:r-l,h:o-t});change()
 },end:()=>grab=''});

 /* Undo and unfinished work */
 const steps=ui.track(Object.keys(PHOTO_TOOLS).find(id=>PHOTO_TOOLS[id]===(start||'edit')),()=>({turn,flip,tilt,shape,back,picture,adjust:{...adjust},crop:{...crop},out:{...out},strokes:brush.strokes}),apply,s=>[[original,...(s.back==='picture'?[pictures[s.picture].file]:[])],{...s,picture:s.back==='picture'?0:-1}]);
 async function apply(s){
  ({turn,flip,tilt,shape,picture}=s);for(const k of Object.keys(adjust))delete adjust[k];Object.assign(adjust,s.adjust);Object.assign(crop,s.crop);Object.assign(out,s.out);
  shapes.mark(shape);level.set(tilt);showLight();wide.control.value=out.w||'';high.control.value=out.h||'';limit.control.value=out.maxKB||'';format.control.value=out.type;quick.mark(null);
  if(s.back&&!cut)await setBack(s.back);back=cut?s.back:'';backs.mark(back);brush.show(!!back);brush.strokes=s.strokes;change()
 }
 function toSource(e){const b=holder.getBoundingClientRect(),[w,h]=upright(),m=base().inverse(),p=m.transformPoint({x:(e.clientX-b.left)/b.width*w,y:(e.clientY-b.top)/b.height*h});return [p,w/b.width*Math.hypot(m.a,m.b)]}
 ui.open();const watch=new ResizeObserver(paint);watch.observe(ui.stage);draw();if(kept){steps.start();try{if(kept.files[1]){pictures.push({canvas:await imageCanvas(kept.files[1],2400),file:kept.files[1]})}await apply(kept.state)}catch(e){toast(e.message)}ui.own=true;steps.note()}
 else steps.start();
 if(!kept&&start==='background'&&engine){ui.panel.children[2].scrollIntoView();setBack('none').then(()=>steps.length===1&&steps.start())}else if(!kept&&start==='size')ui.panel.lastElementChild.scrollIntoView();return ui
}

/* ---- Official photos ---- */
async function openOfficialPhoto(file,startType='europe',kept=null){
 if(document.querySelector('.photo-studio'))return;if(!await photoReady()){toast('The photo engine is not part of this copy of Folio.');return}
 let source,original;try{original=await photoOriginal(file);source=await photoSource(file)}catch(e){toast(e.message);return}
 const adjust={},own={w:35,h:45,unit:'mm',head:75,dpi:300,maxKB:0};let type=PHOTO_TYPES.find(t=>t.id===startType)||PHOTO_TYPES[0],variant=0,back=type.back,cut=null,face=null,crown=0,place=null,kind='photo',paper='10x15',maxKB=type.maxKB||0,ready=false;
 const ui=photoFrame(file.name,finish),view=el('canvas','photo-view'),holder=el('div','photo-holder photo-official'),guide=el('div','photo-guide');for(const c of ['top','eyes','chin'])guide.append(el('i',c));holder.append(view,guide);const wait=el('p','photo-wait','Finding your face…');ui.stage.append(holder,wait);
 const inMm=(v,unit)=>unit==='in'?v*25.4:unit==='cm'?v*10:unit==='px'?v/own.dpi*25.4:v;
 const rule=()=>{if(type.id!=='custom')return type.sizes[variant][4];const h=inMm(own.h,own.unit),aim=h*own.head/100;return {aim,head:[Math.round(aim*9.3)/10,Math.round(aim*10.7)/10],gap:Math.max(h*.03,(h-aim)*.35)}};
 const paperSize=()=>type.id==='custom'?[inMm(own.w,own.unit),inMm(own.h,own.unit)]:type.sizes[variant].slice(1,3),dpi=()=>type.id==='custom'?own.dpi:type.id==='india'?300:600;
 const pixels=()=>{if(type.id==='custom'&&own.unit==='px')return [Math.round(own.w),Math.round(own.h)];const [w,h]=paperSize(),k=dpi()/25.4;return [Math.round(w*k),Math.round(h*k)]};
 const valid=()=>{const [w,h]=pixels();return w>=20&&h>=20&&w*h<=36e6};
 const draw=()=>{
  if(!place||!valid())return;const [w,h]=paperSize(),room=photoRoom(ui.stage),k=Math.min((room.width-40)/w,(room.height-40)/h),cw=w*k,ch=h*k,dots=Math.min(2,screenDots(),1300/Math.max(cw,ch)),W=Math.max(1,Math.round(cw*dots)),H=Math.max(1,Math.round(ch*dots));holder.style.width=cw+'px';holder.style.height=ch+'px';
  const c=brush.active&&cut?photoOutline({source,cut,matrix:photoMatrix(place,W,H),w:W,h:H}):photoDraw({source,cut,matrix:photoMatrix(place,W,H),w:W,h:H,adjust,back:cut?back:''});view.width=W;view.height=H;const x=view.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(c,0,0);
  const r=rule(),eyes=r.eyes?1-r.eyes/h:null,top=eyes===null?r.gap/h:null,lines=[top??Math.max(.03,eyes-(face?crown/place.tall:.3)),eyes,(top??Math.max(.03,eyes-(face?crown/place.tall:.3)))+r.aim/h];['top','eyes','chin'].forEach((n,i)=>{const line=guide.querySelector('.'+n);line.hidden=lines[i]===null;line.style.top=(lines[i]||0)*100+'%'});check()
 },paint=photoPainter(draw),change=()=>{ui.changed();paint()};
 const align=()=>{const [w,h]=paperSize();place=face?photoPlacement(face,crown,h,rule()):{tall:Math.min(source.height,source.width*h/w),angle:0,x:source.width/2,y:source.height/2};zoom.set(0);tilt.set(0);zoomed=1;turned=0;change()};
 let zoomed=1,turned=0;const zoomTo=f=>{place.tall=Math.max(20,place.tall/f);change()};
 /* Type and size */
 const types=el('div','pick-one'),sizes=el('div'),hint=el('p','muted');types.setAttribute('role','radiogroup');types.setAttribute('aria-label','Kind of photo');for(const t of PHOTO_TYPES){const row=el('label'),input=el('input'),text=el('span');input.type='radio';input.name='photo-type';input.value=t.id;input.checked=t===type;input.onchange=()=>pick(t);text.append(el('strong','',t.name),el('small','muted',t.note));row.append(input,text);types.append(row)}
 function pick(t){type=t;variant=0;maxKB=t.maxKB||0;limit.control.value=maxKB||'';backTo(t.back);drawSizes();align()}
 function drawSizes(){
  sizes.replaceChildren();hint.replaceChildren(type.hint||'Use the numbers from the form or website that asks for the photo.');if(type.source){const a=el('a','',type.source[0]);a.href=type.source[1];a.target='_blank';a.rel='noopener noreferrer';hint.append(' Source: ',a,'.')}
  if(type.sizes.length>1)sizes.append(photoSelect('Size',type.sizes.map((s,i)=>[i,s[0]]),variant,v=>{variant=Number(v);align()}));
  if(type.id==='custom'){const both=el('div','native-sides'),again=()=>{if(valid())align()};both.append(photoNumber('Width',own.w,v=>{own.w=v;again()}),photoNumber('Height',own.h,v=>{own.h=v;again()}));sizes.append(both,photoSelect('Unit',[['mm','Millimetres'],['cm','Centimetres'],['in','Inches'],['px','Pixels']],own.unit,v=>{own.unit=v;again()}),photoSlider('Head size, hair to chin',40,85,own.head,' %',v=>{own.head=v;again()}),photoSelect('Print resolution',[[300,'300 dpi, normal'],[600,'600 dpi, fine']],own.dpi,v=>{own.dpi=Number(v);again()}))}
 }
 ui.section('Kind of photo',types,sizes,hint);
 /* Check */
 const report=el('div','photo-report');report.setAttribute('aria-live','polite');const reportSection=ui.section('Photo check',report),badge=button('',()=>reportSection.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),'photo-badge');badge.hidden=true;ui.stage.append(badge);
 const check=()=>{const [w,h]=paperSize(),rows=photoChecks({face,crown,place,w,h,rule:rule(),source,cut,back:cut?back:'',out:pixels()[1]}),bad=rows.filter(r=>r[1]===false).length;badge.hidden=false;badge.textContent=bad?bad===1?'1 point to fix':bad+' points to fix':'✓ Looks right';badge.classList.toggle('bad',!!bad);report.replaceChildren(el('p','photo-verdict'+(bad?' bad':''),bad?bad===1?'1 point to fix':bad+' points to fix':'Everything Folio can check looks right.'));let group='';for(const [g,ok,text] of rows){if(g!==group){report.append(el('h4','',g));group=g}const row=el('p',ok===null?'look':ok?'good':'bad');row.append(el('b','',ok===null?'•':ok?'✓':'!'),el('span','',text));report.append(row)}report.append(el('p','muted','The office that receives the photo has the last word.'))};
 /* Background */
 const brush=photoBrush(()=>cut,source,holder,()=>change());brush.box.addEventListener('mode',()=>holder.classList.toggle('brushing',brush.active));const backs=photoBackChoice([['','Keep mine']],back,v=>backTo(v));function backTo(v){back=v;backs.mark(v);brush.show(!!v);change()}
 ui.section('Background',backs,brush.box);
 /* Position */
 const zoom=photoSlider('Zoom',-50,50,0,'',v=>{const f=2**(v/50);zoomTo(f/zoomed);zoomed=f}),tilt=photoSlider('Tilt',-20,20,0,'°',v=>{place.angle+=(v-turned)*Math.PI/180;turned=v;change()}),alignRow=el('div','buttons');alignRow.append(button('Align automatically',align,'secondary'));
 ui.section('Position',el('p','muted','Folio aligns your face by itself. Drag the picture to move it.'),alignRow,zoom,tilt);
 const showLight=photoAdjustments(ui.section,adjust,change,()=>photoAutoLight(cut?cut.canvas:source));
 /* File */
 const limit=photoNumber('Largest file size in KB (optional)',maxKB||'',v=>{maxKB=v;ui.changed()});limit.control.placeholder='No limit';const papers=photoSelect('Paper',PHOTO_PAPERS.map(p=>[p[0],p[1]]),paper,v=>{paper=v;note();ui.changed()}),sheetNote=el('p','muted');
 const note=()=>{const sheet=kind!=='photo';papers.hidden=!sheet;limit.hidden=sheet;const [w,h]=paperSize(),n=photoSheet(w,h,paper).count,[pw,ph]=pixels();sheetNote.textContent=sheet?`${n} photos fit. Print at 100 % or “actual size”, not “fit to page”.`:`${pw} × ${ph} pixels, JPEG`};
 const kinds=photoChips('Save as',[['photo','One photo'],['jpg','Print sheet, photo'],['pdf','Print sheet, PDF']],'photo',v=>{kind=v;note();ui.changed()});ui.section('Save as',kinds,papers,sheetNote,limit,ui.download);
 async function finish(){
  if(!place||!ready)throw Error('Wait until the photo is ready.');if(!valid())throw Error('Enter a width and a height first.');const [W,H]=pixels(),[w,h]=paperSize(),canvas=photoDraw({source,cut,matrix:photoMatrix(place,W,H),w:W,h:H,adjust,back:cut?back:''}),name=photoBase(file.name)+'-'+type.short;
  const photo=await photoFile(canvas,{maxKB:kind==='photo'?maxKB:0,dpi:Math.round(H/h*25.4)});return kind==='photo'?{blob:photo,name:name+'.jpg'}:{blob:await photoSheetFile(photo,w,h,paper,kind),name:name+'-sheet.'+kind}
 }
 const toSource=e=>{const b=holder.getBoundingClientRect(),m=photoMatrix(place,b.width,b.height).inverse();return [m.transformPoint({x:e.clientX-b.left,y:e.clientY-b.top}),Math.hypot(m.a,m.b)]};
 photoGestures(holder,{start:e=>{if(place&&brush.active)brush.begin(...toSource(e))},second:()=>brush.cancel(),move:(dx,dy,e,two)=>{if(!place)return;if(brush.active){two?brush.pan(dx,dy):brush.paint(...toSource(e));return}const k=place.tall/holder.clientHeight,c=Math.cos(-place.angle),s=Math.sin(-place.angle);place.x-=(c*dx-s*dy)*k;place.y-=(s*dx+c*dy)*k;change()},zoom:(f,x,y)=>{if(brush.active)brush.zoom(f,x,y);else if(place)zoomTo(f)}});
 const steps=ui.track('photo-official',()=>({type:type.id,variant,back,kind,paper,maxKB,own:{...own},place:{...place},zoomed,turned,adjust:{...adjust},strokes:brush.strokes}),apply,s=>[[original],s]);
 function apply(s){
  type=PHOTO_TYPES.find(t=>t.id===s.type)||type;({variant,kind,paper,maxKB,zoomed,turned}=s);Object.assign(own,s.own);place={...s.place};for(const k of Object.keys(adjust))delete adjust[k];Object.assign(adjust,s.adjust);
  for(const i of types.querySelectorAll('input'))i.checked=i.value===type.id;drawSizes();showLight();zoom.set(50*Math.log2(zoomed));tilt.set(turned);kinds.mark(kind);papers.control.value=paper;limit.control.value=maxKB||'';
  back=cut?s.back:'';backs.mark(back);brush.show(!!back);if(cut)brush.strokes=s.strokes;note();change()
 }
 drawSizes();ui.open();ui.save.disabled=ui.share.disabled=ui.download.disabled=true;new ResizeObserver(()=>{note();paint()}).observe(ui.stage);
 try{
  face=await photoFace(source);wait.textContent='Cutting out the background…';
  const reach=face?face.width*7:0,area=face?{x:Math.max(0,face.eyes.x-reach/2),y:Math.max(0,face.eyes.y-reach*.42)}:{x:0,y:0};area.w=face?Math.min(source.width,face.eyes.x+reach/2)-area.x:source.width;area.h=face?Math.min(source.height,face.eyes.y+reach*.62)-area.y:source.height;
  cut=await photoCutout(source,area);if(face)crown=photoCrown(cut,face)
 }catch(e){toast(e.message);if(face)crown=face.forehead*1.45;if(!cut)backTo('')}
 if(!ui.d.isConnected)return;wait.remove();ready=true;align();note();draw();ui.save.disabled=ui.share.disabled=ui.download.disabled=false;steps.start();if(kept){apply(kept.state);ui.own=true;steps.note()}return ui
}

/* ---- Start page: pick a photo, then what to do with it ---- */
function drawPhotoPicker(mode){
 const official=mode==='official';title(official?'Official photos':'Edit photos',official?'Turn a normal photo into a European biometric, Indian visa or Bangladesh passport size photo. Folio finds your face, straightens and crops it, changes the background and checks the result.':'Crop, turn, brighten, resize, or remove the background. Your original stays as it is.');
 const open=f=>official?openOfficialPhoto(f):openPhotoEditor(f,mode),id=Object.keys(PHOTO_TOOLS).find(id=>PHOTO_TOOLS[id]===mode),card=unfinished.card(id,()=>resumePhoto(id));if(card)content.append(card);
 if(official){const box=el('div','panel product-panel'),tips=el('ul','photo-tips');for(const t of ['Stand 1 to 2 metres from the camera, with your shoulders in the picture.','Daylight from the front, no shadows on the face.','Look straight ahead, eyes open, mouth closed.'])tips.append(el('li','',t));box.append(el('strong','','For a good result'),tips);content.append(box)}
 content.append(filePicker({types:PHOTO_ACCEPT.slice(1).split(',.'),note:'Photos stay on this device.',photo:true,capture:official?'user':'environment',use:open,take:([f])=>open({name:f.name,path:f.name,size:f.size,blob:f})}))
}
