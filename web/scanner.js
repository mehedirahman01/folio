/* Corner editor for the Images to PDF tool and page previews. Detection lives in scan-engine.js. */
const scanKey=f=>[f.name,f.size,f.lastModified].join('|');
function scannerPanel(container,files,opt){
 container._dispose?.();container.replaceChildren();if(!files.length){container.hidden=true;return}container.hidden=false;
 const row=el('div','native-list-head');row.append(el('h3','','Document corners'));const choose=el('select');choose.setAttribute('aria-label','Image to adjust');files.forEach((f,i)=>{const o=el('option','',f.name);o.value=i;choose.append(o)});row.append(choose);container.append(row,el('p','muted','Drag the four corners around a page, or try automatic detection. Confirm the edges yourself.'));
 opt.quads??={};const stage=el('canvas','scan-canvas');const controls=el('div','buttons');let bmp=null,q=fullQuad(),generation=0,active=-1;container._dispose=()=>{generation++;if(bmp){bmp.close();bmp=null}};const ctx=stage.getContext('2d');
 function draw(){if(!bmp)return;ctx.clearRect(0,0,stage.width,stage.height);ctx.drawImage(bmp,0,0,stage.width,stage.height);ctx.beginPath();q.forEach(([x,y],i)=>i?ctx.lineTo(x*stage.width,y*stage.height):ctx.moveTo(x*stage.width,y*stage.height));ctx.closePath();ctx.fillStyle='#c93a2222';ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=3;ctx.stroke();q.forEach(([x,y])=>{ctx.beginPath();ctx.arc(x*stage.width,y*stage.height,7,0,2*Math.PI);ctx.fillStyle='#c93a22';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke()})}
 async function load(){const gen=++generation;try{const next=await createImageBitmap(files[Number(choose.value)]);if(gen!==generation){next.close();return}if(bmp)bmp.close();bmp=next;const factor=Math.min(1,550*Math.min(2,screenDots())/Math.max(bmp.width,bmp.height));stage.width=Math.max(2,Math.round(bmp.width*factor));stage.height=Math.max(2,Math.round(bmp.height*factor));q=opt.quads[scanKey(files[Number(choose.value)])]||fullQuad();draw()}catch(e){toast('Cannot preview image')}}
 function store(){opt.quads[scanKey(files[Number(choose.value)])]=q.map(p=>[...p]);if(!validQuad(q))toast('Invalid corners; adjust them before applying.')}
 const pos=e=>{const r=stage.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))]};
 stage.onpointerdown=e=>{const p=pos(e);let best=Infinity;q.forEach((v,i)=>{const d=Math.hypot(v[0]-p[0],v[1]-p[1]);if(d<best){best=d;active=i}});if(best>.2){active=-1;return}stage.setPointerCapture(e.pointerId)};stage.onpointermove=e=>{if(active>=0){q[active]=pos(e);draw()}};stage.onpointerup=stage.onpointercancel=()=>{if(active>=0){active=-1;store()}};
 controls.append(button('Detect edges',async()=>{if(bmp){const from=bmp,found=await findPage(bmp);if(bmp!==from)return;q=found.quad;draw();store();if(!found.sure)toast('No clear page edges found. Drag the corners instead.')}},'secondary'),button('Use full image',()=>{q=fullQuad();delete opt.quads[scanKey(files[Number(choose.value)])];draw()},'secondary'));container.append(stage,controls);choose.onchange=load;load();
}
/* A compact native PDF page preview for tools that modify page content. */
function nativePagePreview(container,file,opt,placed){
 container._dispose?.();container.replaceChildren();if(!file){container.hidden=true;return}container.hidden=false;
 const top=el('div','native-list-head');const title=el('h3','','Page preview'),count=el('span','muted');top.append(title,count);const surface=el('div','tool-page-surface'),canvas=el('canvas'),marker=el('span','placement-marker');marker.hidden=true;surface.append(canvas,marker);
 const buttons=el('div','buttons'),prev=button('← Previous',()=>{if(pageNum>1){pageNum--;render()}},'secondary'),next=button('Next →',()=>{if(doc&&pageNum<doc.numPages){pageNum++;render()}},'secondary');buttons.append(prev,next);container.append(top,surface,buttons);if(placed)container.append(el('p','muted',(touchOnly?'Tap':'Click')+' a point on the page to place your mark. The same relative position is used on each selected page.'));
 let task,doc,pageNum=1,token=0,renderTask,dead=false;
 const placeMarker=()=>{if(opt.position){marker.hidden=false;marker.style.left=opt.position[0]*100+'%';marker.style.top=opt.position[1]*100+'%'}};
 if(placed){surface.onclick=e=>{const r=canvas.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;opt.position=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];placeMarker()};surface.classList.add('can-place')}
 async function render(){if(!doc||dead)return;const serial=++token;if(renderTask){try{renderTask.cancel();await renderTask.promise}catch{}}try{const page=await doc.getPage(pageNum);if(dead||serial!==token)return;const v0=page.getViewport({scale:1}),v=sharpViewport(page,Math.min(1,430/v0.width,500/v0.height),canvas);renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:v});await renderTask.promise;if(dead||serial!==token)return;count.textContent=pageNum+' / '+doc.numPages;prev.disabled=pageNum<=1;next.disabled=pageNum>=doc.numPages;placeMarker();shade(v0)}catch(e){if(!dead&&serial===token&&e.name!=='RenderingCancelledException')count.textContent='Preview unavailable'}}
 let sizeNow=null;const cover=el('div','crop-shade');cover.hidden=true;surface.append(cover);
 function shade(v){sizeNow=v||sizeNow;const m=opt.margins;cover.hidden=!m||!sizeNow;if(cover.hidden)return;const [t,r,bt,l]=[m[0]/sizeNow.height,m[1]/sizeNow.width,m[2]/sizeNow.height,m[3]/sizeNow.width].map(x=>Math.min(.98,Math.max(0,x||0))*100+'%');Object.assign(cover.style,{top:t,right:r,bottom:bt,left:l})}
 container._shade=()=>shade();
 container._dispose=()=>{dead=true;token++;if(renderTask)try{renderTask.cancel()}catch{}if(task)task.destroy().catch(()=>{})};
 (async()=>{try{const m=await pdfModule();if(dead)return;const bytes=await file.arrayBuffer();if(dead)return;task=m.getDocument({data:new Uint8Array(bytes),...libraryPdfOptions});doc=await task.promise;render()}catch(e){if(!dead)count.textContent='Preview unavailable (try advanced options)'}})();
}
/* Page thumbnails that can be moved, turned, repeated and removed. Writes the result to opt.order. */
function pageOrganizer(container,file,opt){
 container._dispose?.();container.replaceChildren();delete opt.order;if(!file){container.hidden=true;return}container.hidden=false;
 const head=el('div','native-list-head'),count=el('span','muted'),grid=el('div','scan-grid');head.append(el('h3','','Pages'),count);container.append(head,grid);let dead=false,task,doc,items=[],queue=Promise.resolve();
 container._dispose=()=>{dead=true;task?.destroy().catch(()=>{})};
 const sync=()=>{opt.order=items.map(({index,rotate})=>({index,rotate}));count.textContent=items.length+(items.length===1?' page':' pages')};
 const seen=new IntersectionObserver(list=>{for(const e of list)if(e.isIntersecting){seen.unobserve(e.target);const {canvas,index}=e.target._page;queue=queue.then(async()=>{if(dead)return;const page=await doc.getPage(index+1),v0=page.getViewport({scale:1}),v=page.getViewport({scale:210*Math.max(1.4,Math.min(2.5,screenDots()))/Math.max(v0.width,v0.height)});canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);await page.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise}).catch(()=>{})}},{rootMargin:'300px'});
 function draw(){
  sync();grid.replaceChildren(...items.map((item,i)=>{
   if(!item.tile){item.tile=el('div','scan-thumb');const canvas=el('canvas');canvas.width=canvas.height=1;item.tile.append(canvas);item.tile._page={canvas,index:item.index};seen.observe(item.tile)}
   item.tile.firstChild.style.transform='rotate('+item.rotate+'deg)'+(item.rotate%180?' scale(.75)':'');
   const card=el('div','scan-card'),row=el('div','scan-card-row'),act=(label,what,fn,off)=>{const b=button(label,()=>{fn();draw()},'secondary');b.setAttribute('aria-label',what+' page '+(i+1));b.disabled=!!off;return b};
   row.append(act('←','Move back',()=>items.splice(i-1,0,...items.splice(i,1)),i===0),act('→','Move forward',()=>items.splice(i+1,0,...items.splice(i,1)),i===items.length-1),act('⟳','Turn',()=>item.rotate=(item.rotate+90)%360),act('×','Remove',()=>items.splice(i,1),items.length===1));card.append(item.tile,el('span','scan-number','Page '+(item.index+1)),row);return card}))
 }
 (async()=>{try{const m=await pdfModule();task=m.getDocument({data:new Uint8Array(await file.arrayBuffer()),...libraryPdfOptions});doc=await task.promise;if(dead)return;items=Array.from({length:doc.numPages},(_,index)=>({index,rotate:0}));draw()}catch(e){if(!dead)count.textContent=e.name==='PasswordException'?'Remove the password first with Unlock PDF.':'This PDF could not be opened.'}})()
}
