/* Unfinished work. Phones close Folio in the background without a warning, so every tool keeps its files and settings on this
   device while they change. They go once the result was taken, with "Start new", or after a day without a touch.
   Typed passwords are never part of it. */
const UNFINISHED_DAYS=1, SCAN_DAYS=7, UNFINISHED_LIMIT=300*1024*1024;
const unfinished=(()=>{
 let all={},queue=Promise.resolve(),written={};const DAY=864e5,filesKey=id=>'unfinished-files-'+id;
 const inOrder=work=>queue=queue.then(work).catch(()=>{});
 /* Another tab may have changed the list, so it is read again inside every change. */
 const change=fn=>tx(['meta'],'readwrite',async t=>{const m=t.objectStore('meta'),now=await reqResult(m.get('unfinished'))||{};await fn(now,m);await reqResult(m.put(now,'unfinished'));all=now});
 const drop=id=>{delete all[id];delete written[id];return inOrder(()=>change(async(now,m)=>{delete now[id];await reqResult(m.delete(filesKey(id)))}))};
 function save(id,name,files,state){
  if(files.reduce((n,f)=>n+f.size,0)>UNFINISHED_LIMIT)return drop(id);
  const same=files.map(scanKey).join(';'),entry={name,first:files[0].name,count:files.length,at:Date.now(),state};all[id]=entry;
  return inOrder(async()=>{
   const kept=written[id]===same?null:await Promise.all(files.map(async f=>({name:f.name,modified:f.lastModified,...await freeze(new Blob([f],{type:f.type}))})));
   await change(async(now,m)=>{if(kept)await reqResult(m.put(kept,filesKey(id)));now[id]=entry});written[id]=same
  })
 }
 async function load(id){
  await queue;const entry=all[id],kept=entry&&await getMeta(filesKey(id));if(!kept?.length){if(entry)drop(id);return null}
  written[id]=null;return {...entry,files:kept.map(thaw).map(f=>new File([f.blob],f.name,{type:f.blob.type,lastModified:f.modified}))}
 }
 /* Gone even if its files can't be read any more. Gives back a way to undo it. */
 async function discard(id){const kept=await load(id).catch(()=>null);await drop(id);return kept&&(()=>save(id,kept.name,kept.files,kept.state))}
 async function tidy(){
  await change(async(now,m)=>{for(const [id,e] of Object.entries(now))if(Date.now()-e.at>UNFINISHED_DAYS*DAY){delete now[id];await reqResult(m.delete(filesKey(id)))}
   const scan=await reqResult(m.get('scan-draft'));if(!scan)return;
   if(!scan.at)await reqResult(m.put({...scan,at:Date.now()},'scan-draft'));
   else if(scan.taken||Date.now()-scan.at>SCAN_DAYS*DAY){for(const p of scan.pages)await reqResult(m.delete('scan-page-'+p.id));await reqResult(m.delete('scan-draft'))}})
 }
 const ready=inOrder(tidy);
 const when=at=>{const m=Math.floor((Date.now()-at)/6e4),say=(n,word)=>n+' '+word+(n===1?'':'s')+' ago';return m<1?'just now':m<60?say(m,'minute'):m<1440?say(Math.floor(m/60),'hour'):say(Math.floor(m/1440),'day')};
 const note=e=>(e.count>1?e.first+' and '+(e.count-1)+' more':e.first)+' · '+when(e.at);
 /* The question a tool asks when it is opened again. */
 function card(id,go){
  const entry=all[id];if(!entry)return null;const box=el('div','panel unfinished'),row=el('div','buttons');
  const fresh=async()=>{const back=await discard(id);box.hidden=true;if(back)toast('Unfinished work removed',false,()=>{back();box.hidden=false})};
  row.append(button('Continue',go,'primary'),button('Start new',fresh,'secondary'));
  box.append(el('h2','','Continue where you left off?'),el('p','muted',note(entry)),row);return box
 }
 return {ready,save,load,drop,discard,card,note,when,get list(){return Object.entries(all).map(([id,e])=>({id,...e})).sort((a,b)=>b.at-a.at)}}
})();
