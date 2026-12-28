/* Only in the desktop app, after desktop.js: the documents in Folio also lie in a folder of this computer that the person chose. Both sides can change. Rules, in the
   order of their weight: nothing is lost (two changes give two files, deleted files go to a trash on both sides), a folder that can't be reached is never taken for an
   empty one, and files that were opened from other places stay there. "folder-files" remembers for each number how both sides looked when they were last equal. */
let folderBusy=false,folderAgain=false,folderTimer=0,folderSaid='',folderAsking=false,folderTouched=true,folderQuiet='';const folderTrouble=new Set(),folderMissing=new Map();
const sameBytes=async(a,b)=>{if(a.size!==b.size)return false;const [x,y]=(await Promise.all([a.arrayBuffer(),b.arrayBuffer()])).map(v=>new Uint8Array(v));for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;return true};
const blobHere=async p=>{try{return (await localFile(p)).blob}catch{return null}};
const portable=p=>pathCheck(p.split('/').map(safeName).join('/'));
const fromFolder=async d=>new Blob([await native('read',{id:d.id})],{type:/\.pdf$/i.test(d.path)?'application/pdf':''});
const besideName=p=>{const n=filename(p),i=n.lastIndexOf('.'),up=parentPath(p);return (up?up+'/':'')+(i>0?n.slice(0,i)+' (from the folder)'+n.slice(i):n+' (from the folder)')};
const folderSoon=(wait=1500)=>{clearTimeout(folderTimer);folderTimer=setTimeout(()=>matchFolder().catch(e=>console.error(e)),wait)};

async function matchFolder(){
 if(folderBusy){folderAgain=true;return}if(folderAsking)return;folderBusy=true;folderAgain=false;let later=0,news=false,still=true;const began=folderTouched;folderTouched=false;
 try{
  let there;try{there=await native('folder');folderSaid=''}catch(e){folderSaid=e.message||String(e);later=30000;return}
  if(!there)return;
  /* Nothing has happened on either side: don't read the whole library again. */
  const look=JSON.stringify([there.files,there.outside]);if(!began&&look===folderQuiet)return;folderQuiet='';
  const known={...await getMeta('folder-files')},disk=new Map(there.files.map(d=>[d.id,d])),outside=new Set(there.outside),keep=()=>{still=false;return saveMeta('folder-files',known)};
  /* One document that can't be read must not hold up the others. It is named once. */
  const each=async(name,work)=>{try{await work();folderTrouble.delete(name)}catch(e){later=30000;still=false;if(!folderTrouble.has(name)){folderTrouble.add(name);toast('“'+filename(name)+'” and your Folio folder don\'t match yet: '+(e.message||e))}}};
  /* What is written to the folder counts as the version that was read before writing: a change made meanwhile is then seen as one. */
  const stand=async path=>(await getStore('files',path))?.modified,settle=async(id,path,modified)=>{known[id]={path,modified:modified??await stand(path)};await keep()};
  const records=async()=>new Map((await listStore('files')).map(r=>[r.path,{path:r.path,link:r.link,modified:r.modified}]));
  let recs=await records();const linked=()=>new Map([...recs.values()].filter(r=>r.link).map(r=>[r.link,r]));let byLink=linked();
  const fresh=there.files.filter(d=>!known[d.id]&&!byLink.has(d.id)&&d.size),gone=[];if(there.files.some(d=>d.fresh))later=2500;

  for(const [key,k] of Object.entries(known)){const id=+key,d=disk.get(id),r=byLink.get(id);
   if(!d&&!r){delete known[id];await keep();continue}
   if(d)folderMissing.delete(id);
   if(!d){
    if(outside.has(id)){delete known[id];await keep();continue}if(heldPaths.has(r.path))continue;
    if(r.modified!==k.modified){await setLink(r.path,undefined);delete known[id];await keep();continue} // Changed here, deleted there: the change is kept and written again.
    gone.push([id,r]);continue}
   if(!r){await each(k.path,async()=>{await native('folder_away',{id});disk.delete(id);delete known[id];await keep()});continue}
   if(asking.has(id)||heldPaths.has(r.path)||d.fresh&&d.changed)continue;
   if(r.path===k.path&&r.modified===k.modified&&!d.changed)continue;
   await each(r.path,async()=>{
    let modified;if(r.path!==k.path){await native('folder_move',{id,path:r.path});news=true}
    if(d.changed){modified=await stand(r.path);const theirs=await fromFolder(d),mine=await localFile(r.path);
     if(!await sameBytes(theirs,mine.blob)){news=true;
      if(r.modified===k.modified){await plainReplace(r.path,theirs,true);modified=undefined}
      else{const {path}=await storeFile(besideName(r.path),theirs);toast('“'+filename(r.path)+'” was changed here and in your folder. Both are kept: the other one is “'+filename(path)+'”.');
       if(await native('update',await bytesOf(mine.blob),{headers:{id:String(id),over:'no'}})!=='saved'){later=2500;return}}}
    }else if(r.modified!==k.modified){modified=await stand(r.path);const mine=await localFile(r.path);
     if(await native('update',await bytesOf(mine.blob),{headers:{id:String(id),over:'no'}})!=='saved'){later=2500;return}}
    await settle(id,r.path,modified)})
  }
  /* A file with another name or in another subfolder is a missing one and a new one with the same content. */
  for(const g of [...gone]){const [id,r]=g;for(const d of fresh.filter(d=>!d.fresh)){const mine=await blobHere(r.path);if(!mine||d.size!==mine.size||!await sameBytes(await fromFolder(d),mine))continue;
   await each(r.path,async()=>{const f=portable(d.path);await tx(['files','folders'],'readwrite',t=>ensureFolders(t,f));const {path}=await localManage(new URLSearchParams({action:'move',path:r.path,dest:f}));await setLink(path,d.id);delete known[id];await settle(d.id,path);news=true});
   gone.splice(gone.indexOf(g),1);fresh.splice(fresh.indexOf(d),1);break}}
  /* Some programs save by deleting and writing anew. Only what is still missing after a while was deleted. */
  const now=Date.now(),waits=fresh.some(d=>d.fresh);for(const g of [...gone]){if(!folderMissing.has(g[0]))folderMissing.set(g[0],now);if(waits||now-folderMissing.get(g[0])<4000){gone.splice(gone.indexOf(g),1);still=false;later=later?Math.min(later,4500):4500}}
  if(gone.length){
   const drop=async()=>{for(const [id,r] of gone)await each(r.path,async()=>{const now=await getStore('files',r.path);await setLink(r.path,undefined);if(now?.modified===r.modified)await localManage(new URLSearchParams({action:'trash',path:r.path}));delete known[id];await keep()})};
   /* Many at once is more often a mistake or a cloud service that has tidied up than a wish. */
   if(gone.length>5&&gone.length*2>Object.keys(known).length){folderAsking=true;
    const back=async()=>{for(const [id,r] of gone){await setLink(r.path,undefined);delete known[id]}await keep()},end=async work=>{d.close();await work();folderAsking=false;await refresh();folderSoon(0)};
    const d=openSheet('Many files are missing',el('p','',gone.length+' files are no longer in your folder “'+there.name+'”. They are still in Folio.'),button('Put them back',()=>end(back),'primary'),button('Move them to the trash here too',()=>end(drop),'secondary'));d.classList.add('ask-sheet');
    d.addEventListener('close',()=>setTimeout(()=>{if(folderAsking){folderAsking=false}},600000));return}
   await drop();news=true;toast(gone.length===1?'Moved “'+filename(gone[0][1].path)+'” to the trash, because it was deleted in your folder':'Moved '+gone.length+' files to the trash, because they were deleted in your folder')}

  recs=await records();byLink=linked();
  for(const d of there.files){if(known[d.id]||!disk.has(d.id)||!d.size)continue;if(d.fresh)still=false;const r=byLink.get(d.id);
   if(r){await each(r.path,async()=>{if(d.changed&&!d.fresh)await plainReplace(r.path,await fromFolder(d),true);await settle(d.id,r.path)});continue} // Opened by double click before the folder was chosen.
   if(d.fresh)continue;
   await each(d.path,async()=>{const f=portable(d.path),blob=await fromFolder(d),old=await getStore('files',f),mine=old&&(!old.link||!outside.has(old.link))&&await blobHere(f);let path=f;
    if(!mine||!await sameBytes(mine,blob))path=(await storeFile(f,blob,true)).path;
    await setLink(path,d.id);await settle(d.id,path);news=true})}

  for(const r of (await records()).values()){if(r.link&&(outside.has(r.link)||disk.has(r.link)||known[r.link])||heldPaths.has(r.path))continue;
   await each(r.path,async()=>{const modified=await stand(r.path),{blob}=await localFile(r.path);if(!blob.size)return;const id=await native('folder_new',await bytesOf(blob),{headers:{name:nameInHex(r.path)}});await setLink(r.path,id);await settle(id,r.path,modified)})}
  folderSaid=there.too_large.length?there.too_large.length+(there.too_large.length===1?' file is':' files are')+' larger than 150 MB and only in the folder.':'';if(still)folderQuiet=look;
 }finally{folderBusy=false;if(news)await refresh();if(folderAgain)folderSoon(300);else if(later)folderSoon(later)}
}
/* Everything that changes a document ends here, also what sync brings. */
const plainTouched=touched;touched=(...a)=>{plainTouched(...a);folderTouched=true;folderSoon()};
addEventListener('focus',()=>folderSoon(300));setInterval(()=>{if(!document.hidden)folderSoon(0)},30000);

/* While the folder itself changes, nothing may be compared: files of the old folder would look deleted. */
async function changeFolder(command){
 clearTimeout(folderTimer);while(folderBusy)await new Promise(r=>setTimeout(r,100));folderBusy=true;
 try{if(await native(command)===false)return false;for(const [id,k] of Object.entries(await getMeta('folder-files')||{}))if(await linkOf(k.path)===+id)await setLink(k.path,undefined);await saveMeta('folder-files',{});folderMissing.clear();folderSaid='';folderTouched=true;return true}
 finally{folderBusy=false}
}
async function folderSheet(){
 let there=null;try{there=await native('folder')}catch(e){folderSaid=e.message||String(e)}
 const chosen=there||folderSaid,choose=async()=>{d.close();try{if(!await changeFolder('folder_choose'))return;toast('Matching your files with the folder…');await matchFolder();toast('Your files are in the folder now',true)}catch(e){toast(e.message||String(e))}};
 const d=openSheet('Folio folder',el('p','',there?'Your documents are also in the folder “'+there.name+'” on this computer.':chosen?folderSaid:'Keep your documents in a normal folder on this computer too. Changes go both ways.'),
  ...(there&&folderSaid?[el('p','muted',folderSaid)]:[]),el('p','muted','What you delete in Folio is moved to “Folio Trash” inside the folder. What you delete in the folder goes to the trash in Folio.'),
  button(chosen?'Choose another folder':'Choose a folder',choose,chosen?'secondary':'primary'),...(chosen?[button('Stop using the folder',async()=>{await changeFolder('folder_leave');d.close();toast('Your files stay in both places',true)},'secondary')]:[]));
 d.classList.add('ask-sheet')
}
desktopMenus.folder=folderSheet;folderSoon(3000);
