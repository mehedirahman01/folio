/* Optional connected features; all operations use the existing protected loopback API. */
const connectedCall=async(action,data={})=>{const r=await request('/workspace-api/connected',JSON.stringify({action,...data}));if(['signout','delete-account'].includes(action))arrivals.forget();return r};
function cloudField(label,node){const n=el('label','native-field');n.append(el('span','',label),node);return n}
function cloudInput(placeholder,type='text'){const n=el('input');n.placeholder=placeholder;n.type=type;n.setAttribute('aria-label',placeholder);return n}
function cloudSelect(items){const n=el('select');for(const [v,t] of items){const o=el('option','',t);o.value=v;n.append(o)}return n}
function cloudButton(label,fn,style='secondary'){const b=button(label,async()=>{b.disabled=true;try{await fn()}catch(e){toast(e.message)}finally{b.disabled=false}},style);return b}
function cloudURL(url,host){const u=new URL(url);if(u.protocol!=='https:'||u.hostname!==host)throw Error('Unexpected provider link');return u.href}
function cloudLink(url,label,host){const a=el('a','',label);a.href=cloudURL(url,host);a.target='_blank';a.rel='noopener noreferrer';return a}
function cloudPanel(head,sub){const p=el('div','panel product-panel connected-panel');p.append(el('h3','',head),el('p','muted',sub));return p}
function privacyLink(legal){const p=el('p','muted');for(const [name,href] of [['Privacy','/privacy.html'],['Rules','/rules.html'],...(legal?[['Legal notice','/legal.html']]:[])]){const a=el('a','',name);a.href=href;a.target='_blank';a.rel='noopener';if(p.childNodes.length)p.append(' · ');p.append(a)}return p}
/* The number is all that is needed to remove a file. The key of a link stays out of the mail. */
async function reportFile(id){const {contact}=await connectedCall('status');if(!contact)throw Error('This copy of Folio has no address for reports.');
 const mail=el('a','link','Write an email');mail.href='mailto:'+contact+'?subject='+encodeURIComponent('Report a file')+'&body='+encodeURIComponent('Number of the file: '+id+'\n\nWhat is in the file, and why should it be removed?\n\n\nMy name:\n');
 openSheet('Report this file',el('p','muted','Is it against the law, or does it break your rights? Write to '+contact+' with this number and say what is wrong. Folio cannot open the file, so your description matters.'),el('p','report-number',id),mail,cloudButton('Copy the number',async()=>{await navigator.clipboard.writeText(id);toast('Copied',true)}),privacyLink())}
const reportLink=id=>cloudButton('Report this file',()=>reportFile(id),'link');
async function drawAccount(){
 title('Account','Folio works without an account. With one you can send files and keep your devices in step.');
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
   /* Without a mail service nobody can create an account by email, so beside Google the form would lead nowhere. */
   if(d.signup||!d.google){const form=el(d.google?'details':'div',d.google?'native-more':'');if(d.google)form.append(el('summary','','Use email and password'));
    form.append(cloudField('Email',email),cloudField('Password',password),cloudButton('Sign in',()=>auth('signin'),d.google?'secondary':'primary'));if(d.signup)form.append(cloudButton('Create account',()=>auth('signup')));else form.append(el('p','muted','New accounts are created by the person who runs this site.'));panel.append(form)}
   if(d.privacy)panel.append(privacyLink(d.legal));
   return;
  }
  panel.append(el('strong','',d.user.email),el('p','muted','You stay signed in on this device until you sign out.'),cloudButton('Switch account',()=>leaveSheet('Switch account',d.sync,async()=>{if(d.google){const r=await connectedCall('google-start');location.assign(r.url)}else{await connectedCall('signout');render()}})),cloudButton('Sign out',()=>leaveSheet('Sign out',d.sync,async()=>{await connectedCall('signout');render()})),cloudButton('Delete account',async()=>{if(!await beforeLeavingDrive()||!await askFirst('Delete your Folio account?','This removes your username, devices, transfers and Google Drive connection for good. Files on this device and in your Google Drive stay.','Delete account',true))return;await connectedCall('delete-account');toast('Account deleted',true);render()}));if(d.privacy)panel.append(privacyLink(d.legal));
  const handle=el('span','','…'),named=el('p','account-name'),rename=button('Change',()=>usernameSheet(handle.textContent.slice(1),()=>render()),'link');rename.hidden=true;named.append(el('span','muted','Username '),handle,rename);panel.children[1].after(named);
  try{const info=await connectedCall('account-info');if(!panel.isConnected)return;handle.textContent=info.handle?'@'+info.handle:'not chosen yet';rename.hidden=!info.handle;if(!info.handle)askUsername();$('#device-settings').before(devicesPanel(info))}catch(e){panel.append(el('p','muted',e.message))}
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
  actions.append(cloudButton('Disconnect Drive',async()=>{if(!await beforeLeavingDrive()||!await askFirst('Disconnect Google Drive?','The files here and in your Drive stay.','Disconnect'))return;await connectedCall('drive-disconnect');render()}));
  const more=el('details','native-more');more.append(el('summary','','How sync works'),el('p','muted','Folio syncs when you open it, a few seconds after a change, and every minute while it is open. Edits, new names and deletions reach every device. Deleted files go to the trash in Folio and in Drive, where Google keeps them for 30 days. If you edit a file on two devices, both versions stay. For each file or folder you can choose “Only on this device” or “Only in Drive”. Files you add to the Drive folder yourself do not appear in Folio, because it can only see files it put there.'));
  controls.prepend(line,space);controls.append(actions,more);await check();
 }catch(e){if(panel.isConnected)panel.replaceChildren(el('p','muted',e.message))}
}
function devicesPanel(info){
 const panel=cloudPanel('Your devices','Files sent to you are encrypted for each of these devices. Confirm a new one from an old one, so that others are not asked about it.'),many=info.devices.length>1;
 for(const d of info.devices){
  const row=el('div','cloud-transfer-row'),text=el('div'),acts=el('div','buttons');text.append(el('strong','',d.label),el('p','muted',d.here?'This device':(!d.ready?'Has not opened the new Folio yet':d.trusted?'Confirmed':'Not confirmed')+' · last used '+new Date(d.last_seen).toLocaleDateString()));
  if(!d.here&&d.ready&&!d.trusted)acts.append(cloudButton('Confirm',()=>compareSheet({title:'Confirm '+d.label,note:'Open Account on the other device and tap Confirm there too. Both show the same numbers if everything is right.',load:()=>connectedCall('device-code',{id:d.id}),save:qr=>connectedCall('device-confirmed',{id:d.id,qr}),done:()=>{toast('Device confirmed',true);if(current==='account')render()}}),'primary'));
  if(!d.here)acts.append(cloudButton('Remove',async()=>{if(!await askFirst('Remove '+d.label+'?','New files are no longer encrypted for it, and Folio signs out there when it is next opened. Files it already has stay on it. If the device was lost or stolen, also sign it out in your Google account.','Remove',true))return;await connectedCall('device-remove',{id:d.id});toast('Device removed',true);render()}));
  row.append(text,acts);panel.append(row)}
 if(many)panel.append(el('p','muted','If you see a device you do not know, remove it and change the password of your Google account.'));return panel
}
/* ---- comparing codes, with a person or between two devices of one's own ---- */
async function compareSheet({title,note,load,save,done}){
 const code=await load();if(code.confirmFirst){const d=openSheet('Confirm your devices first',el('p','muted','Your account has '+(code.confirmFirst===1?'a device':code.confirmFirst+' devices')+' that this one has not confirmed. Confirm or remove '+(code.confirmFirst===1?'it':'them')+' in Account, then compare again.'),button('Open Account',()=>{d.close();show('account')},'primary'));return}
 if(code.ask)return askSheet(code);
 const cv=el('canvas','code-picture'),numbers=el('div','code-numbers'),warn=el('p','code-warning'),pick=el('input'),cells=await qrPicture(code.qr),dot=6;cv.width=cv.height=cells.length*dot;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.fillStyle='#000';cells.forEach((row,i)=>row.forEach((on,j)=>on&&x.fillRect(j*dot,i*dot,dot,dot)));
 cv.setAttribute('role','img');cv.setAttribute('aria-label','Code to scan');for(const half of code.digits)numbers.append(el('p','',half));warn.hidden=true;warn.setAttribute('role','alert');
 const finish=async()=>{await save(code.qr);d.close();done()},wrong=()=>{warn.hidden=false;warn.textContent='The codes are different. Send nothing yet. Close this on both devices, open it again and compare once more. If they still differ, someone may be reading along.'};
 pick.type='file';pick.accept='image/*';pick.setAttribute('capture','environment');pick.hidden=true;pick.onchange=async()=>{const f=pick.files[0];pick.value='';if(!f)return;try{if(await qrFromPhoto(f)===code.qr)await finish();else wrong()}catch(e){toast(e.message)}};
 const d=openSheet(title,el('p','muted',note),cv,numbers,warn,pick,cloudButton('The numbers match',finish,'primary'),button('Scan the other code',()=>pick.click(),'secondary'),button('They are different',wrong,'link'));d.classList.add('code-sheet')
}
const comparePerson=(handle,done)=>compareSheet({title:'Compare codes with @'+handle.replace(/^@/,''),note:'Do this side by side, or in a call where you know the voice. The other person opens Share, then “Compare codes”, and enters your username.',load:()=>connectedCall('person-code',{handle}),save:qr=>connectedCall('person-checked',{handle,qr}),done:()=>{toast('@'+handle.replace(/^@/,'')+' is checked on this device',true);done?.()}});
function compareWith(){const name=cloudInput('@username'),d=openSheet('Compare codes',el('p','muted','Then you both know that nobody has slipped in between. Without it, Folio notices when a person’s devices change, but has to rely on its server the first time.'),cloudField('Username of the other person',name),cloudButton('Show the code',async()=>{const h=plainHandle(name.value);if(!h)throw Error('Enter a username');await connectedCall('person',{handle:h});d.close();await comparePerson(h)},'primary'));name.maxLength=31;name.autocapitalize='none'}
const plainHandle=s=>s.trim().toLowerCase().replace(/^@/,'');
/* Something about the other person has to be decided first. go(accept) tries again with exactly the devices named here. */
function askSheet(r,go,word='Send'){
 const who='@'+r.handle,compare=()=>button('Compare codes',()=>{d.close();comparePerson(r.handle).catch(e=>toast(e.message))},r.ask==='blocked'?'primary':'secondary'),stop=button('Cancel',()=>d.close(),'link'),on=()=>cloudButton(word,async()=>{d.close();await go(r.fresh)},'primary');let d;
 if(r.ask==='none')d=openSheet(who+' is not ready yet',el('p','muted',who+' has to open Folio once first, so that there is a key to encrypt for. Until then you can send an encrypted link.'),button('Create an encrypted link',()=>{d.close();sharePreset={...sharePreset,tab:1};show('send',true)},'primary'),stop);
 else if(r.ask==='blocked')d=openSheet(who+' has a device nobody confirmed',el('p','muted','You compared codes with '+who+' before. Now there is a device that none of the known ones has confirmed. It may simply be a new phone, or someone who got into the account. '+(word==='Send'?'Nothing was sent.':'Nothing was saved.')),compare(),cloudButton('Remove the check',async()=>{await connectedCall('person-unchecked',{handle:r.handle});d.close();toast('The check for '+who+' is removed. Try again.')}),stop);
 else d=openSheet(r.ask==='other'?who+' is another account now':who+' uses a new device',el('p','muted',r.ask==='other'?'The username belonged to someone else when you last shared something. Make sure it is the right person.':'That is normal after a new phone or a cleared browser. It could also be someone who got into the account. If the file matters, ask '+who+' in another way or compare codes.'),...(go?[on()]:[]),compare(),stop);
 d.classList.add('ask-sheet');return d
}
/* ---- a link that was opened ---- */
function linkSheet(){
 const link=arrivedLink;arrivedLink=null;if(!link)return;if(link.broken){toast('This link is not complete. Copy it again, with everything after the #.');return}
 const body=el('div','link-body'),d=openSheet('Someone sent you a file',body);d.classList.add('ask-sheet');
 const opened=x=>{const rows=el('div','line-list'),head=el('div','sheet-file'),text=el('span');text.append(nameLine(x.name),el('small','muted',size(x.blob.size)));head.append(text);
  rows.append(lineRow('eye','Look at it','',()=>previewUnsaved(x.blob,x.name)),lineRow('file','Save in Folio','In the folder “Received”',async()=>{try{const path=await materializeCloud('Received/'+pathCheck(x.name),x.blob,x.info.hash);d.close();toast('Saved '+path,true);await refresh()}catch(e){toast(e.message)}}),lineRow('download','Download','',()=>downloadBlob(x.blob,x.name)));body.replaceChildren(head,rows,el('p','muted','Folio does not know who made this link. Only open files you expect.'),reportLink(link.id))};
 const ask=bytes=>{const field=cloudInput('Password','password');field.autocomplete='off';const go=cloudButton('Open',async()=>opened(await unlockLink(link,bytes,field.value)),'primary');field.onkeydown=e=>{if(e.key==='Enter')go.click()};body.replaceChildren(el('p','muted','The sender protected this file with a password.'),cloudField('Password',field),go)};
 body.append(el('p','muted','The file is encrypted. It is opened here, on your device. You need no account.'),cloudButton('Open file',async()=>{const x=await fetchLink(link);x.locked?ask(x.locked):opened(x)},'primary'),reportLink(link.id))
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
 connectedCall('devices-ready').then(r=>{if(r.joined?.length)toast('New device in your account: '+r.joined.join(', '),true,()=>show('account'),'Look')}).catch(()=>{});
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
const choiceField=c=>{const n=el('div','native-field');n.append(el('span','','File'),c.box);return n};
/* A library file, or one straight from the device. The second kind is only shared, not added to the library. */
function documentChoice(preset){
 const box=el('div','document-choice'),name=el('span','document-name'),pick=button('',()=>pickSheet({title:'Which file?',note:'It is not added to Folio',take:([f])=>useNew(f),use:f=>set(f.path,f.name,f.size)}),'secondary');let value='',file=null;
 function set(v,label,bytes,own=null){value=v;file=own;name.replaceChildren(...(v?[nameLine(label),el('small','muted',size(bytes))]:[]));name.hidden=!v;pick.textContent=v?'Change':'Choose a file';box.dataset.value=v}
 function useNew(f){const key='picked:'+crypto.randomUUID();pickedFiles.set(key,{path:safeName(f.name),blob:f});set(key,f.name,f.size,f)}
 set('');const known=preset?.path&&state.files.find(f=>f.path===preset.path);if(preset?.file)useNew(preset.file);else if(known)set(known.path,known.name,known.size);
 box.append(name,pick);return {box,get value(){return value},get file(){return file}}
}
const copyButton=(url,style)=>cloudButton('Copy link',async()=>{await navigator.clipboard.writeText(url);toast('Link copied',true)},style),sendLink=r=>navigator.share({title:r.name,url:r.url}).catch(e=>{if(e.name!=='AbortError')throw e});
function drawSend(){
 const tab=sharePreset?.tab||0,top=el('div','page-top sub-page');top.append(roundButton('back','Back',()=>show('share',true)),el('h1','heading','Send a file'));content.append(top);
 const preset=sharePreset,quick=cloudPanel('Encrypted link','For someone without Folio, up to 25 MB. The file is encrypted here, and the key is part of the link. Anyone who has the complete link can open the file.');content.append(quick);
 async function loadLink(){
  const d=await connectedCall('status');if(!quick.isConnected)return;
  if(!d.user){quick.append(el('p','muted','Making a link needs an account. Opening one does not.'),button('Sign in first',()=>show('account'),'primary'));return}
  const file=documentChoice(preset),hours=cloudSelect([['1','1 hour'],['24','24 hours'],['48','48 hours']]),opens=cloudSelect([['1','Once'],['5','5 times'],['10','10 times']]),password=cloudInput('Leave empty for none','password'),out=el('div','share-result'),more=el('details','native-more');hours.value='24';opens.value='5';password.autocomplete='new-password';
  more.append(el('summary','','Add a password'),cloudField('Password',password),el('p','muted','Tell it to the other person in another way than the link. Folio cannot recover it.'));
  quick.append(choiceField(file),cloudField('Works for',hours),cloudField('Can be opened',opens),more,cloudButton('Create link',async()=>{if(!file.value)throw Error('Choose a file first');if(password.value&&password.value.length<8)throw Error('Use at least 8 characters for the password');
   out.replaceChildren(el('p','muted','Encrypting and uploading…'));try{const r=await connectedCall('link',{path:file.value,hours:Number(hours.value),opens:Number(opens.value),password:password.value}),field=cloudInput('Encrypted link');field.value=r.url;field.readOnly=true;
    out.replaceChildren(field,copyButton(r.url,'primary'),...(navigator.share?[cloudButton('Send link',()=>sendLink(r))]:[]),el('p','muted','It stops working '+new Date(r.until).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})+'. You can revoke it earlier under Share.'));out.scrollIntoView({block:'center',behavior:'smooth'})}catch(e){out.replaceChildren();throw e}},'primary'),out)
 }
 loadLink().catch(e=>{if(quick.isConnected)quick.append(el('p','muted',e.message))});
 const own=cloudPanel('Google Drive link','The file goes to the “Folio” folder in your own Google Drive, and you get a link to pass on. Anyone with the link can open it until you stop sharing. Google can open this file: it is not end-to-end encrypted. There is no size limit apart from your Drive space.');content.append(own);
 async function loadDrive(){
  const d=await connectedCall('status');if(!own.isConnected)return;
  if(!d.user){own.append(button('Sign in first',()=>show('account'),'primary'));return}
  const s=await connectedCall('drive-status');if(!own.isConnected)return;
  if(!s.connected){own.append(s.available===false?el('p','muted','Google Drive is not set up for this site yet.'):button('Connect Google Drive',()=>show('account'),'primary'));return}
  const pick=documentChoice(preset),made=el('div','share-result');
  own.append(choiceField(pick),cloudButton('Create link',async()=>{if(!pick.value)throw Error('Choose a file first');made.replaceChildren(el('p','muted','Uploading to your Drive…'));try{const r=await connectedCall('drive-share',{path:pick.value}),field=cloudInput('Google Drive link');field.value=r.url;field.readOnly=true;made.replaceChildren(field,copyButton(r.url,'primary'));if(navigator.share)made.append(cloudButton('Send link',()=>sendLink(r)))}catch(e){made.replaceChildren();throw e}},'primary'),made)
 }
 loadDrive().catch(e=>{if(own.isConnected)own.append(el('p','muted',e.message))});
 const direct=cloudPanel('Send to a Folio user','Up to 25 MB, for one day. The file is encrypted here and opened only on the other person’s devices. Folio’s server cannot open it.');content.append(direct);
 async function load(){
  const d=await connectedCall('status');if(!direct.isConnected)return;
  if(!d.user){direct.append(button('Sign in first',()=>show('account'),'primary'));return}
  const choice=documentChoice(preset),recipient=cloudInput('@username'),state=el('p','muted person-state');recipient.maxLength=31;recipient.autocapitalize='none';recipient.autocomplete='off';recipient.spellcheck=false;state.setAttribute('role','status');
  const send=async accept=>{const r=await connectedCall('send',{path:choice.value,recipient:plainHandle(recipient.value),accept});if(r.ask)return askSheet(r,send);toast('File sent, encrypted',true);show('share')};
  let asked=0;recipient.oninput=()=>{asked++;state.replaceChildren()};
  recipient.onchange=async()=>{const h=plainHandle(recipient.value),turn=++asked;if(!h)return;try{const p=await connectedCall('person',{handle:h});if(turn!==asked||!state.isConnected)return;
   state.replaceChildren(p.ask==='none'?'@'+p.handle+' has to open Folio once first.':p.checked&&p.ask==='ready'?'@'+p.handle+' is checked. ':'You have not compared codes with @'+p.handle+' yet. ');if(p.ask!=='none')state.append(button('Compare codes',()=>comparePerson(p.handle,()=>recipient.onchange()).catch(e=>toast(e.message)),'link'))}catch(e){if(turn===asked)state.textContent=e.message}};
  direct.append(choiceField(choice),cloudField('Recipient username',recipient),state,cloudButton('Send document',async()=>{if(!choice.value||!recipient.value)throw Error('Choose a file and enter a username');await send()},'primary'));
 }
 load().catch(e=>{if(direct.isConnected)direct.append(el('p','muted',e.message))});
 [own,quick,direct].forEach((p,i)=>p.hidden=i!==tab)
}
/* The Share page: what arrived, what you gave away, and one button to send something. */
function drawShareHome(){
 const send=button('',chooseToSend,'primary pill');send.append(icon('share'),'Send a file');pageTitle('Shared',send);
 const inbox=el('div'),sent=el('div'),sealed=el('div'),drive=el('div'),compareRow=el('div','line-list');compareRow.hidden=true;compareRow.append(lineRow('user','Compare codes','To be sure that you and another person are really connected',compareWith));content.append(el('h2','list-title','Received'),inbox,el('h2','list-title','Shared by you'),sent,sealed,drive,compareRow);
 const note=(box,text)=>box.replaceChildren(el('p','muted',text));note(inbox,'Checking…');
 const line=(name,text,...buttons)=>{const row=el('div','cloud-transfer-row'),info=el('div'),acts=el('div','buttons');info.append(nameLine(name),el('p','muted',text));acts.append(...buttons);row.append(info,acts);return row};
 const take=async(t,accept)=>{const r=await connectedCall('receive',{id:t.id,accept});if(r.ask)return askSheet(r,a=>take(t,a),'Save anyway');toast('Saved '+r.path,true);await refresh();if(inbox.isConnected)await transfers()};
 async function transfers(){
  const data=await connectedCall('inbox');if(!inbox.isConnected)return;inbox.replaceChildren();sent.replaceChildren();const fresh=new Set(data.filter(arrivals.isNew).map(t=>t.id));
  for(const t of data){const mine=t.direction==='sent',expired=Date.parse(t.expires_at)<Date.now(),buttons=[];
   if(!expired&&!mine&&['ready','received'].includes(t.status))buttons.push(cloudButton('Save copy',()=>take(t),'primary'));
   if(!expired&&!mine&&t.status==='ready')buttons.push(cloudButton('Decline',async()=>{await connectedCall('decline',{id:t.id});await transfers()}));
   if(mine&&t.status!=='cancelled')buttons.push(cloudButton('Revoke',async()=>{if(!await askFirst('Take this file back?','It can no longer be opened from now on. Copies that were already downloaded cannot be recalled.','Take back',true))return;await connectedCall('cancel',{id:t.id});await transfers()}));
   if(!expired&&!mine)buttons.push(reportLink(t.id));
   const row=line(t.file_name,(mine?'To ':'From ')+'@'+(t.peer||'unknown')+' · '+(expired?'expired':t.status)+' · '+(t.sealed?'about ':'')+size(t.file_size),...buttons);if(!mine&&!expired&&t.status==='ready'&&fresh.has(t.id))row.classList.add('is-new');(mine?sent:inbox).append(row)}
  arrivals.shown(data);
  if(!inbox.childElementCount)note(inbox,'Files that other Folio users send you appear here.');nothing()
 }
 async function sealedOnes(){
  const list=await connectedCall('links');if(!sealed.isConnected)return;sealed.replaceChildren();
  for(const l of list)sealed.append(line(l.note?.name||'Encrypted link','Encrypted link'+(l.note?.locked?' with password':'')+' · opened '+l.opened+' of '+l.max_opened+' times · until '+new Date(l.expires_at).toLocaleString([],{dateStyle:'short',timeStyle:'short'}),...(l.note?[copyButton(l.note.url)]:[]),cloudButton('Revoke',async()=>{if(!await askFirst('Turn this link off?','The encrypted file is deleted. Copies that were already opened cannot be recalled.','Turn off',true))return;await connectedCall('link-cancel',{id:l.id});await sealedOnes()})));nothing()
 }
 async function links(){
  const s=await connectedCall('drive-status');if(!drive.isConnected||!s.connected)return;const files=await connectedCall('drive-shared');if(!drive.isConnected)return;drive.replaceChildren();
  for(const f of files)drive.append(line(f.name,'Google Drive link, Google can open it · '+size(Number(f.size))+' · '+new Date(f.createdTime).toLocaleDateString(),cloudButton('Copy link',async()=>{await navigator.clipboard.writeText(cloudURL(f.webViewLink,new URL(f.webViewLink).hostname));toast('Link copied',true)}),cloudButton('Stop sharing',async()=>{if(!await askFirst('Stop sharing?','The link to “'+f.name+'” stops working and the copy moves to the trash in your Drive.','Stop sharing',true))return;await connectedCall('drive-unshare',{id:f.id});await links()})));nothing()
 }
 function nothing(){sent.querySelector('.none')?.remove();if(!sent.childElementCount&&!sealed.childElementCount&&!drive.childElementCount)sent.append(el('p','muted none','Nothing shared yet.'))}
 (async()=>{
  const d=await connectedCall('status');if(!inbox.isConnected)return;
  if(!d.user){inbox.replaceChildren(el('p','muted','Sign in to receive files from other Folio users and to create links. Sending with an app works without an account.'),button('Sign in',()=>show('account'),'secondary'));nothing();return}
  compareRow.hidden=false;const problems=(await Promise.allSettled([transfers(),sealedOnes(),links()])).filter(r=>r.status==='rejected');if(!inbox.isConnected)return;if(problems.length&&!inbox.querySelector('.cloud-transfer-row'))note(inbox,problems[0].reason.message);nothing()
 })().catch(e=>{if(inbox.isConnected)note(inbox,e.message)})
}
/* Which file? One from Folio, or one straight from the device, which is then shared without being added to the library. */
function chooseToSend(){pickSheet({title:'Which file?',note:'It is not added to Folio',take:([f])=>shareDocument(f,f.name),use:shareFile})}
