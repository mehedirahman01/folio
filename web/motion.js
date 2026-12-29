/* Movement between pages, panels and steps, and the swipe back on iPhones. Pages lie on top of each other: going on slides the next one in
   from the right, going back slides it away again. The page that leaves is shown as a picture of itself, so everything else works at once.
   People who asked for less motion get plain changes. */
const calm=matchMedia('(prefers-reduced-motion: reduce)'),GLIDE='cubic-bezier(.32,.72,0,1)',TABS=['home','library','share','tools','scan'];
const moves=()=>!calm.matches&&!document.hidden;
/* The copy needs the styles of the page. They are read as they were written: a browser's own retelling of its rules (cssText) loses some. Until
   they are there, or if they don't take effect, pages just fade. The last rule tells whether everything before it was understood. */
/** @type {CSSStyleSheet|null} */
let ghostStyle=null;
Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(async l=>{const r=await fetch(/** @type {HTMLLinkElement} */(l).href);if(!r.ok)throw Error('No styles');return r.text()})).then(texts=>{const sheet=new CSSStyleSheet();sheet.replaceSync(texts.join('\n').replace(/@font-face\s*{[^}]*}/g,'')+'\n*{animation:none!important;transition:none!important}iframe{visibility:hidden}body.bare{background:none}body.bare:before{display:none}html{--dressed:yes}');ghostStyle=sheet}).catch(()=>{});
const dressed=still=>{const n=shells.get(still);return !!n&&getComputedStyle(n).getPropertyValue('--dressed').trim()==='yes'};
/** @type {WeakMap<HTMLElement,HTMLElement>} */
const shells=new WeakMap();
const parts=new WeakMap();
/* A still copy of a part of the page. It lives in a closed box: nothing in Folio, no reader and no search on the page finds it. */
function stillOf(node,top=false){
 if(!ghostStyle)throw Error('No styles yet');
 const box=node.getBoundingClientRect(),host=document.createElement('div'),copy=node.cloneNode(true),shell=el('div','shell'),around=['html','body'].map(t=>{const from=document.querySelector(t),n=document.createElement(t);n.className=from.className;for(const [k,v] of Object.entries(from.dataset))n.dataset[k]=v;return n});around[0].classList.remove('in-motion');host.className='still';host.setAttribute('aria-hidden','true');host.inert=true;
 copy.querySelectorAll('iframe,script').forEach(n=>n.remove());copy.querySelectorAll('svg:not([width])').forEach(n=>{n.setAttribute('width','24');n.setAttribute('height','24')});const from=node.querySelectorAll('canvas');copy.querySelectorAll('canvas').forEach((c,i)=>{try{if(from[i].width&&from[i].height&&!from[i].closest('[hidden]'))c.getContext('2d').drawImage(from[i],0,0)}catch{}});
 const fields=node.querySelectorAll('input,textarea,select');copy.querySelectorAll('input,textarea,select').forEach((n,i)=>{n.value=n.type==='file'?'':fields[i].value;n.checked=fields[i].checked});
 const root=host.attachShadow({mode:'closed'});root.adoptedStyleSheets=[ghostStyle];around[0].append(around[1]);root.append(around[0]);shells.set(host,around[0]);const put=around[1];
 if(top){copy.setAttribute('open','');Object.assign(copy.style,{position:'fixed',margin:'0',left:box.left+'px',top:box.top+'px',right:'auto',bottom:'auto',width:box.width+'px',height:box.height+'px',maxWidth:'none',maxHeight:'none'});const dim=el('div');dim.style.cssText='position:fixed;inset:0;background:'+getComputedStyle(node,'::backdrop').backgroundColor;put.classList.add('bare');put.append(dim,copy);parts.set(host,[dim,copy])}
 else{shell.style.cssText='display:block;position:absolute;left:'+box.left+'px;top:'+box.top+'px;width:'+box.width+'px';copy.style.transform='none';copy.style.background='none';shell.append(copy);put.append(shell)}
 return host
}
const page=/** @type {HTMLElement} */(document.querySelector('main')),shade=el('div','still-shade');let gliding=[];
const raise=n=>{if(n===page)page.style.setProperty('--seen',Math.max(0,scrollY)+'px');n.classList.add('on-top')};
const settleDown=()=>{for(const end of gliding.splice(0))end();page.getAnimations().forEach(a=>a.id==='page'&&a.cancel());page.classList.remove('on-top');document.documentElement.classList.remove('in-motion')};
const run=(node,frames,ms,ease=GLIDE)=>{const a=node.animate(frames,{duration:ms,easing:ease,fill:'both'});a.id='page';return a};
/* ---- pages ---- */
const bar=/** @type {HTMLElement} */(document.querySelector('.pwa-bottom')),barShown=()=>bar.offsetHeight>0,barBack=()=>{if(barShown()&&moves())bar.animate([{transform:'translateY(110%)'},{transform:'none'}],{duration:420,easing:GLIDE})};
/** @type {{depth:number,view:string,tool:boolean,still:HTMLElement|null,bar:boolean}|null} */
let leavingPage=null;
/** @type {Map<number,HTMLElement>} */
const below=new Map(); // What lies under the page now, for the swipe.
pageLeaves=()=>{
 if(leavingPage)return;const depth=depthNow();let still=null;if(!calm.matches)try{still=stillOf(page)}catch{}
 leavingPage={depth,view:current,tool:!screen.hidden,still,bar:barShown()};setTimeout(()=>{leavingPage=null})
};
pageEnters=node=>{
 const from=leavingPage;leavingPage=null;if(!from)return;const depth=depthNow(),on=depth>from.depth,tabs=!from.tool&&screen.hidden&&TABS.includes(from.view)&&TABS.includes(current)&&!folder;
 for(const k of below.keys())if(k>=depth)below.delete(k);if(on&&from.still&&swipes)below.set(depth-1,from.still);
 if(!from.bar)barBack();if(goingBack&&(swiped||iOS)){settleDown();return}
 settleDown();if(!moves()||!from.still||document.querySelector('dialog[open]:not(.sheet)'))return;
 if(!phone.matches||tabs||depth===from.depth){run(node,[{opacity:0,transform:tabs?'none':'translateX('+(on?14:-14)+'px)'},{opacity:1,transform:'none'}],340,'ease-out').finished.then(a=>a.cancel(),()=>{});return}
 const still=on&&swipes?/** @type {any} */(from.still):from.still;document.documentElement.classList.add('in-motion');document.body.append(still);if(!dressed(still)){still.remove();document.documentElement.classList.remove('in-motion');run(node,[{opacity:0},{opacity:1}],340,'ease-out').finished.then(a=>a.cancel(),()=>{});return}still.append(shade);
 const far='translateX(100%)',near='translateX(-28%)',none='translateX(0)';let a;
 if(on){raise(page);a=run(page,[{transform:far},{transform:none}],540);run(still,[{transform:none},{transform:near}],540)}
 else{still.classList.add('on-top');a=run(page,[{transform:near},{transform:none}],480);run(still,[{transform:none},{transform:far}],480)}
 const end=()=>{still.remove();still.classList.remove('on-top');still.getAnimations().forEach(x=>x.cancel());a.cancel()};gliding.push(end);a.finished.then(()=>{if(gliding.includes(end))settleDown()},()=>{})
};
/* ---- panels: closing moves as well ---- */
const shutNow=HTMLDialogElement.prototype.close;
HTMLDialogElement.prototype.close=function(value){
 if(this===previewDialog()&&reader.on)return reader.leave();
 const pulled=new DOMMatrix(getComputedStyle(this).transform).m42>60;
 if(!this.open||!moves()||swiped||pulled||moving||goingBack&&iOS||this.querySelector('iframe')||this.matches('.office-editor'))return shutNow.call(this,value);
 let still;try{still=stillOf(this,true)}catch{return shutNow.call(this,value)}
 const box=this.getBoundingClientRect(),shape=getComputedStyle(this).clipPath,low=phone.matches&&this.matches('.sheet'),wide=phone.matches&&this.getBoundingClientRect().width>innerWidth-2&&!low;shutNow.call(this,value);still.popover='manual';document.body.append(still);still.showPopover();if(!dressed(still)){still.remove();return}
 const [dim,copy]=parts.get(still),timing={duration:low?360:wide?440:200,easing:low||wide?GLIDE:'ease-in',fill:'both'};dim.animate([{opacity:1},{opacity:0}],timing);const a=low&&lens.shrink(copy,box,shape)||copy.animate(low?[{transform:'none'},{transform:'translateY(100%)'}]:wide?[{transform:'none'},{transform:'translateX(100%)'}]:[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.97)'}],timing);a.finished.catch(()=>{}).finally(()=>still.remove())
};
/* ---- steps inside a tool and the scanner ---- */
const soften=node=>{if(moves()&&!gliding.length)node.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.8,.3,1)'})};
{
 const bench=$('#native-workbench');let step='';new MutationObserver(()=>{const now=bench.dataset.step||'';if(now&&step&&now!==step&&bench.firstElementChild)soften(bench.firstElementChild);step=now}).observe(bench,{attributes:true,attributeFilter:['data-step']});
 let shown='';new MutationObserver(()=>{const flow=content.querySelector('.scan-flow');if(!flow){shown='';return}const now=flow.querySelector('.scan-filters')?'page':flow.querySelector('.scan-stage')?'corners':flow.querySelector('.scan-grid')?'pages':flow.querySelector('.native-results')?'done':'start';if(shown&&now!==shown)soften(flow);shown=now}).observe(content,{childList:true,subtree:true})
}
/* ---- swiping back on an iPhone ---- */
/* Safari's own swipe shows a picture of the page and then swaps it, which looks like a browser. Folio takes the swipe over at the left
   edge: the page follows the finger, and the one before lies under it. Where that isn't possible, Safari's swipe still works. */
{
 const EDGE=22;let touch=null,strip=null;
 if(swipes){strip=el('div','swipe-edge');strip.setAttribute('aria-hidden','true');document.body.append(strip)}
 const target=()=>{const d=openPanels().at(-1);return d?d.matches('.sheet')||d.getBoundingClientRect().width<innerWidth-2?null:d:page};
 const under=(x,y)=>{if(strip)strip.style.display='none';let n=document.elementFromPoint(x,y);if(strip)strip.style.display='';return n};
 document.addEventListener('touchstart',e=>{
  if(!swipes||touch||e.touches.length!==1||e.touches[0].clientX>EDGE||depthNow()<1||!phone.matches)return;const node=target();if(!node||!e.cancelable||node===previewDialog()&&reader.on)return;
  e.preventDefault();const t=e.touches[0];touch={id:t.identifier,x:t.clientX,y:t.clientY,last:t.clientX,lastY:t.clientY,at:e.timeStamp,speed:0,node,on:'',still:null}
 },{passive:false,capture:true});
 const place=x=>{const by=Math.max(0,x-touch.x),w=innerWidth;touch.node.style.transform='translateX('+by+'px)';if(touch.still){touch.still.style.transform='translateX('+(-28+28*by/w)+'%)';shade.style.opacity=String(1-by/w)}};
 const begin=()=>{
  touch.on='swipe';settleDown();document.documentElement.classList.add('in-motion');raise(touch.node);if(touch.node!==page)return;
  touch.still=below.get(depthNow()-1)||el('div','still');document.body.append(touch.still);if(shells.has(touch.still)&&!dressed(touch.still)){touch.still.remove();touch.still=el('div','still');document.body.append(touch.still)}touch.still.append(shade);shade.style.opacity='1'
 };
 document.addEventListener('touchmove',e=>{
  if(!touch)return;const t=[...e.changedTouches].find(t=>t.identifier===touch.id);if(!t)return;const dx=t.clientX-touch.x,dy=t.clientY-touch.y;
  if(!touch.on){if(Math.hypot(dx,dy)<8)return;if(dx>Math.abs(dy))begin();else touch.on='scroll'}
  if(touch.on==='scroll'){let n=under(touch.x,touch.y);while(n&&n!==document.body&&!(n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY)))n=n.parentElement;(n&&n!==document.body?n:window).scrollBy(0,touch.lastY-t.clientY)}
  else place(t.clientX);
  const ms=e.timeStamp-touch.at;if(ms>0)touch.speed=.6*(t.clientX-touch.last)/ms+.4*touch.speed;touch.last=t.clientX;touch.lastY=t.clientY;touch.at=e.timeStamp
 },{passive:false});
 const finish=async e=>{
  if(!touch||![...e.changedTouches].some(t=>t.identifier===touch.id))return;const {node,still,last,x,y,speed,on}=touch;
  if(!on){touch=null;const n=/** @type {any} */(under(x,y));if(e.type==='touchend'&&n){n.focus?.({preventScroll:true});n.click?.()}return}if(on==='scroll'){touch=null;return}
  const w=innerWidth,by=Math.max(0,last-x),go=e.type==='touchend'&&(speed>.35||by>w*.42&&speed>-.2),ms=calm.matches?1:Math.max(140,Math.min(340,(go?w-by:by)/Math.max(1.1,Math.abs(speed))));
  const slide=[node.animate([{transform:'translateX('+by+'px)'},{transform:'translateX('+(go?w:0)+'px)'}],{duration:ms,easing:'cubic-bezier(.2,.7,.3,1)',fill:'both'})];
  if(still){slide.push(still.animate([{transform:still.style.transform},{transform:'translateX('+(go?0:-28)+'%)'}],{duration:ms,easing:'cubic-bezier(.2,.7,.3,1)',fill:'both'}));shade.animate([{opacity:shade.style.opacity},{opacity:go?0:1}],{duration:ms,fill:'forwards'})}
  await Promise.allSettled(slide.map(a=>a.finished));
  const clear=()=>{slide.forEach(a=>a.cancel());shade.getAnimations().forEach(a=>a.cancel());shade.style.opacity='';node.style.transform='';node.classList.remove('on-top');if(still){still.remove();still.style.transform=''}document.documentElement.classList.remove('in-motion');touch=null};
  if(!go)return clear();
  /* One step back, the same way as Safari's swipe. A page that first asks something stays, and comes back into view. */
  const before=depthNow();swiped=true;try{await new Promise(done=>{const t=setTimeout(done,700);window.addEventListener('popstate',()=>{clearTimeout(t);setTimeout(done)},{once:true});history.back()})}finally{swiped=false}
  if(depthNow()>=before){clear();if(node.isConnected&&!calm.matches)node.animate([{transform:'translateX(100%)'},{transform:'none'}],{duration:420,easing:GLIDE});return}
  if(node===page){slide[0].cancel();node.style.transform='';node.classList.remove('on-top');if(still){still.classList.add('on-top');slide[1]?.cancel();still.style.transform='none';shade.style.opacity='0';await new Promise(r=>setTimeout(r,60));await still.animate([{opacity:1},{opacity:0}],{duration:120,fill:'both'}).finished.catch(()=>{});still.getAnimations().forEach(a=>a.cancel());still.classList.remove('on-top')}}
  clear()
 };
 document.addEventListener('touchend',finish);document.addEventListener('touchcancel',finish)
}
