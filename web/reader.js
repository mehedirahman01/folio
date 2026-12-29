/* Reading a file. First the pages: all below each other, on every device. Then, for phones, the way there and back: the paper that was touched
   becomes the page, and it can be caught, pulled down or pushed aside at any moment. */
const leaves=(()=>{
 const stage=/** @type {HTMLElement} */($('#preview-stage'));let doc=null,gen=0,stack=null,busy=false,again=0,pinch=null;
 /** @type {any[]} */
 let list=[];
 /** @type {IntersectionObserver|null} */
 let watch=null;
 const roomNow=()=>{const c=getComputedStyle(stage);return Math.max(80,stage.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight))},fit=()=>stage.style.setProperty('--room',roomNow()+'px');
 const topPad=()=>parseFloat(getComputedStyle(stage).paddingTop);
 const leaf=n=>{const l=el('div','pdf-leaf');l.setAttribute('role','img');l.setAttribute('aria-label','Page '+n);/** @type {any} */(l).no=n;return l};
 /* A page keeps its place before it is drawn. When its true size turns out to be another one, what is being read must not move. */
 function shape(l,w,h){
  const key=w+'/'+h;if(l.shape===key)return;l.shape=key;const above=l.offsetTop+l.offsetHeight<=stage.scrollTop+topPad(),was=l.offsetHeight;l.classList.add('sized');l.style.setProperty('--w',w);l.style.aspectRatio=key;
  if(above&&l.isConnected&&list.length>1)stage.scrollTop+=l.offsetHeight-was
 }
 /* Shows a document. The first paper may already lie there; it stays, and the other pages come around it. */
 async function lay(d,start){
  end();const mine=gen,first=await d.getPage(start),v=first.getViewport({scale:1});if(mine!==gen)return;doc=d;fit();
  const there=stage.querySelector('.page-stack>.pdf-leaf');stack=there?there.parentNode:el('div','page-stack');list=[];
  for(let n=1;n<=d.numPages;n++){let l;if(n===start&&there){l=/** @type {any} */(there);l.no=n;l.setAttribute('aria-label','Page '+n)}else l=leaf(n);shape(l,v.width,v.height);list.push(l)}
  if(!there)stage.replaceChildren(stack);stack.prepend(...list.slice(0,start-1));if(!there)stack.append(list[start-1]);stack.append(...list.slice(start));
  stage.scrollTop=start>1?list[start-1].offsetTop-topPad():there?stage.scrollTop:0;
  /* Only pages near the screen are drawn, the others give their memory back. */
  watch=new IntersectionObserver(es=>{for(const e of es){const l=/** @type {any} */(e.target);l.near=e.isIntersecting;if(!l.near&&l.canvas){l.canvas.width=0;l.canvas.remove();l.canvas=null;l.drawn=0}}pump()},{root:stage,rootMargin:'110% 50%'});
  for(const l of list)watch.observe(l);pageNumber=start;said();list[start-1].near=true;await pump(mine)
 }
 /* One page after the other, the one being read first. */
 async function pump(mine=gen){
  if(busy)return;busy=true;
  try{for(;;){
   const next=list.filter(l=>l.near&&Math.abs((l.drawn||0)/Math.max(1,l.offsetWidth)-1)>.04&&!l.failed).sort((a,b)=>Math.abs(a.no-pageNumber)-Math.abs(b.no-pageNumber))[0];if(!next||!doc)break;
   const now=gen,wide=next.offsetWidth;if(!wide)break;
   try{
    const page=await doc.getPage(next.no);if(now!==gen)continue;const v=page.getViewport({scale:1}),canvas=el('canvas','pdf-page');shape(next,v.width,v.height);const big=sharpViewport(page,wide/v.width,canvas);canvas.style.width='';
    renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:big});await renderTask.promise;if(now!==gen||!next.near){canvas.width=0;continue}
    if(next.canvas){next.canvas.replaceWith(canvas)}else next.prepend(canvas);next.canvas=canvas;next.drawn=wide;const cover=next.querySelector('.paper');if(cover){next.append(cover);cover.animate({opacity:[1,0]},{duration:calm.matches?1:140,fill:'forwards'}).finished.then(()=>cover.remove(),()=>{})}
   }catch(e){if(now===gen&&e.name!=='RenderingCancelledException'){next.failed=true;next.append(el('p','muted','This page could not be displayed.'))}}
  }}finally{busy=false}
  if(mine!==gen&&list.some(l=>l.near&&!l.drawn&&!l.failed))pump()
 }
 function said(){
  const all=doc?doc.numPages:1;$('#page-readout').textContent=pageNumber+' / '+all;$('#prev-page').disabled=pageNumber===1;$('#next-page').disabled=pageNumber===all;$('#zoom-readout').textContent=Math.round(zoomScale*100)+'%';
  for(const [i,b] of [...$('#preview-thumbs').querySelectorAll('button')].entries())b.classList.toggle('selected',i+1===pageNumber);
  if(doc&&previewFile&&!previewFile.blob)try{localStorage.setItem('folio-page:'+previewFile.path,String(pageNumber))}catch{}
  reader.paged()
 }
 /* The page that fills the middle of the screen. */
 function current(){
  if(!list.length)return null;const y=stage.scrollTop+stage.clientHeight*.4;let a=0,b=list.length-1;while(a<b){const m=(a+b)>>1;if(list[m].offsetTop+list[m].offsetHeight>y)b=m;else a=m+1}
  if(stage.scrollTop<8)return list[0];return list[a]
 }
 stage.addEventListener('scroll',()=>{const l=doc&&current();if(l&&l.no!==pageNumber){pageNumber=l.no;said()}},{passive:true});
 function go(n){const l=list[n-1];if(!l)return;const far=Math.abs(n-pageNumber)>2||calm.matches;stage.scrollTo({top:l.offsetTop-topPad()+2,left:stage.scrollLeft,behavior:far?'auto':'smooth'});pageNumber=n;said();pump()}
 /* Larger or smaller around a point, which stays where it is. */
 function zoom(z,x=stage.clientWidth/2,y=stage.clientHeight/2){
  z=Math.max(phone.matches?1:.5,Math.min(4,z));if(!list.length||z===zoomScale)return;const box=stage.getBoundingClientRect(),hit=list.find(l=>{const r=l.getBoundingClientRect();return r.bottom>box.top+y})||list.at(-1),r=hit.getBoundingClientRect(),fx=(box.left+x-r.left)/r.width,fy=(box.top+y-r.top)/r.height;
  zoomScale=z;stage.style.setProperty('--zoom',String(z));stage.classList.toggle('zoomed',z>1);const s=hit.getBoundingClientRect();stage.scrollLeft+=s.left+fx*s.width-box.left-x;stage.scrollTop+=s.top+fy*s.height-box.top-y;
  $('#zoom-readout').textContent=Math.round(z*100)+'%';clearTimeout(again);again=setTimeout(()=>pump(),160)
 }
 /* Two fingers: the picture follows them at once, and is drawn sharply when they are lifted. */
 const two=e=>{const [a,b]=e.touches,r=stage.getBoundingClientRect();return {far:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top}};
 stage.addEventListener('touchstart',e=>{if(e.touches.length!==2||!list.length)return;e.preventDefault();const t=two(e);pinch={...t,from:zoomScale,x:t.x,y:t.y}},{passive:false});
 stage.addEventListener('touchmove',e=>{if(!pinch||e.touches.length!==2)return;e.preventDefault();const t=two(e);zoom(pinch.from*t.far/pinch.far,t.x,t.y);stage.scrollLeft-=t.x-pinch.x;stage.scrollTop-=t.y-pinch.y;pinch.x=t.x;pinch.y=t.y},{passive:false});
 for(const t of ['touchend','touchcancel'])stage.addEventListener(t,()=>{pinch=null});for(const t of ['gesturestart','gesturechange'])stage.addEventListener(t,e=>{if(list.length)e.preventDefault()});
 /* A picture lies there like a single page, so it can be made larger the same way. */
 function picture(img,w,h){end();fit();const there=/** @type {any} */(stage.querySelector('.page-stack>.pdf-leaf')),l=there||leaf(1);if(!there){stack=el('div','page-stack');stack.append(l);stage.replaceChildren(stack)}else stack=there.parentNode;
  l.no=1;l.setAttribute('role','presentation');shape(l,w,h);l.prepend(img);l.querySelector('.paper')?.remove();list=[l];pageNumber=1}
 function end(){gen++;doc=null;list=[];watch?.disconnect();watch=null;pageNumber=1;zoomScale=1;stage.style.removeProperty('--zoom');stage.classList.remove('zoomed');clearTimeout(again)}
 let wasWide=0;new ResizeObserver(()=>{if(!stage.clientWidth||stage.clientWidth===wasWide)return;wasWide=stage.clientWidth;const at=pageNumber,top=stage.scrollTop;fit();if(list.length>1&&top>8)stage.scrollTop=list[at-1].offsetTop-topPad();if(list.length)pump()}).observe(stage);
 /* Small pictures of the pages, drawn when they come near. */
 function thumbs(box,wide,run){
  if(!doc)return;const d=doc,mine=gen,queue=[];let on=false;
  const work=async()=>{if(on)return;on=true;while(queue.length&&mine===gen){const [n,cv]=queue.shift();try{const p=await d.getPage(n),v=p.getViewport({scale:1}),vp=sharpViewport(p,wide/v.width,cv);await p.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise}catch{}}on=false};
  const near=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){near.unobserve(e.target);queue.push([/** @type {any} */(e.target).no,e.target.querySelector('canvas')])}work()},{root:box.closest('dialog.sheet')||box,rootMargin:'300px'});
  for(let n=1;n<=d.numPages;n++){const b=button('',()=>run(n),'page-thumb'),cv=el('canvas');cv.width=wide;cv.height=Math.round(wide*1.414);b.setAttribute('aria-label','Page '+n);b.classList.toggle('selected',n===pageNumber);/** @type {any} */(b).no=n;b.append(cv,el('span','',String(n)));box.append(b);near.observe(b)}
 }
 return {lay,picture,current,go,zoom,end,thumbs,fit,get many(){return doc?doc.numPages:list.length},get ready(){return !!list.length}}
})();
const reader=(()=>{
 const d=/** @type {HTMLDialogElement} */(previewDialog()),stage=/** @type {HTMLElement} */($('#preview-stage')),head=/** @type {HTMLElement} */(d.querySelector('.preview-header')),desk=el('div','desk');d.prepend(desk);
 const REST={x:0,y:0,s:1,r:0,b:1};
 /** @type {any} */
 let on=null;
 /** @type {any} */
 let back=null;let pose=REST,grab=null,tap=null;
 /** @type {Animation[]} */
 let flight=[];const pace=[];
 const draw=v=>'translate('+v.x+'px,'+v.y+'px) scale('+v.s+')'+(v.r?' translate(50%,50%) rotate('+v.r+'deg) translate(-50%,-50%)':'');
 const poseOf=n=>{const m=new DOMMatrix(getComputedStyle(n).transform),s=Math.hypot(m.a,m.b),t=Math.atan2(m.b,m.a),c=Math.cos(t),i=Math.sin(t),w=n.offsetWidth/2,h=n.offsetHeight/2;return {x:m.e-s*(w-c*w+i*h),y:m.f-s*(h-i*w-c*h),s,r:t*180/Math.PI}};
 /* The page behind steps back a little while something is open. */
 const behind=b=>calm.matches||b>=1&&!flight.length?'':'scale('+(1-.05*b)+')',origin=()=>{const r=content.getBoundingClientRect(),m=new DOMMatrix(getComputedStyle(content).transform);content.style.transformOrigin='50% '+(m.a===1?innerHeight/2-r.top:parseFloat(content.style.transformOrigin.split(' ')[1])||0)+'px'};
 function put(v){pose=v;on.leaf.style.transform=draw(v);desk.style.opacity=String(v.b);head.style.opacity=v.b>=1?'':String(Math.max(0,1-(1-v.b)*4));content.style.transform=v.b>=1?'':behind(v.b)}
 const seen=n=>{const r=n.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
 /* Where the paper lies in the list now, also when the list was drawn anew meanwhile. */
 const source=(f,box)=>sheetIn(box)||(f.path?sheetIn(content.querySelector('[data-file="'+CSS.escape(f.path)+'"]')):null);
 function place(src,leaf){
  const t=leaf.style.transform,c=content.style.transform;leaf.style.transform='none';content.style.transform='none';const R=leaf.getBoundingClientRect(),r=src&&seen(src)?src.getBoundingClientRect():null;let m=null;
  if(r){const card=src.closest('.deck-card');m=new DOMMatrix(getComputedStyle(card||src).transform)}leaf.style.transform=t;content.style.transform=c;
  if(!r)return {x:R.width*.15,y:innerHeight*.4,s:.7,r:0,b:0};
  const s=src.offsetWidth*Math.hypot(m.a,m.b)/R.width,turn=Math.atan2(m.b,m.a)*180/Math.PI;return {x:r.left+r.width/2-R.width*s/2-R.left,y:r.top+r.height/2-R.height*s/2-R.top,s,r:Math.abs(turn)<.05?0:turn,b:0}
 }
 const hide=src=>{show();if(src){src.style.visibility='hidden';hidden=src}},show=()=>{if(hidden)hidden.style.visibility='';hidden=null};let hidden=null;
 function halt(){if(!flight.length)return;const v={...poseOf(on.leaf),b:+getComputedStyle(desk).opacity};for(const a of flight)a.cancel();flight=[];put(v)}
 function fly(to,speed,done,kind=springs.far){
  halt();origin();const from=pose,all=[springs.move(on.leaf,from,to,v=>({transform:draw(v)}),kind,speed),springs.move(desk,{b:from.b},{b:to.b},v=>({opacity:Math.min(1,Math.max(0,v.b))}),kind),springs.move(content,{b:from.b},{b:to.b},v=>({transform:calm.matches?'none':'scale('+(1-.05*v.b)+')'}),kind),head.animate({opacity:[Math.max(0,1-(1-from.b)*4),to.b]},{duration:calm.matches?1:260,fill:'both'})];
  flight=all;all[0].finished.then(()=>{if(flight!==all)return;for(const a of all)a.cancel();flight=[];put(to);done?.()},()=>{})
 }
 const arrived=()=>{on.stack.classList.remove('flying');show();on.land();on.landed=true};
 /* ---- what the lens offers for a file ---- */
 function tools(f){
  const act=run=>()=>{closePreview();run(f)},fits=fitting(f),want=(label,say=label)=>{const t=fits.find(t=>t.label===label);return t?[{id:'file-'+t.label,label:say,ico:label==='Edit'?'pen':t.ico,run:act(t.run)}]:[]},more={id:'more',label:'More',ico:'more',run:()=>fileSheet(f)},send={id:'send',label:'Share',ico:'share',run:()=>shareFile(f)};
  if(f.blob){const ICONS={Download:'download',Share:'share'},main=f.actions.find(a=>a[2]==='primary');return {name:'read',label:'Document',items:f.actions.filter(a=>a!==main).map(a=>({id:'do-'+a[0],label:a[0],ico:ICONS[a[0]]||'file',run:a[1]})),red:main?{label:main[0],inside:true,run:main[1]}:null}}
  const ext=extension(f),items=ext==='pdf'?[...want('Edit'),...want('Sign'),send,more]:canEditOffice(f)?[...want('To PDF'),send,more]:IMAGE_TYPES.has(ext)?[...want('Edit'),...want('To PDF'),send,more]:[...want('To PDF'),send,{id:'save',label:'Download',ico:'download',run:()=>downloadFile(f)},more];
  return {name:'read',label:'Document',items,red:canEditOffice(f)?{label:'Edit',inside:true,run:()=>toEditor(f)}:null}
 }
 const page=()=>({name:'page',label:'Pages',items:[{id:'page',label:pageNumber+' of '+leaves.many,say:'Page '+pageNumber+' of '+leaves.many+'. Pages and size',run:()=>pagesSheet()}],red:null});
 function paged(){if(on&&lens.state.name==='page')lens.look(page())}
 function reading(yes){if(!on||yes&&leaves.many<2&&!stage.classList.contains('zoomed')||d.classList.contains('reading')===yes)return;d.classList.toggle('reading',yes);lens.look(yes&&leaves.many>1?page():on.tools)}
 /* All pages at a glance, and the size for people who don't pinch. */
 function pagesSheet(){
  const size=el('div','size-row'),now=el('span'),mark=()=>{now.textContent=Math.round(zoomScale*100)+'%'},less=roundButton('minus','Smaller',()=>{leaves.zoom(zoomScale-.5);mark()}),larger=roundButton('plus','Larger',()=>{leaves.zoom(zoomScale+.5);mark()}),box=el('div','thumb-wall');mark();size.append(el('strong','','Size'),less,now,larger);
  const s=openSheet('Pages',size,box);if(leaves.many>1){leaves.thumbs(box,92,n=>{s.close();leaves.go(n)});box.querySelector('.selected')?.scrollIntoView({block:'center'})}
 }
 /* ---- opening ---- */
 function enter(f,box){
  /** @type {any} */
  let start=null;if(back){start=back.f.path===f.path&&!f.blob?{...poseOf(back.leaf),b:0,box:back.leaf.getBoundingClientRect(),wide:back.leaf.offsetWidth}:null;finish()}
  const src=source(f,box),leaf=el('div','pdf-leaf flyer-leaf'),stack=el('div','page-stack flying');
  if(!f.blob||src){const copy=src?.querySelector('img')?/** @type {HTMLElement} */(src.cloneNode(true)):paper(f);copy.style.visibility='';leaf.append(copy);if(IMAGE_TYPES.has(extension(f)))leaf.classList.add('photo')}else leaf.classList.add('empty');
  stack.append(leaf);stage.replaceChildren(stack);stage.scrollTop=0;d.classList.add('is-reader');d.classList.remove('reading');let land;const landing=new Promise(r=>{land=r});on={f,box,leaf,stack,tools:tools(f),body:null,land,landing,landed:false};
  d.showModal();$('#preview-close').blur();leaves.fit();lens.host(d);lens.look(on.tools);
  let from=place(src,leaf);if(start){const R=leaf.getBoundingClientRect(),s=start.wide*start.s/R.width;from={x:start.box.left-R.left,y:start.box.top-R.top,s,r:start.r,b:0}}
  if(!moves()){put(REST);arrived();return}
  hide(src);put(from);fly(REST,{},arrived);const me=on;setTimeout(()=>{if(on===me&&!leaves.ready&&!me.body)leaf.append(me.wait=el('span','leaf-wait'))},700)
 }
 /* Text, tables and messages lie on the desk itself; the paper waits behind them for the way back. */
 async function body(node){const me=on;if(!me)return;await me.landing;if(on!==me)return;me.wait?.remove();const b=el('div','reader-body');b.append(node);me.body?.remove();me.body=b;me.stack.classList.add('away');stage.append(b);b.animate({opacity:[0,1]},{duration:calm.matches?1:160})}
 /* The paper that moves is the page being read. */
 function take(){
  halt();const me=on;if(me.body){me.leaf.style.top=stage.scrollTop+'px';me.stack.classList.remove('away');me.body.style.opacity='0'}else{const l=leaves.current();if(l&&l!==me.leaf){me.leaf.style.transform='';me.leaf=l}}
  me.stack.classList.add('flying');for(const l of me.stack.children)l.classList.toggle('flyer-leaf',l===me.leaf);me.src=source(me.f,me.box);hide(me.src);origin()
 }
 const stay=()=>{const me=on;me.stack.classList.remove('flying');show();if(me.body){me.stack.classList.add('away');me.leaf.style.top='';me.body.style.opacity=''}};
 /* ---- leaving: the list works again at once, and the paper flies home over it ---- */
 function finish(){const b=back;if(!b)return;back=null;for(const a of b.runs)a.cancel();content.style.transform='';show();if(b.box.contains(lens.dock))lens.host(lens.home);b.box.remove()}
 function leave(speed={},quick=false){
  const me=on;if(!me)return;if(!me.landed)me.land();if(!quick){if(!grab?.on||!hidden)take()}else halt();const from=pose,leaf=me.leaf;leaf.style.transform='none';const R=leaf.getBoundingClientRect(),native=goingBack&&iOS&&!swiped;
  on=null;grab=null;flight=[];const plain=native||!moves(),box=el('div','flyer'),floor=el('div','desk'),hold=el('div','flyer-hold');box.popover='manual';box.setAttribute('aria-hidden','true');
  if(!plain){leaf.querySelector('.leaf-wait')?.remove();Object.assign(leaf.style,{position:'absolute',left:R.left+'px',top:R.top+'px',width:R.width+'px',height:R.height+'px',maxWidth:'none',margin:'0'});hold.append(leaf);box.append(floor,hold);document.body.append(box)}
  shutNow.call(d);d.classList.remove('is-reader','reading');desk.style.opacity=head.style.opacity='';stage.replaceChildren();if(plain){content.style.transform='';show();lens.host(lens.home);lens.menu();return}
  box.showPopover();const under=screen.hidden&&!content.querySelector('.scan-head');lens.host(under&&!quick?box:lens.home);lens.menu();
  if(quick){leaf.style.transform=draw(from);content.style.transform='';show();const a=box.animate({opacity:[1,0]},{duration:180,fill:'both'});a.finished.catch(()=>{}).finally(()=>box.remove());return}
  const src=me.src,cover=src&&seen(src)?/** @type {HTMLElement} */(src.cloneNode(true)):null,to=place(src,leaf),top=scrollY;content.style.transform=behind(from.b);
  if(cover){cover.style.visibility='';cover.classList.add('leaf-cover');leaf.append(cover);cover.animate({opacity:[0,1]},{duration:240,easing:'ease-in',fill:'both'})}
  const runs=[springs.move(leaf,from,to,v=>({transform:draw(v)}),springs.far,speed),springs.move(floor,{b:from.b},{b:0},v=>({opacity:Math.min(1,Math.max(0,v.b))}),springs.far),springs.move(content,{b:from.b},{b:0},v=>({transform:'scale('+(1-.05*v.b)+')'}),springs.far)];
  if(!cover)runs.push(leaf.animate({opacity:[1,0]},{duration:240,fill:'both'}));
  back={f:me.f,box,leaf,runs,hold,top};runs[0].finished.then(()=>{if(back?.box===box)finish()},()=>{})
 }
 addEventListener('scroll',()=>{if(back)back.hold.style.transform='translateY('+(back.top-scrollY)+'px)'},{passive:true});
 /* The Office editor needs a few seconds. Until it is ready the same paper stays on the screen. */
 async function toEditor(f){
  const me=on;if(!me)return;halt();stage.scrollTop=0;const leaf=me.stack.querySelector('.pdf-leaf'),r=(me.body?(me.stack.classList.remove('away'),leaf):leaf).getBoundingClientRect(),copy=paper(f);me.body&&(me.body.style.opacity='0');
  const old=leaf.querySelector('.paper');if(old)copy.replaceChildren(...[...old.childNodes].map(n=>n.cloneNode(true)));copy.style.cssText+='position:absolute;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px;aspect-ratio:auto';
  await openOfficeEditor(f,'',copy,true);if(document.querySelector('.office-editor')){if(on===me){on=null;flight=[];shutNow.call(d);d.classList.remove('is-reader','reading');stage.replaceChildren();content.style.transform='';show();lens.host(lens.home);lens.look(lens.MENU,true)}}else if(on===me)stay()
 }
 /* ---- fingers ---- */
 const inner=(t,dy)=>{for(let n=t;n&&n!==stage;n=n.parentElement)if(n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY)&&(dy>0?n.scrollTop>0:true))return true;return false};
 d.addEventListener('touchstart',e=>{
  if(!on)return;if(e.touches.length>1){if(grab?.on){grab=null;stay();fly(REST,{},null,springs.near)}grab=tap=null;return}
  const t=e.touches[0],target=/** @type {HTMLElement} */(e.target),edge=swipes&&t.clientX<=22;if(lens.dock.contains(target))return;pace.length=0;if(edge&&e.cancelable)e.preventDefault();
  if(flight.length&&!target.closest('button')){halt();grab={x:t.clientX,y:t.clientY,from:pose,on:true,caught:true};return}
  if(!edge&&target.closest('.preview-header'))return;grab={x:t.clientX,y:t.clientY,from:pose,on:false,edge,target}
 },{passive:false});
 d.addEventListener('touchmove',e=>{
  if(!grab||!on||e.touches.length>1)return;const t=e.touches[0],dx=t.clientX-grab.x,dy=t.clientY-grab.y;
  if(!grab.on){
   if(grab.edge&&dx>6&&dx>Math.abs(dy)||!grab.edge&&stage.scrollTop<=0&&zoomScale<=1&&dy>7&&dy>Math.abs(dx)&&e.cancelable&&!inner(grab.target,dy)){take();grab.on=true;grab.from=pose}
   else{if(Math.abs(dx)+Math.abs(dy)>9)grab=null;return}
  }
  if(e.cancelable)e.preventDefault();const far=Math.max(0,grab.edge?dx:dy),s=Math.max(.45,grab.from.s-far/1100),w=on.leaf.offsetWidth;
  put({x:grab.from.x+dx*(grab.edge?.8:1)+w*(grab.from.s-s)*(grab.x/innerWidth),y:grab.from.y+(grab.edge?dy*.5:dy*.8),s,r:grab.edge?0:Math.max(-5,Math.min(5,(grab.from.r||0)+dx/45)),b:Math.max(0,Math.min(1,grab.from.b-far/420))});pace.push([e.timeStamp,t.clientX,t.clientY]);if(pace.length>5)pace.shift()
 },{passive:false});
 const drop=e=>{
  const g=grab;if(!g||!on){grab=null;return}
  if(!g.on){grab=null;if(e.type==='touchend')touched(g,e);return}
  const a=pace[0],b=pace.at(-1),dt=a&&b?Math.max(1,b[0]-a[0]):1,vx=a?(b[1]-a[1])/dt*1000:0,vy=a?(b[2]-a[2])/dt*1000:0,v=g.edge?vx:vy,far=1-pose.b,still=Math.hypot(pose.x-g.from.x,pose.y-g.from.y)<10;
  if(!still&&(v>450||far>.3&&v>-200)&&e.type==='touchend'){if(g.caught)grab={on:false};leave({x:vx*.6,y:vy*.6})}
  else{grab=null;const me=on;fly(REST,{x:vx,y:vy},()=>{if(!me.landed)arrived();else stay()},springs.near)}
 };
 d.addEventListener('touchend',drop);d.addEventListener('touchcancel',drop);
 /* A tap on a page brings the tools or puts them away, two taps make it larger. At the edge the tap has to be passed on by hand. */
 function touched(g,e){
  if(g.edge){const n=/** @type {any} */(document.elementFromPoint(g.x,g.y));n?.click?.();if(n?.closest?.('button'))return}
  if(!g.target.closest('.pdf-leaf')||!leaves.ready)return;const x=g.x,y=g.y;
  if(tap&&Math.hypot(tap.x-x,tap.y-y)<40){clearTimeout(tap.timer);tap=null;if(e.cancelable)e.preventDefault();leaves.zoom(zoomScale>1?1:2.2,x,y);return}
  tap={x,y,timer:setTimeout(()=>{tap=null;reading(!d.classList.contains('reading'))},280)}
 }
 let last=0;stage.addEventListener('scroll',()=>{const y=stage.scrollTop,by=y-last;if(!on?.landed||grab?.on||flight.length){last=y;return}if(Math.abs(by)>14){if(Math.abs(by)<innerHeight)reading(by>0&&y>60);last=y}},{passive:true});
 /* The way there is made for phones. Turned to a wide screen, the file is shown the other way. */
 phone.addEventListener('change',()=>{if(!d.open||!previewFile||!on&&!phone.matches)return;const f=previewFile;shutNow.call(d);if(on){on=null;flight=[];d.classList.remove('is-reader','reading');desk.style.opacity=head.style.opacity=content.style.transform='';stage.replaceChildren();show();lens.host(lens.home);lens.look(lens.MENU,true)}openPreview(f)});
 return {enter,body,leave,paged,pagesSheet,get on(){return !!on},shows:f=>!!on&&on.f.path===f.path&&leaves.ready}
})();
