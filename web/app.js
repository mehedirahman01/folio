'use strict';
const $=s=>document.querySelector(s), content=$('#content'), screen=$('#tool-screen');
let frame=/** @type {HTMLIFrameElement} */($('#tool-frame'));
const tools=[
 ['to-pdf','Convert to PDF','Word, Excel, photos, e-books and more'],['from-pdf','Convert from PDF','To Word, Excel, pictures or text'],
 ['merge-pdf','Merge PDF','Join files or only some pages','⊕'],['compress-pdf','Compress PDF','Smaller, or under a size you set','⇲'],['split-pdf','Split PDF','Pages, ranges, odd or even','✂︎'],['image-to-pdf','Images to PDF','Photos to pages, shadows removed','▧'],['ocr-pdf','Extract text','Make scans searchable or copy text','T'],['sign-pdf','Sign PDF','Draw, type or use a photo','~'],['organize-pdf','Organize pages','Reorder and remove','▤'],['word-to-pdf','Word to PDF','Convert documents','W'],['pdf-to-word','PDF to Word','Editable document','↔'],['rotate-pdf','Rotate PDF','Fix page orientation','⟳'],['crop-pdf','Crop PDF','Trim margins','⌗'],['deskew-pdf','Straighten scans','Correct tilted pages','∠'],['protect-pdf','Protect PDF','Add a password','▣'],['pdf-to-jpg','PDF to JPG','Pages as images, three sizes','▧'],['add-watermark','Watermark','Text or logo, once or repeated','◇'],['office-pdf','Office to PDF','Any Office document','W'],['excel-to-pdf','Excel to PDF','Convert spreadsheets','W'],['powerpoint-to-pdf','PowerPoint to PDF','Convert presentations','W'],['office-edit','Edit Office document','Word, Excel and PowerPoint','W'],['share-files','Share files','Send online or nearby','W']
];
const iconPaths={
 share:'<path d="M12 15V3.5m-4 3.5 4-4 4 4M7 11H5.5v9.5h13V11H17"/>',
 chat:'<path d="M4 5h16v11.500H11.500L7 20.500v-4H4z"/><path d="M8 9.500h8m-8 3h5"/>',
 home:'<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
 tools:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',back:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 6 6 6-6 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
 folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/>',
 grid:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 9v12"/>',
 scan:'<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M7 12h10"/>',
 devices:'<rect x="2" y="4" width="15" height="12" rx="2"/><path d="M6 20h7m-3-4v4"/><rect x="17" y="10" width="5" height="11" rx="1.5"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 moon:'<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>', menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',plus:'<path d="M12 5v14M5 12h14"/>',
 cloud:'<path d="M7 18.500h10a4.200 4.200 0 0 0 .6-8.360A6 6 0 0 0 6.100 9.600 4.500 4.500 0 0 0 7 18.500Z"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 compress:'<path d="M4 4l6 6M4 10h6V4m10 16-6-6m0 6v-6h6"/>',
 split:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v3m0 3v3m0 3v3m0 2v1"/>',
 undo:'<path d="M4 9h10a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4"/>',link:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.500 2"/>',phone:'<rect x="7" y="2" width="10" height="20" rx="2.500"/><path d="M11 18.500h2"/>',
 minus:'<path d="M5 12h14"/>',star:'<path d="m12 3.5 2.6 5.4 5.9.8-4.300 4.100 1.050 5.900L12 16.900l-5.250 2.800 1.050-5.900L3.500 9.700l5.900-.8z"/>',download:'<path d="M12 4v11.500m-4-4 4 4 4-4M5 20h14"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.600"/>',eye:'<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="3"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',turn:'<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',corners:'<path d="M6 2v16h16M2 6h16v16"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 18 5-5 4 4 4-6 5 5"/>',
 pen:'<path d="m4 20 1-5L16 4l4 4L9 19l-5 1ZM13 7l4 4"/>',
 text:'<path d="M4 5h16M12 5v14m-5 0h10"/>',
 sign:'<path d="M3 17c3-4 5-9 7-9s-1 8 1 8 4-4 6-4 1 5 4 4M3 21h18"/>',
 organize:'<rect x="4" y="3" width="12" height="16" rx="2"/><path d="M8 7h4M8 11h4m-4 4h4m5-7h3v13H8"/>',
 file:'<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7m-7 4h7"/>',
 convert:'<path d="M4 8h16l-4-4m4 12H4l4 4M20 8l-4 4M4 16l4-4"/>',
 rotate:'<path d="M20 11a8 8 0 1 0-2 6m2-13v7h-7"/>',
 crop:'<path d="M6 3v15h15M3 6h15v15"/>',
 straighten:'<path d="m4 15 16-8M5 20h14M4 15l4 2m12-10-4-2"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 person:'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 18a4.5 4.5 0 0 1 9 0"/>',
 watermark:'<path d="M12 3 5 12a7 7 0 1 0 14 0L12 3Z"/>'
};
function icon(name,cls='ic'){const n=document.createElement('span');n.className=cls;n.setAttribute('aria-hidden','true');n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[name]||iconPaths.file)+'</svg>';return n}
document.querySelectorAll('[data-icon]').forEach(n=>n.replaceChildren(...icon(n.dataset.icon).childNodes));
const toolIcons={'to-pdf':'file','from-pdf':'convert','merge-pdf':'layers','compress-pdf':'compress','split-pdf':'split','image-to-pdf':'image','ocr-pdf':'text','sign-pdf':'sign','organize-pdf':'organize','word-to-pdf':'file','excel-to-pdf':'grid','powerpoint-to-pdf':'image','pdf-to-word':'file','pdf-to-jpg':'image','rotate-pdf':'rotate','crop-pdf':'crop','deskew-pdf':'straighten','protect-pdf':'lock','add-watermark':'watermark','office-pdf':'convert','office-edit':'grid','share-files':'share'};
tools.forEach(t=>t[3]=toolIcons[t[0]]||'file');
tools.push(['photo-official','Official photo','Biometric, Indian visa, Bangladesh, custom','person'],['photo-edit','Edit a photo','Crop, turn, light and colour','image'],['photo-background','Remove background','Clear, coloured or blurred','layers'],['photo-resize','Resize a picture','Pixels, format or a size in KB','compress']);
tools.push(['edit-pdf','Edit PDF','Mark up pages or change text','pen'],['form-filler','Fill in a form','Complete PDF forms','file'],['page-numbers','Page numbers','Number your pages','organize'],['delete-pages','Delete pages','Remove pages you pick','split'],['unlock-pdf','Unlock PDF','Remove a known password','lock'],['n-up-pdf','Pages per sheet','Fit slides on fewer sheets','grid']);
const mainTools=tools.filter(t=>!TOOL_ALIAS[t[0]]);
const groupIcons={'Pages and layout':'organize','Annotate and design':'pen','Convert to PDF':'convert','Convert from PDF':'image','Security and signatures':'lock','Files and repair':'folder'};
for(const [group,rows] of toolDirectory)for(const [id,name,desc] of rows)tools.push([id,name,desc,groupIcons[group]]);
/* The pages on the way to this one, for back.js. A swipe already moves the page, so Folio's own movement would come on top. */
const trail=['home'];let goingBack=false,noteDepth=()=>{},stepNow=()=>{},menuMarks=()=>{};
function noteTrail(view){const at=trail.indexOf(view);if(at<0)trail.push(view);else trail.length=at+1}
/* The movement between pages is in motion.js: the page is asked for its picture before it changes, and the new one is shown after. */
let pageLeaves=()=>{},pageEnters=node=>{},swiped=false;
const iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1,swipes=iOS&&navigator.maxTouchPoints>0;
const animateView=node=>pageEnters(node);

let state={files:[],folders:[],library:'',token:'',engine:false}, current='home', folder='', active='', pending=[], filter='';
function readPrefs(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return Array.isArray(v)?v:fallback}catch{return fallback}}
let favs=new Set(readPrefs('folio-favorites',[]));
const defaultPins=['edit-pdf','merge-pdf','compress-pdf','image-to-pdf'];
let pins=readPrefs('folio-pinned-tools',defaultPins), recentTools=readPrefs('folio-recent-tools',[]);
/* Some tools were joined into one; keep old pins working. */
const withoutOldTools=list=>[...new Set(list.map(x=>x==='pdf-editor'||x==='edit-pdf-text'?'edit-pdf':toolTarget(x)))];pins=withoutOldTools(pins);recentTools=withoutOldTools(recentTools);
let pinMode=false, onlyFavorites=false, sortBy='recent', syncData=null;
const PHOTO_TOOLS={'photo-official':'official','photo-edit':'edit','photo-background':'background','photo-resize':'size'};
function savePrefs(){localStorage.setItem('folio-pinned-tools',JSON.stringify(pins));localStorage.setItem('folio-recent-tools',JSON.stringify(recentTools))}
function lookup(ids){return ids.map(id=>tools.find(t=>t[0]===id)).filter(Boolean)}
function togglePin(id){if(pins.includes(id))pins=pins.filter(x=>x!==id);else if(pins.length<8)pins.push(id);else {toast('You can pin up to eight tools.');return}savePrefs();render()}
async function syncRefresh(){
  try{const r=await fetch('/workspace-api/sync',{cache:'no-store'});if(!r.ok)throw Error();syncData=await r.json()}catch{syncData={mode:'unavailable'}}
  if(current==='connect'&&screen.hidden&&!filter)render();
}
function syncCard(){
 const p=el('div','panel sync-card'), header=el('div','sync-heading'), t=el('div');
 t.append(el('h3','','Syncthing'),el('p','muted','Read-only status for this workspace folder.'));header.append(t,button('Check status',syncRefresh));p.append(header);
 const d=syncData||{mode:'unconfigured'};
 const labels={unconfigured:'Not configured',unavailable:'Cannot contact Syncthing', 'no-folder':'Workspace folder is not shared', paused:'Folder paused',connected:'Connected to local Syncthing'};
 const status=el('div','status-line',labels[d.mode]||'Status unknown');status.classList.add(d.mode==='connected'?'good':'muted-status');p.append(status);
 if(d.mode==='connected'){
   p.append(el('p','path','Shared folder: '+d.label));
   const metrics=el('div','sync-metrics');
   for(const [label,value] of [['Folder state',d.state||'Unknown'],['Files needed locally',d.need_files??'Unknown'],['Bytes needed locally',typeof d.need_bytes==='number'?size(d.need_bytes):'Unknown'],['Pull errors',d.errors??'Unknown']]){
     const m=el('div','metric');m.append(el('small','',label),el('strong','',String(value)));metrics.append(m)
   }
   p.append(metrics);
   if(!d.peers?.length)p.append(el('p','muted','No other configured devices for this folder.'));
   else for(const peer of d.peers){const r=el('div','peer-row');r.append(el('strong','',peer.name),el('span',peer.connected?'peer-online':'muted',peer.paused?'Paused':peer.connected?'Connected':'Offline'));p.append(r)}
   p.append(el('p','path','Local folder state is not a guarantee that every remote device has the latest version.'));
 }else if(d.mode==='unconfigured'){
   p.append(el('p','muted','Start Folio with --syncthing and enter your local Syncthing API key in Terminal. Nothing is saved or sent over the internet by Folio.'));

 }else if(d.mode==='no-folder')p.append(el('p','muted','Add the exact workspace folder shown below to Syncthing, then check status.'));
 else if(d.mode==='unavailable')p.append(el('p','muted','Ensure Syncthing is running on the default local address and the API key is correct. Restart Folio to enter a new key.'));
 const a=el('a','link','Open local Syncthing ↗');a.href='http://127.0.0.1:8384/';a.target='_blank';a.rel='noopener noreferrer';p.append(a);return p;
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function button(label,fn,cls='secondary'){const b=el('button',cls,label);b.onclick=fn;return b}
/* The top of a page: the title always sits in the same place. Pages behind another one have an arrow back. */
function title(title,sub){const top=el('div','page-top');if(trashMode||!TABS.includes(current)){top.classList.add('sub-page');top.append(roundButton('back','Back',()=>trail.length>1||trashMode?stepBack():show('home',true)))}top.append(el('h1','heading',title));content.append(top,el('p','sub',sub))}
function section(name,action){const d=el('div','section-head');d.append(el('h2','',name));if(action)d.append(action);content.append(d)}
/* Kept by reference: the message moves into the window on top, and that window may be removed with it. */
const toastBox=$('#toast');
function toast(t,success=false,undo=null,label='Undo'){const a=toastBox;const modal=[...document.querySelectorAll('dialog[open]')].pop();(modal||document.body).append(a);a.replaceChildren();if(success)a.append(icon('check'));a.append(el('span','',t));if(undo)a.append(button(label,()=>{a.hidden=true;undo()},'toast-undo'));a.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>a.hidden=true,undo?8000:4500)}
function size(n){return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'}
async function refresh(){try{const r=await fetch('/workspace-api/state',{cache:'no-store'});if(!r.ok)throw Error('Workspace unavailable');const next=await r.json();const changed=JSON.stringify(next)!==JSON.stringify(state);state=next;if(folder&&!state.folders.includes(folder))folder='';if(screen.hidden&&changed&&!trashMode)render()}catch(e){toast(e.message)}}
async function request(path,body=null){const r=await fetch(path,{method:'POST',headers:{'X-Workspace-Token':state.token},body});const data=await r.json();if(!r.ok)throw Error(data.error||'Operation failed');return data}
async function save(file,name=file.name){const path=(folder?folder+'/':'')+safeName(String(name).split('/').pop());return request('/workspace-api/import?path='+encodeURIComponent(path),file)}
async function importFiles(files){let count=0;for(const f of files){try{await save(f);count++}catch(e){toast(f.name+': '+e.message)}}await refresh();if(count)navigator.storage?.persist?.().catch(()=>{});if(count)toast(count+' file'+(count===1?'':'s')+' added',true)}
function toolCard(t){const wrap=el('div','tool-tile'),b=button('',()=>openTool(t[0],t[1]),'tool-card');b.append(icon(t[3],'tile-icon'),el('strong','',t[1]),el('small','',t[2]));const star=button(pins.includes(t[0])?'★':'☆',()=>togglePin(t[0]),'pin-button');star.setAttribute('aria-label',(pins.includes(t[0])?'Unpin ':'Pin ')+t[1]);star.title=star.getAttribute('aria-label');star.setAttribute('aria-pressed',String(pins.includes(t[0])));wrap.append(b,star);return wrap}
function grid(list){const d=el('div','tools-grid');list.forEach(t=>d.append(toolCard(t)));content.append(d)}
/* Coming back puts a list where it was; opening a page from the menu starts at the top. */
const scrolled={};
/* Going to another page inside the frame would count as a step in the browser's history, so the page is replaced. The browser also remembers
   for each step what a frame showed, and going back would empty an open tool before Folio can ask about unsaved changes. So every tool gets
   a new frame, made after its own step: the steps before it know nothing of it and leave it alone. */
let framePage='about:blank';
function toolFrame(url){
 const before=framePage;framePage=new URL(url,location.origin).href;if(before===framePage&&before==='about:blank')return;
 if(before!=='about:blank'&&framePage!=='about:blank'){frame.contentWindow.location.replace(framePage);return}
 stepNow();const next=/** @type {HTMLIFrameElement} */(frame.cloneNode(false));next.removeAttribute('src');if(framePage!=='about:blank')next.src=framePage;next.addEventListener('load',frameLoaded);frame.replaceWith(next);frame=next
}
function show(view,back=false){pageLeaves();noteTrail(view);if(screen.hidden)scrolled[current]=scrollY;if(!back)pageQuery='';leaveOutputs();resetNative();trashMode=false;current=view;pinMode=false;filter='';$('#search').value='';screen.hidden=true;toolFrame('about:blank');content.hidden=false;$('#crumb').textContent={home:'Home',more:'More tools','photo-official':'Official photo','photo-edit':'Edit a photo','photo-background':'Remove background','photo-resize':'Resize a picture',library:'Files',tools:'Tools',scan:'Scan',connect:'Offline & install',account:'Account',reports:'Reports',share:'Shared',send:'Send a file','office-edit':'Edit Office document',modules:'Extra tools',office:'Office to PDF'}[view];document.querySelectorAll('[data-view]').forEach(x=>{const here=x.dataset.view===(({more:'tools',send:'share',reports:'account'})[view]||view);x.classList.toggle('selected',here);if(here)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});menuMarks();closeNav();document.documentElement.classList.toggle('swiped-back',goingBack);render();animateView(content);window.scrollTo(0,back?scrolled[view]||0:0);}
async function openFileTool(f,id,name){try{const r=await fetch('/workspace-api/file?path='+encodeURIComponent(f.path));if(!r.ok)throw Error('Cannot open file');const blob=await r.blob();openTool(id,name,[new File([blob],f.name,{type:extension(f)==='pdf'?'application/pdf':extension(f)==='png'?'image/png':['jpg','jpeg'].includes(extension(f))?'image/jpeg':'application/octet-stream'})])}catch(e){toast(e.message)}}
/* Edit PDF is two upstream editors behind one switch: marking up pages, and changing the text already there. */
const editModes=[['edit-pdf','Mark up'],['edit-pdf-text','Change text']];let editFile=null;
/* Both editors keep their changes inside their own page. Changing the mode takes them along: the first editor hands over the edited
   file and the second opens it. Nothing changed means nothing to ask or to do. */
let editCarry=null;
async function editTouched(){
 const d=frame.contentDocument;/* Text that is still open counts too: exporting closes it first. */if(active==='edit-pdf-text')return !!d?.querySelector('#save.dirty,#undo:not([disabled]),[contenteditable]:not([contenteditable=false])');
 const r=await Promise.race([d?.querySelector('embedpdf-container')?.registry,new Promise(x=>setTimeout(x,1500))]);if(!r)return false;if(r.getPlugin('document-manager').provides().getDocumentCount()>1)throw Error('several files');return r.getPlugin('history').provides().getHistoryState().global.canUndo;
}
/* The two editors keep their changes in their own page and lose them with it, so leaving asks first, unless a result was made. */
let editDone=false,leaving=false;
async function leaveTool(){
 if(leaving)return;const from=active;
 if(editModes.some(m=>m[0]===from)&&!frame.hidden&&!editDone&&!outputs.length){leaving=true;let touched;try{touched=await editTouched()}catch{touched=true}finally{leaving=false}
  if(active!==from||screen.hidden)return;
  if(touched){const d=openSheet('Leave without your changes?',el('p','muted','What you changed in this PDF is not saved yet. Stay and export it to keep it.'),button('Stay',()=>d.close(),'primary'),button('Leave',()=>{d.close();show(current,true)},'secondary'));d.classList.add('ask-sheet');return}}
 show(current,true)
}
async function switchEdit(id){
 if(active===id||editCarry)return;let file=editFile;const from=active,modes=$('#edit-modes');
 if(file){modes.setAttribute('aria-busy','true');try{
  if(await editTouched()){const go=frame.contentDocument.querySelector(from==='edit-pdf'?'#download-edited-pdf':'#save');if(!go||go.disabled)throw Error('no export');
   const blob=await new Promise((done,fail)=>{const t=setTimeout(()=>fail(Error('no answer')),30000);editCarry=b=>{clearTimeout(t);done(b)};go.click()});file=new File([blob],file.name,{type:'application/pdf'})}
 }catch{editCarry=null;if(active===from&&!await askFirst('Switch without your changes?','Your changes could not be taken along. Export them first to keep them.','Switch anyway',true,'Stay'))return}finally{editCarry=null;modes.removeAttribute('aria-busy')}}
 if(active===from)openTool(id,'Edit PDF',file?[file]:[])
}
for(const [id,label] of editModes)$('#edit-modes').append(button(label,()=>switchEdit(id),''));
/* Pages of the engine that take several files, that need no file or two different ones, and that want something other than a PDF. */
const TAKES_MANY=new Set(['pdf-multi-tool','alternate-merge','reverse-pages','bates-numbering','extract-images','pdf-to-svg','pdf-to-pdfa','prepare-pdf-for-ai','flatten-pdf','extract-attachments','pdf-to-zip','rasterize-pdf','font-to-outline','linearize-pdf','unlock-pdf','pdf-to-json','repair-pdf','psd-to-pdf','json-to-pdf','email-to-pdf']);
const OPENS_EMPTY=new Set(['overlay-pdf','compare-pdfs','form-creator','markdown-to-pdf','pdf-workflow']);
const PAGE_TYPES={'psd-to-pdf':['psd'],'json-to-pdf':['json'],'email-to-pdf':['eml','msg'],'pdf-multi-tool':['pdf','jpg','jpeg','png','webp','heic','heif','bmp','gif','tif','tiff','svg']};
function pickFirst(id,name){
 const root=$('#native-workbench'),shell=el('div','native-shell'),head=el('div','native-heading'),text=el('div'),tool=tools.find(t=>t[0]===id);text.append(el('h1','',name),el('p','muted',tool?tool[2]+'.':''));head.append(text);
 shell.append(head,filePicker({types:PAGE_TYPES[id]||['pdf'],multi:TAKES_MANY.has(id),collect:true,take:files=>openTool(id,name,files,true)}));
 root.replaceChildren(shell);root.dataset.step='pick';root.hidden=false;toolFrame('about:blank');frame.hidden=$('#open-tab').hidden=$('#tool-title').hidden=$('#edit-modes').hidden=true
}
/* A tool's page needs a moment to load and to take the file. Until then the file itself is shown, not an empty page that changes twice. */
let coverSerial=0;
function coverFrame(file){
 const serial=++coverSerial;screen.querySelector('.frame-cover')?.remove();if(!file)return;
 const cover=el('div','frame-cover'),started=Date.now();let given=0;cover.setAttribute('role','status');cover.append(paper({name:file.name,path:file.name,size:file.size,modified:0,blob:file}),el('span','muted','Opening…'));cover.style.top=$('.tool-header').offsetHeight+'px';screen.append(cover);
 const end=()=>{cover.classList.add('gone');setTimeout(()=>cover.remove(),220)},look=()=>{
  if(serial!==coverSerial||screen.hidden){cover.remove();return}let d=null;try{d=frame.contentDocument}catch{}
  if(!given&&!pending.length&&d?.readyState==='complete'&&framePage!=='about:blank')given=Date.now();
  const options=d?.querySelector('#options-panel'),busy=d?.querySelector('#loader-modal:not(.hidden)'),there=given&&!busy&&(options?!options.classList.contains('hidden'):Date.now()-given>500);
  if(there||Date.now()-started>8000||given&&Date.now()-given>3000){end();return}setTimeout(look,60)
 };setTimeout(look,120)
}
function openTool(id,name,files=[],advanced=false,goOn=false){let preset='';if(TOOL_ALIAS[id]&&!advanced){[id,preset]=TOOL_ALIAS[id];name=tools.find(t=>t[0]===id)[1]}if(id==='share-files'){show('share');return}if(id==='office-edit'||PHOTO_TOOLS[id]){show(id);if(goOn)resumePhoto(id);return}if(!state.engine){toast('The PDF engine is not available. Reload Folio.');return}pageLeaves();if(screen.hidden)scrolled[current]=scrollY;resetNative();filter='';$('#search').value='';active=id;editDone=false;const editing=editModes.some(m=>m[0]===id),listed=editing?'edit-pdf':id;if(editing){name='Edit PDF';editFile=files[0]||null;$('#edit-modes').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',editModes[i][0]===id))}$('#edit-modes').hidden=!editing;recentTools=[listed,...recentTools.filter(x=>x!==listed)].slice(0,6);savePrefs();pending=[];if(editing&&files.length&&outputs.length===1)clearOutputs();else leaveOutputs();$('#tool-title').textContent=name;content.hidden=true;const first=screen.hidden;screen.hidden=false;if(first)animateView(screen);window.scrollTo(0,0);$('#crumb').textContent='All tools / '+name;closeNav();if(!advanced&&nativeSpecs[id]){openNative(id,name,files,goOn,preset);return}if(!files.length&&!OPENS_EMPTY.has(id)){pickFirst(id,name);return}pending=files;coverFrame(files[0]);toolFrame('/'+id+'.html');if(id==='edit-pdf-text'&&files.length===1)offerPictureText(files[0]);}
function frameLoaded(){let path='';try{path=frame.contentWindow.location.pathname}catch{}if(/^\/(?:workspace\/?|index(?:\.html)?)?$/.test(path)){show(current,true);return}if(pending.length&&framePage.startsWith(location.origin)&&frame.contentWindow.location.href.replace(/\.html$/,'')===framePage.replace(/\.html$/,'')){const input=pending;pending=[];frame.contentWindow.postMessage({kind:'folio-input',files:input},location.origin)}}
frame.addEventListener('load',frameLoaded);
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow)return;if(e.data?.kind==='folio-command'){openPalette();return}if(e.data?.kind==='folio-selected'){if(e.data.files?.[0] instanceof File){editFile=e.data.files[0];outputPick++}return}if(e.data?.kind==='folio-output'&&e.data.blob instanceof Blob){if(editCarry){editCarry(e.data.blob);return}editDone=true;addOutput(e.data);if(/\.pdf$/i.test(e.data.name))editFile=new File([e.data.blob],e.data.name,{type:'application/pdf'})}else if(e.data?.kind==='folio-input-failed'){toast('This tool needs manual file selection. Download the file from your library and select it.')}})
/* Results of the bundled tools. Some tools hand over several files, one after the other. */
let outputs=[],outputPick=0;
function addOutput({name,blob,note=''}){
 if(note)toast(note);
 name=safeName(name);const now=Date.now(),old=outputs.findIndex(o=>o.name===name);
 if(old>=0&&outputs[old].pick===outputPick&&now-outputs[old].at>1500)outputs.splice(old,1);
 for(let n=2,plain=name;outputs.some(o=>o.name===name);n++)name=uniquePath(plain,n);
 outputs.push({name,blob,at:now,pick:outputPick});drawOutput()
}
function clearOutputs(){outputs=[];drawOutput()}
function drawOutput(){
 const one=outputs.length===1?outputs[0]:null,text=$('#output-text');$('#output').hidden=!outputs.length;if(!outputs.length)return;
 const name=one?one.name:outputs.length+' files are ready',cut=one&&name.length>16?name.length-11:name.length;text.replaceChildren(el('span','name-start',name.slice(0,cut)),el('span','name-end',name.slice(cut)));text.title=name;text.setAttribute('aria-label',(one?'Ready: ':'')+name);
 $('#preview-output').hidden=$('#share-output').hidden=!one;$('#download-output').textContent=one?'Download':'Download all'
}
async function keepOutputs(list,quiet=false){const paths=[];for(const o of list){const r=await save(o.blob,o.name);paths.push(r.path);outputs=outputs.filter(x=>x!==o);if(list.length===1&&!quiet)toast('Saved '+r.path,true)}if(list.length>1&&!quiet)toast('Saved '+list.length+' files',true);drawOutput();await refresh();return paths}
/* The tool's page empties itself after its work. Once the result is saved, Folio shows it with what can be done next. */
function finished(text,rows){
 const id=active,name=$('#tool-title').textContent,root=$('#native-workbench'),shell=el('div','native-shell'),panel=el('div','panel native-results'),ready=el('div','ready');if(screen.hidden||editModes.some(m=>m[0]===id))return;
 ready.append(icon('check'),text);panel.append(ready,...rows(),doneRow(()=>openTool(id,name)));shell.append(panel);root.replaceChildren(shell);root.dataset.step='done';root.hidden=false;toolFrame('about:blank');frame.hidden=$('#open-tab').hidden=true;$('#tool-title').hidden=false;window.scrollTo(0,0)
}
/* The way out after every result. */
function doneRow(again){const row=el('div','done-row');row.append(button('Done',()=>show('home'),'primary'),button('Use this tool again',again,'secondary'));return row}
function showKept(paths){
 const kept=paths.map(p=>state.files.find(f=>f.path===p)).filter(Boolean),rows=[];if(!kept.length)return;
 for(const f of kept){const large=kept.length===1,row=el('div','native-file-row'+(large?' large':'')),info=el('div','native-file-info'),tile=button('',()=>openPreview(f),'result-thumb'),next=actionCircles(f);tile.setAttribute('aria-label','Preview '+f.name);tile.append(icon('file'));fileBlob(f).then(b=>fillThumb(tile,b,f.name,'',large?[300,phone.matches?Math.max(200,Math.min(420,innerHeight-420)):460]:undefined)).catch(()=>{});info.append(nameLine(f.name),el('small','muted',size(f.size)));next.classList.add('next-steps');row.append(tile,info,next);rows.push(row)}
 finished(kept.length===1?'Saved in Folio':kept.length+' files are saved in Folio',()=>rows)
}
/* Shared or downloaded: the result is with the person, so nothing asks about it any more. It can still be saved in Folio. */
function showTaken(text){if(editModes.some(m=>m[0]===active))return;const list=outputs;clearOutputs();finished(text,()=>list.map(o=>resultRow(o,folder,'',null,list.length===1)))}
/* Nothing was downloaded, so leaving a tool with a finished result must not lose it silently. */
function leaveOutputs(){
 if(!outputs.length)return;const list=outputs;clearOutputs();const d=el('dialog','share-dialog'),row=el('div','buttons'),label=list.length===1?list[0].name:list.length+' files';d.setAttribute('aria-label','Unsaved result');d.addEventListener('cancel',e=>e.preventDefault());
 const keep=button('Save in Folio',async()=>{keep.disabled=true;try{await keepOutputs(list);d.close()}catch(e){keep.disabled=false;toast(e.message)}},'primary');row.append(keep,button('Discard',()=>d.close(),'secondary'));d.append(el('h2','','Keep the result?'),el('p','muted',label+' is not saved yet.'.replace('is',list.length===1?'is':'are')),row);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal()
}
window.addEventListener('beforeunload',e=>{if(outputs.length)e.preventDefault()});
$('#save-output').onclick=async()=>{const b=$('#save-output');if(!outputs.length||b.disabled)return;b.disabled=true;b.textContent='Saving…';try{showKept(await keepOutputs([...outputs],!editModes.some(m=>m[0]===active)))}catch(e){toast(e.message)}finally{b.disabled=false;b.textContent='Save in Folio'}};
$('#preview-output').onclick=()=>{const o=outputs[0];if(o)previewUnsaved(o.blob,o.name,[['Save in Folio',e=>{e.currentTarget.disabled=true;$('#save-output').click()},'primary'],['Download',()=>downloadBlob(o.blob,o.name),'secondary'],['Share',()=>shareDocument(o.blob,o.name),'secondary']])};
$('#share-output').onclick=()=>{const o=outputs[0];if(o)shareDocument(o.blob,o.name,'',()=>showTaken('Shared'))};
$('#download-output').onclick=async()=>{for(const o of [...outputs]){downloadBlob(o.blob,o.name);await new Promise(r=>setTimeout(r,400))}if(outputs.length)showTaken('Downloaded')};
$('#dismiss-output').onclick=clearOutputs;
$('#back').onclick=()=>leaveTool();$('#open-tab').onclick=()=>window.open(framePage,'_blank','noopener');
function matches(s){return s.toLowerCase().includes(filter.toLowerCase())}
function render(){noteDepth();if(trashMode&&current==='library'&&!filter){showTrash();return}content.replaceChildren();
 if(filter){title('Search results','Describe what you want to do in your own words, or type a file name.');const [best,...others]=findTools(filter),matchingFiles=state.files.filter(f=>matches(f.path)).slice(0,50);
  if(best){const card=el('div','panel intent-card'),text=el('div','intent-heading');text.append(icon(best.icon),el('strong','',best.label));card.append(text,el('p','muted',best.note+'.'),button('Open',()=>best.run(),'primary'));content.append(card)}
  if(matchingFiles.length){section('Documents');fileList(matchingFiles)}
  if(others.length){section('Other tools that may fit');const list=el('div','panel tool-rows');for(const t of others){const b=button('',()=>t.run(),'tool-row');b.append(el('strong','',t.label),el('small','muted',t.note));list.append(b)}content.append(list)}
  if(!best&&!matchingFiles.length){const p=el('div','panel');p.append(el('h3','','Nothing found'),el('p','muted','Try other words, for example “make a PDF smaller”, “Fotos in PDF” or “ছবি থেকে পিডিএফ”.'),button('Show all tools',()=>show('tools'),'secondary'));content.append(p)}return}
 if(current==='modules'){drawModuleManager();return}
 if(current==='share'){drawShareHome();return}
 if(current==='send'){drawSend();return}
 if(current==='connect'){drawPwaDevice();return}
 if(current==='account'){nameAccount();drawAccount();const settings=deviceSettings();content.append(settings);reportsEntry(settings);return}
 if(current==='reports'){drawReports();return}
 if(current==='office-edit'){drawOfficeEditPicker();return}
 if(PHOTO_TOOLS[current]){drawPhotoPicker(PHOTO_TOOLS[current]);return}
 if(current==='office'){drawOfficeConverter();return}
 if(current==='home'){drawHome();return}
 if(current==='tools'){drawTools();return}
 if(current==='more'){drawMoreTools();return}
 if(current==='library'){drawFiles();return}
 if(current==='scan'){title('Scan','Photograph paper and turn it into a clean PDF.');content.append(scanFlow.root);scanFlow.restore();return}
 title('Connected documents','Use a shared folder instead of building another cloud service.');const cards=el('div','cardlist');cards.append(syncCard());for(const [h,desc,href,label] of [['Set up shared folder','Install Syncthing on Windows or Mac and configure it to synchronize the workspace folder below. The app reads that folder directly.','https://syncthing.net/downloads/','Get Syncthing'],['iPhone and Android','Use a compatible mobile client such as Synctrain or SyncUp. Import scans into the shared folder. iOS sync may run only while the client is open or during scheduled background windows.','https://docs.syncthing.net/users/contrib.html','Mobile clients'],['Quick transfers','LocalSend is an optional companion for one-off transfers across devices. It does not keep folders synchronized.','https://localsend.org/','Get LocalSend']]){const p=el('div','panel');p.append(el('h3','',h),el('p','',desc));const a=el('a','',label+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';p.append(a);cards.append(p)}const p=el('div','panel');p.append(el('h3','','Your workspace folder'),el('p','path',state.library),button('Copy folder path',async()=>{try{await navigator.clipboard.writeText(state.library);toast('Copied folder path')}catch{toast('Select and copy the path manually')}}));cards.append(p);content.append(cards)
}
$('#import-input').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};$('#scan-input').onchange=$('#camera-input').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)scanFlow.open(files)};
if(innerWidth<=700)$('#search').placeholder='Find a tool or file';
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>show(b.dataset.view));
$('#search').oninput=e=>{trashMode=false;filter=e.target.value.trim();if(!screen.hidden){resetNative();screen.hidden=true;toolFrame('about:blank');content.hidden=false}render()};
const palette=$('#palette'), paletteInput=$('#palette-input'), paletteResults=$('#palette-results');
let paletteItems=[], paletteIndex=0, paletteReturn=null;
function downloadFile(f){return downloadBrowserFile(f)}
function drawPalette(){
 const q=paletteInput.value.trim();paletteResults.replaceChildren();paletteItems=[];paletteIndex=0;
 const add=(label,kind,ico,fn)=>{const b=button('',()=>{palette.close();fn()},'palette-item');b.append(icon(ico),el('span','result-label',label),el('small','',kind));paletteItems.push(b);paletteResults.append(b)};
 if(!q){paletteResults.append(el('div','palette-group','Quick actions'));add('Add files','Action','plus',()=>$('#import-input').click());add('Scan a document','Action','scan',()=>show('scan'))}
 const found=q?findTools(q):[];if(found.length){paletteResults.append(el('div','palette-group','Tools'));found.forEach(t=>add(t.label,t.note,t.icon,t.run))}
 const docs=state.files.filter(f=>!q||f.path.toLowerCase().includes(q.toLowerCase())).slice(0,8);
 if(docs.length){paletteResults.append(el('div','palette-group','Documents'));docs.forEach(f=>add(f.name,'Preview','file',()=>openPreview(f)))}
 if(!paletteItems.length)paletteResults.append(el('p','muted','No matching tools or documents.'));
 markPalette(false);
}
function markPalette(scroll=true){paletteItems.forEach((b,i)=>b.classList.toggle('active',i===paletteIndex));if(scroll)paletteItems[paletteIndex]?.scrollIntoView({block:'nearest'})}
function openPalette(){if(palette.open)return;paletteReturn=document.activeElement;paletteInput.value='';palette.showModal();drawPalette();paletteInput.focus()}
palette.addEventListener('close',()=>{if(paletteReturn?.isConnected)paletteReturn.focus()});
$('#palette-open').onclick=openPalette;$('#palette-close').onclick=()=>palette.close();paletteInput.oninput=drawPalette;
palette.addEventListener('click',e=>{if(e.target===palette){const r=palette.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)palette.close()}});
palette.addEventListener('keydown',e=>{if(!paletteItems.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();paletteIndex=(paletteIndex+(e.key==='ArrowDown'?1:-1)+paletteItems.length)%paletteItems.length;markPalette()}else if(e.key==='Enter'&&e.target===paletteInput){e.preventDefault();paletteItems[paletteIndex]?.click()}});
function closeNav(){ $('.sidebar').classList.remove('open');$('#nav-overlay').hidden=true;$('#mobile-nav').setAttribute('aria-expanded','false')}
$('#mobile-nav').onclick=()=>{if($('.sidebar').classList.contains('open'))closeNav();else{$('.sidebar').classList.add('open');$('#nav-overlay').hidden=false;$('#mobile-nav').setAttribute('aria-expanded','true')}};
$('#nav-overlay').onclick=closeNav;
matchMedia('(min-width:701px)').addEventListener('change',closeNav);
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette()}else if(e.key==='Escape'&&!palette.open)closeNav()});
$('#shortcut').textContent=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
/* Automatic follows the phone or computer; the other two are remembered on this device. */
const systemDark=matchMedia('(prefers-color-scheme: dark)');
function setTheme(choice){if(choice)localStorage.setItem('folio-theme',choice);else localStorage.removeItem('folio-theme');document.documentElement.classList.toggle('dark',choice?choice==='dark':systemDark.matches);updateTheme()}
systemDark.addEventListener('change',()=>{if(!localStorage.getItem('folio-theme'))setTheme('')});
function deviceSettings(){
 const box=el('section','device-settings');box.id='device-settings';box.append(el('h2','','Appearance'));
 const choices=el('div','segmented wide');choices.setAttribute('role','group');choices.setAttribute('aria-label','Appearance');
 const mark=()=>[...choices.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===(localStorage.getItem('folio-theme')||''))));
 for(const [value,label] of [['','Automatic'],['light','Light'],['dark','Dark']]){const b=button(label,()=>{setTheme(value);mark()},'');b.dataset.value=value;choices.append(b)}mark();
 /* Safari doesn't tell a page that less transparency is wanted, so it can be chosen here. */
 const bars=el('div','segmented wide bars-choice');bars.setAttribute('role','group');bars.setAttribute('aria-label','Floating controls');for(const [value,label] of [['','Glass'],['solid','Solid']]){const b=button(label,()=>{setBars(value);[...bars.children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)))},'');b.setAttribute('aria-pressed',String(value===(localStorage.getItem('folio-bars')||'')));bars.append(b)}
 const rows=el('div','panel line-rows');for(const [view,name,note,ico] of [['connect','Offline & install','Use Folio without internet, or put it on your home screen','devices'],['modules','Extra tools','Extra parts such as Office and text recognition','layers']]){const b=button('',()=>show(view),'line-row'),text=el('span');text.append(el('strong','',name),el('small','muted',note));b.append(icon(ico),text,icon('next','ic go'));rows.append(b)}
 const improve=el('div','panel line-rows');improve.append(reportRow());
 box.append(choices,...(phone.matches?[el('h2','','Floating controls'),bars]:[]),el('h2','','This device'),rows,el('h2','','Help improve Folio'),improve,el('p','muted version-line','Folio '+FOLIO_VERSION));return box
}
function updateTheme(){const dark=document.documentElement.classList.contains('dark');$('#theme').replaceChildren(icon(dark?'sun':'moon'),el('span','',dark?'Light mode':'Dark mode'));$('#theme').setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode')}
$('#theme').onclick=()=>setTheme(document.documentElement.classList.contains('dark')?'light':'dark');
setTheme(localStorage.getItem('folio-theme')||'');
function setBars(v){if(v){localStorage.setItem('folio-bars',v);document.documentElement.dataset.bars=v}else{localStorage.removeItem('folio-bars');delete document.documentElement.dataset.bars}}
setBars(localStorage.getItem('folio-bars')||'');
refresh().then(()=>setTimeout(forgetOldCovers,4000));show('home');nameAccount();arrivals.start();
setInterval(()=>{if(screen.hidden&&!document.hidden)refresh()},12000);
