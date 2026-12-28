/* Only in the desktop app, after all other scripts: engines lie on the computer, files come and go through the system's own windows. */
const native=(command,data,options)=>window.__TAURI_INTERNALS__.invoke(command,data,options);
packState=async id=>{const p=(await catalog()).packs[id];return p?{installed:true,available:true,bytes:p.bytes}:{installed:false,available:false,bytes:0}};
installBrowserPack=removeBrowserPack=packState;
const nameInHex=n=>[...new TextEncoder().encode(n)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function openFromComputer(){
 const added=[];for(const f of await native('choose'))added.push(await storeFile(safeName(f.name),new Blob([await native('read',{id:f.id})])));
 await refresh();if(added.length)toast(added.length===1?'Added '+added[0].path:added.length+' files added',true);return added
}
const saveToComputer=async(name,blob)=>native('save',new Uint8Array(await blob.arrayBuffer()),{headers:{name:nameInHex(name)}});
/* Until the full app has real menus: one bar with what the trial is about. */
function trialBar(){
 const bar=el('div','trial-bar'),work=(label,run)=>button(label,async()=>{try{await run()}catch(e){toast(e.message||String(e))}},'secondary');bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 16px';
 const newest=(...kinds)=>state.files.find(f=>!kinds.length||kinds.includes(extension(f)));
 const need=(f,what)=>{if(!f)throw Error('First open '+what+'.');return f};
 bar.append(el('strong','','Folio Trial'),work('1. Open from this computer',openFromComputer),
  work('2. Edit the newest Office file',()=>openOfficeEditor(need(newest('docx','xlsx','pptx','doc','xls','ppt'),'a Word, Excel or PowerPoint file'))),
  work('3. Make a PDF of it',async()=>{const f=need(newest('docx','xlsx','pptx','doc','xls','ppt'),'a Word, Excel or PowerPoint file'),b=await officeBytes(new File([(await localFile(f.path)).blob],filename(f.path)),toast);const r=await storeFile(f.path.replace(/\.[^.]+$/,'.pdf'),b);await refresh();toast('Made '+r.path,true)}),
  work('4. Save the newest file to this computer',async()=>{const f=need(newest(),'a file');if(await saveToComputer(filename(f.path),(await localFile(f.path)).blob))toast('Saved',true)}),
  work('5. Print',()=>window.print()));
 document.body.prepend(bar)
}
/* The app tries itself on GitHub's machines. Every step is written down, so that a hang shows where it happened. */
async function trialTest(info){
 const out={...info,browser:navigator.userAgent,secure:isSecureContext,isolated:crossOriginIsolated,sharedMemory:typeof SharedArrayBuffer!=='undefined',cores:navigator.hardwareConcurrency,opened:Math.round(performance.now()),checks:{}};
 const limit=(promise,seconds)=>Promise.race([promise,new Promise((_,no)=>setTimeout(()=>no(Error('No answer after '+seconds+' s')),seconds*1000))]);
 const check=async(name,seconds,run)=>{const t=performance.now();let ok=true,note;await native('step',{text:'begin '+name});try{note=await limit(run(),seconds)}catch(e){ok=false;note=String(e?.message||e)}out.checks[name]={ok,seconds:+((performance.now()-t)/1000).toFixed(1),note};await native('step',{text:(ok?'passed ':'FAILED ')+name+': '+JSON.stringify(note)})};
 const until=async(test,what)=>{for(;;){const v=test();if(v)return v;await new Promise(r=>setTimeout(r,200))}};
 const sure=(ok,text)=>{if(!ok)throw Error(text)};
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 if(info.again){
  await check('files are still there after a restart',20,async()=>{const f=await localFile('Trial.docx');sure(f.blob.size>1000,'The file is empty');return f.blob.size+' bytes'});
  await check('key store after a restart',20,async()=>{const v=await native('secret',{});sure(v==='otter','The value is gone: '+v);return 'kept'});
  return native('finish',{name:'second',result:out})
 }
 await check('shared memory',5,async()=>{sure(out.secure&&out.isolated&&out.sharedMemory,'secure '+out.secure+', isolated '+out.isolated+', shared memory '+out.sharedMemory)});
 await check('only its own files',10,async()=>{const r=await originalFetch('/headers.json');sure(r.status===404,'headers.json is readable');await native('choose_folder').then(()=>sure(false,'An unknown command was accepted'),()=>{});const outside=await originalFetch('https://example.com/').then(()=>true,()=>false);sure(!outside,'The page could reach another website')});
 await check('native window to app and back, 20 MB',60,async()=>{const a=crypto.getRandomValues(new Uint8Array(65536)),d=new Uint8Array(20*2**20);for(let i=0;i<d.length;i+=a.length)d.set(a,i);const b=new Uint8Array(await native('echo',d));sure(b.length===d.length+1&&same(b.subarray(0,1e5),d.subarray(0,1e5)),'Not the same data');return b[b.length-1]?'as bytes':'as a list of numbers (slow)'});
 await check('Word: open, type, save',150,async()=>{
  await storeFile('Trial.docx',await (await originalFetch('/workspace/blank/en.docx')).blob());await refresh();openOfficeEditor(state.files.find(f=>f.path==='Trial.docx'));
  const inside=await until(()=>{const f=document.querySelector('.office-editor iframe');return f&&!document.querySelector('.office-wait')&&editorInside(f,'DOCX')});await new Promise(r=>setTimeout(r,2000));
  inside.api.asc_enterText([...'Hallo aus der App, বাংলা'].map(c=>c.codePointAt(0)));await new Promise(r=>setTimeout(r,1000));
  document.querySelector('.office-editor .office-save').click();await until(()=>document.querySelector('.office-title span').textContent==='Saved');
  const {default:JSZip}=await import('/assets/jszip.min-BJikmfrD.js'),x=await (await JSZip.loadAsync(await (await localFile('Trial.docx')).blob.arrayBuffer())).file('word/document.xml').async('text');
  sure(x.replace(/<[^>]+>/g,'').includes('Hallo aus der App, বাংলা'),'The text is not in the saved file');document.querySelector('.office-editor header button').click();await until(()=>!document.querySelector('.office-editor'))});
 const words=async pdf=>{const m=await pdfModule(),d=await m.getDocument({data:new Uint8Array(await pdf.arrayBuffer()),isEvalSupported:false}).promise,t=[];for(let i=1;i<=d.numPages;i++)t.push(...(await (await d.getPage(i)).getTextContent()).items.map(x=>x.str));return t.join('')};
 // On the Intel Mac this took 176 s, on the others 6 to 9. Each start of the engine and each of its messages gets a time, so a restart by office-guard.js can be told from a slow computer.
 const said=new Set(),tell=text=>native('step',{text:'converter: '+text}).catch(()=>{}),PlainWorker=Worker;window.Worker=class extends PlainWorker{constructor(...a){super(...a);tell('new worker '+String(a[0]).split('/').pop().slice(0,60))}};
 let pdf=null;await check('Word to PDF, first time',200,async()=>{pdf=await officeBytes(new File([(await localFile('Trial.docx')).blob],'Trial.docx'),m=>{if(!said.has(m)){said.add(m);tell(m)}});window.Worker=PlainWorker;const t=await words(pdf);sure(t.includes('Hallo aus der App'),'The PDF says: '+t.slice(0,80));return pdf.size+' bytes'});
 await check('Excel to PDF',90,async()=>{const t=await words(await officeBytes(new File(['Name;Betrag\nAnna;12,50\n'],'t.csv')));sure(t.includes('Anna'),'The PDF says: '+t.slice(0,80))});
 if(!pdf){const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();d.addPage();pdf=new Blob([await d.save()])} // The next checks don't depend on the converter.
 await check('merge PDFs',30,async()=>{const {PDFDocument}=await pdfLib(),d=await PDFDocument.create();for(let i=0;i<2;i++){const s=await PDFDocument.load(await pdf.arrayBuffer());(await d.copyPages(s,s.getPageIndices())).forEach(p=>d.addPage(p))}const n=(await PDFDocument.load(await d.save())).getPageCount();sure(n===2,n+' pages')});
 await check('save to the computer',30,async()=>{sure(await saveToComputer('../Übung বাংলা.pdf',pdf),'Not saved');return pdf.size});
 await check('encrypted sharing',30,async()=>{const {generateHybridIdentity,identityToRecipient}=await ageModule(),mine=await generateHybridIdentity(),other=await generateHybridIdentity(),sealed=await encryptFor([await identityToRecipient(mine)],new Uint8Array([1,2,3]));
  sure(same(await decryptWith(mine,sealed),new Uint8Array([1,2,3])),'Not the same file');await decryptWith(other,sealed).then(()=>sure(false,'A stranger could open it'),()=>{});
  const k=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']),t=new Uint8Array([1]);sure(await crypto.subtle.verify('Ed25519',k.publicKey,await crypto.subtle.sign('Ed25519',k.privateKey,t),t),'Signature is wrong')});
 await check('key store',30,async()=>{const v=await native('secret',{value:'otter'});sure(v==='otter','Got '+v)});
 await native('finish',{name:'first',result:out})
}
addEventListener('load',async()=>{try{const info=await native('trial');if(info.test)await trialTest(info);else trialBar()}catch(e){document.title='Folio: '+(e.message||e);console.error(e)}});
