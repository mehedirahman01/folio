/* In-app removable Office WASM module. No separate native installation. */
async function installPack(){
 if(!await askFirst('Download Office conversion?','About 75 MB. It is kept in Folio on this device and then works without internet. No other app is installed.','Download'))throw Error('Download cancelled');
 return request('/workspace-api/office-pack?action=install');
}
/* Every entry says the same things in the same order: its name, one sentence that begins with what it does, its size, one button. */
const EXTRA_TOOLS=[['office','Office conversion','Turn Word, Excel and PowerPoint files into PDF.','file'],['advanced','More PDF tools','Turn PDFs into Word, e-books into PDF, and straighten scans.','layers'],['ocr','Text recognition','Make scans searchable, in English, German and Bangla.','text'],['photo','Photo tools','Make official photos and remove backgrounds.','person']];
function extraRow(ico,name,does,note='',action=null){
 const row=el('div','extra-row'),text=el('div','extra-text');text.append(el('strong','',name),el('p','',does));
 if(note||action){const low=el('div','extra-low');low.append(el('small','muted',note));if(action)low.append(action);text.append(low)}
 row.append(icon(ico),text);return row
}
function drawModuleManager(){
 title('Extra tools','Larger tools that you download only when you want them.');
 const holder=el('div','extra-tools');content.append(holder);
 const group=(name,...rows)=>{const box=el('div','panel extra-list');box.append(...rows);holder.append(el('h2','',name),box)};
 const display=async()=>{
  if(!holder.childElementCount)holder.append(el('p','muted','One moment…'));
  try{
   const rows=await Promise.all(EXTRA_TOOLS.map(async([id,name,does,ico])=>{
    const data=id==='office'?await packStatus():await extraStatus(id),there=data.installed,none=data.available===false,space=data.bytes?size(data.bytes):'';
    const change=button(there?'Remove':'Download',async()=>{
     if(there&&!await askFirst('Remove '+name+'?','Your documents stay. You can download it again at any time.','Remove'))return;
     change.disabled=true;change.textContent=there?'Removing…':'Downloading…';
     try{if(there)await request('/workspace-api/'+id+'-pack?action=remove');else if(id==='office')await installPack();else await extraInstall(id);toast(there?'Removed':'Ready to use',true)}catch(e){toast(e.message)}display()
    },'secondary');change.setAttribute('aria-label',(there?'Remove ':'Download ')+name);
    return extraRow(ico,name,does,none?'Not available here':[space,there?'Ready':''].filter(Boolean).join(' · '),none?null:change)
   }));
   if(!holder.isConnected)return;holder.replaceChildren();
   group('Download when needed',...rows);
   group('Already in Folio',extraRow('folder','Files','Keep, preview and search your documents.'),extraRow('grid','PDF tools','Merge, edit, convert and shrink PDFs.',state.engine?'':'Not available here'));
   const go=button('',()=>show('connect'),'line-row'),text=el('span');text.append(el('strong','','Offline & install'),el('small','muted','Use Folio without internet, or put it on your home screen.'));go.append(icon('devices'),text,icon('next','ic go'));const box=el('div','panel line-rows');box.append(go);holder.append(box);
  }catch(e){if(holder.isConnected)holder.replaceChildren(el('p','muted',e.message),button('Try again',display))}
 };display();
}
async function officeFile(f){
 const r=await fetch('/workspace-api/file?path='+encodeURIComponent(f.path));if(!r.ok)throw Error('File unavailable');return new File([await r.blob()],f.name);
}
async function convertSave(f,b){
 const label=b.textContent;b.disabled=true;
 try{
  const blob=await officeBytes(await officeFile(f),message=>b.textContent=message);
  const target=f.path.replace(/\.[^.]+$/,'.pdf');
  const r=await request('/workspace-api/import?path='+encodeURIComponent(target),blob);await refresh();toast('Saved '+r.path,true);
  if(b.isConnected)b.parentNode.append(button('Open converted PDF',()=>{const v=state.files.find(x=>x.path===r.path);if(v)openPreview(v)},'secondary'));
 }catch(e){toast(e.message)}finally{b.disabled=false;b.textContent=label}
}
async function renderedOffice(f,gen,b){
 b.disabled=true;
 try{
  const blob=await officeBytes(await officeFile(f),message=>b.textContent=message);
  const data=new Uint8Array(await blob.arrayBuffer());if(gen!==previewGeneration)return;
  const m=await pdfModule();if(gen!==previewGeneration)return;
  if(pdfTask){await pdfTask.destroy().catch(()=>{});pdfTask=null;pdfDoc=null}
  const task=m.getDocument({data,cMapUrl:'/pdfjs-viewer/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdfjs-viewer/standard_fonts/',wasmUrl:'/pdfjs-viewer/wasm/',iccUrl:'/pdfjs-viewer/iccs/',isEvalSupported:false,enableXfa:false});
  pdfTask=task;const doc=await task.promise;if(gen!==previewGeneration)return;pdfDoc=doc;$('#preview-meta').textContent=f.path+' · Rendered Office preview';await showPages(doc,gen);
 }catch(e){if(gen===previewGeneration)toast(e.message)}finally{b.disabled=false;b.textContent='Rendered preview'}
}
async function attachOfficeActions(f,gen,node){
 if(!OFFICE_CONVERT_TYPES.has(extension(f)))return;node.append(el('p','muted','Checking Office engine…'));
 try{const data=await packStatus();if(gen!==previewGeneration||!node.isConnected)return;node.replaceChildren();
  if(!data.installed){node.append(button('Download Office conversion',async()=>{try{await installPack();if(gen===previewGeneration)attachOfficeActions(f,gen,node)}catch(e){toast(e.message)}},'primary'));return}
  const preview=button('Rendered preview',()=>renderedOffice(f,gen,preview),'secondary'),save=button('Save as PDF',()=>convertSave(f,save),'primary');node.append(preview,save,el('p','muted','Processed locally. Original document is unchanged.'));
 }catch(e){if(gen===previewGeneration)node.replaceChildren(el('p','muted',e.message))}
}
function drawOfficeConverter(){openTool('to-pdf','Convert to PDF')}
