/* Word, Excel and PowerPoint editing. The editors run in a frame on this site (see tools/office_editor.py); Folio passes the file in and stores what comes back. */
const OFFICE_EDITOR='/office-editor/editor',OFFICE_SAVE_AS={docx:'DOCX',doc:'DOCX',odt:'DOCX',rtf:'DOCX',xlsx:'XLSX',xlsm:'XLSX',xls:'XLSX',ods:'XLSX',csv:'CSV',pptx:'PPTX',ppt:'PPTX',odp:'PPTX'};
const OFFICE_NEW=[['docx','New Word document','Document'],['xlsx','New Excel sheet','Spreadsheet'],['pptx','New presentation','Presentation']];
const canEditOffice=f=>extension(f) in OFFICE_SAVE_AS;
/* The first save makes a copy next to the original. Later saves update that copy. */
function officeCopyPath(path){const dot=path.lastIndexOf('.'),base=path.slice(0,dot),ext=OFFICE_SAVE_AS[path.slice(dot+1).toLowerCase()].toLowerCase();return base+(/-edited(?: \(\d+\))?$/.test(base)?'':'-edited')+'.'+ext}
/* An iPhone zooms in by itself when a small text field gets the focus. In a full-screen editor there is no free spot left to
   zoom out again, so the page scale is fixed while it is open. The window always covers the whole screen, and
   its content stays in the part above the keyboard, so Back and Save are in reach. */
function holdZoom(d){
 const meta=document.querySelector('meta[name=viewport]'),before=meta.content,view=window.visualViewport,fixed=before+', minimum-scale=1, maximum-scale=1, user-scalable=no';let wait;meta.content=fixed;
 const fit=()=>{
  if(!view)return;clearTimeout(wait);
  if(view.scale>1.02){wait=setTimeout(()=>{meta.content=before;requestAnimationFrame(()=>{meta.content=fixed})},250);return}
  const below=Math.max(0,Math.round(d.offsetHeight-view.offsetTop-view.height)),typing=below>120;
  d.style.paddingTop=view.offsetTop?view.offsetTop+'px':'';d.style.paddingBottom=below>1?below+'px':'';
  if(typing!==('typing' in d.dataset)){if(typing)d.dataset.typing='';else delete d.dataset.typing;d.dispatchEvent(new Event('folio-keyboard'))}};
 const stop=e=>e.preventDefault();view?.addEventListener('resize',fit);view?.addEventListener('scroll',fit);d.addEventListener('gesturestart',stop);
 return ()=>{clearTimeout(wait);view?.removeEventListener('resize',fit);view?.removeEventListener('scroll',fit);meta.content=before}
}
async function openOfficeEditor(file,isNew=''){
 const c=await catalog();if(!c.packs.editor){toast('The Office editor is not part of this copy of Folio.');return}
 if(document.querySelector('.office-editor'))return;
 const ext=isNew||extension(file),d=el('dialog','office-editor'),head=el('header'),status=el('span','muted'),name=el('strong','',file.name),frame=el('iframe'),wait=el('div','office-wait');
 /* New documents start from Folio's own empty files (tools/blank_documents.py): the editor's are Chinese. Its empty sheet is fine. */
 const blank=isNew==='docx'||isNew==='pptx'?'/workspace/blank/'+(/^de/i.test(navigator.language)?'de':'en')+'.'+isNew:'';
 const own=isNew||/-edited(?: \(\d+\))?\.[^.]+$/.test(file.path)&&OFFICE_SAVE_AS[ext].toLowerCase()===ext;
 let bar=null,target=isNew?'':own?file.path:'',dirty=!!isNew,opened=false,saving=null,timer=0,serial=0,closed=false,took=0;const waiting=new Map();
 if(target)heldPaths.add(target); // Sync waits until the editor is closed.
 const say=t=>status.textContent=t;
 const send=(type,payload={},transfer=[])=>new Promise((resolve,reject)=>{const id='folio-'+(++serial);const limit=setTimeout(()=>{waiting.delete(id);reject(Error('The editor did not answer. Try again.'))},120000);waiting.set(id,{resolve:v=>{clearTimeout(limit);resolve(v)},reject:e=>{clearTimeout(limit);reject(e)}});frame.contentWindow.postMessage({id,type,payload},location.origin,transfer)});
 const answer=(id,ok,value)=>{const w=waiting.get(id);if(!w)return;waiting.delete(id);ok?w.resolve(value):w.reject(value)};
 function save(){
  if(saving)return saving;if(!opened)return Promise.resolve();clearTimeout(timer);say('Saving…');const began=Date.now();
  return saving=(async()=>{
   const r=await send('document:save',{targetExt:OFFICE_SAVE_AS[ext]});if(!(r.file instanceof Blob)||!r.file.size)throw Error('The editor returned an empty file. Nothing was replaced.');
   if(target)await replaceFile(target,r.file);else{target=(await storeFile(isNew?file.path:officeCopyPath(file.path),r.file)).path;heldPaths.add(target)}
   took=Date.now()-began;dirty=!!r.dirty;name.textContent=filename(target);say(dirty?'Not saved yet':'Saved');await refresh();if(dirty)later()
  })().catch(e=>{say('Not saved');toast(e.message);throw e}).finally(()=>saving=null)
 }
 const later=()=>{clearTimeout(timer);timer=setTimeout(()=>save().catch(()=>{}),Math.min(30000,Math.max(5000,took*8)))}; // Slow devices save less often.
 const listen=e=>{
  if(e.source!==frame.contentWindow||e.origin!==location.origin)return;const {id,type,payload={}}=e.data||{};
  if(type==='document:ready'&&!opened&&(!isNew||blank))load();
  else if(type==='document:opened'){opened=true;wait.remove();say(isNew?'Not saved yet':'');saveButton.disabled=shareButton.disabled=false;addBar();answer(id,true,payload)}
  else if(type==='document:saved'||type==='document:state')answer(id,true,payload);
  else if(type==='document:dirty-changed'){dirty=!!payload.dirty;if(dirty){say('Not saved yet');later()}else if(!saving&&target)say('Saved')}
  else if(type==='document:save-requested')save().catch(()=>{});
  else if(type==='document:error'){const error=Error(payload.message||'The editor could not open this file.');if(!opened){wait.replaceChildren(el('p','',error.message),button('Close',()=>shut(true),'primary'))}answer(id,false,error)}
 };
 /* The file counts as opened a moment before the editor takes commands. */
 function addBar(tries=60){if(closed||bar||!officeCommands[OFFICE_SAVE_AS[ext]])return;bar=officeBar(frame,OFFICE_SAVE_AS[ext],d,!!isNew);if(bar)d.append(bar);else if(tries)setTimeout(()=>addBar(tries-1),250)}
 let loading=false;async function load(){if(loading)return;loading=true;try{const buffer=await (blank?await fetch(blank):await fileBlob(file)).arrayBuffer();await send('document:open-buffer',{fileName:file.name,buffer,readonly:false},[buffer])}catch(e){if(!opened&&!closed)wait.replaceChildren(el('p','',e.message),button('Close',()=>shut(true),'primary'))}}
 async function shut(force=false){
  /* The editor reports changes with a short delay, so ask before leaving: the last key may be younger than that. */
  if(!force&&opened&&!dirty){await new Promise(r=>setTimeout(r,250));dirty=dirty||await Promise.race([send('document:get-state').then(s=>!!s.dirty,()=>false),new Promise(r=>setTimeout(()=>r(false),3000))])}
  if(!force&&opened&&dirty){try{await save()}catch{if(!confirm('Your last changes could not be saved. Close anyway and lose them?'))return}}
  closed=true;bar?._stop();heldPaths.delete(target);touched(500);clearTimeout(timer);freeZoom();window.removeEventListener('message',listen);window.removeEventListener('beforeunload',leaving);document.removeEventListener('visibilitychange',hidden);frame.src='about:blank';d.close();d.remove();if(target)refresh()
 }
 const leaving=e=>{if(dirty&&opened)e.preventDefault()},hidden=()=>{if(document.hidden&&dirty&&opened)save().catch(()=>{})};
 const saveButton=button('Save',()=>save().then(()=>{toast('Saved '+target,true);frame.focus()}).catch(()=>{}),'primary'),shareButton=button('Share',async()=>{try{if(dirty||!target)await save();const f=await localFile(target);shareDocument(f.blob,filename(target),target)}catch{}},'secondary');saveButton.disabled=shareButton.disabled=true;saveButton.classList.add('office-save');shareButton.classList.add('office-share');d._share=()=>shareButton.onclick();
 const title=el('div','office-title');title.append(name,status);head.append(backButton(()=>shut(),'secondary'),title,shareButton,saveButton);
 wait.append(el('p','','Opening the editor…'),el('p','muted','The first time takes longer: about 45 MB are downloaded and kept on this device.'));
 d.setAttribute('aria-label','Office editor');frame.title='Office editor';d.append(head,frame,wait);d.addEventListener('cancel',e=>{e.preventDefault();shut()});
 window.addEventListener('message',listen);window.addEventListener('beforeunload',leaving);document.addEventListener('visibilitychange',hidden);
 const locale=/^de/i.test(navigator.language)?'de':'en';frame.src=OFFICE_EDITOR+'?'+new URLSearchParams({embed:'1',embedSave:'1',embedOrigin:location.origin,locale,...(isNew&&!blank?{new:isNew}:{})});
 const freeZoom=holdZoom(d);document.body.append(d);d._leaveForShare=()=>shut();d.showModal()
}
function newOfficeDocument(ext){const label=OFFICE_NEW.find(n=>n[0]===ext)[2],name=label+' '+new Date().toLocaleDateString('sv')+'.'+ext;return openOfficeEditor({name,path:(folder?folder+'/':'')+name},ext)}
function drawOfficeEditPicker(){
 title('Edit Office documents','Word, Excel and PowerPoint files, edited on this device. Your original stays as it is: Folio saves an edited copy.');
 const fresh=el('div','buttons office-new');fresh.append(...OFFICE_NEW.map(([ext,label])=>button(label,()=>newOfficeDocument(ext),'secondary')));content.append(fresh);
 content.append(filePicker({types:Object.keys(OFFICE_SAVE_AS),note:'Word, Excel and PowerPoint',use:openOfficeEditor,take:async([f])=>{try{const r=await storeFile((folder?folder+'/':'')+safeName(f.name),f);await refresh();const saved=state.files.find(x=>x.path===r.path);if(saved)openOfficeEditor(saved)}catch(e){toast(e.message)}}}))
}
