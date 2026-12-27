/* Says when another Folio user has sent a file: a number on Share, and once a short message. Folio looks when it is opened,
   when you come back to it, and every minute while it is on the screen. */
const arrivals=(()=>{
 const KEY='folio-seen-arrivals',GAP=60000;let waiting=[],told=new Set(),lookedAt=0,looking=false;
 const seen=new Set(readSeen());function readSeen(){try{const v=JSON.parse(localStorage.getItem(KEY));return Array.isArray(v)?v:[]}catch{return []}}
 const open=list=>list.filter(t=>t.direction!=='sent'&&t.status==='ready'&&Date.parse(t.expires_at)>Date.now());
 const isNew=t=>!seen.has(t.id);
 function mark(){
  const n=waiting.length;document.querySelectorAll('[data-view=share]').forEach(b=>{b.querySelector('.count')?.remove();if(n){const c=el('span','count',n>9?'9+':String(n));c.setAttribute('aria-label',n===1?'1 new file':n+' new files');b.append(c)}});
  try{(n?navigator.setAppBadge?.(n):navigator.clearAppBadge?.())?.catch(()=>{})}catch{}
 }
 /* Every place that has just read the list hands it over, so the number is right without asking twice. */
 function take(list){
  lookedAt=Date.now();waiting=open(list).filter(isNew);const fresh=waiting.filter(t=>!told.has(t.id));mark();if(!fresh.length)return;fresh.forEach(t=>told.add(t.id));
  if(current==='share'&&screen.hidden)return;say(fresh)
 }
 /* Another message is read to its end first. */
 function say(fresh){
  if(!toastBox.hidden)return setTimeout(()=>say(fresh),1000);if(current==='share'&&screen.hidden)return;const [t]=fresh;
  toast(fresh.length===1?'@'+(t.peer||'someone')+' sent you '+(t.sealed?'a file':t.file_name):fresh.length+' new files were sent to you',true,()=>{document.querySelectorAll('dialog[open]').forEach(d=>{if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()});show('share')},'Open')
 }
 async function look(){
  if(looking||document.hidden||!navigator.onLine||Date.now()-lookedAt<GAP-1000)return;looking=true;
  try{if((await getMeta('session'))?.session){lookedAt=Date.now();take(await connectedCall('inbox'))}else if(waiting.length){waiting=[];mark()}}catch{}finally{looking=false}
 }
 /* The page Share shows them, so they are no longer new; the list is kept short. */
 function shown(list){const now=open(list);for(const t of now)seen.add(t.id);localStorage.setItem(KEY,JSON.stringify([...seen].slice(-200)));waiting=[];mark()}
 function start(){look();setInterval(look,GAP);document.addEventListener('visibilitychange',()=>{if(!document.hidden){lookedAt=Math.min(lookedAt,Date.now()-GAP+15000);look()}});window.addEventListener('online',look)}
 return {start,look,take,shown,isNew,forget(){waiting=[];told=new Set();lookedAt=0;mark()}}
})();
