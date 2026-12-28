/* The Reports page: what people reported and own notes. Only an account on the list in the database gets anything here; for everyone else
   the entry never appears and every call is refused. Reports come from strangers, so they are shown as plain text and pictures only, and
   nothing of them is kept on the device. */
const REPORT_STATES=[['new','New'],['planned','Planned'],['done','Done'],['declined','Not planned']],reportState=s=>REPORT_STATES.find(x=>x[0]===s)?.[1]||s;
let reportFilter='open';
/* Below the settings in Account. */
async function reportsEntry(box){
 let fresh;try{fresh=(await connectedCall('reports-new')).fresh}catch{return}if(typeof fresh!=='number'||!box.isConnected||box.querySelector('.reports-entry'))return;
 const row=lineRow('star','Reports',fresh?fresh+(fresh===1?' new report':' new reports'):'Nothing new',()=>show('reports')),panel=el('div','panel line-rows reports-entry');panel.append(row);box.querySelector('.version-line').before(panel)
}
function drawReports(){
 const head=el('div','scan-head'),tools=el('div','segmented wide'),note=el('p','muted','Loading…'),wait=el('div');note.setAttribute('role','status');
 head.append(backButton(()=>show('account',true)),el('strong','','Reports'),roundButton('plus','Add a note',()=>addNote(load)),roundButton('more','More',()=>{const d=openSheet('Reports',lineRow('trash','Delete a flood','New reports of the last 24 hours that came without an account',()=>{d.close();sure('Delete all new reports of the last 24 hours that came without an account?',async()=>{const n=(await connectedCall('reports-flood')).gone;toast(n+(n===1?' report':' reports')+' deleted',true);load()})}))}));
 tools.setAttribute('role','group');tools.setAttribute('aria-label','Show');content.append(head,tools,wait);wait.append(note);let list=[],full=false;
 const here=()=>wait.isConnected,draw=()=>{
  if(!here())return;tools.replaceChildren(...[['open','Open'],['closed','Closed'],['all','All']].map(([id,label])=>{const b=button(label,()=>{reportFilter=id;draw()},'');b.setAttribute('aria-pressed',String(reportFilter===id));return b}));content.querySelector('.page-find')?.remove();content.querySelector('.page-list')?.remove();
  pageFind('Search reports',(box,q)=>{
   const seen=list.filter(r=>(reportFilter==='all'||(reportFilter==='open')===['new','planned'].includes(r.status))&&(!q||(r.message+' '+(r.note||'')).toLowerCase().includes(q.toLowerCase())));
   if(!seen.length){box.append(el('p','muted centre',list.length?'Nothing here.':'No reports yet.'));return}
   const rows=el('div','panel line-rows');for(const r of seen)rows.append(lineRow(r.kind==='idea'?'star':'chat',r.message.split('\n')[0].slice(0,90),reportState(r.status)+' · '+(r.own?'My note':r.kind==='idea'?'Idea':'Problem')+' · '+new Date(r.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+(r.shots?' · '+r.shots+(r.shots===1?' picture':' pictures'):''),()=>reportCard(r,load)));box.append(rows);
   if(!full&&!q)box.append(button('Show older',async()=>{try{const older=(await connectedCall('reports',{before:list.at(-1).id})).list;full=older.length<200;list.push(...older);draw()}catch(e){toast(e.message)}},'secondary'))
  })};
 async function load(){try{list=(await connectedCall('reports')).list;full=list.length<200;wait.replaceChildren();draw()}catch(e){note.textContent=navigator.onLine?e.message:'Reports need the internet.';wait.replaceChildren(note,button('Try again',load,'secondary'))}}
 load()
}
/* Asks once before something is gone for good. */
function sure(question,run){const d=openSheet('Delete?',el('p','',question),cloudButton('Delete',async()=>{await run();d.close()},'primary'),button('Cancel',()=>d.close(),'secondary'));d.classList.add('ask-sheet')}
function addNote(done){
 let kind='problem';const types=el('div','segmented'),text=el('textarea'),mark=()=>types.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
 for(const [id,label] of [['problem','Problem'],['idea','Idea']]){const b=button(label,()=>{kind=id;mark()},'');b.dataset.kind=id;types.append(b)}mark();text.rows=5;text.maxLength=4000;text.placeholder='What do you want to remember?';text.setAttribute('aria-label','Your note');
 const save=cloudButton('Save',async()=>{await connectedCall('report-add',{kind,message:text.value.trim()});d.close();toast('Saved',true);done()},'primary');save.disabled=true;text.oninput=()=>{save.disabled=text.value.trim().length<3};const d=openSheet('Add a note',types,text,save);d.classList.add('report-sheet')
}
const reportText=r=>[r.kind==='idea'?'Idea':'Problem',new Date(r.created_at).toISOString().slice(0,16).replace('T',' ')+' UTC',r.message,...Object.entries(r.details||{}).map(([k,v])=>k+': '+(Array.isArray(v)?v.join(' | '):v)),...(r.note?['Note: '+r.note]:[])].join('\n');
function reportCard(r,done){
 let status=r.status;const message=el('p','report-message',r.message),states=el('div','segmented'),text=el('textarea'),pictures=el('div','report-shots'),mark=()=>states.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.state===status)));
 for(const [id,label] of REPORT_STATES){const b=button(label,()=>{status=id;mark()},'');b.dataset.state=id;states.append(b)}mark();states.setAttribute('role','group');states.setAttribute('aria-label','State');
 text.rows=3;text.maxLength=4000;text.value=r.note||'';text.placeholder='Private note';text.setAttribute('aria-label','Private note');
 const more=el('details','native-more'),list=el('dl','report-details');for(const [k,v] of Object.entries(r.details||{}))list.append(el('dt','',k),el('dd','',Array.isArray(v)?v.join('\n')||'none':String(v)));more.append(el('summary','','What was sent along'),list);
 const save=cloudButton('Save',async()=>{await connectedCall('report-mark',{id:r.id,status,note:text.value});d.close();toast('Saved',true);done()},'primary');
 const row=el('div','report-actions');row.append(button('Copy as text',async()=>{try{await navigator.clipboard.writeText(reportText(r));toast('Copied',true)}catch{toast('Copying is not possible here.')}},'secondary'));
 if(r.shots)row.append(button('Delete pictures',()=>sure('Delete the pictures of this report? The text stays.',async()=>{await connectedCall('report-delete',{id:r.id,shots:true});d.close();done()}),'secondary'));
 row.append(button('Delete',()=>sure(r.own?'Delete this note?':'Delete this report?',async()=>{await connectedCall('report-delete',{id:r.id});d.close();done()}),'secondary'));
 const d=openSheet(r.own?'My note':r.kind==='idea'?'Idea':'Problem',el('p','muted',new Date(r.created_at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})+(r.own?'':r.account?' · with an account':' · without an account')),message,pictures,...(r.own?[]:[more]),states,text,save,row);d.classList.add('report-sheet','report-card');
 if(r.shots)connectedCall('report-shots',{id:r.id}).then(x=>pictures.append(...x.shots.filter(s=>/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)).map((s,i)=>{const b=button('',()=>b.classList.toggle('open'),'report-shot'),img=el('img');img.src=s;img.alt='Picture '+(i+1);b.append(img);return b}))).catch(e=>toast(e.message))
}
