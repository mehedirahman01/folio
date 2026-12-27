/* Folio's own tool pages. Every option is on the page itself, and the line under the title says what a tool can do. */
const nativeSpecs={
 'merge-pdf':{can:['Any number of PDFs', 'Only some pages of a file', 'Change the order', 'Same or different page sizes'],hint:'Combine documents in the order you choose.',accept:'.pdf',min:2,multi:true,action:'Merge PDFs'},
 'split-pdf':{can:['Chosen pages', 'Page ranges', 'Every page or every few pages', 'Odd or even pages'],hint:'Take pages out, or cut one PDF into several.',accept:'.pdf',action:'Split PDF',pages:true},
 'organize-pdf':{can:['Change the order', 'Turn single pages', 'Remove pages'],hint:'Move, turn or remove pages.',accept:'.pdf',action:'Create PDF'},
 'rotate-pdf':{can:['All or some pages'],hint:'Rotate all pages or a selected range.',accept:'.pdf',action:'Rotate PDF',pages:true},
 'compress-pdf':{can:['Four levels', 'A maximum size in MB', 'Several files at once'],hint:'Make PDFs smaller, for email or upload limits.',accept:'.pdf',multi:true,action:'Compress PDFs'},
 'image-to-pdf':{can:['Remove shadows', 'Straighten the page', 'A4 or original size', 'Smaller file'],hint:'Turn photos and scans into a single PDF.',accept:'.png,.jpg,.jpeg,.webp,.bmp,.gif,.heic,.heif',multi:true,action:'Create PDF'},
 'word-to-pdf':{hint:'Create PDFs from Word documents. No separate Office application needed.',accept:'.doc,.docx,.odt,.rtf',multi:true,action:'Convert to PDF'},
 'excel-to-pdf':{hint:'Convert spreadsheets to PDFs using their print layout.',accept:'.xls,.xlsx,.ods,.csv',multi:true,action:'Convert to PDF'},
 'powerpoint-to-pdf':{hint:'Convert slideshow files to PDFs.',accept:'.ppt,.pptx,.odp',multi:true,action:'Convert to PDF'},
 'pdf-to-jpg':{can:['All or some pages', 'Three sizes'],hint:'Export selected PDF pages as JPEG images.',accept:'.pdf',action:'Export images',pages:true},
 'crop-pdf':{can:['Each side separately', 'All or some pages'],hint:'Trim the edges of pages.',accept:'.pdf',action:'Crop PDF',pages:true},
 'add-watermark':{can:['Text or logo', 'Once or repeated', 'Direction, strength and colour'],hint:'Put text or a logo across your pages.',accept:'.pdf',action:'Add watermark',pages:true},
 'protect-pdf':{hint:'Encrypt a PDF with 256-bit AES and an open password.',accept:'.pdf',action:'Protect PDF'},
 'sign-pdf':{can:['Draw, type or use a photo', 'Choose the size and place', 'All or some pages'],hint:'Draw or type a visible signature mark. This is not a digital certificate signature.',accept:'.pdf',action:'Apply signature',pages:true},
 'deskew-pdf':{hint:'Automatically straighten scanned pages with the advanced module.',accept:'.pdf',multi:true,action:'Straighten PDF'},
 'pdf-to-word':{hint:'Convert a PDF into editable DOCX; layout fidelity varies.',accept:'.pdf',multi:true,action:'Convert to Word'},
 'ocr-pdf':{can:['English, German and Bangla', 'Searchable PDF and text file', 'Small print'],hint:'Recognize English, German or Bangla text in scanned pages and create a searchable PDF plus text file.',accept:'.pdf',action:'Recognize text',pages:true},
 'office-pdf':{can:['Word, Excel and PowerPoint', 'Several files at once'],hint:'Convert Word, Excel and PowerPoint documents offline.',accept:'.'+[...OFFICE_CONVERT_TYPES].join(',.'),multi:true,action:'Convert to PDF'},
};
/* One finished file: preview, save, download and share. */
function resultRow(out,startFolder,password='',onSaved,large=false){
  const row=el('div','native-file-row'+(large?' large':'')),info=el('div','native-file-info'),actions=el('div','buttons');info.append(large?nameLine(out.name):el('strong','',out.name),el('small','muted',large&&/→/.test(out.note||'')?out.note:size(out.blob.size)+(out.note?' · '+out.note:'')));
  const saveButton=button('Save in Folio',async()=>{saveButton.disabled=true;try{const dest=(startFolder?startFolder+'/':'')+safeName(out.name);const r=await request('/workspace-api/import?path='+encodeURIComponent(dest),out.blob);saveButton.textContent=large?'Saved in Folio':'Saved';toast('Saved '+r.path,true);await refresh();const kept=large&&state.files.find(f=>f.path===r.path);if(kept&&row.isConnected){const next=actionCircles(kept);next.classList.add('next-steps');row.append(next)}onSaved?.()}catch(e){saveButton.disabled=false;toast(e.message)}},large?'primary':'secondary');
  const dl=button('Download',()=>downloadBlob(out.blob,out.name)),share=button('Share',()=>shareDocument(out.blob,out.name));
  const preview=()=>previewUnsaved(out.blob,out.name,[...(saveButton.disabled?[]:[['Save in Folio',e=>{e.currentTarget.disabled=true;saveButton.click()},'primary']]),['Download',()=>downloadBlob(out.blob,out.name),'secondary'],['Share',()=>shareDocument(out.blob,out.name),'secondary']],password);
  const tile=button('',preview,'result-thumb');tile.setAttribute('aria-label','Preview '+out.name);tile.append(icon('file'));fillThumb(tile,out.blob,out.name,password,large?[300,phone.matches?Math.max(200,Math.min(420,innerHeight-420)):460]:undefined);
  actions.append(...(large?[saveButton,button('Preview',preview,'secondary'),share,dl]:[button('Preview',preview,'primary'),saveButton,dl,share]));row.append(tile,info,actions);
 return row
}
async function imageCanvas(file,side){const bitmap=await createImageBitmap(file),k=Math.min(1,side/Math.max(bitmap.width,bitmap.height)),c=el('canvas');c.width=Math.max(1,Math.round(bitmap.width*k));c.height=Math.max(1,Math.round(bitmap.height*k));c.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0,c.width,c.height);bitmap.close();return c}
const imagePng=async file=>(await imageCanvas(file,1600)).toDataURL('image/png');
/* Phones have no way to drop a file onto a page. */
const touchOnly=matchMedia('(hover:none) and (pointer:coarse)').matches;
/* A photographed signature: keep the ink, drop the paper, trim the empty border. */
async function inkOnly(file){
 const c=applyFilter(await imageCanvas(file,1200),'gray'),x=c.getContext('2d'),image=x.getImageData(0,0,c.width,c.height),d=image.data;let l=c.width,t=c.height,r=0,b=0;
 for(let i=0;i<d.length;i+=4){const a=Math.max(0,Math.min(255,(200-d[i])*1.7));d[i]=d[i+1]=30;d[i+2]=45;d[i+3]=a;if(a>110){const px=i/4%c.width,py=i/4/c.width|0;if(px<l)l=px;if(px>r)r=px;if(py<t)t=py;if(py>b)b=py}}
 if(r<=l||b<=t)throw Error('No ink found');x.putImageData(image,0,0);const out=el('canvas');out.width=r-l+9;out.height=b-t+9;out.getContext('2d').drawImage(c,4-l,4-t);return out.toDataURL('image/png')
}
let nativeSerial=0,nativeSession=null;
function resetNative(){
 delete $('#native-workbench').dataset.step; nativeSerial++;nativeSession=null;$('#native-workbench').querySelectorAll('.scan-editor,.native-page-preview').forEach(n=>n._dispose?.());$('#native-workbench').replaceChildren();document.querySelector('.native-undo')?.remove();$('#native-workbench').hidden=true;frame.hidden=false;$('#open-tab').hidden=false;$('#tool-title').hidden=false;
}
function isNativeOffice(id){return id==='office-pdf'||!!OFFICE_GROUPS[id]}
function openNative(id,name,initial=[]){
 const spec=nativeSpecs[id],serial=++nativeSerial;const startFolder=folder;
 frame.src='about:blank';frame.hidden=true;$('#open-tab').hidden=true;$('#tool-title').hidden=true;
 const root=$('#native-workbench');root.hidden=false;root.replaceChildren();
 const shell=el('div','native-shell');root.append(shell);
 const heading=el('div','native-heading'),headingText=el('div');
 headingText.append(el('h1','',name),el('p','muted',spec.hint));if(spec.can){const can=el('ul','tool-abilities');for(const text of spec.can)can.append(el('li','',text));headingText.append(can)}heading.append(headingText);
 shell.append(heading);
 const gate=el('div','native-gate');shell.append(gate);
 const layout=el('div','native-layout'),main=el('div','native-main'),side=el('aside','native-side');layout.append(main,side);shell.append(layout);
 const input=el('input');input.type='file';input.id='native-file-input';input.accept=spec.accept;input.multiple=!!spec.multi;input.hidden=true;
 const drop=el('div','native-drop');drop.append(icon('plus','drop-icon ic'),el('h2','',touchOnly?(spec.multi?'Which files?':'Which file?'):spec.multi?'Drop files here':'Drop a file here'),el('p','muted',spec.accept.replaceAll('.','').replaceAll(',',', ').toUpperCase()),button(spec.multi?'Choose files':'Choose a file',()=>input.click(),'primary'));main.append(drop,input);
 if(id==='image-to-pdf'&&matchMedia('(pointer:coarse)').matches){const camera=el('input');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true;camera.onchange=()=>{add([...camera.files]);camera.value=''};drop.append(button('Take a photo',()=>camera.click(),'secondary'),camera)}
 const accepted=new Set(spec.accept.split(','));const accepts=f=>accepted.has('.'+f.name.split('.').pop().toLowerCase());
 const fromLibrary=async f=>{if(busy)return;try{const blob=await fileBlob(f);if(serial===nativeSerial)add([new File([blob],f.name,{type:blob.type})])}catch(e){toast(e.message)}};
 const shelf=pickOne=>{const box=el('div','shelf');for(const f of state.files.filter(accepts).slice(0,24)){const b=button('',()=>pickOne(f),'shelf-open'),hold=el('span','shelf-hold');hold.append(paper(f));b.append(hold,el('span','two-lines',f.name));b.setAttribute('aria-label','Use '+f.name);box.append(b)}return box};
 const own=el('div','native-own');if(state.files.some(accepts))own.append(el('h2','list-title','From your files'),shelf(fromLibrary));main.append(own);
 const moreFiles=()=>{const rows=el('div','line-list');let d;rows.append(lineRow('phone','Choose from this device','',()=>{d.close();input.click()}));d=openSheet(spec.multi?'Add a file':'Choose another file',rows,shelf(f=>{d.close();fromLibrary(f)}))};
 const stage=el('div','native-stage');main.append(stage);
 const listPanel=el('div','panel native-files'),listHead=el('div','native-list-head');const total=el('span','muted');listHead.append(el('h3','',spec.multi?'Files':'File'),total,button(spec.multi?'+ Add':'Change',()=>moreFiles(),'link'));const list=el('div','native-file-list');listPanel.append(listHead,list);main.append(listPanel);const scanner=el('div','panel scan-editor');scanner.hidden=true;if(id==='image-to-pdf')main.append(scanner);const pagePreview=el('div','panel native-page-preview');pagePreview.hidden=true;const hasPagePreview=['sign-pdf','crop-pdf','rotate-pdf','add-watermark','split-pdf','organize-pdf'].includes(id);if(hasPagePreview)main.append(pagePreview);
 const config=el('div','panel native-config');config.append(el('h3','','Settings'));side.append(config);
 const options={};
 function field(label,control,home=config){const wrap=el('label','native-field');wrap.append(el('span','',label),control);home.append(wrap);return control}
 /* A labelled select, number or range whose value goes straight into the options. */
 function choose(key,label,list,start,home){const v=field(label,el('select'),home);for(const [value,text] of list){const o=el('option','',text);o.value=value;v.append(o)}v.value=start;options[key]=start;v.addEventListener('change',()=>options[key]=v.value);return v}
 /* A few choices that need a word of explanation: all visible, one selected. */
 function pickOne(key,label,list,start){
  const group=el('div','pick-one');group.setAttribute('role','radiogroup');group.setAttribute('aria-label',label);options[key]=start;config.append(el('span','native-field-title',label),group);
  for(const [value,title,note] of list){const row=el('label'),input=el('input'),text=el('span');input.type='radio';input.name='pick-'+key;input.value=value;input.checked=value===start;input.onchange=()=>options[key]=value;text.append(el('strong','',title),el('small','muted',note));row.append(input,text);group.append(row)}
 }
 function slider(key,label,min,max,start,unit,home){const v=field(label,el('input'),home),shown=el('span','muted',start+unit);v.type='range';v.min=min;v.max=max;v.value=start;options[key]=start;v.oninput=()=>{options[key]=v.value;shown.textContent=v.value+unit};v.previousSibling.append(' ',shown);return v}
 function picture(label,key,convert,home){const v=field(label,el('input'),home);v.type='file';v.accept='image/*';v.onchange=async()=>{delete options[key];if(!v.files[0])return;try{options[key]=await convert(v.files[0])}catch{v.value='';toast('This image could not be read. Try a JPEG or PNG.')}};return v}
 let splitMode=null;if(id==='split-pdf')splitMode=choose('mode','How to split',[['pages','Chosen pages into one PDF'],['ranges','Each range into its own PDF'],['each','Every page into its own PDF'],['every','Every few pages'],['odd','Odd pages only'],['even','Even pages only']],'pages');
 if(spec.pages){const v=field('Pages',el('input'));v.placeholder='All pages (e.g. 1,3-5)';v.oninput=()=>options.pages=v.value;
  if(splitMode){const n=field('Pages in each PDF',el('input'));n.type='number';n.min=1;n.value=2;options.every=2;n.oninput=()=>options.every=n.value;const fit=()=>{const m=splitMode.value;v.parentElement.hidden=!['pages','ranges'].includes(m);v.placeholder=m==='ranges'?'1-3, 4-6, 7':'All pages (e.g. 1,3-5)';n.parentElement.hidden=m!=='every'};splitMode.addEventListener('change',fit);fit()}}
 if(id==='rotate-pdf'){const v=field('Rotation',el('select'));for(const n of [90,180,270]){const opt=el('option','',n+'° clockwise');opt.value=n;v.append(opt)}options.rotation=90;v.onchange=()=>options.rotation=v.value}
 if(id==='compress-pdf'){pickOne('level','How much smaller?',[['medium','Balanced','Good for email and uploads'],['low','Light','Best picture quality'],['high','Smallest','Pictures lose some sharpness'],['lossless','No quality loss','Saves less space']],'medium');const pass=field('Password (if protected)',el('input'));pass.type='password';pass.autocomplete='off';pass.oninput=()=>options.password=pass.value;const t=field('Or keep it under a size in MB (optional)',el('input'));t.type='number';t.min=.1;t.step=.1;t.placeholder='For example 5';t.oninput=()=>options.target=t.value;config.insertBefore(t.parentElement,pass.parentElement)}
 if(id==='merge-pdf'){
  const paper=choose('size','Page size',[['keep','Keep each page as it is'],['first','All like the first page'],['a4','All A4'],['a5','All A5'],['a3','All A3'],['letter','All US Letter'],['custom','Custom size…']],'keep');
  const sides=el('div','native-sides');config.append(sides);const width=field('Width (mm)',el('input'),sides),height=field('Height (mm)',el('input'),sides);for(const [v,key,start] of [[width,'width',210],[height,'height',297]]){v.type='number';v.min=10;v.max=5000;v.value=options[key]=start;v.oninput=()=>options[key]=v.value}
  const turn=choose('orientation','Wide pages',[['auto','Turn the paper to match'],['fixed','Keep the paper upright and shrink the page']],'auto'),note=el('p','muted','Pages are scaled as a whole and centred, so nothing is cut off.');config.append(note);
  const fit=()=>{sides.hidden=paper.value!=='custom';turn.parentElement.hidden=note.hidden=paper.value==='keep'};paper.addEventListener('change',fit);fit()
 }
 if(id==='crop-pdf'){options.margins=[12,12,12,12];const box=el('div','native-sides');config.append(el('p','muted','Trim in points. 28 points are about 1 cm.'),box);['Top','Right','Bottom','Left'].forEach((side,i)=>{const v=field(side,el('input'),box);v.type='number';v.min=0;v.max=600;v.value=12;v.oninput=()=>{options.margins[i]=Number(v.value||0);pagePreview._shade?.()}});config.append(el('p','muted','Trimmed parts are hidden, not deleted. To remove private content, use Redact in Edit PDF.'))}
 if(id==='protect-pdf'){const v=field('Open password',el('input'));v.type='password';v.autocomplete='new-password';v.oninput=()=>options.password=v.value;config.append(el('p','muted','Keep this password somewhere safe. Folio cannot recover it.'))}
 if(id==='add-watermark'||id==='sign-pdf'){const v=field(id==='sign-pdf'?'Type a name':'Watermark text',el('input'));v.maxLength=120;v.oninput=()=>options.text=v.value}
 if(id==='sign-pdf'){
  const pad=el('canvas','signature-pad');pad.width=460;pad.height=170;pad.setAttribute('aria-label','Draw a signature');const ctx=pad.getContext('2d');ctx.strokeStyle='#202020';ctx.lineWidth=3.5;ctx.lineCap='round';let drawing=false;
  const point=e=>{const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]};
  pad.onpointerdown=e=>{if(busy)return;drawing=true;pad.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e))};pad.onpointermove=e=>{if(drawing){ctx.lineTo(...point(e));ctx.stroke()}};pad.onpointerup=pad.onpointercancel=()=>{if(drawing){drawing=false;options.signature=pad.toDataURL('image/png')}};
  config.append(el('p','muted','Or draw a signature'),pad,button('Clear signature',()=>{ctx.clearRect(0,0,pad.width,pad.height);delete options.signature},'secondary'));
  const photo=picture('Or use a photo of your signature','signature',inkOnly);pad.addEventListener('pointerdown',()=>photo.value='');slider('scale','Size',40,250,100,'%');
 }
 if(id==='add-watermark'){picture('Or use a logo or image','image',imagePng);choose('layout','Layout',[['single','Once per page'],['tiled','Repeat across the page']],'single');choose('angle','Direction',[['0','Straight'],['45','Diagonal'],['-45','Diagonal, downwards'],['90','Vertical']],'0');slider('opacity','Strength',5,100,28,'%');slider('scale','Size',30,250,100,'%');const tint=field('Text color',el('input'));tint.type='color';tint.value=options.color='#262626';tint.oninput=()=>options.color=tint.value}
 if(id==='ocr-pdf'){options.languages=ocrChoice();config.append(languagePicker(list=>options.languages=list));choose('resolution','Reading detail',[['2.4','Standard'],['3.4','High: small print, slower']],'2.4')}
 if(id==='pdf-to-jpg'){const v=field('Resolution',el('select'));for(const [n,label] of [[1,'Standard'],[1.5,'High'],[2.5,'Very high']]){const o=el('option','',label);o.value=n;v.append(o)}v.value=1.5;options.quality=1.5;v.onchange=()=>options.quality=v.value}
 if(id==='image-to-pdf'){choose('enhance','Look',[['none','Original'],...SCAN_FILTERS.filter(f=>f[0]!=='none').map(([k,n])=>[k,k==='auto'?'Clean document (removes shadows)':n])],'none');choose('paper','Page size',[['fit','Same as the image'],['a4','A4'],['letter','US Letter']],'fit');choose('quality','Image quality',[['','Keep original'],['high','High'],['balanced','Balanced'],['small','Smallest file']],'');const crop=field('Trim every edge (%)',el('input'));crop.type='number';crop.min=0;crop.max=20;crop.value=0;options.trim=0;crop.oninput=()=>options.trim=crop.value}
 if(config.childElementCount===1)config.append(el('p','muted',isNativeOffice(id)?'Each file becomes its own PDF. The layout depends on fonts and print settings.':id==='organize-pdf'?'Arrange the pages, then create the new PDF.':'Nothing to set up. Each file is processed separately.'));
 const status=el('p','native-status');status.setAttribute('role','status');
 const run=button(spec.action,process,'primary native-run');config.append(run,status);
 const resultPanel=el('div','panel native-results');resultPanel.hidden=true;main.append(resultPanel);
 const ranges=new WeakMap();let pageKey='',scanList='',files=[],busy=false,ready=!isNativeOffice(id)&&!EXTRA_PACKS[id];
 nativeSession={serial};
 /* One pattern for every tool: choose a file, adjust it below the page, get the result in the same place. */
 function step(name){root.dataset.step=name;$('#tool-title').hidden=name==='pick';document.querySelector('.native-undo')?.remove();if(name==='done'){const undo=roundButton('undo','Change the settings again',()=>{resultPanel.hidden=true;step('set')});undo.classList.add('native-undo');$('.tool-header').append(undo)}}
 let stageKey='';
 function drawStage(){
  const key=files.map(scanKey).join(';');if(key===stageKey)return;stageKey=key;stage.replaceChildren();if(!files.length||hasPagePreview||id==='image-to-pdf')return;
  const pile=el('div','stage-pile');for(const f of files.slice(0,3).reverse())pile.append(paper({name:f.name,path:f.name,size:f.size,modified:0,blob:f}));stage.append(pile);if(files.length>1)stage.append(el('span','stage-count',files.length+' files'))
 }
 function draw(){
  drawStage();if(!files.length||root.dataset.step!=='done')step(files.length?'set':'pick');
  total.textContent=files.length+' file'+(files.length===1?'':'s')+' · '+size(files.reduce((a,f)=>a+f.size,0));
  list.replaceChildren();if(!files.length)list.append(el('p','muted native-empty','No files selected.'));
  files.forEach((f,i)=>{
   const row=el('div','native-file-row'),data=el('div','native-file-info'),actions=el('div','buttons');
   data.append(button(f.name,()=>previewUnsaved(f,f.name),'file-name'),el('small','muted',size(f.size)));
   function movement(label,offset){const b=button(label,()=>{[files[i],files[i+offset]]=[files[i+offset],files[i]];draw()},'secondary');b.setAttribute('aria-label',(offset<0?'Move up ':'Move down ')+f.name);b.disabled=busy||i+offset<0||i+offset>=files.length;return b}
   if(id==='merge-pdf'){const v=el('input','file-pages');v.placeholder='All pages';v.value=ranges.get(f)||'';v.setAttribute('aria-label','Pages from '+f.name);v.oninput=()=>ranges.set(f,v.value);data.append(v)}
   if(spec.multi)actions.append(movement('↑',-1),movement('↓',1));
   const remove=button('×',()=>{files.splice(i,1);draw()},'secondary');remove.setAttribute('aria-label','Remove '+f.name);remove.disabled=busy;actions.append(remove);if(id==='image-to-pdf'){const img=el('img','native-image-thumb');const url=URL.createObjectURL(f);img.src=url;img.alt='Image preview';img.onload=img.onerror=()=>URL.revokeObjectURL(url);row.append(img)}else{const mini=button('',()=>previewUnsaved(f,f.name),'mini');mini.setAttribute('aria-label','Preview '+f.name);mini.append(paper({name:f.name,path:f.name,size:f.size,modified:0,blob:f}));row.append(mini)}row.append(data,actions);list.append(row);
  });
  if(hasPagePreview){const key=files[0]?scanKey(files[0]):'';if(key!==pageKey){pageKey=key;id==='organize-pdf'?pageOrganizer(pagePreview,files[0],options):nativePagePreview(pagePreview,files[0],options,['sign-pdf','add-watermark'].includes(id))}}if(id==='image-to-pdf'){const key=files.map(scanKey).join(';');if(key!==scanList){scanList=key;scannerPanel(scanner,files,options)}}run.disabled=busy||!ready||files.length<(spec.min||1);input.disabled=busy;
  config.querySelectorAll('input,select').forEach(x=>x.disabled=busy);
 }
 function add(incoming){
  if(busy)return;const valid=incoming.filter(f=>accepts(f)&&f.size<=150*1024*1024);if(valid.length!==incoming.length)toast('Unsupported or oversized file skipped.');
  if(spec.multi)files.push(...valid);else if(valid.length)files=[valid[0]];
  if(files.length>30){files=files.slice(0,30);toast('Maximum 30 files per task.')}
  if(valid.length&&root.dataset.step==='done'){resultPanel.hidden=true;root.dataset.step='set'}
  draw();
 }
 input.onchange=()=>{add([...input.files]);input.value=''};
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag-over')};drop.ondragleave=()=>drop.classList.remove('drag-over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag-over');add([...e.dataTransfer.files])};
 function showResults(results,usedPassword){
  resultPanel.hidden=false;const ready=el('div','ready');ready.append(icon('check'),results.length===1?'Ready':results.length+' files are ready');resultPanel.replaceChildren(ready);step('done');window.scrollTo(0,0);
  for(const out of results){
   resultPanel.append(resultRow(out,startFolder,id==='protect-pdf'?usedPassword:'',null,results.length===1));
  }
resultPanel.append(el('p','muted centre','Your original is unchanged.'));
 }
 async function process(){
  if(busy||!ready||files.length<(spec.min||1))return;
  busy=true;run.textContent='Working…';stage.classList.add('is-working');status.textContent='Preparing files…';draw();resultPanel.hidden=true;
  try{const used=structuredClone(options);if(id==='merge-pdf')used.ranges=files.map(f=>ranges.get(f)||'');const results=await executeNative(id,[...files],used,message=>{status.textContent=message});if(serial!==nativeSerial)return;showResults(results,used.password||'');status.textContent='Ready. Originals are unchanged.'}
  catch(e){if(serial===nativeSerial){status.textContent=e.message||'Processing failed.';toast(status.textContent)}}
  finally{busy=false;stage.classList.remove('is-working');run.textContent=spec.action;if(serial===nativeSerial)draw()}
 }
 async function checkPack(){
  if(EXTRA_PACKS[id]){const pack=EXTRA_PACKS[id];gate.replaceChildren(el('p','muted','Checking module…'));try{const info=await extraStatus(pack.id);if(serial!==nativeSerial)return;ready=info.installed;gate.replaceChildren();if(!ready)gate.append(el('div','gate-text',pack.name+' is not installed.'),button('Download module',async()=>{const b=gate.querySelector('button');b.disabled=true;b.textContent='Downloading…';try{await extraInstall(pack.id);await checkPack()}catch(e){toast(e.message);b.disabled=false;b.textContent='Download module'}},'primary'));draw()}catch(e){gate.replaceChildren(el('p','muted',e.message));draw()}return}if(!isNativeOffice(id))return;gate.replaceChildren(el('p','muted','Checking Office engine…'));
  try{const state=await packStatus();if(serial!==nativeSerial)return;ready=state.installed;gate.replaceChildren();if(!ready){gate.append(el('div','gate-text','Office conversion module is not installed.'),button('Download module',async()=>{const b=gate.querySelector('button');b.disabled=true;b.textContent='Downloading…';try{await installPack();await checkPack()}catch(e){toast(e.message);b.disabled=false;b.textContent='Download module'}},'primary'))}draw()}catch(e){gate.replaceChildren(el('p','muted',e.message));draw()}
 }
 add(initial);checkPack();
}
