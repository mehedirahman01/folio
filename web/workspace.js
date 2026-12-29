/* Safe document previews and contextual file actions. */
const OFFICE_TYPES=new Set(['docx','doc','odt','rtf','xlsx','xlsm','xls','ods','csv','pptx','ppt','odp']);
const OFFICE_PREVIEW_TYPES=new Set(['docx','xlsx','pptx','csv','txt']);
const IMAGE_TYPES=new Set(['png','jpg','jpeg','webp','gif','bmp','heic','heif']);
const extension=f=>f.name.split('.').pop().toLowerCase();
const fileURL=f=>'/workspace-api/file?path='+encodeURIComponent(f.path);
function relevant(f){
 const ext=extension(f);
 if(ext==='pdf')return f.size>10*1024*1024?['compress-pdf','edit-pdf','ocr-pdf']:['edit-pdf','sign-pdf','compress-pdf','organize-pdf'];
 if(IMAGE_TYPES.has(ext))return ['image-to-pdf'];
 if(wayToPdf(f.name))return ['to-pdf'];
 return [];
}
function runSuggested(id,f){closePreview();const t=tools.find(t=>t[0]===id);if(!t)return;if(f&&(extension(f)==='pdf'?!['image-to-pdf','to-pdf'].includes(toolTarget(id)):wayToPdf(f.name)&&['image-to-pdf','to-pdf'].includes(toolTarget(id)))){openFileTool(f,id,t[1]);return}openTool(id,t[1])}
let docView='grid',trashMode=false,previewFile=null,pdfTask=null,pdfDoc=null,renderTask=null,pageNumber=1,zoomScale=1,previewGeneration=0,downloadedImage=null;
try{docView=localStorage.getItem('folio-doc-view')==='list'?'list':'grid'}catch{}
let pdfPromise;
function pdfModule(){return pdfPromise??=import('/pdfjs-viewer/pdf.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc='/pdfjs-viewer/pdf.worker.mjs';return m})}
/* Phone and Retina screens pack 2 or 3 dots into each layout pixel, so pages are drawn that much larger and shown at
   normal size. The limit keeps a canvas below what iPhones allow. */
const screenDots=()=>Math.min(3,Math.max(1,devicePixelRatio||1));
function sharpViewport(page,scale,canvas){
 const v=page.getViewport({scale}),k=Math.min(screenDots(),Math.sqrt(14e6/(v.width*v.height))),big=page.getViewport({scale:scale*k});
 canvas.width=Math.max(1,Math.ceil(big.width));canvas.height=Math.max(1,Math.ceil(big.height));canvas.style.width=Math.ceil(v.width)+'px';return big
}
/* f is a library entry, or an unsaved file that carries its own blob (tool inputs and results). */
async function fileBlob(f){if(f.blob)return f.blob;const r=await fetch(fileURL(f));if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Document unavailable');return r.blob()}
/* One Share button for every document. A finished file that is not saved yet can be shared too. */
let sharePreset=null;
function shareDocument(blob,name,path='',taken){
 const rows=el('div','line-list');let d;const shut=()=>d.close(),choice=(ico,label,note,run)=>rows.append(lineRow(ico,label,note,run));
 if(canShareFiles())choice('share','Send with an app','WhatsApp, Mail, AirDrop and others on this device',async()=>{shut();if(await shareBlob(blob,name))taken?.()});
 const page=tab=>async()=>{shut();if(previewDialog().open)closePreview();await document.querySelector('.office-editor')?._leaveForShare();sharePreset={tab,file:path?null:new File([blob],safeName(name),{type:blob.type}),path};taken?.();show('send')};
 choice('user','Send to a Folio user','End-to-end encrypted, to another account',page(2));
 choice('link','Encrypted link','Opens without an account, for up to 48 hours',page(1));
 choice('cloud','Google Drive link','For big files. Google can open them',page(0));
 const head=el('div','sheet-file'),text=el('span');text.append(nameLine(name),el('small','muted',size(blob.size)));head.append(paper({name,path:path||name,size:blob.size,modified:0,blob}),text);d=openSheet('Share',head,rows);d.classList.add('share-panel')
}
function previewUnsaved(blob,name,actions=[],password=''){return openPreview({name,path:name,size:blob.size,blob,actions,password})}
const canShareFiles=()=>{try{return !!navigator.canShare?.({files:[new File(['x'],'x.txt',{type:'text/plain'})]})}catch{return false}};
/* Gives true once the file was handed over, not when the person cancelled. */
async function shareBlob(blob,name){try{await navigator.share({files:[new File([blob],name,{type:blob.type||'application/octet-stream'})],title:name});return true}catch(e){if(e.name!=='AbortError')toast('Sharing is not available for this file. Use Download instead.')}}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
/* Small picture of the first page, or of the image itself. Leaves the icon in place if it cannot be drawn. */
async function fillThumb(tile,blob,name,password='',box=[104,136]){
 const ext=extension({name});let task;
 try{
  if(IMAGE_TYPES.has(ext)){const url=URL.createObjectURL(blob),img=el('img');img.alt='';img.onload=()=>{tile.replaceChildren(img);URL.revokeObjectURL(url)};img.onerror=()=>URL.revokeObjectURL(url);img.src=url;return}
  if(ext!=='pdf'||blob.size>30*1024*1024)return;
  task=await loadPdf({blob,password});const page=await (await task.promise).getPage(1),v=page.getViewport({scale:1}),cv=el('canvas'),vp=sharpViewport(page,Math.min(box[0]/v.width,box[1]/v.height),cv);
  await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;tile.replaceChildren(cv)
 }catch{}finally{if(task)task.destroy().catch(()=>{})}
}
async function loadPdf(f){
 const m=await pdfModule();
 const data=new Uint8Array(await (await fileBlob(f)).arrayBuffer());
 const task=m.getDocument({data,...(f.password?{password:f.password}:{}),cMapUrl:'/pdfjs-viewer/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs-viewer/standard_fonts/',wasmUrl:'/pdfjs-viewer/wasm/',iccUrl:'/pdfjs-viewer/iccs/',isEvalSupported:false,enableXfa:false,disableFontFace:false});task.promise.catch(()=>{});return task; // Closed before it was read: no fault.
}
function cleanupPreview(){previewGeneration++;if(renderTask){try{renderTask.cancel()}catch{}renderTask=null}if(pdfTask){pdfTask.destroy().catch(()=>{});pdfTask=null}pdfDoc=null;leaves.end();if(downloadedImage){URL.revokeObjectURL(downloadedImage);downloadedImage=null}previewFile=null}
/* Something else follows, so the file doesn't return to its place first. */
function closePreview(){const d=previewDialog();if(!d?.open)return;if(reader.on)reader.leave({},true);else d.close()}
function previewDialog(){return document.querySelector('#document-preview')}
/* What the preview shows in place of pages: text, a table or a message. */
function stageShow(node){if(reader.on)reader.body(node);else $('#preview-stage').replaceChildren(node)}
async function showPages(doc,gen){
 pageNumber=previewFile?.blob?1:Math.max(1,Math.min(doc.numPages,Number(localStorage.getItem('folio-page:'+previewFile?.path))||1));$('#preview-controls').hidden=false;
 const thumbs=$('#preview-thumbs');thumbs.replaceChildren();const first=leaves.lay(doc,pageNumber);await first;if(gen===previewGeneration&&!phone.matches)leaves.thumbs(thumbs,76,n=>leaves.go(n))
}
function showOfficePreview(data){
 const body=el('div','office-preview');body.append(el('p','preview-note',data.note));
 for(const section of data.sections){const card=el('section','office-sheet');card.append(el('h3','',section.title));
  if(section.rows){const scroller=el('div','table-scroll'),table=el('table');section.rows.forEach((r,i)=>{const tr=el('tr');tr.append(el('th','',String(i+1)));r.forEach(v=>tr.append(el('td','',v)));table.append(tr)});scroller.append(table);card.append(scroller)}
  else{for(const text of section.lines||[])if(text)card.append(el('p','',text));if(!section.lines?.some(Boolean))card.append(el('p','muted','No text here.'))}body.append(card)
 }stageShow(body);
}
async function openPreview(f){
 if(previewDialog().open)closePreview();cleanupPreview();previewFile=f;const gen=previewGeneration,ext=extension(f),d=previewDialog();
 $('#preview-name').textContent=f.name;$('#preview-meta').textContent=(f.blob?'Not saved yet':f.path)+' · '+size(f.size);
 $('#preview-actions').replaceChildren();d.classList.toggle('is-file',!f.blob);$('#preview-thumbs').replaceChildren();$('#preview-controls').hidden=true;const small=phone.matches,box=openedFrom;
 if(small){openedFrom=null;reader.enter(f,box)}else{const wait=f.path&&!f.blob?paper(f):el('p','muted','Loading document…');if(!f.blob)wait.classList.add('stage-paper');$('#preview-stage').replaceChildren(wait)}
 const actions=$('#preview-actions');
 if(small){/* the lens has them */}else if(f.blob){for(const [label,fn,cls] of f.actions)actions.append(button(label,fn,cls))}else{
 actions.append(el('h3','','Suggested actions'));
 for(const id of relevant(f)){const t=tools.find(t=>t[0]===id);if(t){const b=button(t[1],()=>runSuggested(id,f),'secondary');b.prepend(icon(t[3]));actions.append(b)}}
 if(IMAGE_TYPES.has(ext))actions.append(button('Edit photo',()=>{closePreview();openPhotoEditor(f)},'primary'),button('Official photo',()=>{closePreview();openOfficialPhoto(f)},'secondary'));
 if(OFFICE_TYPES.has(ext)){actions.append(button('Edit',()=>{closePreview();openOfficeEditor(f,'',null,true)},'primary'));const optional=el('div','optional-office-actions');actions.append(optional);attachOfficeActions(f,gen,optional)}
 actions.append(el('h3','','Manage file'));actions.append(button('Share',async()=>{try{shareDocument(await fileBlob(f),f.name,f.path)}catch(e){toast(e.message)}},'secondary'),button('Download',()=>downloadFile(f)),button('Rename',()=>managePrompt(f,'rename')),button('Move to folder',()=>managePrompt(f,'move')),button('Duplicate',()=>manageFile(f,'duplicate')),...(f.versions?[button('Earlier versions',()=>{closePreview();versionSheet(f)})]:[]),button('Move to trash',()=>{closePreview();trashFile(f)},'secondary danger'));
 }
 if(!small)d.showModal();if(matchMedia('(hover:none)').matches)$('#preview-close').blur(); // An iPhone draws the keyboard's ring around it.
 try{
 if(ext==='pdf'){
   const task=await loadPdf(f);if(gen!==previewGeneration){await task.destroy();return}pdfTask=task;task.onPassword=async(update,reason)=>{const p=await askText('This PDF is protected',reason===2?'That password did not work. Try again.':'Enter its password to open it.','Open',{type:'password',label:'Password'});if(p===null)update(Error('This PDF is protected. Open it again to enter the password.'));else update(p)};pdfDoc=await task.promise;if(gen!==previewGeneration)return;
   await showPages(pdfDoc,gen);return
 }
 if(SHEET_TYPES.has(ext)){const book=await openWorkbook(await fileBlob(f));if(gen!==previewGeneration)return;const table=reader.on?el('div'):$('#preview-stage');if(reader.on)await reader.body(table);await showWorkbook(table,book);return}
 if(OFFICE_PREVIEW_TYPES.has(ext)){const data=await browserOfficePreview({path:f.path,blob:await fileBlob(f)});await moving?.finished.catch(()=>{});if(gen!==previewGeneration)return;showOfficePreview(data);return}
 if(IMAGE_TYPES.has(ext)){const blob=await fileBlob(f);if(gen!==previewGeneration)return;downloadedImage=URL.createObjectURL(blob);const image=el('img','image-preview');image.alt=f.name;image.src=downloadedImage;
  try{await image.decode()}catch{if(gen===previewGeneration)stageShow(el('p','muted','This browser cannot show this image format. You can still download it.'));return}
  if(gen!==previewGeneration)return;if(reader.on)leaves.picture(image,image.naturalWidth,image.naturalHeight);else $('#preview-stage').replaceChildren(image);return}
 if(OFFICE_CONVERT_TYPES.has(ext)){stageShow(el('p','muted','Folio cannot show .'+ext+' files directly. Turn it into a PDF to read it here.'));return}
 stageShow(el('p','muted','Preview unavailable for this format. Download the file or open it in a compatible editor.'));
 }catch(e){if(gen===previewGeneration)stageShow(el('p','muted',e.message||'Preview unavailable.'))}
}
async function manageFile(f,action,dest=''){
 try{const data=await request('/workspace-api/manage?'+new URLSearchParams({action,path:f.path,dest}));
 if(action==='move'&&favs.has(f.path)){favs.delete(f.path);favs.add(data.path);localStorage.setItem('folio-favorites',JSON.stringify([...favs]))}
 closePreview();await refresh();toast(action==='trash'?'Moved to trash':action==='duplicate'?'Created '+data.path:'Saved '+data.path,true)
 }catch(e){toast(e.message)}
}
/* Deleting from the list needs no question: the document goes to the trash and one press brings it back. */
async function trashFile(f){
 try{const {id}=await request('/workspace-api/manage?'+new URLSearchParams({action:'trash',path:f.path}));await refresh();toast('Deleted '+f.name,true,async()=>{try{await request('/workspace-api/manage?'+new URLSearchParams({action:'restore',id}));await refresh();toast('Restored '+f.name,true)}catch(e){toast(e.message)}})}catch(e){toast(e.message)}
}
function managePrompt(f,mode){
 const d=$('#manage-dialog'),field=$('#manage-fields');field.replaceChildren();$('#manage-title').textContent=mode==='rename'?'Rename document':'Move document';
 let input;
 if(mode==='rename'){input=el('input');input.value=f.name;input.setAttribute('aria-label','New filename')}
 else{input=el('select');input.setAttribute('aria-label','Destination folder');for(const path of ['',...state.folders]){const opt=el('option','',path||'All files');opt.value=path;input.append(opt)}input.value=f.path.split('/').slice(0,-1).join('/')}
 field.append(input);$('#manage-confirm').onclick=async()=>{let value=input.value.trim();if(mode==='rename'&&(!value||/[\\/]/.test(value))){toast('Enter a single file name');return}if(mode==='rename'&&value.split('.').pop().toLowerCase()!==extension(f)&&!await askFirst('Change the kind of file?','The ending “.'+extension(f)+'” tells other programs how to open it. With another ending it may not open any more.','Change it'))return;
 const dest=mode==='rename'?[...f.path.split('/').slice(0,-1),value].join('/'):[value,f.name].filter(Boolean).join('/');d.close();manageFile(f,'move',dest)};
 d.showModal();input.focus();if(mode==='rename')input.select();
}
async function purge(id,question){if(!await askFirst('Delete for good?',question,'Delete',true))return;try{await request('/workspace-api/manage?'+new URLSearchParams({action:'purge',id}));showTrash()}catch(e){toast(e.message)}}
async function showTrash(){
 trashMode=true;content.replaceChildren();title('Trash','Restore deleted documents, or delete them for good to free storage.');content.append(button('Back to documents',()=>{trashMode=false;render()},'secondary'));
 try{const r=await fetch('/workspace-api/trash');const items=await r.json();if(!trashMode||current!=='library'||filter)return;if(!r.ok)throw Error(items.error);const panel=el('div','panel trash-panel');
 if(!items.length)panel.append(el('p','muted','Trash is empty.'));
 else content.append(button('Empty trash',()=>purge('','All '+items.length+' document'+(items.length===1?'':'s')+' in the trash. This cannot be undone.'),'secondary danger'));
 for(const item of items){const row=el('div','file-row'),info=el('div','file-info');info.append(el('strong','',item.path),el('small','',size(item.size)));row.append(info,button('Restore',async()=>{try{const result=await request('/workspace-api/manage?'+new URLSearchParams({action:'restore',id:item.id}));toast('Restored '+result.path,true);await refresh();showTrash()}catch(e){toast(e.message)}}),button('Delete',()=>purge(item.id,'“'+item.path+'” cannot be brought back after this.'),'secondary danger'));panel.append(row)}content.append(panel)
 }catch(e){toast(e.message)}
}
document.addEventListener('DOMContentLoaded',()=>{
 const d=previewDialog();d.addEventListener('close',()=>{if(!d.open){delete d.dataset.moved;cleanupPreview()}});$('#preview-close').onclick=()=>leaveFile();$('#manage-cancel').onclick=()=>$('#manage-dialog').close();
 $('#prev-page').onclick=()=>leaves.go(pageNumber-1);$('#next-page').onclick=()=>leaves.go(pageNumber+1);
 $('#zoom-out').onclick=()=>leaves.zoom(zoomScale-.25);$('#zoom-in').onclick=()=>leaves.zoom(zoomScale+.25);
});
