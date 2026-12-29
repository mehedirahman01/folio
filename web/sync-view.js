/* What people see of sync: one line in Files and Account, questions, and where a file is kept. */
const PLACES={synced:['check','Synced','In Google Drive and on all your devices'],device:['phone','Only on this device','Never goes to Google Drive'],drive:['cloud','Only in Drive','Takes no space here, opens with internet']};
const countFiles=n=>n+(n===1?' file':' files');
/* {text, tone, busy, open} for the state of sync; tone is '', 'ok' or 'warn'. */
function syncWords(x){
 const last=x.last,why=k=>(last?.problems||[]).filter(p=>p.why===k).length,time=()=>new Date(last.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 if(!x.sync)return {text:'Sync is off. Your files are only on this device.',tone:''};
 if(x.busy)return {text:x.progress?.total?'Syncing '+Math.min(x.progress.done+1,x.progress.total)+' of '+x.progress.total:'Checking Google Drive…',tone:'',busy:true};
 if(!navigator.onLine)return {text:'Offline. Changes sync when you are back online.',tone:''};
 if(last?.ask)return {text:'Sync has a question',tone:'warn'};
 if(x.error)return {text:'Sync stopped: '+x.error,tone:'warn'};
 if(!last)return {text:'Sync is on',tone:''};
 if(why('full'))return {text:'Your Google Drive is full. '+countFiles(why('full'))+' not synced',tone:'warn'};
 if(why('device-full'))return {text:'This device is full. '+countFiles(why('device-full'))+' only in Drive',tone:'warn'};
 if(why('large'))return {text:countFiles(why('large'))+' over 50 MB not synced',tone:'warn'};
 return {text:'Synced at '+time(),tone:'ok'}
}
function askWords(q){
 const names=(q.names||[]).join(', '),more=(q.count||q.here+q.drive)>(q.names||[]).length?' and more':'';
 if(q.kind==='many'){const n=q.here+q.drive;return [countFiles(n)+' would be deleted',names+more+'. '+(q.here&&q.drive?'Some were deleted here, some on another device or in Drive.':q.here?'They were deleted on another device or in Google Drive.':'They were deleted on this device.')+' They would go to the trash everywhere.',['delete','Move to trash everywhere'],['keep','Keep them all']]}
 if(q.kind==='old'){const n=q.here+q.drive;return [countFiles(n)+(n===1?' is':' are')+' only on one side',names+more+'. '+(q.drive?'Until now, deleting or renaming a file here left the old one in Google Drive. ':'')+'Should Folio remove the old files on all devices and in Drive, or keep them?',['delete','Move to trash'],['keep','Keep them']]}
 if(q.kind==='foreign')return ['Files from another account',countFiles(q.count)+' on this device '+(q.count===1?'was':'were')+' synced by another account: '+names+more+'. Put them into your Google Drive as well?',['add','Add to my Drive'],['leave','Leave them out']];
 return [countFiles(q.count)+' in your Drive','Together they take '+size(q.bytes)+'. You see all of them already. Download everything to this device, or each file when you open it?',['all','Download all'],['open','Only when I open them']]
}
function syncQuestion(q){
 const [head,text,...choices]=askWords(q),card=el('div','sync-ask'),row=el('div','buttons');card.setAttribute('role','alert');card.append(el('strong','',head),el('p','muted',text));
 const safe=q.kind==='foreign'?'leave':q.kind==='new'?'open':'keep';
 for(const [choice,label] of choices)row.append(button(label,async()=>{[...row.children].forEach(b=>b.disabled=true);card.classList.add('waiting');try{await connectedCall('sync-answer',{kind:q.kind,choice})}catch(e){toast(e.message);[...row.children].forEach(b=>b.disabled=false);card.classList.remove('waiting');return}await refresh();card.remove()},choice===safe?'primary':'secondary'));
 card.append(row);return card
}
/* The line keeps itself up to date while it is on the screen. */
function syncLine(detail=false){
 const box=el('div','sync-box'),line=button('',()=>detail?null:syncSheet(),'sync-line'),mark=icon('cloud','ic sync-mark'),text=el('span'),bar=el('i','sync-bar');text.setAttribute('role','status');line.append(mark,text);box.append(line,bar);box.hidden=true;if(detail)line.disabled=true;let shown='',asked='',card=null;
 const draw=x=>{
  box.hidden=!x.user||!x.sync&&!detail;const w=syncWords(x),now=JSON.stringify(w);if(now!==shown){shown=now;text.textContent=w.text;line.className='sync-line '+w.tone+(w.busy?' busy':'')}
  bar.style.setProperty('--part',x.progress?.total?x.progress.done/x.progress.total:0);bar.hidden=!(x.busy&&x.progress?.total);
  const q=x.sync&&!x.busy&&x.last?.ask||null,key=q?JSON.stringify(q):'';if(key!==asked&&!card?.classList.contains('waiting')){asked=key;card?.remove();card=q&&syncQuestion(q);if(card)box.append(card)}
 };
 const look=async()=>{const x=await connectedCall('status').catch(()=>null);if(x)draw(x)};look();
 const follow=setInterval(()=>{if(!box.isConnected)return clearInterval(follow);if(!document.hidden)look()},700);box.look=look;return box
}
function problemList(problems){
 const list=el('div','sync-problems'),words={full:'No space in Google Drive',large:'Over 50 MB','device-full':'No space on this device, only in Drive',gone:'No longer in Google Drive',damaged:'Damaged, no good version found in Google Drive'};
 for(const p of problems.slice(0,50)){const r=el('p');r.append(el('strong','',filename(p.path)),el('small','muted',words[p.why]));list.append(r)}return list
}
async function syncSheet(){
 const x=await connectedCall('status').catch(()=>null);if(!x)return;const rows=el('div','line-list'),space=el('p','muted'),d=openSheet('Sync',syncLine(true),...(x.last?.problems?.length?[problemList(x.last.problems)]:[]),space,rows);
 rows.append(lineRow('rotate','Sync now','',async()=>{try{await connectedCall('sync-now')}catch(e){toast(e.message)}await refresh()}),lineRow(x.mode==='chosen'?'phone':'cloud','Which files sync',x.mode==='chosen'?'Only the ones I choose':'All files',fromSheet(()=>changeSyncMode(x.mode,()=>{}))),lineRow('person','Account & sync','Turn off sync, open the Drive folder',fromSheet(()=>show('account'))));spaceText(space);return d
}
async function spaceText(node){try{const {limit,used}=await connectedCall('drive-space');node.textContent=limit?bigSize(Math.max(0,limit-used))+' free of '+bigSize(limit)+' in your Google Drive':''}catch{node.textContent=''}}
const bigSize=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':size(n);
/* ---- where a file or a folder is kept ---- */
function placeSheet(target){
 const isFolder=typeof target==='string',now=isFolder?'':target.place||'synced',rows=el('div','line-list'),name=isFolder?target.split('/').pop():target.name;
 const inside=isFolder?state.files.filter(f=>f.path.startsWith(target+'/')):[target],inDrive=inside.filter(f=>f.place!=='device').length;
 for(const [place,[ico,label,note]] of Object.entries(PLACES)){
  const row=lineRow(ico,label,note,fromSheet(async()=>{
   if(place===now)return;if(place==='device'&&inDrive&&!await askFirst('Keep only on this device?',(isFolder?countFiles(inDrive)+' in “'+name+'” will be':'“'+name+'” will be')+' moved to the trash in Google Drive and on your other devices.','Keep only here',true))return;
   if(place==='drive'&&!navigator.onLine){toast('Connect to the internet first.');return}
   try{await connectedCall('sync-place',isFolder?{folder:target,place}:{path:target.path,place});await refresh();toast(place==='drive'?'Moves to Drive as soon as it is safely stored there':place==='device'?'Kept only on this device':'Synced with all your devices',true)}catch(e){toast(e.message)}}));
  if(place===now){row.setAttribute('aria-current','true');row.lastChild.replaceWith(icon('check','ic go'))}rows.append(row)
 }
 openSheet('Where to keep it',el('p','muted',isFolder?'For everything in “'+name+'”, new files included.':name),rows)
}
/* Only what differs from the rest gets a mark. */
function placeMark(f){
 const kind=f.away?'drive':state.syncMode==='chosen'?f.place==='synced'?'synced':'':f.place==='device'?'device':'';if(!kind)return null;
 const m=icon(PLACES[kind][0],'place-mark');m.removeAttribute('aria-hidden');m.setAttribute('role','img');m.setAttribute('aria-label',PLACES[kind][1]);m.title=PLACES[kind][1];return m
}
/* ---- switching on and off ---- */
async function startSync(done){
 const local=state.files.filter(f=>!f.away),bytes=local.reduce((n,f)=>n+f.size,0),space=el('p','muted'),rows=el('div','line-list'),later=el('p','sheet-hint');later.append(icon('rotate'),el('span','','You can change this at any time in Account, and for each file or folder in Files.'));
 const go=mode=>fromSheet(async()=>{try{await connectedCall('sync-enable',{mode})}catch(e){toast(e.message);return}done();toast(mode==='all'?'All files sync now. You can change this in Account.':'Choose files with “…” and “Where to keep it”. You can change this in Account.',true);connectedCall('sync-now').then(refresh,e=>toast(e.message))});
 rows.append(lineRow('cloud','All files',local.length?countFiles(local.length)+', '+size(bytes)+'. New files too':'Everything you add from now on',go('all')),lineRow('phone','Only the ones I choose','Files stay on this device until you pick them',go('chosen')));
 openSheet('Which files should sync?',el('p','muted','Synced files are in the “Folio” folder of your Google Drive and on all your devices. Edits, new names and deletions reach every device.'),rows,later,space);spaceText(space)
}
/* The same choice later. What is synced now stays synced, so nothing disappears from Drive. */
function changeSyncMode(now,done){
 const rows=el('div','line-list'),pick=(mode,ico,label,note)=>{const row=lineRow(ico,label,note,fromSheet(async()=>{if(mode===now)return;try{await connectedCall('sync-mode',{mode})}catch(e){toast(e.message);return}await refresh();done()}));if(mode===now){row.setAttribute('aria-current','true');row.lastChild.replaceWith(icon('check','ic go'))}rows.append(row)};
 pick('all','cloud','All files','Everything here goes to Drive, except files you keep only on this device');pick('chosen','phone','Only the ones I choose','What is synced now stays synced. New files stay on this device until you pick them');
 openSheet('Which files should sync?',el('p','muted','This setting is for this device. You can also choose for a single file or folder with “…” and “Where to keep it”.'),rows)
}
/* Files that are only in Drive cannot be opened once the connection is gone, so they are offered first. */
async function beforeLeavingDrive(){
 const away=state.files.filter(f=>f.away);if(!away.length)return true;
 const one=away.length===1,how=await askChoice('Download '+(one?'it':'them')+' first?',countFiles(away.length)+(one?' is':' are')+' only in Google Drive ('+size(away.reduce((n,f)=>n+f.size,0))+'). Without a download '+(one?'it stays':'they stay')+' in your Drive, but Folio cannot open '+(one?'it':'them')+' until you connect again.',[['fetch','Download first','primary'],['go','Continue without'],[null,'Cancel']]);if(how!=='fetch')return how==='go';
 toast('Downloading '+countFiles(away.length)+'…');await connectedCall('sync-fetch');await refresh();return true
}
/* The row on the backup page tells what is really the case. */
function driveBackupRow(row){
 const text=el('p','muted','Checking Google Drive…'),act=button('Set up Google Drive',()=>show('account')),r=row('',act);r.querySelector('p').replaceWith(text);act.hidden=true;
 (async()=>{
  const x=await connectedCall('status').catch(()=>null);if(x?.user&&x.sync){const line=syncLine();r.replaceWith(line);return}
  const linked=x?.user&&navigator.onLine&&(await connectedCall('drive-status').catch(()=>null))?.connected;
  text.textContent=linked?'Google Drive is connected, but sync is off.':'Or let Folio keep your documents in your own Google Drive.';act.textContent=linked?'Turn on sync':'Set up Google Drive';act.hidden=false
 })();return r
}
