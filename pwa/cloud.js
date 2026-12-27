/* Browser client for the v1.1 Supabase project and Drive broker.
   Public project key only. The Supabase session is stored in this browser's IndexedDB so sign-in
   survives a reload; Google tokens stay in memory. The service worker never caches either. */
let cfg=null,cloudSession=null,cloudEnabled=false,cloudBusy=false,cloudLast=null,cloudError=null,cloudConnection=null,cloudProgress=null;
const cloudLimit=25*1024*1024,driveLimit=50*1024*1024;
async function cloudConfig(){
 if(cfg)return cfg;try{const r=await originalFetch('/cloud-config.json',{cache:'no-store'});if(!r.ok)return null;const c=await r.json();if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)||!c.anon_key||c.anon_key.startsWith('sb_secret_'))return null;
 if(c.anon_key.split('.').length===3){const p=c.anon_key.split('.')[1].replaceAll('-','+').replaceAll('_','/');if(JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'='))).role!=='anon')return null}
 cfg=c;return cfg}catch{return null}
}
const googleReason=r=>r.json().then(d=>d.error?.errors?.[0]?.reason||'',()=>'');
async function providerFetch(url,{method='GET',headers={},body,raw=false}={}){
 const r=await originalFetch(url,{method,headers,body,redirect:'error',cache:'no-store',credentials:'omit'});
 if(!r.ok){let message='';if(cfg&&url.startsWith(cfg.url+'/'))try{const d=await r.json();message=d.msg||d.message||d.error_description||(typeof d.error==='string'?d.error:'')}catch{}
  const reason=url.startsWith('https://www.googleapis.com/')?await googleReason(r):'';
  throw Object.assign(Error(message||'Provider request failed (HTTP '+r.status+'). Check your account, network and quotas.'),{status:r.status,reason})}
 return raw?await r.blob():r.status===204?{}:await r.text().then(x=>x?JSON.parse(x):{})
}
let restored=null;
function restoreSession(){return restored??=(async()=>{
 const c=await cloudConfig(),s=c&&await getMeta('session');if(s?.url===c?.url&&s?.session?.refresh_token)cloudSession=s.session;
 const y=cloudSession&&await getMeta('sync-choice');if(y&&y.user===cloudSession.user.id){cloudConnection=y.connection;cloudEnabled=true}
})().catch(()=>{})}
const randomText=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const saveSession=()=>saveMeta('session',cloudSession?{url:cfg.url,session:{access_token:cloudSession.access_token,refresh_token:cloudSession.refresh_token,expires_at:cloudSession.expires_at,user:{id:cloudSession.user.id,email:cloudSession.user.email}}}:null);
const saveSyncChoice=()=>saveMeta('sync-choice',cloudEnabled&&cloudSession?{user:cloudSession.user.id,connection:cloudConnection}:null);
/* The choice about sync outlives signing out. This device remembers its own, per account; the account remembers that sync
   is used at all, for a device that has not decided yet. on: true, false (off on this device only) or null (Drive disconnected). */
async function rememberSync(on,tell=true){
 const all=await getMeta('sync-memory')||{},mode=(await placeRules()).mode,id=cloudSession.user.id;if(on===null)delete all[id];else all[id]={on,mode};await saveMeta('sync-memory',all);
 if(tell&&on!==false)await rpc('folio_sync_choice',{choice:on?mode:null}).catch(()=>{})
}
async function resumeSync(ownOnly){
 await restoreSession();if(!cloudSession||cloudEnabled)return {};
 let mode;const own=(await getMeta('sync-memory')||{})[cloudSession.user.id];
 if(own){if(!own.on)return {};mode=own.mode}
 else if(ownOnly)return {};else{mode=(await rpc('folio_account_info',{})).sync_mode;if(!mode||!(await edge('status')).connected)return {};if((await listStore('files')).length)return {ask:true}}
 driveToken=null;cloudConnection=(await driveAccess()).connection_id;await saveMeta('sync-mode',mode);await markGap();cloudEnabled=true;await saveSyncChoice();await rememberSync(true,false);touched(0);return {on:true}
}
const withLock=(name,fn)=>navigator.locks?navigator.locks.request(name,fn):fn();
const expiring=s=>s.expires_at<Date.now()/1000+60;
/* Refresh tokens are single use, so only one tab may refresh at a time. */
async function refreshSession(){return withLock('folio-session',async()=>{
 const s=await getMeta('session');
 if(!s?.session||s.session.user.id!==cloudSession?.user.id){cloudSession=null;cloudEnabled=false;throw Error('Sign in again')}
 cloudSession=s.session;if(!expiring(cloudSession))return;
 try{const r=await sbCall('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:cloudSession.refresh_token},false,{},false);r.expires_at??=Date.now()/1000+(r.expires_in||3600);cloudSession=r;await saveSession()}
 catch(e){if([400,401,403].includes(e.status)){cloudSession=null;cloudEnabled=false;await saveSession();throw Error('Your session ended. Sign in again')}throw e}
})}
async function sbCall(path,method='GET',payload,raw=false,extra={},auth=true){
 const c=await cloudConfig();if(!c)throw Error('Cloud project not configured; see docs/LAUNCH.md');
 const h={apikey:c.anon_key,...extra};if(auth){if(!cloudSession)throw Error('Sign in first');if(expiring(cloudSession))await refreshSession();h.Authorization='Bearer '+cloudSession.access_token}
 let body=payload;if(payload&&!(payload instanceof Blob)&&!(payload instanceof FormData)){h['Content-Type']='application/json';body=JSON.stringify(payload)}
 return providerFetch(c.url+path,{method,headers:h,body,raw})
}
const rpc=(name,data)=>sbCall('/rest/v1/rpc/'+name,'POST',data);
const edge=(action,data={})=>sbCall('/functions/v1/drive','POST',{action,...data});
let driveToken=null;
async function driveAccess(){if(!driveToken||driveToken.user!==cloudSession.user.id||driveToken.until<Date.now()){const t=await edge('token');driveToken={...t,user:cloudSession.user.id,until:Date.now()+(Math.min(t.expires_in||3600,3600)-120)*1000}}return driveToken}
const driveFetch=(token,url,opts={})=>providerFetch(url,{...opts,headers:{Authorization:'Bearer '+token,...opts.headers}}).catch(e=>{if(e.status===401)driveToken=null;throw e});
let authWait=null,authOptions=null; // What the project allows: {signup, google}. Stays null until the project has answered.
/* Accounts need a way to prove who owns them. Google does that; an email sign-up needs a mail service, so
   it is only offered when the site's configuration says there is one. */

async function cloudStatus(){await restoreSession();const c=await cloudConfig();
 if(c&&!authOptions&&navigator.onLine)await(authWait??=originalFetch(c.url+'/auth/v1/settings',{headers:{apikey:c.anon_key},credentials:'omit'}).then(r=>r.ok?r.json():null).then(s=>{if(s)authOptions={signup:!s.disable_signup,google:!!s.external?.google}}).catch(()=>{}).finally(()=>setTimeout(()=>authWait=null,30000)));
 return {configured:!!c,signup:authOptions?.signup!==false&&!!c?.email_signup,google:!!authOptions?.google,privacy:!!c?.privacy,user:cloudSession?{email:cloudSession.user.email,id:cloudSession.user.id}:null,sync:cloudEnabled,mode:(await placeRules()).mode,last:cloudLast,error:cloudError,busy:cloudBusy,progress:cloudProgress}}
/* Everything Folio keeps in Drive is in one visible folder called "Folio". Folio can only see what it put there itself.
   Labels tell its files apart: folder, subfolder, synced (sync) and shared (links). */
const driveApi='https://www.googleapis.com/drive/v3/files',driveUploadApi='https://www.googleapis.com/upload/drive/v3/files';
const labelled=v=>"appProperties has {key='folio' and value='"+v+"'} and trashed=false";
async function driveQuery(token,q,fields){let page=null,items=[],pages=0;do{const r=await driveFetch(token,driveApi+'?'+new URLSearchParams({q,fields:'nextPageToken,files('+fields+')',pageSize:'1000',orderBy:'createdTime desc',...(page?{pageToken:page}:{})}));items.push(...r.files||[]);page=r.nextPageToken;if(++pages>40)throw Error('There are too many files in Google Drive to check safely.')}while(page);return items}
const drivePost=(token,url,data,method='POST')=>driveFetch(token,url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const needsShareAccess=e=>{throw e.status===403&&!/quota|rateLimit/i.test(e.reason||'')?Object.assign(Error('Google Drive has not given Folio permission to store files. Disconnect Google Drive, connect it again and allow access.'),{status:403}):e};
/* Finds or makes the Drive folder for a Folio folder such as "Notes/2026". The oldest wins if two devices made one at once. */
async function driveFolder(token,path='',seen=new Map()){
 if(seen.has(path))return seen.get(path);
 const make=(name,label,parent)=>drivePost(token,driveApi+'?fields=id',{name,mimeType:'application/vnd.google-apps.folder',appProperties:{folio:label},...(parent?{parents:[parent],description:path}:{})}).catch(needsShareAccess);
 let found;
 if(!path)found=(await driveQuery(token,labelled('folder'),'id').catch(needsShareAccess)).pop()||await make('Folio','folder');
 else{const parent=await driveFolder(token,parentPath(path),seen);if(!seen.subfolders)seen.subfolders=await driveQuery(token,labelled('subfolder'),'id,description');found=seen.subfolders.findLast(f=>f.description===path)||await make(filename(path),'subfolder',parent)}
 seen.set(path,found.id);return found.id
}
/* Upload in two steps: Google first gives an address for this one file, then takes the bytes, whatever their size.
   With an id, the file gets a new version instead of a second copy. */
async function driveUpload(token,meta,blob,id=''){
 const type=blob.type||'application/octet-stream',start=await originalFetch(driveUploadApi+(id?'/'+encodeURIComponent(id):'')+'?uploadType=resumable&fields=id,webViewLink,sha256Checksum',{method:id?'PATCH':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Upload-Content-Type':type},body:JSON.stringify(meta),redirect:'error',credentials:'omit'});
 const target=start.ok&&start.headers.get('Location');
 if(!target||new URL(target).origin!=='https://www.googleapis.com'){const reason=await googleReason(start);if(start.status===401)driveToken=null;throw Object.assign(Error(reason==='storageQuotaExceeded'?'Your Google Drive is full.':start.status===403?'Google Drive did not accept the file. Your Drive may be full, or Folio may need to be connected again.':'Google Drive did not accept the upload (HTTP '+start.status+').'),{status:start.status,reason})}
 return providerFetch(target,{method:'PUT',headers:{'Content-Type':type},body:blob})
}
/* Files picked only for sharing are not put in the library; they live here until the page closes. */
const pickedFiles=new Map(),sharedFile=async path=>pickedFiles.get(path)||localFile(path);
async function driveShare(path){
 const file=await sharedFile(path),{access_token:token}=await driveAccess(),name=filename(file.path);
 const sent=await driveUpload(token,{name,parents:[await driveFolder(token,'Shared links')],appProperties:{folio:'shared'}},file.blob);
 try{await drivePost(token,driveApi+'/'+encodeURIComponent(sent.id)+'/permissions',{role:'reader',type:'anyone'})}
 catch(e){await drivePost(token,driveApi+'/'+encodeURIComponent(sent.id),{trashed:true},'PATCH').catch(()=>{});throw Error('Your Google account does not allow links that anyone can open.')}
 return {id:sent.id,name,url:sent.webViewLink}
}
async function driveUnshare(id){
 const {access_token:token}=await driveAccess(),at=driveApi+'/'+encodeURIComponent(id);
 // Close the link first, so that it is dead even if moving the file to the trash fails.
 await driveFetch(token,at+'/permissions/anyoneWithLink',{method:'DELETE'}).catch(e=>{if(e.status!==404)throw e});await drivePost(token,at,{trashed:true},'PATCH');return {ok:true}
}
async function materializeCloud(path,blob,hash){
 const existing=await getStore('files',path);if(existing&&await sha(existing.blob)===hash)return path;
 let use=path;if(existing){const name=filename(path),i=name.lastIndexOf('.');use=(parentPath(path)?parentPath(path)+'/':'')+(i>0?name.slice(0,i):name)+' (cloud '+hash.slice(0,10)+')'+(i>0?name.slice(i):'');const prior=await getStore('files',use);if(prior&&await sha(prior.blob)===hash)return use}
 return (await storeFile(use,blob,true)).path
}
const base64url=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
/* Signed in or not. If the session has ended, the report still goes out, without an account. */
async function sendReport(report){
 const go=auth=>sbCall('/rest/v1/rpc/folio_send_feedback','POST',report,false,{},auth);if(!cloudSession)return go(false);
 try{return await go(true)}catch(e){if(cloudSession&&e.status!==401)throw e;return go(false)}
}
async function sendWaitingReports(){
 if(!navigator.onLine)return;await withLock('folio-reports',async()=>{let queue=await getMeta('reports')||[];while(queue.length){try{await sendReport(queue[0])}catch(e){if(e.status!==400)return}queue=queue.slice(1);await saveMeta('reports',queue)}}).catch(()=>{})
}
window.addEventListener('online',sendWaitingReports);
async function browserConnected(d){
 const a=d.action;await restoreSession();
 if(a==='status')return cloudStatus();
 if(a==='signin'||a==='signup'){if(cloudBusy)throw Error('Wait for the current sync to finish');cloudEnabled=false;cloudSession=null;cloudConnection=null;cloudLast=null;cloudError=null;
 if(typeof d.email!=='string'||typeof d.password!=='string'||d.password.length<8)throw Error('Enter email and password (8+ characters)');
 const r=await sbCall(a==='signup'?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{email:d.email,password:d.password},false,{},false);if(!r.access_token)return {confirmation:true};cloudSession=r;cloudSession.expires_at??=Date.now()/1000+(r.expires_in||3600);await saveSession();await saveSyncChoice();return cloudStatus()}
 if(a==='signout'){if(cloudBusy)throw Error('Pause sync and wait for the current pass before signing out');cloudEnabled=false;try{await sbCall('/auth/v1/logout?scope=local','POST',{})}catch{}cloudSession=null;driveToken=null;cloudConnection=null;cloudLast=null;cloudError=null;await saveSession();await saveSyncChoice();return cloudStatus()}
 /* Straight to Google and back to this address, so that Google names Folio's own address and not the account server's. */
 if(a==='google-start'&&(await cloudConfig())?.google_client_id){const nonce=randomText(),state='signin.'+randomText();await saveMeta('google-signin',{nonce,state,at:Date.now()});
  const hashed=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(nonce)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  return {url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:cfg.google_client_id,redirect_uri:location.origin+'/workspace/',response_type:'id_token',scope:'openid email profile',nonce:hashed,state,prompt:'select_account'})}}
 if(a==='google-start'){const c=await cloudConfig(),verifier=base64url(crypto.getRandomValues(new Uint8Array(48)));await saveMeta('google-signin',{verifier,at:Date.now()});
  const q=new URLSearchParams({provider:'google',redirect_to:location.origin+'/workspace/',code_challenge:base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))),code_challenge_method:'s256',prompt:'select_account'});return {url:c.url+'/auth/v1/authorize?'+q}}
 if(a==='google-finish'){const s=await getMeta('google-signin');await saveMeta('google-signin',null);if(!s||Date.now()-s.at>600000||(d.token?s.state!==d.state:!s.verifier))throw Error('This sign-in was started somewhere else or took too long. Try again.');
  const r=await (d.token?sbCall('/auth/v1/token?grant_type=id_token','POST',{provider:'google',id_token:d.token,nonce:s.nonce},false,{},false):sbCall('/auth/v1/token?grant_type=pkce','POST',{auth_code:d.code,code_verifier:s.verifier},false,{},false));
  // Switching: the previous account is signed out only now, so cancelling keeps it. The same account again keeps its sync.
  if(cloudSession?.user.id===r.user.id){cloudSession=r;cloudSession.expires_at??=Date.now()/1000+(r.expires_in||3600);await saveSession();return cloudStatus()}
  if(cloudSession)await sbCall('/auth/v1/logout?scope=local','POST',{}).catch(()=>{});
  cloudEnabled=false;cloudConnection=null;cloudLast=null;cloudError=null;driveToken=null;cloudSession=r;cloudSession.expires_at??=Date.now()/1000+(r.expires_in||3600);await saveSession();await saveSyncChoice();return cloudStatus()}
 if(a==='delete-account'){if(cloudBusy)throw Error('Wait for the current sync to finish');await sbCall('/functions/v1/account','POST',{action:'delete'});await rememberSync(null,false);cloudEnabled=false;cloudSession=null;driveToken=null;cloudConnection=null;cloudLast=null;cloudError=null;await saveSession();await saveSyncChoice();return cloudStatus()}
 if(a==='profile'){const r=await rpc('folio_profile',{handle:String(d.handle).toLowerCase().replace(/^@/,'')});await saveMeta('handle',{user:cloudSession.user.id,handle:r.handle});return r}
 if(a==='handle-free')return {free:await rpc('folio_handle_free',{handle:d.handle})};
 /* The username of this account. Asked once, then remembered on this device. */
 if(a==='handle'){if(!cloudSession)return {};const known=await getMeta('handle');if(known?.user===cloudSession.user.id&&known.handle)return {handle:known.handle};const r=await rpc('folio_account_info',{});if(r.handle)await saveMeta('handle',{user:cloudSession.user.id,handle:r.handle});return {handle:r.handle||null,name:cloudSession.user.user_metadata?.full_name||cloudSession.user.user_metadata?.name||''}}
 if(a==='account-info'){let id=await getMeta('device_id');if(!id){id=crypto.randomUUID();await saveMeta('device_id',id)}await rpc('folio_device_ping',{device_id:id,device_label:'Folio Web · '+(navigator.platform||'browser').slice(0,65)});return rpc('folio_account_info',{})}
 if(a==='drive-status')return edge('status').catch(e=>{if(e.status===404)return {connected:false,available:false};throw e});
 if(a==='drive-connect')return edge('connect',{direct:!!(await cloudConfig())?.google_client_id});
 if(a==='drive-complete')return edge('complete',{code:d.code,state:d.state});
 if(a==='drive-disconnect'){if(cloudBusy)throw Error('Wait for current sync');cloudEnabled=false;driveToken=null;await saveSyncChoice();await rememberSync(null);return edge('disconnect')}
 if(a==='drive-share')return driveShare(d.path);
 if(a==='drive-unshare')return driveUnshare(d.id);
 if(a==='drive-shared')return driveQuery((await driveAccess()).access_token,labelled('shared'),'id,name,size,webViewLink,createdTime').catch(needsShareAccess);
 if(a==='drive-folder')return {url:'https://drive.google.com/drive/folders/'+encodeURIComponent(await driveFolder((await driveAccess()).access_token))};
 if(a==='sync-enable'){driveToken=null;const t=await driveAccess();cloudConnection=t.connection_id;if(d.mode)await saveMeta('sync-mode',d.mode==='chosen'?'chosen':'all');await markGap();cloudEnabled=true;await saveSyncChoice();await rememberSync(true);return cloudStatus()}
 if(a==='sync-resume')return resumeSync(d.own);
 if(a==='sync-forget')return forgetSynced();
 if(a==='sync-mode'){await saveMeta('sync-mode',d.mode==='chosen'?'chosen':'all');await rememberSync(true);touched(0);return cloudStatus()}
 if(a==='sync-disable'){cloudEnabled=false;await saveSyncChoice();await rememberSync(false);return cloudStatus()}
 if(a==='feedback'){const report={kind:d.kind,message:d.message,details:d.details,shots:d.shots||[]};if(navigator.onLine)try{return await sendReport(report)}catch(e){if(e.status)throw e}
  const queue=await getMeta('reports')||[];if(queue.length>=10)throw Error('Ten reports are already waiting for the internet.');await saveMeta('reports',[...queue,report]);return {waiting:true}}
 if(a==='sync-now')return browserSync();
 if(a==='sync-answer')return answerSync(d);
 if(a==='sync-place')return d.folder?setFolderPlace(d.folder,d.place):setPlace(d.path,d.place);
 if(a==='sync-fetch')return fetchDriveOnly();
 if(a==='drive-space')return driveSpace();
 if(a==='inbox')return rpc('folio_transfers',{});
 if(a==='send'){
  const file=await sharedFile(d.path);if(file.blob.size>cloudLimit)throw Error('This file is larger than 25 MB. Share it with a Google Drive link instead.');const r=await rpc('folio_begin_transfer',{recipient_handle:String(d.recipient).toLowerCase().replace(/^@/,''),file_name:filename(file.path),file_size:file.blob.size,file_hash:await sha(file.blob)}).catch(e=>{throw /space is full/.test(e.message)?Error(e.message+', or share a Google Drive link instead.'):e});
  try{await sbCall('/storage/v1/object/folio-transfers/'+r.object_path.split('/').map(encodeURIComponent).join('/'),'POST',file.blob,false,{'Content-Type':'application/octet-stream','x-upsert':'false'});return await rpc('folio_finish_transfer',{transfer_id:r.id})}
  catch(e){try{await rpc('folio_cancel_transfer',{transfer_id:r.id})}catch{}throw e}
 }
 if(a==='receive'){const r=await rpc('folio_receive_transfer',{transfer_id:d.id}),b=await sbCall('/storage/v1/object/authenticated/folio-transfers/'+r.object_path.split('/').map(encodeURIComponent).join('/'),'GET',null,true);if(b.size!==r.file_size||await sha(b)!==r.file_hash)throw Error('File integrity verification failed');const saved=await materializeCloud('Received/'+filename(pathCheck(r.file_name)),b,r.file_hash);await rpc('folio_mark_received',{transfer_id:r.id});return {path:saved}}
 if(a==='decline')return rpc('folio_decline_transfer',{transfer_id:d.id});
 if(a==='cancel'){const r=await rpc('folio_cancel_transfer',{transfer_id:d.id});try{await sbCall('/storage/v1/object/folio-transfers/'+r.object_path.split('/').map(encodeURIComponent).join('/'),'DELETE')}catch{return {cancelled:true,cleanup_pending:true}}return {cancelled:true}}
 if(a==='quick'){if(!d.consent)throw Error('Explicit consent required');const file=await sharedFile(d.path);if(file.blob.size>cloudLimit||![1,24,48].includes(d.hours))throw Error('Invalid size or expiry');const form=new FormData();form.append('expiryHours',String(d.hours));form.append('files',file.blob,filename(file.path));const r=await providerFetch('https://tempfile.org/api/upload/local',{method:'POST',body:form});if(!r.success||!r.files?.length)throw Error('Upload not confirmed');const url=new URL(r.files[0].url,'https://tempfile.org/');if(url.origin!=='https://tempfile.org')throw Error('Unexpected provider link');return {url:url.href,hours:d.hours}}
 throw Error('Unknown connected action')
}
/* Google returns here after approval. Remove the one-use code from the address bar at once. */
const inQuery=new URLSearchParams(location.search),inHash=new URLSearchParams(location.hash.slice(1)),stateOf=p=>(p.get('state')||'').split('.')[0];
const driveReturn=location.hash.startsWith('#drive-link?')?new URLSearchParams(location.hash.slice(12)):stateOf(inQuery)==='drive'?inQuery:null;
const googleReturn=stateOf(inHash)==='signin'?inHash:null;
if(driveReturn||googleReturn)history.replaceState(null,'',location.pathname);
/* Google sign-in comes back with a one-use code that only works with the secret kept on this device. */
const signinReturn=driveReturn||googleReturn?new URLSearchParams():inQuery,emailReturn=!googleReturn&&!signinReturn.has('error')&&/^#(?:access_token|error)=/.test(location.hash)?location.hash:null;
if(emailReturn||signinReturn.has('code')||signinReturn.has('error'))history.replaceState(null,'',location.pathname);
document.addEventListener('DOMContentLoaded',async()=>{
 if(emailReturn){show('account');toast(emailReturn.startsWith('#error')?'That email link did not work or has expired. Try signing in.':'Email confirmed. You can sign in now.')}
 await restoreSession();
 if(signinReturn.has('code')||signinReturn.has('error')){try{if(!signinReturn.has('code'))throw Error(signinReturn.get('error')==='access_denied'?'Google sign-in was cancelled.':'Google sign-in did not work. Try again.');await browserConnected({action:'google-finish',code:signinReturn.get('code')});toast('Signed in',true)}catch(e){toast(e.message)}show('account')}
 if(googleReturn){try{if(!googleReturn.has('id_token'))throw Error(googleReturn.get('error')==='access_denied'?'Google sign-in was cancelled.':'Google sign-in did not work. Try again.');await browserConnected({action:'google-finish',token:googleReturn.get('id_token'),state:googleReturn.get('state')});toast('Signed in',true)}catch(e){toast(e.message)}show('account')}
 if(driveReturn){try{if(!driveReturn.has('code'))throw Error('Google Drive was not connected.');await browserConnected({action:'drive-complete',code:driveReturn.get('code'),state:driveReturn.get('state')});toast('Google Drive connected',true)}catch(e){toast(cloudSession?e.message:'Sign in to Folio in this browser, then connect Google Drive again.')}show('account')}
 autoSync();await afterSignIn(!!googleReturn||signinReturn.has('code'),!!driveReturn);sendWaitingReports()
});
