/* Optional connected features; all operations use the existing protected loopback API. */
const connectedCall=(action,data={})=>request('/workspace-api/connected',JSON.stringify({action,...data}));
function cloudField(label,node){const n=el('label','native-field');n.append(el('span','',label),node);return n}
function cloudInput(placeholder,type='text'){const n=el('input');n.placeholder=placeholder;n.type=type;n.setAttribute('aria-label',placeholder);return n}
function cloudSelect(items){const n=el('select');for(const [v,t] of items){const o=el('option','',t);o.value=v;n.append(o)}return n}
function cloudButton(label,fn,style='secondary'){const b=button(label,async()=>{b.disabled=true;try{await fn()}catch(e){toast(e.message)}finally{b.disabled=false}},style);return b}
function cloudURL(url,host){const u=new URL(url);if(u.protocol!=='https:'||u.hostname!==host)throw Error('Unexpected provider link');return u.href}
function cloudLink(url,label,host){const a=el('a','',label);a.href=cloudURL(url,host);a.target='_blank';a.rel='noopener noreferrer';return a}
function cloudPanel(head,sub){const p=el('div','panel product-panel connected-panel');p.append(el('h3','',head),el('p','muted',sub));return p}
function privacyLink(){const p=el('p','muted'),a=el('a','','Privacy');a.href='/privacy.html';a.target='_blank';a.rel='noopener';p.append(a);return p}
async function drawAccount(){
 title('Account & sync','Use Folio locally, or connect your workspace to your own cloud.');
 const panel=cloudPanel('Your Folio account','Loading account status…');content.append(panel);
 try{
  const d=await connectedCall('status');if(!panel.isConnected)return;
  panel.replaceChildren(el('h3','','Your Folio account'));
  if(!d.configured){panel.append(el('p','muted','Local-only mode. To enable accounts, the person who runs this site can add a shared Supabase project. No account is needed for document tools.'));return}
  if(!d.user){
   const email=cloudInput('Email address','email'),password=cloudInput('Password (8+ characters)','password');password.autocomplete='current-password';
   async function auth(action){const r=await connectedCall(action,{email:email.value,password:password.value});password.value='';if(r.confirmation){toast('Check your email to confirm the account, then sign in.');return}if(panel.isConnected)render();afterSignIn(true)}
   panel.append(el('p','muted','Sign in to send files to other Folio users and to connect cloud storage. Document tools work without an account.'));
   if(d.google)panel.append(cloudButton('Continue with Google',async()=>{const r=await connectedCall('google-start');location.assign(r.url)},'primary'));
   const form=el(d.google?'details':'div',d.google?'native-more':'');if(d.google)form.append(el('summary','','Use email and password'));
   form.append(cloudField('Email',email),cloudField('Password',password),cloudButton('Sign in',()=>auth('signin'),d.google?'secondary':'primary'));if(d.signup)form.append(cloudButton('Create account',()=>auth('signup')));else if(!d.google)form.append(el('p','muted','New accounts are created by the person who runs this site.'));
   panel.append(form);if(d.privacy)panel.append(privacyLink());
   return;
  }
  panel.append(el('strong','',d.user.email),el('p','muted','You stay signed in on this device until you sign out.'),cloudButton('Switch account',()=>leaveSheet('Switch account',d.sync,async()=>{if(d.google){const r=await connectedCall('google-start');location.assign(r.url)}else{await connectedCall('signout');render()}})),cloudButton('Sign out',()=>leaveSheet('Sign out',d.sync,async()=>{await connectedCall('signout');render()})),cloudButton('Delete account',async()=>{if(!await beforeLeavingDrive()||!confirm('Delete your Folio account for good? This removes your username, devices, transfers and Google Drive connection. Files in this browser and in your Google Drive stay.'))return;await connectedCall('delete-account');toast('Account deleted',true);render()}));if(d.privacy)panel.append(privacyLink());
  const handle=el('span','','…'),named=el('p','account-name'),rename=button('Change',()=>usernameSheet(handle.textContent.slice(1),()=>render()),'link');rename.hidden=true;named.append(el('span','muted','Username '),handle,rename);panel.children[1].after(named);
  try{const info=await connectedCall('account-info');if(!panel.isConnected)return;handle.textContent=info.handle?'@'+info.handle:'not chosen yet';rename.hidden=!info.handle;if(!info.handle)askUsername();const devices=cloudPanel('Registered devices','Last seen when Account & sync was opened.');if(!(info.devices||[]).length)devices.append(el('p','muted','No device records returned.'));for(const dv of (info.devices||[]))devices.append(el('p','muted',dv.label+' · '+new Date(dv.last_seen).toLocaleString()));$('#device-settings').before(devices)}catch(e){panel.append(el('p','muted',e.message))}
  const drive=cloudPanel('Google Drive','Keep your Folio files in a “Folio” folder in your own Google Drive, and get them on every device where you are signed in.');$('#device-settings').before(drive);
  const info=el('p','muted','Checking connection…');drive.append(info);
  async function check(){try{const r=await connectedCall('drive-status');if(!drive.isConnected)return;info.textContent=r.available===false?'Google Drive is not set up for this site yet.':r.connected?'':'Not connected.';info.hidden=!info.textContent;connect.hidden=recheck.hidden=r.available===false||r.connected;controls.hidden=!r.connected}catch(e){info.textContent=e.message}}
  const result=el('div','buttons'),controls=el('div');controls.hidden=true;
  const connect=cloudButton('Connect Google Drive',async()=>{const r=await connectedCall('drive-connect');location.assign(cloudURL(r.url,'accounts.google.com'))}),recheck=cloudButton('Check connection',check);drive.append(connect,' ',result,recheck,controls);
  const line=syncLine(true),space=el('p','muted sync-space');if(d.sync)spaceText(space);
  const run=async()=>{try{await connectedCall('sync-now')}finally{await line.look()}await refresh()};
  const actions=el('div','buttons');
  /* The address is fetched first. Opening an empty page and filling it later leaves a white screen behind on an iPhone. */
  const driveLink=el('a','link','Open the folder in Drive');driveLink.target='_blank';driveLink.rel='noopener noreferrer';driveLink.hidden=true;
  if(d.sync)connectedCall('drive-folder').then(r=>{driveLink.href=cloudURL(r.url,'drive.google.com');driveLink.hidden=false}).catch(()=>{});
  if(d.sync){const list=el('div','line-list');list.append(lineRow(d.mode==='chosen'?'phone':'cloud','Which files sync',d.mode==='chosen'?'Only the ones I choose':'All files',()=>changeSyncMode(d.mode,()=>{if(panel.isConnected)render()})));controls.append(list)}
  if(d.sync)actions.append(cloudButton('Sync now',run,'primary'),driveLink,cloudButton('Turn off sync',async()=>{if(!await beforeLeavingDrive())return;await connectedCall('sync-disable');render()}));
  else actions.append(cloudButton('Turn on sync',()=>startSync(()=>{if(panel.isConnected)render()}),'primary'));
  actions.append(cloudButton('Disconnect Drive',async()=>{if(!await beforeLeavingDrive()||!confirm('Disconnect Google Drive from your Folio account? The files here and in your Drive stay.'))return;await connectedCall('drive-disconnect');render()}));
  const more=el('details','native-more');more.append(el('summary','','How sync works'),el('p','muted','Folio syncs when you open it, a few seconds after a change, and every minute while it is open. Edits, new names and deletions reach every device. Deleted files go to the trash in Folio and in Drive, where Google keeps them for 30 days. If you edit a file on two devices, both versions stay. For each file or folder you can choose “Only on this device” or “Only in Drive”. Files you add to the Drive folder yourself do not appear in Folio, because it can only see files it put there.'));
  controls.prepend(line,space);controls.append(actions,more);await check();
 }catch(e){if(panel.isConnected)panel.replaceChildren(el('p','muted',e.message))}
}
/* ---- username: chosen once after the first sign-in, can be changed later ---- */
const plainName=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,24);
async function suggestName(name){
 const base=plainName(name||''),start=base.length>=3?base:'reader',first=start.split('_')[0];
 const ideas=[...(base.length>=3?[base]:[]),...(base.length>=3&&first.length>=3?[first]:[]),...Array.from({length:4},()=>start+Math.floor(100+Math.random()*9900))];
 for(const idea of new Set(ideas))if((await connectedCall('handle-free',{handle:idea})).free)return idea;return ''
}
/* The field tells while typing whether a name is free. */
function usernameField(value,save){
 const input=cloudInput('username'),note=el('p','muted name-note'),go=cloudButton('Continue',async()=>{const r=await connectedCall('profile',{handle:input.value});save(r.handle)},'primary');let asked=0;input.maxLength=30;input.value=value;input.autocapitalize='none';input.autocomplete='off';input.spellcheck=false;note.setAttribute('role','status');
 const say=(text,ok)=>{note.textContent=text;note.className='muted name-note'+(ok===undefined?'':ok?' ok':' no');go.disabled=!ok};
 const check=async()=>{const turn=++asked,h=input.value=input.value.toLowerCase().replace(/^@/,'');if(!/^[a-z0-9_]{3,30}$/.test(h)){say('3 to 30 lowercase letters, digits or underscores');return}say('Checking…');await new Promise(r=>setTimeout(r,350));if(turn!==asked)return;
  try{const {free}=await connectedCall('handle-free',{handle:h});if(turn===asked)say(free?'@'+h+' is free':'@'+h+' is taken',free)}catch(e){if(turn===asked)say(e.message)}};
 input.oninput=check;input.onkeydown=e=>{if(e.key==='Enter'&&!go.disabled)go.click()};check();return [cloudField('Username',input),note,go]
}
function usernameSheet(now,done){const d=openSheet('Change username',el('p','muted','Your old username stays reserved for you for 90 days. After that, someone else can take it.'),...usernameField(now,h=>{d.close();toast('You are now @'+h,true);done()}))}
let askingName=false;
async function askUsername(){
 if(askingName||!navigator.onLine)return;askingName=true;
 try{
  const me=await connectedCall('handle');if(me.handle!==null)return;
  const first=await suggestName(me.name),d=el('dialog','sheet name-sheet');d.setAttribute('aria-label','Choose your username');d.addEventListener('cancel',e=>e.preventDefault());d.addEventListener('close',()=>d.remove());
  d.append(el('h2','','Choose your username'),el('p','muted','Other people use it to send you files. You can change it later.'),...usernameField(first,h=>{d.close();toast('Welcome, @'+h,true);if(current==='account')render()}),cloudButton('Sign out',async()=>{await connectedCall('signout');d.close();render()},'link'));
  document.body.append(d);d.showModal();await new Promise(r=>d.addEventListener('close',r))
 }catch{/* Offline or not reachable: asked again next time. */}finally{askingName=false}
}
/* Name first, then sync goes on as it was before signing out. After connecting Drive the choice about files comes at once. */
async function afterSignIn(signedIn,driveConnected){
 await askUsername();const asked=signedIn||driveConnected;
 try{const r=await connectedCall('sync-resume',{own:!asked}),x=await connectedCall('status');if(r.on){if(asked)toast('Sync is on',true);await refresh()}else if(r.ask||driveConnected&&x.user&&!x.sync&&(await connectedCall('drive-status')).connected)startSync(()=>{if(current==='account')render()});if(r.on&&current==='account')render()}catch(e){if(asked&&/not connected/i.test(e.message))toast('Google Drive is no longer connected. Connect it again in Account.')}
}
/* Signing out never removes files by itself. On a shared device the synced ones can go, because Drive has them. */
async function leaveSheet(label,sync,leave){
 const here=state.files.filter(f=>!f.away&&f.place!=='device');if(!sync||!here.length){if(sync&&!await beforeLeavingDrive())return;return leave()}
 const run=fn=>fromSheet(async()=>{try{await fn();await leave()}catch(e){toast(e.message)}await refresh()}),rows=el('div','line-list');
 rows.append(lineRow('devices','Keep the files here','For your own device. Sync goes on when you sign in again',run(async()=>{if(!await beforeLeavingDrive())throw Error('Not signed out.')})),
  lineRow('cloud','Remove synced files from here','For a shared device. They stay in Google Drive and come back when you sign in',run(async()=>{if(!navigator.onLine)throw Error('Connect to the internet first.');toast('Checking that everything is in Drive…');const r=await connectedCall('sync-forget');await refresh();forgetOldCovers();toast(countFiles(r.removed)+' removed from this device'+(r.left?', '+r.left+' not in Drive stay here':''),true)})));
 openSheet(label,el('p','muted','What should happen to the files on this device?'+(state.trash?.length?' The Trash stays here until you empty it.':'')),rows)
}
const choiceField=c=>{const n=el('div','native-field');n.append(el('span','','Document'),c.box);return n};
/* A library file, or one straight from the device. The second kind is only shared, not added to the library. */
function documentChoice(entries,preset){
 const box=el('div','document-choice'),pick=cloudSelect([['',entries.length?'Choose from your files':'No documents in Folio yet'],...entries]),input=el('input'),names=new Map();input.type='file';input.hidden=true;
 input.onchange=()=>{const f=input.files[0];input.value='';if(f)use(f)};
 const use=f=>{const key='picked:'+crypto.randomUUID(),o=el('option','',f.name+' · '+size(f.size));pickedFiles.set(key,{path:safeName(f.name),blob:f});names.set(key,f);o.value=key;pick.append(o);pick.value=key;pick.dispatchEvent(new Event('change'))};
 if(preset?.file)use(preset.file);else if(preset?.path&&entries.some(e=>e[0]===preset.path))pick.value=preset.path;
 pick.setAttribute('aria-label','Document');box.append(button('Upload a file',()=>input.click(),'secondary'),pick,input);
 return {box,get value(){return pick.value},get file(){return names.get(pick.value)}}
}
function drawSend(){
 const tab=sharePreset?.tab||0,top=el('div','page-top sub-page');top.append(roundButton('back','Back',()=>show('share',true)),el('h1','heading','Send a file'));content.append(top);
 const quick=cloudPanel('Temporary link','Create a link that expires, for a non-sensitive file of up to 25 MB, using TempFile.org. The provider receives the original file. Anyone with the link can download it.');
 const entries=state.files.map(f=>[f.path,f.path]),preset=sharePreset,file=documentChoice(entries,preset),hours=cloudSelect([['1','1 hour'],['24','24 hours'],['48','48 hours']]),out=el('div','share-result');hours.value='24';
 quick.append(choiceField(file),cloudField('Expires after',hours),cloudButton('Generate download link',async()=>{if(!file.value)throw Error('Select a file');if(!confirm('Upload the selected NON-SENSITIVE file to TempFile.org without client-side encryption? Anyone with the link can access it.'))return;const r=await connectedCall('quick',{path:file.value,hours:Number(hours.value),consent:true});const value=cloudInput('Download link');value.value=cloudURL(r.url,'tempfile.org');value.readOnly=true;out.replaceChildren(value,cloudLink(value.value,'Open download page ↗','tempfile.org'),cloudButton('Copy link',async()=>{await navigator.clipboard.writeText(value.value);toast('Link copied',true)}),el('p','muted','Provider expiry: '+r.hours+' hours.'))},'primary'),out);content.append(quick);
 const own=cloudPanel('Google Drive link','The file goes to the “Folio” folder in your own Google Drive, and you get a link to pass on. Anyone with the link can open it until you stop sharing. There is no size limit apart from your Drive space.');content.append(own);
 async function loadDrive(){
  const d=await connectedCall('status');if(!own.isConnected)return;
  if(!d.user){own.append(button('Sign in first',()=>show('account'),'primary'));return}
  const s=await connectedCall('drive-status');if(!own.isConnected)return;
  if(!s.connected){own.append(s.available===false?el('p','muted','Google Drive is not set up for this site yet.'):button('Connect Google Drive',()=>show('account'),'primary'));return}
  const pick=documentChoice(entries,preset),made=el('div','share-result');
  const copy=url=>cloudButton('Copy link',async()=>{await navigator.clipboard.writeText(url);toast('Link copied',true)},'primary');
  own.append(choiceField(pick),cloudButton('Create link',async()=>{if(!pick.value)throw Error('Select a document');made.replaceChildren(el('p','muted','Uploading to your Drive…'));try{const r=await connectedCall('drive-share',{path:pick.value}),field=cloudInput('Google Drive link');field.value=r.url;field.readOnly=true;made.replaceChildren(field,copy(r.url));if(navigator.share)made.append(cloudButton('Send link',()=>navigator.share({title:r.name,url:r.url}).catch(e=>{if(e.name!=='AbortError')throw e})))}catch(e){made.replaceChildren();throw e}},'primary'),made)
 }
 loadDrive().catch(e=>{if(own.isConnected)own.append(el('p','muted',e.message))});
 const direct=cloudPanel('Send to a Folio user','Send a file of up to 25 MB straight to another account. It is deleted after about a day. Transfers are private to the two of you, but not end-to-end encrypted.');content.append(direct);
 async function load(){
  const d=await connectedCall('status');if(!direct.isConnected)return;
  if(!d.user){direct.append(button('Sign in first',()=>show('account'),'primary'));return}
  const choice=documentChoice(entries,preset),recipient=cloudInput('@username');recipient.maxLength=31;
  direct.append(choiceField(choice),cloudField('Recipient username',recipient),cloudButton('Send document',async()=>{if(!choice.value||!recipient.value)throw Error('Select a document and username');if(!confirm('Send a private copy? It expires after 24 hours.'))return;await connectedCall('send',{path:choice.value,recipient:recipient.value});toast('File sent',true);show('share')},'primary'));
 }
 load().catch(e=>{if(direct.isConnected)direct.append(el('p','muted',e.message))});
 [own,quick,direct].forEach((p,i)=>p.hidden=i!==tab)
}
/* The Share page: what arrived, what you gave away, and one button to send something. */
function drawShareHome(){
 const send=button('',chooseToSend,'primary pill');send.append(icon('share'),'Send a file');pageTitle('Share',send);
 const inbox=el('div'),sent=el('div'),drive=el('div');content.append(el('h2','list-title','Received'),inbox,el('h2','list-title','Shared by you'),sent,drive);
 const note=(box,text)=>box.replaceChildren(el('p','muted',text));note(inbox,'Checking…');
 const line=(name,text,...buttons)=>{const row=el('div','cloud-transfer-row'),info=el('div'),acts=el('div','buttons');info.append(nameLine(name),el('p','muted',text));acts.append(...buttons);row.append(info,acts);return row};
 async function transfers(){
  const data=await connectedCall('inbox');if(!inbox.isConnected)return;inbox.replaceChildren();sent.replaceChildren();
  for(const t of data){const mine=t.direction==='sent',expired=Date.parse(t.expires_at)<Date.now(),buttons=[];
   if(!expired&&!mine&&['ready','received'].includes(t.status))buttons.push(cloudButton('Save copy',async()=>{const r=await connectedCall('receive',{id:t.id});toast('Saved '+r.path,true);await refresh();if(inbox.isConnected)await transfers()},'primary'));
   if(!expired&&!mine&&t.status==='ready')buttons.push(cloudButton('Decline',async()=>{await connectedCall('decline',{id:t.id});await transfers()}));
   if(mine&&t.status!=='cancelled')buttons.push(cloudButton('Revoke',async()=>{if(!confirm('Revoke future access? Downloaded copies cannot be recalled.'))return;await connectedCall('cancel',{id:t.id});await transfers()}));
   (mine?sent:inbox).append(line(t.file_name,(mine?'To ':'From ')+'@'+(t.peer||'unknown')+' · '+(expired?'expired':t.status)+' · '+size(t.file_size),...buttons))}
  if(!inbox.childElementCount)note(inbox,'Files that other Folio users send you appear here.');nothing()
 }
 async function links(){
  const s=await connectedCall('drive-status');if(!drive.isConnected||!s.connected)return;const files=await connectedCall('drive-shared');if(!drive.isConnected)return;drive.replaceChildren();
  for(const f of files)drive.append(line(f.name,'Google Drive link · '+size(Number(f.size))+' · '+new Date(f.createdTime).toLocaleDateString(),cloudButton('Copy link',async()=>{await navigator.clipboard.writeText(cloudURL(f.webViewLink,new URL(f.webViewLink).hostname));toast('Link copied',true)}),cloudButton('Stop sharing',async()=>{if(!confirm('Stop sharing '+f.name+'? The link stops working and the copy moves to the trash in your Drive.'))return;await connectedCall('drive-unshare',{id:f.id});await links()})));nothing()
 }
 function nothing(){sent.querySelector('.none')?.remove();if(!sent.childElementCount&&!drive.childElementCount)sent.append(el('p','muted none','Nothing shared yet.'))}
 (async()=>{
  const d=await connectedCall('status');if(!inbox.isConnected)return;
  if(!d.user){inbox.replaceChildren(el('p','muted','Sign in to receive files from other Folio users and to create Google Drive links. Sending with an app works without an account.'),button('Sign in',()=>show('account'),'secondary'));nothing();return}
  const problems=(await Promise.allSettled([transfers(),links()])).filter(r=>r.status==='rejected');if(!inbox.isConnected)return;if(problems.length&&!inbox.querySelector('.cloud-transfer-row'))note(inbox,problems[0].reason.message);nothing()
 })().catch(e=>{if(inbox.isConnected)note(inbox,e.message)})
}
/* Which file? One from Folio, or one straight from the device, which is then shared without being added to the library. */
function chooseToSend(){
 const input=el('input');input.type='file';input.hidden=true;let d;input.onchange=()=>{const f=input.files[0];if(!f)return;d.close();shareDocument(f,f.name)};
 const shelf=el('div','shelf');for(const f of state.files.slice(0,24)){const b=button('',fromSheet(()=>shareFile(f)),'shelf-open'),hold=el('span','shelf-hold');hold.append(paper(f));b.append(hold,el('span','two-lines',f.name));shelf.append(b)}
 const rows=el('div','line-list');rows.append(lineRow('phone','Choose from this device','It is not added to Folio',()=>input.click()));d=openSheet('Which file?',rows,input,shelf)
}
