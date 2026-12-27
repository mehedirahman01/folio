/* In-app removable Office WASM module. No separate native installation. */
async function installPack(){
 if(!confirm('Download the Office conversion engine to this browser (about 75 MiB)? No separate app is installed.'))throw Error('Installation cancelled.');
 return request('/workspace-api/office-pack?action=install');
}
function moduleBadge(value,kind=''){return el('span','module-badge '+kind,value)}
function moduleRow(ico,name,desc,badge){
 const row=el('div','module-row'),info=el('div','module-info'),mark=icon(ico,'module-icon ic');
 info.append(el('strong','',name),el('p','muted',desc));row.append(mark,info,badge);return row;
}
function drawModuleManager(){
 title('Modules','Manage optional capabilities without leaving Folio.');
 const holder=el('div','module-list');content.append(holder);
 const display=async()=>{
  holder.replaceChildren(el('p','muted','Checking modules…'));
  try{
   const data=await packStatus();if(!holder.isConnected)return;holder.replaceChildren();
   const core=el('div','panel module-group');core.append(moduleRow('folder','Document workspace','Library, previews and tool discovery.',moduleBadge('Included')),moduleRow('file','PDF processing','Merge, edit, convert and compress on this device.',moduleBadge(state.engine?'Installed':'Not installed')));holder.append(core);
   const item=el('div','panel module-group');item.append(moduleRow('grid','Office conversion','Local Word, Excel and PowerPoint conversion and rendered previews.',moduleBadge(data.available===false?'Unavailable':data.installed?'Installed':'Not installed')));
   item.append(el('p','path','Engine size: '+size(data.bytes)+' · No separate application required.'));
   const controls=el('div','buttons module-controls');
   const change=button(data.installed?'Remove module':'Download module',async()=>{
    if(data.installed&&!confirm('Remove the Office conversion assets from this Folio installation? Your documents and basic previews are kept. You can reinstall later.'))return;
    change.disabled=true;change.textContent=data.installed?'Removing…':'Downloading…';
    try{if(data.installed)await request('/workspace-api/office-pack?action=remove');else await installPack();toast(data.installed?'Module removed':'Module installed',true);display()}catch(e){toast(e.message);display()}
   },data.installed?'secondary':'primary');change.disabled=data.available===false;controls.append(change);if(data.installed)controls.append(button('Convert documents',()=>openTool('to-pdf','Convert to PDF'),'primary'));item.append(controls);holder.append(item);
   for(const [id,name,desc] of [['advanced','Advanced PDF engine','PDF to Word, e-books to PDF and straight scans · about 52 MB download'],['ocr','Text recognition','Searchable PDFs from scans in English, German and Bangla'],['photo','Photo engine','Official photos and background removal · about 38 MB. Loads by itself when you first use it']]){const state=await extraStatus(id);if(!holder.isConnected)return;const addon=el('div','panel module-group');addon.append(moduleRow('grid',name,desc,moduleBadge(state.available===false?'Unavailable':state.installed?'Installed':'Not installed')));const b=button(state.installed?'Remove module':'Download module',async()=>{if(state.installed&&!confirm('Remove optional module assets? Your documents are kept.'))return;b.disabled=true;b.textContent=state.installed?'Removing…':'Downloading…';try{if(state.installed)await request('/workspace-api/'+id+'-pack?action=remove');else await extraInstall(id);toast('Module updated',true);display()}catch(e){toast(e.message);display()}},state.installed?'secondary':'primary');addon.append(b);b.disabled=state.available===false;holder.append(addon)}
   const companion=el('div','panel module-group');companion.append(moduleRow('devices','Offline readiness','Prepare core tools and export workspace backups.',moduleBadge('Optional setup')),button('Offline & install',()=>show('connect')));holder.append(companion);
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
  pdfTask=task;const doc=await task.promise;if(gen!==previewGeneration)return;pdfDoc=doc;pageNumber=1;zoomScale=1;$('#preview-controls').hidden=false;$('#preview-meta').textContent=f.path+' · Rendered Office preview';await paintPage();if(gen===previewGeneration)renderThumbs(doc,gen);
 }catch(e){if(gen===previewGeneration)toast(e.message)}finally{b.disabled=false;b.textContent='Rendered preview'}
}
async function attachOfficeActions(f,gen,node){
 if(!OFFICE_CONVERT_TYPES.has(extension(f)))return;node.append(el('p','muted','Checking Office engine…'));
 try{const data=await packStatus();if(gen!==previewGeneration||!node.isConnected)return;node.replaceChildren();
  if(!data.installed){node.append(button('Download Office module',async()=>{try{await installPack();if(gen===previewGeneration)attachOfficeActions(f,gen,node)}catch(e){toast(e.message)}},'primary'));return}
  const preview=button('Rendered preview',()=>renderedOffice(f,gen,preview),'secondary'),save=button('Save as PDF',()=>convertSave(f,save),'primary');node.append(preview,save,el('p','muted','Processed locally. Original document is unchanged.'));
 }catch(e){if(gen===previewGeneration)node.replaceChildren(el('p','muted',e.message))}
}
function drawOfficeConverter(){openTool('to-pdf','Convert to PDF')}
