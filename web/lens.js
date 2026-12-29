/* The lens: one piece of glass that holds every floating control on a phone. It is the main menu, and turns into the tools of an open file or into a
   panel. Shape and contents move together with the same spring. Each movement starts from what is on the screen now, so it can always be turned around. */
const springs=(()=>{
 const near=[620,.84],far=[330,.9];
 /* The steps of a spring from one number to another. The browser plays them by itself, also while the page is busy. */
 function steps(a,b,speed,kind){const [k,z]=kind;
  const w=Math.sqrt(k),wd=w*Math.sqrt(1-z*z),x=a-b,q=(speed+z*w*x)/wd,out=[a];
  if(!calm.matches)for(let t=1/60;t<1.3;t+=1/60){const e=Math.exp(-z*w*t),v=b+e*(x*Math.cos(wd*t)+q*Math.sin(wd*t));out.push(v);if(Math.abs(v-b)<Math.max(.0008,Math.abs(x)*.0015)&&e<.02)break}
  out.push(b);return out
 }
 /* Several numbers with one clock. draw(values) gives the look of one step. */
 function move(node,from,to,draw,kind=near,speed={}){
  const keys=Object.keys(to),runs=keys.map(k=>steps(from[k],to[k],speed[k]||0,kind)),n=Math.max(...runs.map(r=>r.length)),frames=[];
  for(let i=0;i<n;i++){const v={};keys.forEach((k,j)=>{v[k]=runs[j][Math.min(i,runs[j].length-1)]});frames.push(draw(v))}
  return node.animate(frames,{duration:calm.matches?1:(n-1)*1000/60,fill:'both'})
 }
 return {near,far,move}
})();
const lens=(()=>{
 const HIGH=62,dock=bar,home=/** @type {HTMLElement} */(dock.parentNode),glass=/** @type {HTMLElement} */(dock.querySelector('.lens')),red=/** @type {HTMLButtonElement} */(dock.querySelector('.scan-key')),spot=el('i','lens-spot'),shine=el('i','lens-shine');
 glass.prepend(spot);glass.append(shine);
 /** @type {Map<string,any>} */
 const nodes=new Map(),running=new Map(),wide=new Map();
 for(const b of glass.querySelectorAll('button')){const id=/** @type {HTMLElement} */(b).dataset.view;b.classList.add('lens-item');nodes.set(id,b)}
 const MENU={name:'menu',label:'Main menu',items:[...nodes.keys()].map(id=>({id})),red:{label:'Scan',ico:'scan',run:()=>show('scan')}};
 let state=MENU,plan=null,origin=null,last=null,slid=null,held=false,waitingHost=null;
 const seen=()=>dock.offsetHeight>0,put=v=>'translate('+v.x+'px,0) scale('+v.s+')';
 const now=n=>{const c=getComputedStyle(n),m=new DOMMatrix(c.transform);return {x:m.e,s:m.a,o:+c.opacity}};
 const width=n=>{if(!wide.has(n)){n.style.width='';wide.set(n,n.offsetWidth)}return wide.get(n)};
 function node(i){
  let n=nodes.get(i.id);if(!n){n=button('',null,'lens-item'+(i.ico?'':' words'));n.style.opacity='0';n.inert=true;nodes.set(i.id,n);glass.append(n)}
  if(i.label!==undefined&&n.said!==i.label){n.said=i.label;n.replaceChildren(...(i.ico?[icon(i.ico)]:[]),el('span','',i.label));wide.delete(n)}
  if(i.say)n.setAttribute('aria-label',i.say);if(i.run){n.onclick=i.run;n.disabled=false}return n
 }
 /* The red button has one face for every job. */
 function face(r){let f=[...red.children].find(c=>/** @type {any} */(c).dataset.of===r.label);if(!f){f=el('span','face');f.dataset.of=r.label;f.append(r.ico?icon(r.ico):r.label);red.append(f)}return f}
 const redWidth=r=>r.inside?Math.max(62,face(r).offsetWidth+34):HIGH;
 function layout(st){
  const room=dock.clientWidth-20,rest=8+(st.red?st.red.inside?redWidth(st.red)+(st.items.length?4:0):HIGH+12:0),all=st.items.map(i=>width(node(i))),k=Math.min(1,(room-rest)/Math.max(1,all.reduce((a,b)=>a+b,0))),left=new Map(),size=new Map();let x=4;
  st.items.forEach((i,n)=>{left.set(i.id,x);size.set(i.id,all[n]*k);x+=all[n]*k});if(st.red?.inside)x+=(st.items.length?4:0)+redWidth(st.red);x+=4;
  const total=x+(st.red&&!st.red.inside?HIGH+12:0);return {w:x,left,size,x:(dock.clientWidth-total)/2}
 }
 const go=(n,from,to,draw)=>{running.get(n)?.cancel();const a=springs.move(n,from,to,draw);running.set(n,a);return a};
 function item(n,from,to,first,wait=0){
  go(n,{x:from.x,s:from.s},{x:to.x,s:to.s},v=>({transform:put(v)}));n.fading?.cancel();
  n.fading=n.animate({opacity:[from.o,to.o]},{duration:first||calm.matches?1:to.o?150:100,delay:first?0:wait,easing:'ease-out',fill:'both'})
 }
 /* Takes another state. Things both states have move to their new place; new ones come out of the one that was touched, and the others go back into it. */
 function look(st,first=false){
  const before=state;state=st;if(!seen()){plan=null;return}
  const p=plan=layout(st),box=dock.getBoundingClientRect(),here=glass.getBoundingClientRect(),start=first?{x:p.x,w:p.w}:{x:here.left-box.left,w:here.width};
  go(glass,start,{x:p.x,w:p.w},v=>({transform:'translateX('+v.x+'px)',width:Math.max(40,v.w)+'px'}));
  glass.style.visibility=st.items.length||st.red?'':'hidden';glass.setAttribute('role',st.name==='menu'?'none':'toolbar');dock.setAttribute('aria-label',st.label);dock.classList.toggle('is-menu',st.name==='menu');
  const from=origin!==null?origin-here.left:here.width/2,goal=last&&p.left.has(last)?p.left.get(last)+p.size.get(last)/2:Math.min(Math.max(from,30),p.w-30);
  for(const [id,n] of nodes){
   const on=p.left.has(id),was=!n.inert&&!first,w=on?p.size.get(id):width(n);if(!on&&n.inert)continue;n.inert=!on;clearTimeout(n.leaving);
   if(on){const x=p.left.get(id);n.style.width=w+'px';item(n,was?now(n):first?{x,s:1,o:1}:{x:x+(from-w/2-x)*.45,s:.72,o:0},{x,s:1,o:1},first,was?0:35)}
   else{const at=now(n);item(n,at,{x:at.x+(goal-w/2-at.x)*.35,s:.72,o:0},first);if(!MENU.items.some(i=>i.id===id))n.leaving=setTimeout(()=>{n.remove();nodes.delete(id);running.delete(n);wide.delete(n)},300)}
  }
  marks(first);
  const r=st.red,rb=red.getBoundingClientRect(),shown=!red.inert&&before.red&&!first,goalRed=r?{x:r.inside?p.x+p.w-redWidth(r)-4:p.x+p.w+12,y:r.inside?-4:0,w:redWidth(r),h:r.inside?54:HIGH,o:1}:{x:p.x+goal-27,y:-4,w:54,h:54,o:0};
  const fromRed=first?goalRed:shown?{x:rb.left-box.left,y:r?.inside||before.red.inside?rb.bottom-here.bottom:0,w:rb.width,h:rb.height,o:+getComputedStyle(red).opacity}:{x:p.x+goal-27,y:-4,w:54,h:54,o:0};
  red.inert=!r;red.disabled=false;red.style.zIndex=r?'2':'-1';if(r){red.onclick=r.run;red.setAttribute('aria-label',r.label);const f=face(r);for(const c of red.children)c.classList.toggle('on',c===f)}
  go(red,fromRed,goalRed,v=>({transform:'translate('+v.x+'px,'+v.y+'px)',width:Math.max(20,v.w)+'px',height:Math.max(20,v.h)+'px',opacity:Math.min(1,Math.max(0,v.o))}));origin=null
 }
 /* The soft patch behind the open page slides to the next one. */
 function patch(id,first){
  const x=plan.left.get(id),w=plan.size.get(id),was=now(spot),old=spot.offsetWidth;spot.style.opacity='1';go(spot,first||!was.o||!old?{x,w}:{x:was.x,w:old},{x,w},v=>({transform:'translateX('+v.x+'px)',width:v.w+'px'}))
 }
 function marks(first=false){const here=[...nodes].find(([,n])=>n.classList.contains('selected'));if(state===MENU&&here&&plan)patch(here[0],first);else spot.style.opacity='0'}
 /* Whatever is open has to contain the lens, or a window on top would switch it off. */
 function host(parent){if(dock.parentNode===parent)return;if(held){waitingHost=parent;return}waitingHost=null;parent.append(dock)}
 const lit=e=>{const r=glass.getBoundingClientRect();shine.style.transform='translate('+(e.clientX-r.left)+'px,'+(e.clientY-r.top)+'px)'};
 const under=e=>[...nodes].find(([,n])=>{if(n.inert)return false;const r=n.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<r.right&&e.clientY>r.top-30&&e.clientY<r.bottom+20});
 dock.addEventListener('pointerdown',e=>{held=true;const u=glass.contains(/** @type {Node} */(e.target))?under(e):null,r=(u?u[1]:red).getBoundingClientRect();origin=r.left+r.width/2;last=u?u[0]:null;if(u){lit(e);glass.classList.add('touched');slid={id:u[0],moved:false}}});
 /* In the menu a finger may slide along and choose where it is lifted. */
 glass.addEventListener('pointermove',e=>{if(!glass.classList.contains('touched'))return;lit(e);if(!slid||state!==MENU||!plan)return;const u=under(e);if(u&&u[0]!==slid.id){slid={id:u[0],moved:true};last=u[0];for(const n of nodes.values())n.classList.toggle('under',n===u[1]);patch(u[0]);navigator.vibrate?.(5)}});
 const lifted=()=>{glass.classList.remove('touched');for(const n of nodes.values())n.classList.remove('under');setTimeout(()=>{held=false;if(waitingHost)host(waitingHost)})};
 addEventListener('pointerup',()=>{if(!held)return;lifted();if(slid?.moved){const n=nodes.get(slid.id),stop=e=>{e.stopPropagation();e.preventDefault()};if(n&&!n.inert)n.click();addEventListener('click',stop,{capture:true,once:true});setTimeout(()=>removeEventListener('click',stop,true),40)}slid=null});
 addEventListener('pointercancel',()=>{if(!held)return;lifted();slid=null;marks()});
 /* ---- a panel grows out of the lens and goes back into it ---- */
 const cut=v=>'inset('+v.t+'px '+v.r+'px '+v.b+'px '+v.l+'px round '+Math.max(0,v.c)+'px)',WHOLE={t:0,r:0,b:0,l:0,c:28};
 const hole=b=>{const a=glass.getBoundingClientRect();return {t:a.top-b.top,r:b.right-a.right,b:b.bottom-a.bottom,l:a.left-b.left,c:31}};
 const ready=()=>phone.matches&&moves()&&seen();
 function grow(d){
  if(!ready())return;d.classList.add('from-lens');const a=springs.move(d,hole(d.getBoundingClientRect()),WHOLE,v=>({clipPath:cut(v)}));a.id='grow';a.finished.then(()=>a.cancel(),()=>{});
  d.animate({opacity:[0,1]},{duration:90});[...d.children].slice(0,12).forEach((c,n)=>c.animate({transform:['translateY('+(14+n*5)+'px)','none'],opacity:[0,1]},{duration:210+n*14,easing:'cubic-bezier(.2,.9,.25,1)'}))
 }
 /* `copy` is the picture of the panel that has just closed, `box` where it was, `shape` how much of it was to be seen. */
 function shrink(copy,box,shape){
  if(!ready())return null;const n=(/^inset\((.*?)(?: round (.*))?\)$/.exec(shape)||[])[1]?.split(' ').map(parseFloat),from=n?{t:n[0],r:n[1]??n[0],b:n[2]??n[0],l:n[3]??n[1]??n[0],c:28}:WHOLE;
  copy.animate({opacity:[1,1,0]},{duration:240,fill:'both'});return springs.move(copy,from,hole(box),v=>({clipPath:cut(v)}))
 }
 const fresh=()=>{wide.clear();if(seen())look(state,true)};
 new ResizeObserver(fresh).observe(dock);document.fonts?.ready.then(fresh);
 return {look,host,home,dock,MENU,marks,grow,shrink,seen,again:fresh,menu:()=>look(MENU),get state(){return state}}
})();
menuMarks=()=>lens.marks();
