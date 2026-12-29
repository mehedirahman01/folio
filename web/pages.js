/* Home, Files and Tools, and the panel that slides up from the bottom. The documents themselves are the interface. */
const phone=matchMedia('(max-width:700px)');
/* ---- the panel ---- */
function openSheet(label,...nodes){
 const d=el('dialog','sheet'),grab=el('div','sheet-grab'),shut=button('',()=>d.close(),'round');shut.append(icon('close'));shut.setAttribute('aria-label','Close');
 grab.append(el('h2','',label),shut);d.setAttribute('aria-label',label);d.append(grab,...nodes);d.onclick=e=>{if(e.target===d)d.close()};d.addEventListener('close',()=>d.remove());
 /* Pull the top edge down to close. */
 let from=null,by=0;grab.onpointerdown=e=>{if(e.target.closest('button')||!phone.matches)return;from=e.clientY;by=0;grab.setPointerCapture(e.pointerId);d.style.transition='none'};
 grab.onpointermove=e=>{if(from===null)return;by=Math.max(0,e.clientY-from);d.style.transform='translateY('+by+'px)'};
 grab.onpointerup=grab.onpointercancel=()=>{if(from===null)return;from=null;d.style.transition='';if(by>90){d.style.transform='translateY(100%)';setTimeout(()=>d.close(),180)}else d.style.transform=''};
 document.body.append(d);d.showModal();shut.blur();lens.grow(d);return d
}
/* Folio's own questions, in place of the browser's boxes. The answer comes back as a promise: the choice that was tapped, or null when the panel was closed without one.
   A choice that loses something is red and never the one the Enter key takes. */
function askChoice(title,text,choices,field=null){return new Promise(done=>{
 let answer=null;const note=el('p','muted',text),nodes=choices.map(([value,label,kind='secondary'])=>button(label,()=>{answer=value;d.close()},kind));if(field)nodes.unshift(field);
 const d=openSheet(title,note,...nodes);note.id='ask-note';d.setAttribute('aria-describedby','ask-note');d.classList.add('ask-sheet');d.addEventListener('close',()=>done(answer));
 (field||nodes[choices.findIndex(c=>c[2]==='danger')<0?0:nodes.length-1]).focus({preventScroll:true})})}
const askFirst=(title,text,yes,losing=false,no='Cancel')=>askChoice(title,text,[[true,yes,losing?'danger':'primary'],[null,no]]);
/* One line of text. `wrong` may answer with what has to be changed. */
async function askText(title,text,yes,{type='text',label=title,value='',wrong=v=>v?'':'Enter something first.'}={}){
 const input=el('input','ask-text'),hint=el('p','ask-wrong'),box=el('div');input.type=type;input.value=value;input.setAttribute('aria-label',label);input.autocomplete='off';hint.setAttribute('role','alert');box.append(input,hint);box.focus=o=>input.focus(o);
 const go=e=>{const bad=wrong(type==='password'?input.value:input.value.trim());if(!bad)return true;e.stopImmediatePropagation();hint.textContent=bad;input.focus();return false};
 const answer=askChoice(title,text,[[true,yes,'primary'],[null,'Cancel']],box),main=box.nextElementSibling;main.addEventListener('click',e=>go(e),true);input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();main.click()}};
 return await answer?type==='password'?input.value:input.value.trim():null
}
function lineRow(ico,label,note,run){const b=button('',run,'line-row'),text=el('span');text.append(el('strong','',label));if(note)text.append(el('small','muted',note));b.append(icon(ico),text,icon('next','ic go'));return b}
/* Runs an action after closing the panel it sits in. */
const fromSheet=run=>e=>{e.currentTarget.closest('dialog')?.close();run()};
/* ---- what fits a file ---- */
function toolLine(id,label){const t=tools.find(t=>t[0]===id);return {ico:t[3],label:label||t[1],name:t[1],note:t[2],run:f=>openFileTool(f,id,t[1])}}
function fitting(f){
 const ext=extension(f);
 if(ext==='pdf')return [toolLine('edit-pdf','Edit'),toolLine('compress-pdf','Smaller'),toolLine('sign-pdf','Sign'),toolLine('merge-pdf','Merge'),toolLine('organize-pdf','Pages'),toolLine('from-pdf','Convert'),toolLine('protect-pdf','Protect'),toolLine('ocr-pdf','Text')];
 if(IMAGE_TYPES.has(ext))return [{ico:'person',label:'ID photo',name:'Official photo',note:'Passport and visa sizes',run:openOfficialPhoto},{ico:'image',label:'Edit',name:'Edit photo',note:'Crop, light and size',run:f=>openPhotoEditor(f)},{ico:'layers',label:'Background',name:'Change background',note:'Clear, coloured or blurred',run:f=>openPhotoEditor(f,'background')},toolLine('image-to-pdf','To PDF')];
 const list=[];if(canEditOffice(f))list.push({ico:'pen',label:'Edit',name:'Edit',note:'Word, Excel and PowerPoint files',run:f=>openOfficeEditor(f,'',null,true)});
 if(wayToPdf(f.name)||OWN_PAGE[ext])list.push(toolLine('to-pdf','To PDF'));return list
}
const shareFile=async f=>{try{shareDocument(await fileBlob(f),f.name,f.path)}catch(e){toast(e.message)}};
function toggleFavourite(f){favs.has(f.path)?favs.delete(f.path):favs.add(f.path);localStorage.setItem('folio-favorites',JSON.stringify([...favs]));render()}
/* Pressing a file and holding it opens its menu, like the button with the dots; with a mouse the right button does. iPhones report no such
   press, so Folio times it. Lifting the finger must not tap what has appeared under it. The file itself may miss the lifting: when its picture
   is drawn anew meanwhile, the browser tells nobody but the picture that is gone. So the whole window swallows that one tap. */
function swallowTap(){
 const no=e=>{if(e.detail){e.preventDefault();e.stopImmediatePropagation()}},end=()=>{removeEventListener('pointerup',up,true);removeEventListener('pointercancel',up,true);setTimeout(()=>removeEventListener('click',no,true),400)},up=()=>end();
 addEventListener('click',no,true);addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true)
}
function holdMenu(node,f){
 let timer=0,from=null,held=false;const stop=()=>{clearTimeout(timer);timer=0},open=()=>{stop();fileSheet(f)};node.classList.add('can-hold');
 node.addEventListener('pointerdown',e=>{held=false;stop();if(e.pointerType==='mouse'||!e.isPrimary)return;from=[e.clientX,e.clientY];timer=setTimeout(()=>{if(!node.isConnected||document.querySelector('dialog[open]'))return;held=true;swallowTap();navigator.vibrate?.(10);open()},450)});
 node.addEventListener('pointermove',e=>{if(timer&&Math.hypot(e.clientX-from[0],e.clientY-from[1])>10)stop()});for(const t of ['pointerup','pointercancel'])node.addEventListener(t,stop);
 node.addEventListener('touchend',e=>{if(held){e.preventDefault();setTimeout(()=>held=false,400)}});node.addEventListener('click',e=>{if(held&&e.detail){held=false;e.preventDefault();e.stopImmediatePropagation()}},true);
 node.addEventListener('contextmenu',e=>{e.preventDefault();if(!held&&!timer&&!document.querySelector('dialog[open]'))open()})
}
/* Everything that can be done with one file. */
function fileSheet(f){
 const act=run=>fromSheet(()=>{closePreview();run(f)}),head=el('div','sheet-file'),text=el('span');text.append(nameLine(f.name),el('small','muted',size(f.size)+' · '+fileDay(f)));head.append(paper(f),text);
 const work=el('div','line-list'),keep=el('div','line-list');for(const t of fitting(f))work.append(lineRow(t.ico,t.name,t.note,act(t.run)));
 keep.append(lineRow('share','Share','Apps, Drive link or another Folio user',act(shareFile)),lineRow('download','Download','',act(downloadFile)),lineRow('star',favs.has(f.path)?'Remove from favorites':'Add to favorites','',act(toggleFavourite)),
  lineRow('pen','Rename','',act(f=>managePrompt(f,'rename'))),lineRow('folder','Move to folder','',act(f=>managePrompt(f,'move'))),lineRow('layers','Duplicate','',act(f=>manageFile(f,'duplicate'))),...(f.versions?[lineRow('undo','Earlier versions','Go back to before your changes',act(versionSheet))]:[]),...(state.sync?[lineRow(PLACES[f.place||'synced'][0],'Where to keep it',PLACES[f.place||'synced'][1],act(placeSheet))]:[]),lineRow('trash','Delete',state.sync&&f.place!=='device'?'Goes to the trash, on all devices':'Goes to the trash first',act(trashFile)));
 if(reader.shows(f))keep.prepend(lineRow('eye','Pages and size','Go to a page, larger or smaller',fromSheet(()=>reader.pagesSheet())));
 openSheet('Actions',head,...(work.childElementCount?[work]:[]),el('h3','','File'),keep)
}
/* The original and the version before the last editing. */
async function versionSheet(f){
 const list=await fileVersions(f.path),box=el('div','line-list'),when=v=>new Date(v.modified*1000).toLocaleString('en-GB',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
 list.forEach((v,i)=>box.append(lineRow('undo',i?'Before the last change':'Original',when(v)+' · '+size(v.size),fromSheet(async()=>{try{await restoreVersion(f.path,v.modified);await refresh();toast('“'+f.name+'” is back as it was on '+when(v),true)}catch(e){toast(e.message)}}))));
 openSheet('Earlier versions',el('p','muted','Kept on this device for '+KEEP_DAYS+' days. If you go back, the current version is kept here too.'),box)
}
function actionCircles(f,last){
 const box=el('div','acts'),add=(ico,label,run)=>{const b=button('',run,''),c=el('span');c.append(icon(ico));b.append(c,label);box.append(b)},fits=fitting(f).slice(0,3);
 for(const t of fits)add(t.ico,t.label,()=>{closePreview();t.run(f)});
 if(fits.length<3)add('share','Share',()=>shareFile(f));if(fits.length<2)add('download','Download',()=>downloadFile(f));if(!fits.length)add('eye','Open',()=>openFile(f));
 add('more','More',last||(()=>fileSheet(f)));return box
}
/* One line, shortened before the ending so the file type stays visible. */
function nameLine(name){const n=el('span','name-line'),k=Math.max(0,name.length-9);n.title=name;n.append(el('span','',name.slice(0,k)),el('span','',name.slice(k)));return n}
function fileDay(f){
 const d=new Date(f.modified*1000),days=Math.round((new Date().setHours(0,0,0,0)-new Date(d).setHours(0,0,0,0))/864e5);
 return days===0?'Today':days===1?'Yesterday':d.toLocaleDateString('en-GB',{day:'numeric',month:'long',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})
}
/* A page title with its buttons beside it. */
function pageTitle(name,...actions){const top=el('div','page-top');top.append(el('h1','heading',name),...actions,accountButton());content.append(top)}
/* Account and settings, at the top right of every page of the menu. It carries the first letter of the name once somebody is signed in. */
let accountName='';
function accountButton(){const b=roundButton('user','Account and settings',()=>show('account'));b.classList.add('account-key');if(accountName)b.replaceChildren(accountName);return b}
async function nameAccount(){const s=(await getMeta('session').catch(()=>null))?.session,h=s&&(await getMeta('handle').catch(()=>null))?.handle,now=(h||s?.user?.email||'').slice(0,1).toUpperCase();if(now===accountName)return;accountName=now;document.querySelectorAll('.account-key').forEach(b=>b.replaceWith(accountButton()))}
function roundButton(ico,label,run){const b=button('',run,'round');b.append(icon(ico));b.setAttribute('aria-label',label);b.title=label;return b}
/* Back is an arrow on a phone and an arrow with its word on a computer. */
function backButton(run){const b=button('',run);b.classList.add('back-button');b.append(icon('back'),el('span','wide-only','Back'));b.setAttribute('aria-label','← Back');return b}
const addButton=()=>{const b=button('',()=>$('#import-input').click(),'primary pill');b.append(icon('plus'),'Add');b.setAttribute('aria-label','Add files');return b};
/* ---- Home ---- */
let deckPath='';
/* Work that was left halfway. The list is read when Folio starts, the scan when Home is drawn. */
function drawUnfinished(){
 const box=el('div','panel line-rows unfinished-list'),spot=el('div','unfinished-home');spot.hidden=true;spot.append(el('h2','list-title','Unfinished'),box);content.append(spot);
 /* Every row can go without opening the tool. Undo brings it back. */
 const row=(line,name,remove)=>{const r=el('div','left-row'),x=roundButton('close','Remove '+name,async()=>{x.disabled=true;let back;try{back=await remove()}catch{}await draw();toast('Unfinished work removed',false,back&&(async()=>{await back();await draw()}))});x.classList.add('bare');r.append(line,x);return r};
 const draw=()=>unfinished.ready.then(scanFlow.saved).then(()=>getMeta('scan-draft')).catch(()=>null).then(scan=>{
  if(!spot.isConnected)return;box.replaceChildren();
  if(scan?.pages?.length&&!scan.taken)box.append(row(lineRow('scan','Scan',scan.pages.length+(scan.pages.length===1?' page':' pages')+' · '+unfinished.when(scan.at),()=>show('scan')),'Scan',scanFlow.discard));
  for(const e of unfinished.list.slice(0,3)){const t=tools.find(t=>t[0]===e.id);if(t)box.append(row(lineRow(t[3],t[1],unfinished.note(e),()=>openTool(t[0],t[1],[],false,true)),t[1],()=>unfinished.discard(e.id)))}
  spot.hidden=!box.childElementCount});
 draw()
}
function drawHome(){
 pageTitle('Folio',roundButton('search','Search',()=>{show('tools');$('#page-find')?.focus()}),addButton());
 const files=state.files.slice(0,8);
 if(!files.length){
  const start=el('div','first-run'),pile=el('div','first-pile'),row=el('div','buttons');for(let i=0;i<3;i++)pile.append(el('span','paper'));pile.lastChild.append(icon('plus'));
  const add=button('Add your first file',()=>$('#import-input').click(),'primary');row.append(add,button('Scan a page',()=>show('scan'),'secondary'));start.append(pile,el('h2','','Your documents will lie here'),el('p','muted','PDFs, photos, Word, Excel and PowerPoint. They stay on this device.'),row);pile.onclick=()=>add.click();content.append(start)
 }else{const deck=el('div','deck'),under=el('div','under');content.append(deck,under);fillDeck(deck,under,files)}
 drawUnfinished();
 const head=button(pinMode?'Done':'Customize',()=>{pinMode=!pinMode;render()},'link');section('Your tools',head);
 if(pinMode){content.append(el('p','muted','Tap the stars to choose up to eight tools.'));grid(mainTools);return}
 const box=el('div','acts pinned');for(const t of lookup(pins)){const b=button('',()=>openTool(t[0],t[1]),''),c=el('span');c.append(icon(t[3]));b.append(c,t[1]);box.append(b)}content.append(box);
 if(!pins.length)content.append(el('p','muted','Choose your favorite tools with Customize.'))
 const report=el('div','panel line-rows home-report');report.append(reportRow());content.append(report)
}
/* The sheet in the middle is large, its neighbours step back. */
function fillDeck(deck,under,files){
 deck.tabIndex=0;deck.setAttribute('aria-label','Recent files');let middle=-1,asked=0;
 const cards=files.map((f,i)=>{const b=button('',()=>{if(i===middle)openFile(f,b);else centre(i)},'deck-card');b.setAttribute('aria-label','Open '+f.name);b.append(paper(f));b.dataset.file=f.path;holdMenu(b,f);deck.append(b);return b});
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,place=i=>cards[i].offsetLeft-deck.offsetLeft+cards[i].offsetWidth/2-deck.clientWidth/2,centre=i=>deck.scrollTo({left:place(i),behavior:calm?'auto':'smooth'});
 const settle=()=>{
  asked=0;if(!deck.isConnected)return;const c=deck.scrollLeft+deck.clientWidth/2;let best=0,near=1e9;
  cards.forEach((e,i)=>{const x=(e.offsetLeft-deck.offsetLeft+e.offsetWidth/2-c)/e.offsetWidth,n=Math.min(1,Math.abs(x));if(Math.abs(x)<near){near=Math.abs(x);best=i}
   if(!calm)e.style.transform=`translateX(${-x*7}%) scale(${1-n*.17}) rotate(${Math.max(-1,Math.min(1,x))*2.2}deg)`;e.style.zIndex=10-Math.round(Math.abs(x)*2);e.style.opacity=1-n*.28});
  if(best!==middle){middle=best;const f=files[best];deckPath=f.path;const name=nameLine(f.name);name.classList.add('big');under.replaceChildren(name,el('span','muted',fileDay(f)+', '+size(f.size)),actionCircles(f))}
 };
 deck.onscroll=()=>{asked||=requestAnimationFrame(settle)};deck.onkeydown=e=>{const by=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(by&&cards[middle+by]){e.preventDefault();centre(middle+by)}};
 deck.scrollLeft=place(Math.max(0,files.findIndex(f=>f.path===deckPath)));settle();new ResizeObserver((_,o)=>{if(!deck.isConnected)return o.disconnect();if(middle>=0){deck.scrollLeft=place(middle);settle()}}).observe(deck)
}
/* ---- a search field inside a page ---- */
function pageFind(placeholder,draw){
 const box=el('label','search page-find'),input=el('input'),list=el('div','page-list');input.type='search';input.id='page-find';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.autocomplete='off';input.value=pageQuery;
 input.oninput=()=>{pageQuery=input.value;list.replaceChildren();draw(list,pageQuery.trim())};box.append(icon('search'),input);content.append(box,list);draw(list,pageQuery.trim())
}
let pageQuery='';
/* ---- Files ---- */
function drawFiles(){
 pageTitle('Files',roundButton('more','View and folders',filesSheet),addButton());content.append(syncLine());pageFind('Search your files',(list,q)=>{
  const found=q?state.files.filter(f=>f.path.toLowerCase().includes(q.toLowerCase())):state.files.filter(f=>(!folder||f.path.startsWith(folder+'/'))&&(!onlyFavorites||favs.has(f.path)));
  if(!q){const chips=el('div','chips'),chip=(label,on,run)=>{const b=button(label,run,'chip');b.setAttribute('aria-pressed',String(on));chips.append(b)};
   if(folder)chip('↑ '+(folder.split('/').slice(0,-1).pop()||'All files'),false,()=>{pageLeaves();folder=folder.split('/').slice(0,-1).join('/');render();animateView(content)});
   chip(folder?folder.split('/').pop():'All',!onlyFavorites,()=>{onlyFavorites=false;render()});if(favs.size||onlyFavorites)chip('Favorites',onlyFavorites,()=>{onlyFavorites=!onlyFavorites;render()});
   for(const f of state.folders.filter(f=>folder?f.startsWith(folder+'/')&&!f.slice(folder.length+1).includes('/'):!f.includes('/')))chip('▤ '+f.split('/').pop(),false,()=>{pageLeaves();folder=f;render();animateView(content)});if(chips.childElementCount>1)list.append(chips)}
  if(sortBy==='name')found.sort((a,b)=>a.name.localeCompare(b.name));if(sortBy==='size')found.sort((a,b)=>b.size-a.size);
  if(q&&!found.length){list.append(el('p','muted centre','No file with that name.'));return}
  fileList(found,list)
 });
 if(touchOnly)return;const drop=el('div','drop');drop.append(el('h3','','Drop files here'),el('p','',!state.sync?'Files stay in this browser until you turn on sync.':state.syncMode==='chosen'?'New files stay on this device until you choose to sync them.':'New files sync with your other devices.'));drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag-over')};drop.ondragleave=()=>drop.classList.remove('drag-over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag-over');importFiles([...e.dataTransfer.files])};content.append(drop)
}
function filesSheet(){
 const pick=(label,value,options,change)=>{const s=el('div','segmented wide');s.setAttribute('role','group');s.setAttribute('aria-label',label);for(const [v,text] of options){const b=button(text,()=>{change(v);[...s.children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()},'');b.setAttribute('aria-pressed',String(v===value));s.append(b)}return s};
 const rows=el('div','line-list');rows.append(lineRow('folder','New folder',folder?'Inside '+folder:'',fromSheet(async()=>{const name=await askText('New folder',folder?'Inside “'+folder+'”.':'In your files.','Create',{label:'Folder name',wrong:v=>!v?'Enter a name first.':/[\\/]/.test(v)?'A name cannot contain / or \\.':''});if(!name)return;try{await request('/workspace-api/folder?path='+encodeURIComponent((folder?folder+'/':'')+name));await refresh()}catch(e){toast(e.message)}})),
  ...(folder&&state.sync?[lineRow('cloud','Where to keep this folder',folder.split('/').pop(),fromSheet(()=>placeSheet(folder)))]:[]),
  lineRow('star','Favorites only',onlyFavorites?'On':'Off',fromSheet(()=>{onlyFavorites=!onlyFavorites;render()})),lineRow('trash','Trash','Restore deleted files',fromSheet(showTrash)));
 openSheet('Files',el('h3','','Sort by'),pick('Sort by',sortBy,[['recent','Newest'],['name','Name'],['size','Size']],v=>sortBy=v),el('h3','','Show as'),pick('Show as',docView,[['grid','Pages'],['list','List']],v=>{docView=v;localStorage.setItem('folio-doc-view',v)}),rows)
}
function emptyFiles(box){const d=el('div','empty');d.append(icon('folder'),el('h3','','No documents here yet'),el('p','','Add a file or scan a page to get started.'),button('Add files',()=>$('#import-input').click(),'primary'));box.append(d)}
function fileList(files,box=content){
 if(!files.length){emptyFiles(box);return}
 if(docView==='grid'){
  const shelf=el('div','shelf');for(const f of files){const item=el('div','shelf-item'),open=button('',()=>openFile(f,open),'shelf-open'),hold=el('span','shelf-hold'),dots=button('',()=>fileSheet(f),'round bare');open.dataset.file=f.path;hold.append(paper(f));if(favs.has(f.path))hold.append(el('i','shelf-star','★'));const where=placeMark(f);if(where)hold.append(where);open.append(hold,el('span','two-lines',f.name),el('small','muted',fileDay(f)));open.setAttribute('aria-label','Open '+f.name);dots.append(icon('more'));dots.setAttribute('aria-label','Actions for '+f.name);holdMenu(open,f);item.append(open,dots);shelf.append(item)}box.append(shelf);return
 }
 const list=el('div','file-lines');for(const f of files){const row=el('div','file-line'),open=button('',()=>openFile(f,open),'file-line-open'),mini=el('span','mini'),text=el('span');mini.append(paper(f));open.dataset.file=f.path;const where=placeMark(f);text.append(el('strong','',f.name),el('small','muted',(where?where.title+' · ':'')+(f.path.includes('/')?f.path.split('/').slice(0,-1).join('/')+' · ':'')+fileDay(f)+' · '+size(f.size)));open.append(mini,text);open.setAttribute('aria-label','Open '+f.name);const bin=roundButton('trash','Delete '+f.name,()=>trashFile(f)),dots=roundButton('more','Actions for '+f.name,()=>fileSheet(f));for(const b of [bin,dots])b.classList.add('bare');holdMenu(open,f);row.append(open,bin,dots);list.append(row)}box.append(list)
}
/* ---- Tools ---- */
/* Related tools share one entry; it opens a panel with a short list. */
const TOOL_SETS={
 pages:['Organize pages','Reorder, split, rotate, delete','organize',['organize-pdf','split-pdf','delete-pages','rotate-pdf','crop-pdf','n-up-pdf','page-numbers']],
 lock:['Protect and unlock','Add or remove a password','lock',['protect-pdf','unlock-pdf']]
};
const TOOL_GROUPS=[
 ['PDF',['edit-pdf','sign-pdf','form-filler','merge-pdf','=pages','compress-pdf','=lock','ocr-pdf','deskew-pdf','add-watermark']],
 ['Convert',['to-pdf','image-to-pdf','from-pdf']],
 ['Word, Excel and PowerPoint',['office-edit']],
 ['Photos',['photo-official','photo-edit','photo-background','photo-resize']]
];
const rowFor=id=>{if(id[0]==='='){const [name,note,ico]=TOOL_SETS[id.slice(1)];return lineRow(ico,name,note,()=>setSheet(id.slice(1)))}const t=tools.find(t=>t[0]===id);return lineRow(t[3],t[1],t[2],()=>openTool(id,t[1]))};
function setSheet(key){
 const [name,,,ids]=TOOL_SETS[key],rows=el('div','line-list');for(const t of lookup(ids))rows.append(lineRow(t[3],t[1],t[2],fromSheet(()=>openTool(t[0],t[1]))));
 openSheet(name,rows)
}
function toolNames(rows,short=n=>n){const box=el('div','tool-names');for(const [id,name,note] of rows){const b=button(short(name),fromSheet(()=>openTool(id,name)),'');b.title=note;b.dataset.tool=id;b.setAttribute('aria-label',name);box.append(b)}return box}
const moreGroups=()=>toolDirectory.map(([name,rows])=>[name,rows.filter(r=>!TOOL_ALIAS[r[0]])]);
function toolHits(list,q){
 const found=findTools(q,14);if(!found.length){list.append(el('p','muted centre','Nothing found. Try other words, for example “make a PDF smaller” or “Fotos in PDF”.'));return}
 const rows=el('div','line-list');for(const t of found)rows.append(lineRow(t.icon,t.label,t.note,t.run));list.append(rows);
 const docs=state.files.filter(f=>f.path.toLowerCase().includes(q.toLowerCase())).slice(0,6);if(docs.length){list.append(el('h2','list-title','Files'));const save=docView;docView='list';fileList(docs,list);docView=save}
}
function drawTools(){
 pageTitle('Tools');pageFind('Try “Word to PDF”',(list,q)=>{
  if(q){toolHits(list,q);return}
  const recent=lookup(recentTools.slice(0,4));if(recent.length){list.append(el('h2','list-title','Recently used'));const box=el('div','acts pinned');for(const t of recent){const b=button('',()=>openTool(t[0],t[1]),''),c=el('span');c.append(icon(t[3]));b.append(c,t[1]);box.append(b)}list.append(box)}
  const wall=el('div','tool-wall');for(const [name,ids] of TOOL_GROUPS){const part=el('section'),rows=el('div','line-list');for(const id of ids)rows.append(rowFor(id));if(ids.includes('office-edit'))for(const [ext,label] of OFFICE_NEW)rows.append(lineRow('plus',label,'',()=>newOfficeDocument(ext)));part.append(el('h2','list-title',name),rows);wall.append(part)}
  const rest=el('section'),rows=el('div','line-list'),n=moreGroups().reduce((a,g)=>a+g[1].length,0);rows.append(lineRow('more','More tools',n+' for special jobs',()=>show('more')));rest.append(el('h2','list-title','Everything else'),rows);wall.append(rest);list.append(wall)
 })
}
function drawMoreTools(){
 const back=roundButton('back','Back',()=>show('tools',true)),top=el('div','page-top sub-page');top.append(back,el('h1','heading','More tools'));content.append(top);
 pageFind('Search all tools',(list,q)=>{
  if(q){toolHits(list,q);return}
  const box=el('div','kinds');for(const [name,rows] of moreGroups()){const b=button('',()=>openSheet(name,toolNames(rows)),'');b.append(icon(groupIcons[name]),el('strong','',name),el('small','muted',rows.length+' tools'));box.append(b)}list.append(box)
 })
}
/* ---- Movement ---- */
/* Opening a file lets its sheet grow into place, and closing it lets it return. Browsers without view transitions, and
   people who asked for less motion, get a plain change. */
let openedFrom=null,moving=null;
const mayMove=()=>document.startViewTransition&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
const sheetIn=box=>box?.isConnected?box.querySelector('.paper'):null,inView=e=>{if(!e)return false;const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
function travel(change,before,after){
 moving?.skipTransition();if(before)before.style.viewTransitionName='doc';let arrived=null;
 const v=moving=document.startViewTransition(async()=>{if(before)before.style.viewTransitionName='';await change();arrived=after();if(arrived)arrived.style.viewTransitionName='doc'});
 v.ready.catch(()=>{});v.updateCallbackDone.catch(()=>{});v.finished.catch(()=>{}).finally(()=>{if(arrived)arrived.style.viewTransitionName='';if(moving===v)moving=null})
}
function openFile(f,box=null){
 openedFrom=box;const from=sheetIn(box);if(phone.matches||!mayMove()||!inView(from)){openPreview(f);return}
 travel(async()=>{previewDialog().dataset.moved='';openPreview(f);await Promise.race([coverFor(f).then(()=>new Promise(r=>setTimeout(r,30))),new Promise(r=>setTimeout(r,160))])},from,()=>document.querySelector('#preview-stage :is(.stage-paper,.pdf-leaf)'))
}
function leaveFile(){
 if(reader.on)return reader.leave();
 const back=sheetIn(openedFrom),from=document.querySelector('#preview-stage :is(.stage-paper,.pdf-leaf,.image-preview)');openedFrom=null;
 if(!mayMove()||!inView(back)||!from){closePreview();return}travel(()=>closePreview(),from,()=>back)
}
