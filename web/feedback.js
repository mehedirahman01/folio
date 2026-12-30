/* Report a problem or suggest something. Works without an account; without internet the report waits on the device. */
const FOLIO_VERSION='1.21.1',REPORT_DRAFT='folio-report';
const recentFaults=[];
for(const kind of ['error','unhandledrejection'])window.addEventListener(kind,e=>{const m=String(e.message||e.reason?.message||e.reason||'').slice(0,200);if(m){recentFaults.push(new Date().toISOString().slice(11,19)+' '+m);if(recentFaults.length>3)recentFaults.shift()}});
/* What is sent along. No file, no file name, no account data. */
function reportDetails(){
 const place=screen.hidden?current:$('#tool-title').textContent;
 return {version:FOLIO_VERSION,where:place,device:thisDevice(),browser:navigator.userAgent.slice(0,240),window:innerWidth+' × '+innerHeight,installed:matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,dark:document.documentElement.classList.contains('dark'),language:navigator.language,online:navigator.onLine,sync:!!state.sync,errors:[...recentFaults]}
}
/* Screenshots are made smaller on the device, until each fits. */
async function smallShot(file){
 const image=await createImageBitmap(file),part=Math.min(1,1600/Math.max(image.width,image.height)),c=el('canvas');c.width=Math.round(image.width*part);c.height=Math.round(image.height*part);
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height);image.close();
 for(const q of [.8,.65,.5,.35]){const url=c.toDataURL('image/jpeg',q);if(url.length<=420000)return url}throw Error('This picture is too large')
}
function reportSheet(kind){
 let draft={};try{draft=JSON.parse(localStorage.getItem(REPORT_DRAFT))||{}}catch{}
 let type=kind||draft.kind||'problem';const details=reportDetails(),shots=[];
 const text=el('textarea'),types=el('div','segmented'),pictures=el('div','report-shots'),input=el('input');types.setAttribute('role','group');types.setAttribute('aria-label','Kind');
 text.rows=5;text.maxLength=4000;text.value=draft.text||'';text.setAttribute('aria-label','Your message');
 const keep=()=>{try{text.value.trim()?localStorage.setItem(REPORT_DRAFT,JSON.stringify({kind:type,text:text.value})):localStorage.removeItem(REPORT_DRAFT)}catch{}};
 const mark=()=>{types.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===type)));text.placeholder=type==='problem'?'What did you do, and what went wrong?':'What would you like Folio to do?'};
 for(const [id,label] of [['problem','Problem'],['idea','Idea']]){const b=button(label,()=>{type=id;mark();keep()},'');b.dataset.kind=id;types.append(b)}mark();
 const ready=()=>{send.disabled=text.value.trim().length<3;keep()};
 const draw=()=>{pictures.replaceChildren(...shots.map((url,i)=>{const b=button('',()=>{shots.splice(i,1);draw()},'report-shot'),img=el('img');img.src=url;img.alt='';b.append(img,icon('close'));b.setAttribute('aria-label','Remove screenshot '+(i+1));return b}));add.hidden=shots.length>=3};
 input.type='file';input.accept='image/*';input.multiple=true;input.hidden=true;
 const add=button('',()=>input.click(),'secondary');add.append(icon('image'),el('span','','Add screenshots'));
 input.onchange=async()=>{for(const f of [...input.files].slice(0,3-shots.length))try{shots.push(await smallShot(f))}catch{toast('This picture could not be added.')}input.value='';draw()};
 const send=cloudButton('Send',async()=>{
  const r=await connectedCall('feedback',{kind:type,message:text.value.trim(),details,shots});localStorage.removeItem(REPORT_DRAFT);d.close();toast(r.waiting?'Saved. It is sent when you are back online.':'Thank you, your report was sent.',true)
 },'primary');
 const more=el('details','native-more'),list=el('dl','report-details');for(const [k,v] of Object.entries(details)){const t=Array.isArray(v)?v.join('\n')||'none':v===true?'yes':v===false?'no':String(v);list.append(el('dt','',k),el('dd','',t))}
 more.append(el('summary','','What is sent along'),el('p','muted','These details help to find the cause. Your files and their names are never included. If you are signed in, the report belongs to your account. Only the person who runs Folio reads it, and it is deleted after 12 months at the latest.'),list);
 text.oninput=ready;const d=openSheet('Report or suggest',types,text,input,pictures,add,more,send);d.classList.add('report-sheet');ready();return d
}
const reportRow=()=>lineRow('chat','Report a problem or suggest something','Takes a minute, also without an account',()=>reportSheet());
document.getElementById('report').onclick=()=>reportSheet('problem');
document.getElementById('report-side').onclick=()=>reportSheet();
