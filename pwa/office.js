/* Bounded OOXML text/cell editing. Original package is never overwritten. */
const WNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main',ANS='http://schemas.openxmlformats.org/drawingml/2006/main',SNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const nodes=(d,ns,n)=>Array.from(d.getElementsByTagNameNS(ns,n));
async function sha(blob){const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')}
function validateOfficeZip(data,partLimit=32*1024*1024,totalLimit=96*1024*1024){
 const v=new DataView(data);let e=-1;for(let i=data.byteLength-22;i>=Math.max(0,data.byteLength-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===data.byteLength){e=i;break}
 if(e<0||v.getUint16(e+4,true)!==0||v.getUint16(e+6,true)!==0)throw Error('Unsupported Office ZIP archive');
 const count=v.getUint16(e+10,true);let pos=v.getUint32(e+16,true),total=0;if(count>5000||pos+v.getUint32(e+12,true)>e)throw Error('Office archive exceeds limits');
 for(let i=0;i<count;i++){if(pos+46>e||v.getUint32(pos,true)!==0x02014b50)throw Error('Invalid Office ZIP directory');const bytes=v.getUint32(pos+24,true);total+=bytes;if(v.getUint16(pos+8,true)&1||bytes>partLimit||total>totalLimit)throw Error('Encrypted or oversized Office archive');pos+=46+v.getUint16(pos+28,true)+v.getUint16(pos+30,true)+v.getUint16(pos+32,true)}
}
async function zipOffice(item){
 if(item.blob.size>32*1024*1024)throw Error('Folio opens Office files up to 32 MB.');
 const buf=await item.blob.arrayBuffer();validateOfficeZip(buf);const {default:JSZip}=await import('/assets/jszip.min-BJikmfrD.js');return JSZip.loadAsync(buf)
}
async function xmlPart(zip,name,limit=5*1024*1024){
 const f=zip.file(name);if(!f)throw Error('Office document part missing');if(f._data?.uncompressedSize>limit)throw Error('This document is too large to open in Folio.');const text=await f.async('string');if(text.length>limit||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Unsafe or oversized Office XML');
 const d=new DOMParser().parseFromString(text,'application/xml');if(d.querySelector('parsererror'))throw Error('Invalid Office XML');return d
}
async function browserOfficeModel(item){
 const zip=await zipOffice(item),ext=filename(item.path).split('.').pop().toLowerCase(),parts=new Map(),fields=[],sections=[];let limited=false;
 const load=async p=>{const d=await xmlPart(zip,p);parts.set(p,d);return d};
 const add=(part,node,label,kind='text',cell=null,oldValue=null)=>{if(fields.length>=1000){limited=true;return}fields.push({id:String(fields.length),label,value:oldValue??node.textContent,kind,part,node,cell})};
 if(ext==='docx'){const p='word/document.xml',d=await load(p),ps=nodes(d,WNS,'p');sections.push({title:'Document text',lines:ps.slice(0,1000).map(n=>nodes(n,WNS,'t').map(t=>t.textContent).join(''))});nodes(d,WNS,'t').forEach((n,i)=>add(p,n,'Text run '+(i+1)))}
 else if(ext==='pptx'){
  const names=Object.keys(zip.files).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).slice(0,50);
  for(const p of names){const d=await load(p),label=p.split('/').pop().replace(/^slide(\d+)\.xml$/,'Slide $1').replace('.xml',''),ts=nodes(d,ANS,'t');sections.push({title:label,lines:ts.slice(0,200).map(n=>n.textContent)});ts.forEach((n,i)=>add(p,n,label+' · text '+(i+1)))}
 }else if(ext==='xlsx'){
  const shared=zip.file('xl/sharedStrings.xml')?nodes(await xmlPart(zip,'xl/sharedStrings.xml'),SNS,'si').map(n=>nodes(n,SNS,'t').map(t=>t.textContent).join('')):[];
  const names=Object.keys(zip.files).filter(p=>/^xl\/worksheets\/sheet\d+\.xml$/.test(p)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).slice(0,50);
  for(const p of names){const d=await load(p),label=p.split('/').pop().replace('.xml',''),rows=[];
   for(const row of nodes(d,SNS,'row').slice(0,200)){const vals=[];for(const c of nodes(row,SNS,'c').slice(0,50)){const t=c.getAttribute('t')||'n',v=nodes(c,SNS,'v')[0],inline=nodes(c,SNS,'t'),formula=nodes(c,SNS,'f').length>0;const display=t==='s'?(shared[Number(v?.textContent)]??''):t==='inlineStr'?inline.map(x=>x.textContent).join(''):v?.textContent||'';vals.push((c.getAttribute('r')||'')+': '+(formula?'='+nodes(c,SNS,'f')[0].textContent:display));
    if(!formula&&v&&t==='s')add(p,v,label+' · '+c.getAttribute('r'),'shared',c,display);
    else if(!formula&&t==='inlineStr'&&inline.length===1)add(p,inline[0],label+' · '+c.getAttribute('r'));
    else if(!formula&&v&&t==='n'&&Number.isFinite(Number(v.textContent)))add(p,v,label+' · '+c.getAttribute('r'),'number');
   }rows.push(vals)}sections.push({title:label,rows})}
 }else throw Error('Basic editing supports DOCX, XLSX and PPTX');
 return {zip,parts,fields,sections,limited}
}
async function browserOfficePreview(item){
 const ext=filename(item.path).split('.').pop().toLowerCase();
 if(['txt','csv'].includes(ext)){if(item.blob.size>5*1024*1024)throw Error('Text preview exceeds limit');return {note:'A quick look at the text. The file stays as it is.',sections:[{title:'Text',lines:(await item.blob.text()).split(/\r?\n/).slice(0,1000)}]}}
 if(SHEET_TYPES.has(ext)){const book=await openWorkbook(item.blob),sections=[];for(const s of book.sheets.slice(0,50)){const data=await readSheet(book,s,200);sections.push({title:s.name,rows:data.rows.map(r=>[...r.cells.values()].map(c=>c.text))})}return {note:'Table preview.',sections}}
 const m=await browserOfficeModel(item);return {note:'Quick look at the text. Tap Edit to see the whole document.',sections:m.sections}
}
async function browserOfficeFields(item){const m=await browserOfficeModel(item);return {digest:await sha(item.blob),limited:m.limited,fields:m.fields.map(({id,label,value,kind})=>({id,label,value,kind:kind==='shared'?'text':kind}))}}
async function browserOfficeSave(item,data){
 if(data.digest!==await sha(item.blob))throw Error('Source changed; reopen the editor');if(!data.changes||typeof data.changes!=='object'||Array.isArray(data.changes))throw Error('Invalid changes');const m=await browserOfficeModel(item),changed=new Set();
 for(const [id,value] of Object.entries(data.changes)){const f=m.fields.find(x=>x.id===id);if(!f||typeof value!=='string'||value.length>10000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))throw Error('Invalid edit');
  if(f.kind==='number'&&(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)||!Number.isFinite(Number(value))))throw Error('Enter a finite number');
  if(f.kind==='shared'){const doc=f.cell.ownerDocument;f.cell.removeChild(f.node);f.cell.setAttribute('t','inlineStr');const is=doc.createElementNS(SNS,'is'),t=doc.createElementNS(SNS,'t');t.textContent=value;t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');is.append(t);f.cell.append(is)}
  else{f.node.textContent=value;if(f.kind!=='number'&&value!==value.trim())f.node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')}
  changed.add(f.part);
 }
 if(!changed.size)throw Error('No edits');
 // Saved formula results no longer match the changed cells: remove them, and ask Excel to work them out again.
 if(m.parts.size&&[...m.parts.keys()][0].startsWith('xl/')){
  for(const [p,d] of m.parts)for(const f of nodes(d,SNS,'f')){const v=nodes(f.parentNode,SNS,'v')[0];if(v){v.remove();f.parentNode.removeAttribute('t');changed.add(p)}}
  const w=await xmlPart(m.zip,'xl/workbook.xml'),root=w.documentElement;let calc=nodes(w,SNS,'calcPr')[0];if(!calc){calc=w.createElementNS(SNS,'calcPr');const after=['definedNames','sheets'].map(n=>nodes(w,SNS,n)[0]).find(Boolean);root.insertBefore(calc,after?.nextSibling||null)}calc.setAttribute('fullCalcOnLoad','1');m.zip.file('xl/workbook.xml',new XMLSerializer().serializeToString(w));
 }
 for(const p of changed)m.zip.file(p,new XMLSerializer().serializeToString(m.parts.get(p)));
 const output=await m.zip.generateAsync({type:'blob',compression:'DEFLATE'});return storeFile(item.path.replace(/\.[^.]+$/,'-edited$&'),output)
}
