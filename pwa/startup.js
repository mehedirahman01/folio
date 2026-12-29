/* PWA install, storage and offline readiness UI. */
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
async function installFolio(){if(installPrompt){await installPrompt.prompt();installPrompt=null;return}const d=document.createElement('dialog');d.className='panel pwa-install-dialog';const h=document.createElement('h2');h.textContent='Install Folio';const p=document.createElement('p');p.textContent='On iPhone or iPad: open Folio in Safari, use Share, choose Add to Home Screen, and enable Open as Web App. On Chrome or Edge, open the browser menu and select Install app. Installation does not require an Apple developer account.';const b=document.createElement('button');b.textContent='Done';b.className='primary';b.onclick=()=>d.close();d.append(h,p,b);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal()}
function drawPwaDevice(){
 title('Offline & install','Install Folio on your home screen and prepare the tools you use offline.');
 const p=cloudPanel('Install on this device','Folio then opens from your home screen like an app. No app store is needed.');p.append(button('Install Folio',installFolio,'primary'));if(!matchMedia('(display-mode:standalone)').matches)content.append(p);
 catalog().then(c=>{if(c.apps&&content.contains(offline))offline.before(appDownloads())}).catch(()=>{});
 const offline=cloudPanel('Use Folio without internet','Download the PDF tools once and they work offline. Office, text recognition and advanced tools can be added under Extra tools.');content.append(offline);
 const msg=el('p','muted','Checking offline availability…');offline.append(msg);
 const run=cloudButton('Download for offline use',async()=>{const r=await installBrowserPack('core',(n,t)=>msg.textContent='Downloading '+n+' of '+t+'…');msg.textContent=r.installed?'The PDF tools work offline on this device.':'The download did not finish. Try again.';toast('Ready for offline use',true)},'primary');offline.append(run);
 packState('core').then(r=>{if(offline.isConnected)msg.textContent=r.installed?'The PDF tools work offline on this device ('+size(r.bytes)+').':'Not downloaded yet ('+size(r.bytes)+').'}).catch(e=>{if(offline.isConnected)msg.textContent=e.message});
 const storage=cloudPanel('Your files on this device','Folio keeps your documents inside this browser, not on a server. A phone or browser can clear that space when it runs low, so keep a second copy of anything important.');content.append(storage);
 const kept=el('p',''),row=(text,...controls)=>{const r=el('div','storage-row');r.append(el('p','muted',text),...controls);return r};kept.setAttribute('role','status');storage.append(kept);
 const protect=row('Ask this browser not to clear Folio’s files on its own.',cloudButton('Protect my files',async()=>{const granted=await navigator.storage.persist();toast(granted?'Your files are protected on this device.':'This browser said no. Adding Folio to your home screen can help. Until then, keep a backup.',granted);await showKept()}));protect.hidden=true;
 const input=el('input');input.type='file';input.accept='.zip';input.hidden=true;input.onchange=async()=>{if(!input.files.length)return;try{if(!await askFirst('Add the files from this backup?','Files you already have are not overwritten.','Add files'))return;await importWorkspace(input.files[0]);await refresh();toast('Backup restored',true)}catch(e){toast(e.message)}finally{input.value=''}};
 storage.append(row('Save all your documents as one ZIP file. Put it in the Files app, on your computer or in a cloud.',cloudButton('Save a backup',exportWorkspace,'primary')),row('Bring documents back from a backup you saved earlier.',button('Restore a backup',()=>input.click()),input),protect,driveBackupRow(row));
 async function showKept(){const files=await listStore('files'),safe=await navigator.storage?.persisted?.().catch(()=>false);if(!storage.isConnected)return;const away=state.files.filter(f=>f.away).length;kept.textContent=files.length+(files.length===1?' document':' documents')+', '+size(files.reduce((n,f)=>n+f.blob.size,0))+'.'+(away?' '+away+' more only in Google Drive, not part of a backup.':'')+(safe?' This browser has agreed not to clear them on its own.':'');protect.hidden=safe||!navigator.storage?.persist}
 showKept().catch(()=>{});
 const about=cloudPanel('About Folio','Folio is a changed version of BentoPDF 2.8.12, with other open-source engines. It is not made or checked by the BentoPDF team.');about.append(el('p','muted','Folio: © 2026 Mehedi Rahman. BentoPDF: © its authors. Free software under the GNU AGPL-3.0: you may use, change and pass it on under that license. It comes without any warranty, as far as the law allows.'));const links=el('div','buttons');for(const [label,href] of [['Folio source code','/folio-source.zip'],['License (AGPL-3.0)','/UPSTREAM-BENTOPDF-LICENSE.txt'],['Licenses of all parts','/OPEN-SOURCE-LICENSES.txt'],['Source code of all parts','/SOURCE-CODE.txt'],['BentoPDF source','https://github.com/alam00000/bentopdf/tree/v2.8.12']]){const a=el('a','link',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';links.append(a)}about.append(links);content.append(about);
}
/* The ready-made apps. On a phone or computer of the other kind they are still offered, to pass on. */
function appDownloads(){
 const p=cloudPanel('Apps for Windows and Android','Both open the same Folio in a window of its own and update by themselves. The first start needs the internet.'),row=(name,note,href,label)=>{const r=el('div','storage-row app-row'),t=el('div'),a=el('a','app-download',label);t.append(el('strong','',name),el('p','muted',note));a.href=href;a.setAttribute('download','');r.append(t,a);return r};
 p.append(row('Windows, portable','Nothing to install. Put Folio.exe in a folder of your own or on a USB stick. Its files stay next to it, in “Folio-Data”. Windows warns about unknown programs: choose “More info”, then “Run anyway”.','/downloads/Folio.exe','Download for Windows'),row('Android','Open the downloaded file and allow your browser to install apps when Android asks.','/downloads/Folio.apk','Download for Android'),el('p','muted','iPhone, iPad and Mac: open Folio in Safari, press Share, then “Add to Home Screen” or “Add to Dock”.'));return p
}
async function exportWorkspace(){
 const files=await listStore('files');const total=files.reduce((n,x)=>n+x.blob.size,0);if(total>96*1024*1024||files.length>5000)throw Error('Backup exceeds the 96 MiB or 5,000-file limit. Export individual documents instead.');
 const {default:JSZip}=await import('/assets/jszip.min-BJikmfrD.js');const zip=new JSZip();for(const f of files)zip.file(f.path,f.blob);const blob=await zip.generateAsync({type:'blob',compression:'STORE'});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='Folio-backup.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function importWorkspace(file){
 if(file.size>100*1024*1024)throw Error('Backup exceeds 100 MiB');const data=await file.arrayBuffer();validateOfficeZip(data,96*1024*1024,96*1024*1024);
 const {default:JSZip}=await import('/assets/jszip.min-BJikmfrD.js'),zip=await JSZip.loadAsync(data);for(const [p,f] of Object.entries(zip.files)){if(f.dir)continue;if(f.unsafeOriginalName&&f.unsafeOriginalName!==p)throw Error('Unsafe archive path');pathCheck(p)}for(const [p,f] of Object.entries(zip.files)){if(!f.dir)await storeFile(p,await f.async('blob'),true)}
}
if('serviceWorker' in navigator){const hadWorker=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadWorker)toast('Folio was updated. Close and reopen it to use the new version.')});navigator.serviceWorker.register('/sw.js',{scope:'/'}).then(worker=>{
  // Phones keep an app open for days, and browsers look for a new version only when a page is opened.
  let asked=Date.now();const ask=()=>{if(document.hidden||Date.now()-asked<36e5)return;asked=Date.now();worker.update().catch(()=>{})};
  document.addEventListener('visibilitychange',ask);setInterval(ask,6e5)
 }).catch(e=>console.warn('Offline worker registration failed',e.name));
 renewOffline();navigator.serviceWorker.addEventListener('controllerchange',()=>setTimeout(renewOffline,2000))
}
async function renewOffline(){
 try{const mark='/__folio_renew__/core',names=(await caches.keys()).filter(n=>n.startsWith('folio-shell-'));let wanted=false;
  for(const n of names)wanted=wanted||!!await(await caches.open(n)).match(mark);
  if(!wanted||!navigator.onLine||!navigator.serviceWorker.controller)return;
  moduleCatalog=null;await installBrowserPack('core');for(const n of names)await(await caches.open(n)).delete(mark)
 }catch{/* Tried again the next time Folio is opened. */}
}
