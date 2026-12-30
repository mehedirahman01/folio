/* Word, Excel and PowerPoint editing. The editors run in a frame on this site (see tools/office_editor.py); Folio passes the file in and stores what comes back. */
const OFFICE_EDITOR='/office-editor/editor',OFFICE_SAVE_AS={docx:'DOCX',doc:'DOCX',odt:'DOCX',rtf:'DOCX',xlsx:'XLSX',xlsm:'XLSX',xls:'XLSX',ods:'XLSX',csv:'CSV',pptx:'PPTX',ppt:'PPTX',odp:'PPTX'};
const OFFICE_NEW=[['docx','New Word document','Document'],['xlsx','New Excel sheet','Spreadsheet'],['pptx','New presentation','Presentation']];
const canEditOffice=f=>extension(f) in OFFICE_SAVE_AS;
/* A file stays one file: saving replaces it and keeps the version before (see replaceFile). Only formats the editor cannot write, like .doc, get a new file beside them. */
function officeCopyPath(path){const dot=path.lastIndexOf('.'),base=path.slice(0,dot),ext=OFFICE_SAVE_AS[path.slice(dot+1).toLowerCase()].toLowerCase();return base+'.'+ext}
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
/* Is this really a Word, Excel or PowerPoint file? Checked before anything is replaced: a phone short of memory may hand back less. */
function officeFileWhole(data,ext){
 const main={docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'}[ext];if(!main)return data.byteLength>0||ext==='csv';
 if(data.byteLength<22)return false;const v=new DataView(data),names=new Set();let e=data.byteLength-22;for(const stop=Math.max(0,e-65535);e>=stop&&v.getUint32(e,true)!==0x06054b50;)e--;
 if(e<0||v.getUint32(e,true)!==0x06054b50)return false;let at=v.getUint32(e+16,true);
 for(let n=v.getUint16(e+10,true);n--;){if(at+46>e||v.getUint32(at,true)!==0x02014b50)return false;const long=v.getUint16(at+28,true);names.add(new TextDecoder().decode(new Uint8Array(data,at+46,long)));at+=46+long+v.getUint16(at+30,true)+v.getUint16(at+32,true)}
 return names.has('[Content_Types].xml')&&names.has(main)
}
/* `cover` is the paper that lies on the screen already; it stays until the editor shows the document. */
/* write: the person tapped Edit, so a Word file opens for writing and not for reading. */
async function openOfficeEditor(file,isNew='',cover=null,write=false){
 const c=await catalog();if(!c.packs.editor){toast('The Office editor is not part of this copy of Folio.');return}
 if(document.querySelector('.office-editor'))return;
 const ext=isNew||extension(file),d=el('dialog','office-editor'),head=el('header'),status=el('span','muted'),name=el('strong','',file.name),frame=el('iframe'),wait=/** @type {any} */(el('div','office-wait'));
 /* New documents start from Folio's own empty files (tools/blank_documents.py): the editor's are Chinese. Its empty sheet is fine. */
 const blank=isNew==='docx'||isNew==='pptx'?'/workspace/blank/'+(/^de/i.test(navigator.language)?'de':'en')+'.'+isNew:'';
 // Blank files have no paper preview. Keep the opening screen until the phone tools are ready.
 const phoneDraft=!!isNew&&smallScreen.matches;
 let offerFull;
 const own=!isNew&&OFFICE_SAVE_AS[ext].toLowerCase()===ext;
 let bar=null,target=own?file.path:'',saves=0,made=!own,settled=!isNew,hand=false,dirty=false,opened=false,saving=null,timer=0,serial=0,closed=false,took=0;const waiting=new Map();
 if(target)heldPaths.add(target); // Sync waits until the editor is closed.
 const say=t=>{status.textContent=t;status.hidden=t==='Saved';face()};
 const rest=()=>!settled?(target?'Draft kept':''):hand?'Saved':saves?'Saved automatically':'Autosave is on';
 /* One button, two faces: "Save" while something is not saved or a new document has no name yet, otherwise a quiet "Saved". */
 const face=()=>{const open=dirty||!settled;saveButton.textContent=open?'Save':'Saved';saveButton.disabled=!opened||!open;saveButton.classList.toggle('is-saved',!open)};
 const send=(type,payload={},transfer=[])=>new Promise((resolve,reject)=>{const id='folio-'+(++serial);const limit=setTimeout(()=>{waiting.delete(id);reject(Error('The editor did not answer. Try again.'))},120000);waiting.set(id,{resolve:v=>{clearTimeout(limit);resolve(v)},reject:e=>{clearTimeout(limit);reject(e)}});frame.contentWindow.postMessage({id,type,payload},location.origin,transfer)});
 const answer=(id,ok,value)=>{const w=waiting.get(id);if(!w)return;waiting.delete(id);ok?w.resolve(value):w.reject(value)};
 /* An automatic save that is already running may have copied the document before the last keys. Whoever taps Save, Share or Back gets a fresh one. */
 function save(byHand=false){
  if(saving)return byHand?saving.catch(()=>{}).then(()=>save(true)):saving;if(!opened)return Promise.resolve();clearTimeout(timer);say('Saving…');const began=Date.now();
  return saving=(async()=>{
   // The bytes are copied: the editor's own Blob belongs to a frame that is gone after closing.
   const kind=OFFICE_SAVE_AS[ext].toLowerCase();let r,data;for(let i=0;i<2;i++){r=await send('document:save',{targetExt:OFFICE_SAVE_AS[ext]});data=r.file instanceof Blob?await r.file.arrayBuffer():new ArrayBuffer(0);if(officeFileWhole(data,kind))break;data=null}
   if(!data)throw Error('The editor returned a damaged file. Nothing was replaced. Keep this open and try Save again.');const fresh=new Blob([data],{type:r.file.type});
   if(target)await replaceFile(target,fresh,!made&&!saves);else{target=(await storeFile(isNew?file.path:officeCopyPath(file.path),fresh)).path;heldPaths.add(target);if(!isNew)toast('Saved as '+filename(target)+'. The '+ext+' file stays as it is.',true)}
   saves++;
   took=Date.now()-began;dirty=!!r.dirty;hand=byHand;if(settled)name.textContent=filename(target);say(dirty?'Not saved yet':rest());await refresh();if(dirty)later()
  })().catch(e=>{say('Not saved');toast(e.message);throw e}).finally(()=>saving=null)
 }
 const later=()=>{clearTimeout(timer);timer=setTimeout(()=>save().catch(()=>{}),Math.min(30000,Math.max(5000,took*8)))}; // Slow devices save less often.
 const listen=e=>{
  if(e.source!==frame.contentWindow||e.origin!==location.origin)return;const {id,type,payload={}}=e.data||{};
  if(type==='document:ready'&&!opened&&(!isNew||blank))load();
  else if(type==='document:opened'){opened=true;
   if(phoneDraft){
    offerFull??=setTimeout(()=>{if(!closed&&!bar&&wait.isConnected)wait.append(button('Show full editor',uncover,'secondary'))},20000)
   }else if(cover)setTimeout(uncover,20000);else wait.remove();
   d.dataset.opened='';say(rest());shareButton.disabled=false;addBar();answer(id,true,payload)}
  else if(type==='document:saved'||type==='document:state')answer(id,true,payload);
  else if(type==='document:dirty-changed'){dirty=!!payload.dirty;if(dirty){say('Not saved yet');later()}else if(!saving)say(rest())}
  else if(type==='document:save-requested')keep();
  else if(type==='document:error'){const error=Error(payload.message||'The editor could not open this file.');if(!opened){wait.replaceChildren(el('p','',error.message),button('Close',()=>shut(true),'primary'))}answer(id,false,error)}
 };
 /* The file counts as opened before the editor takes commands, on a slow phone by more than 15 seconds. Giving up would leave the computer's screen there. */
 function addBar(){if(closed||bar||!officeCommands[OFFICE_SAVE_AS[ext]])return;bar=officeBar(frame,OFFICE_SAVE_AS[ext],d,write||!!isNew);if(bar){d.append(bar);whenShown()}else setTimeout(addBar,250)}
 /* The editor calls itself open before it shows the document, and for a moment it is still the computer's screen. The paper stays until both are over. */
 function uncover(){clearTimeout(offerFull);if(wait.isConnected&&!wait.leaving){wait.leaving=true;wait.animate({opacity:[1,0]},{duration:calm.matches?1:220,fill:'forwards'}).finished.finally(()=>wait.remove())}}
 function whenShown(tries=0){if(closed||!wait.isConnected)return;const busy=[...frames(frame.contentWindow)].some(w=>{try{return [...w.document.querySelectorAll('.asc-loadmask,.loadmask,#loading-mask')].some(n=>n.checkVisibility())}catch{return false}});if(busy&&tries<80)setTimeout(()=>whenShown(tries+1),200);else setTimeout(uncover,150)}
 function* frames(w){yield w;for(let i=0;i<w.length;i++)yield* frames(w[i])}
 let loading=false;async function load(){if(loading)return;loading=true;try{const buffer=await (blank?await fetch(blank):await fileBlob(file)).arrayBuffer();if(/^(doc|xls|ppt)x$/.test(ext)&&!['504b','d0cf'].includes([...new Uint8Array(buffer,0,Math.min(2,buffer.byteLength))].map(x=>x.toString(16).padStart(2,'0')).join('')))throw Error('This file is damaged and cannot be opened.');await send('document:open-buffer',{fileName:file.name,buffer,readonly:false},[buffer])}catch(e){if(!opened&&!closed)wait.replaceChildren(el('p','',e.message),button('Close',()=>shut(true),'primary'))}}
 async function shut(force=false){
  /* The editor reports changes with a short delay, so ask before leaving: the last key may be younger than that. */
  if(!force&&opened&&!dirty){await new Promise(r=>setTimeout(r,250));dirty=dirty||await Promise.race([send('document:get-state').then(s=>!!s.dirty,()=>false),new Promise(r=>setTimeout(()=>r(false),3000))])}
  if(!force&&opened&&!settled&&(dirty||target)){const answer=await settle(true);if(!answer)return;force=answer==='discarded'}
  if(!force&&opened&&(dirty||saving)){try{await save(true)}catch{if(!await askFirst('Close without your last changes?','They could not be saved. Stay to try again or to save a copy.','Close anyway',true,'Stay'))return}}
  closed=true;clearTimeout(offerFull);if(saves&&settled&&!force)goodbye();bar?._stop();heldPaths.delete(target);touched(500);clearTimeout(timer);freeZoom();window.removeEventListener('message',listen);window.removeEventListener('beforeunload',leaving);document.removeEventListener('visibilitychange',hidden);frame.contentWindow.location.replace('about:blank');d.close();d.remove();if(target)refresh()
 }
 /* A new document is a draft until it was saved once: then it gets its name, or is thrown away. Until that, autosave keeps the draft in case the phone closes Folio. */
 function settle(leaving=false){return new Promise(resolve=>{
  if(document.querySelector('.name-sheet'))return resolve('');
  let done='';const usual=filename(file.path).slice(0,-ext.length-1),field=el('input');field.value=usual;field.setAttribute('aria-label','Name');field.autocomplete='off';field.enterKeyHint='done';field.onfocus=()=>field.select();
  const attempt=async job=>{yes.disabled=no.disabled=true;try{await job();sheet.close()}catch(e){toast(e.message);yes.disabled=no.disabled=false}};
  const yes=button('Save',()=>attempt(async()=>{
   for(let i=0;i<3&&(saving||dirty||!target);i++)await save(true);clearTimeout(timer);
   const typed=field.value.trim(),plain=typed.toLowerCase().endsWith('.'+ext)?typed.slice(0,-ext.length-1):typed,wanted=safeName((plain||usual)+'.'+ext);
   if(wanted!==filename(target)){const old=target,moved=await localManage(new URLSearchParams({action:'move',path:old,dest:old.slice(0,-filename(old).length)+wanted}));target=moved.path;heldPaths.add(target);heldPaths.delete(old)}
   settled=hand=true;made=false;saves=0;done='saved';name.textContent=filename(target);say(dirty?'Not saved yet':rest());if(dirty)later();await refresh()}),'primary');
  const no=button('Discard',()=>attempt(async()=>{clearTimeout(timer);await saving?.catch(()=>{});dirty=false;if(target)await localManage(new URLSearchParams({action:'trash',path:target}));done='discarded'}),'secondary');
  field.onkeydown=e=>{if(e.key==='Enter')yes.click()};
  const sheet=openSheet(leaving?'Keep this document?':'Name your document',field,el('p','muted','After this, Folio saves your changes automatically.'),yes,...(leaving?[no]:[]));sheet.classList.add('name-sheet');sheet.addEventListener('close',()=>resolve(done))
 })}
 const keep=()=>(settled?save(true):settle()).then(()=>{if(!closed)(editorInside(frame,OFFICE_SAVE_AS[ext])?.w||frame).focus()}).catch(()=>{});
 /* Leaving keeps the work without a question. The way back is offered instead. */
 function goodbye(){
  const path=target,back=made?async()=>{await localManage(new URLSearchParams({action:'trash',path}))}:async()=>{const v=(await fileVersions(path)).pop();if(v)await restoreVersion(path,v.modified)};
  setTimeout(()=>toast('Saved',true,async()=>{try{await back();await refresh();toast(made?'The new file is in the trash':'Your changes are undone',true)}catch(e){toast(e.message)}},made?'Discard':'Undo changes'),0)
 }
 const leaving=e=>{if(dirty&&opened)e.preventDefault()},hidden=()=>{if(document.hidden&&dirty&&opened)save().catch(()=>{})};
 const saveButton=button('Save',keep,'primary'),shareButton=button('Share',async()=>{try{if(!settled&&!await settle())return;if(dirty||saving)await save(true);const path=target||file.path,f=await localFile(path);shareDocument(f.blob,filename(path),path)}catch{}},'secondary');saveButton.disabled=shareButton.disabled=true;saveButton.classList.add('office-save');face();shareButton.classList.add('office-share');d._share=()=>shareButton.onclick();d._save=save;d._path=()=>target||file.path;
 const title=el('div','office-title');title.append(name,status);head.append(backButton(()=>shut(),'secondary'),title,shareButton,saveButton);
 wait.append(el('p','','Opening the editor…'),el('p','muted','The first time takes longer: about 45 MB are downloaded and kept on this device.'));
 if(phoneDraft)d.classList.add('phone-draft');
 if(cover){d.classList.add('has-cover');wait.prepend(cover)}
 d.setAttribute('aria-label','Office editor');frame.title='Office editor';d.append(head,frame,wait);d.addEventListener('cancel',e=>{e.preventDefault();shut()});
 window.addEventListener('message',listen);window.addEventListener('beforeunload',leaving);document.addEventListener('visibilitychange',hidden);
 const locale=/^de/i.test(navigator.language)?'de':'en';frame.src=OFFICE_EDITOR+'?'+new URLSearchParams({embed:'1',embedSave:'1',embedOrigin:location.origin,locale,...(isNew&&!blank?{new:isNew}:{})});
 const freeZoom=holdZoom(d);document.body.append(d);d._leaveForShare=()=>shut();d.showModal()
}
/* ONLYOFFICE's own logo, unchanged, to say where the editor comes from. It is their trademark: never use it for Folio itself. */
const officeMark=()=>{const n=el('p','office-mark muted','Made with ');for(const [kind,file] of [['on-light','logo_s'],['on-dark','logo-white_s']]){const i=el('img',kind);i.src='/office-editor/web-apps/apps/common/main/resources/img/about/'+file+'.svg';i.alt='ONLYOFFICE';i.width=109;i.height=20;n.append(i)}return n};
function newOfficeDocument(ext){const label=OFFICE_NEW.find(n=>n[0]===ext)[2],name=label+' '+new Date().toLocaleDateString('sv')+'.'+ext;return openOfficeEditor({name,path:(folder?folder+'/':'')+name},ext)}
function drawOfficeEditPicker(){
 title('Edit Office documents','Word, Excel and PowerPoint files, edited on this device. You can go back to the original for 30 days.');
 const fresh=el('div','buttons office-new');fresh.append(...OFFICE_NEW.map(([ext,label])=>button(label,()=>newOfficeDocument(ext),'secondary')));content.append(fresh);
 content.append(filePicker({types:Object.keys(OFFICE_SAVE_AS),note:'Word, Excel and PowerPoint',use:openOfficeEditor,take:async([f])=>{try{const r=await storeFile((folder?folder+'/':'')+safeName(f.name),f);await refresh();const saved=state.files.find(x=>x.path===r.path);if(saved)openOfficeEditor(saved)}catch(e){toast(e.message)}}}));
 const origin=el('p','muted office-origin','This editor is a changed version of ONLYOFFICE, © Ascensio System SIA. Free software under the AGPL-3.0, without warranty. ');for(const [label,href] of [['Notice','/office-editor/NOTICE'],['License','/office-editor/LICENSE'],['Source code','/SOURCE-CODE.txt']]){const a=el('a','',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';origin.append(a,' ')}const mark=officeMark();mark.classList.add('office-mark-first');content.append(mark,origin)
}
