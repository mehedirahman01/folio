/* Only in the desktop app, after all other scripts: engines lie on the computer, files come from there and go back there. */
const native=(command,data,options)=>window.__TAURI_INTERNALS__.invoke(command,data,options);
packState=async id=>{const p=(await catalog()).packs[id];return p?{installed:true,available:true,bytes:p.bytes}:{installed:false,available:false,bytes:0}};
installBrowserPack=removeBrowserPack=packState;
const nameInHex=n=>[...new TextEncoder().encode(n)].map(b=>b.toString(16).padStart(2,'0')).join('');
/* ---- files of this computer. Folio keeps its own copy; "link" on it is the number the app gave the original, and saving goes to both. ---- */
const setLink=(path,link)=>tx(['files'],'readwrite',async t=>{const s=t.objectStore('files'),x=await reqResult(s.get(path));if(x)await reqResult(s.put({...x,link}))});
const linkOf=async path=>(await getStore('files',path))?.link;
const plainReplace=replaceFile,plainRestore=restoreVersion,asking=new Set();
async function takeFile({id,name,changed}){
 const known=(await listStore('files')).find(x=>x.link===id);if(known&&!changed)return known.path;
 const blob=new Blob([await native('read',{id})],{type:/\.pdf$/i.test(name)?'application/pdf':''});
 if(known){await plainReplace(known.path,blob,true);return known.path} // Changed by another program: Folio's version so far stays under "Earlier versions".
 const {path}=await storeFile(safeName(name),blob);await setLink(path,id);return path
}
async function takeFiles(list,bad=[]){
 const paths=[];for(const f of list)try{paths.push(await takeFile(f))}catch(e){bad.push(f.name+': '+(e.message||e))}
 await refresh();for(const text of bad)toast(text);if(!paths.length)return;
 /* Someone who only looks at a file loses nothing when the next one takes its place. */
 const open=document.querySelectorAll('dialog[open]');if(open.length===1&&open[0].id==='document-preview'&&!outputs.length)closePreview();
 const f=state.files.find(x=>x.path===paths[0]);if(paths.length>1||!f||document.querySelector('dialog[open]')||!screen.hidden){toast(paths.length===1?'Added '+paths[0]:paths.length+' files added',true);if(paths.length>1&&screen.hidden&&!document.querySelector('dialog[open]'))show('library');return}
 if(OFFICE_SAVE_AS[extension(f)])openOfficeEditor(f);else openFile(f)
}
const openFromComputer=async()=>takeFiles(await native('choose'));
/* One after the other: two files opened quickly must not both look for the same free name. */
let taking=Promise.resolve();const takeArrived=()=>taking=taking.then(async()=>takeFiles(...await native('arrived'))).catch(e=>toast(e.message||String(e)));
const bytesOf=async blob=>new Uint8Array(await blob.arrayBuffer());
const saveToComputer=async(name,blob)=>native('save',await bytesOf(blob),{headers:{name:nameInHex(name)}});
/* Errors don't undo the saving in Folio: the work is safe there, and the message says what is missing. */
async function writeBack(path,blob,over=false){
 const id=await linkOf(path);if(!id||asking.has(id))return;const name=filename(path);
 try{
  const said=await native('update',await bytesOf(blob),{headers:{id:String(id),over:over?'yes':'no'}});
  if(said==='gone'){await setLink(path,undefined);toast('The original of “'+name+'” was moved or deleted. Your changes are saved in Folio.')}
  if(said==='changed'){
   asking.add(id);const now=async()=>(await localFile(path)).blob;
   const d=openSheet('Changed in another program',el('p','','“'+name+'” on this computer is newer than the version you opened here. Your changes are safe in Folio.'),
    button('Save mine as a copy',async()=>{d.close();try{const copy=await saveToComputer(name,await now());if(copy)await setLink(path,copy)}catch(e){toast(e.message||String(e))}},'primary'),
    button('Replace the other version',async()=>{asking.delete(id);d.close();await writeBack(path,await now(),true)},'secondary'));d.classList.add('ask-sheet');d.addEventListener('close',()=>asking.delete(id))}
 }catch(e){toast('“'+name+'” is saved in Folio, but not in its original place: '+(e.message||e))}
}
replaceFile=async(p,blob,keep)=>{const r=await plainReplace(p,blob,keep);await writeBack(p,blob);return r};
restoreVersion=async(p,modified)=>{const r=await plainRestore(p,modified);await writeBack(p,(await localFile(p)).blob);return r};
/* Every "Download" asks where to save: there is no download list in an app. */
const plainClick=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
 if(!this.download||!this.href.startsWith('blob:'))return plainClick.call(this);const name=this.download;
 originalFetch(this.href).then(r=>r.blob()).then(b=>saveToComputer(name,b)).then(id=>{if(id)toast('Saved '+name,true)}).catch(e=>toast(e.message||String(e)))
};
/* ---- menus and closing ---- */
const openEditor=()=>document.querySelector('.office-editor');
async function saveCopy(){
 const d=openEditor();if(d){await d._save(true);return downloadFile({path:d._path()})}
 if(outputs.length)return $('#download-output').click();
 toast('Open a file first.')
}
/* Pages go to the printer as pictures, about 200 dots per inch: the three systems' web views print a PDF differently or not at all. They stay in the page until the next printing, because nobody tells when the print window is done. */
let printing=false,printURLs=[];
async function printPages(file,name){
 const ext=extension({name}),pages=el('div');pages.id='print-pages';const urls=[],add=async canvas=>{const url=URL.createObjectURL(await canvasBlob(canvas,'image/jpeg',.92)),img=el('img');urls.push(url);img.alt='';img.src=url;await img.decode();pages.append(img)};
 try{
  if(IMAGE_TYPES.has(ext)){const b=await photoBitmap(new File([file],name,{type:file.type})),c=el('canvas'),k=Math.min(1,4096/Math.max(b.width,b.height));c.width=b.width*k;c.height=b.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);await add(c)}
  else{const pdf=ext==='pdf'?file:OFFICE_CONVERT_TYPES.has(ext)?await officeBytes(new File([file],name),t=>toast(t)):null;if(!pdf)throw Error('Folio cannot print this kind of file. Turn it into a PDF first.');await rasterPages(pdf,'',200/72,add)}
 }catch(e){urls.forEach(u=>URL.revokeObjectURL(u));throw e?.name==='PasswordException'?Error('This PDF is protected. Remove its password first, then print it.'):e}
 document.querySelector('#print-pages')?.remove();printURLs.forEach(u=>URL.revokeObjectURL(u));printURLs=urls;document.body.append(pages);await native('print')
}
async function printOpen(){
 if(printing)return;printing=true;
 try{
  const d=openEditor(),shown=document.querySelector('#document-preview').open&&previewFile;let f=shown;
  if(d){await d._save(true);f=await localFile(d._path());f={name:filename(d._path()),blob:f.blob}}
  else if(!f&&outputs.length)f=outputs.find(o=>/\.pdf$/i.test(o.name))||outputs[0];
  if(!f)return toast('Open a file first.');toast('Preparing the pages…');await printPages(await fileBlob(f),f.name);toastBox.hidden=true
 }finally{printing=false}
}
const paper4print=new CSSStyleSheet();paper4print.replaceSync('#print-pages{display:none}@page{margin:0}@media print{html,body{display:block!important;height:auto!important;min-height:0!important;overflow:visible!important;margin:0!important;padding:0!important;background:#fff!important}body>*{display:none!important}body>#print-pages{display:block!important}#print-pages img{display:block;width:100vw;height:99.5vh;object-fit:contain;break-after:page}#print-pages img:last-child{break-after:auto}}');
document.adoptedStyleSheets=[...document.adoptedStyleSheets,paper4print];
async function mayClose(){
 const d=openEditor();if(d?._save)await d._save(true);
 if(outputs.length||asking.size)return false;
 return !(editModes.some(m=>m[0]===active)&&!screen.hidden&&!frame.hidden&&!editDone&&await editTouched().catch(()=>true))
}
let closing=false;
async function closeFolio(){
 await native('leave',{now:false});if(closing)return;closing=true;
 try{let fine=false;try{fine=await mayClose()}catch{}if(fine)return await native('leave',{now:true});
  const d=openSheet('Close without saving?',el('p','muted','Something you made or changed is not saved yet.'),button('Stay',()=>d.close(),'primary'),button('Close Folio',()=>native('leave',{now:true}),'secondary'));d.classList.add('ask-sheet')
 }finally{closing=false}
}
/* Signing in and connecting Drive happen in the person's own browser; the answer comes back here. Links for other people lead to the website. */
siteAddress='https://foliospace.pages.dev';
async function takeReturned(){
 const text=await native('returned');if(!text)return;const p=new URLSearchParams(text);
 if(p.get('state').startsWith('drive.'))await driveAnswer(p);else await googleAnswer(p);
 await afterSignIn(!p.get('state').startsWith('drive.'),p.get('state').startsWith('drive.'));autoSync();render()
}
const desktopMenus={};
window.desktopMenu=what=>{
 const run={returned:takeReturned,open:openFromComputer,arrived:takeArrived,close:closeFolio,copy:saveCopy,print:printOpen,save:()=>{const b=document.querySelector('.office-editor .office-save');if(b)b.click();else if(outputs.length)$('#save-output').click()},...desktopMenus}[what];
 if(run)return Promise.resolve(run()).catch(e=>toast(e.message||String(e)));
 if(['home','library','tools','about'].includes(what)&&!document.querySelector('dialog[open]')){if(screen.hidden)show(what==='about'?'connect':what);else leaveTool()}
};
/* The app can try itself: apps/desktop/selftest.py starts it with a folder for the results. Nobody else gets that part. */
addEventListener('load',async()=>{try{const info=await native('trial');if(info.test){const s=el('script');s.src='/workspace/selftest.js';s.onload=()=>selfTest(info);document.head.append(s)}else takeArrived()}catch(e){document.title='Folio: '+(e.message||e);console.error(e)}});
