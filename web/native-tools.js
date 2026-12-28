/* Folio's own tool pages. Every option is on the page itself, and the line under the title says what a tool can do. */
const nativeSpecs={
 'merge-pdf':{can:['Any number of PDFs', 'Only some pages of a file', 'Change the order', 'Same or different page sizes'],hint:'Combine documents in the order you choose.',accept:'.pdf',min:2,multi:true,action:'Merge PDFs'},
 'split-pdf':{can:['Chosen pages', 'Page ranges', 'Every page or every few pages', 'Odd or even pages'],hint:'Take pages out, or cut one PDF into several.',accept:'.pdf',action:'Split PDF',pages:true},
 'organize-pdf':{can:['Change the order', 'Turn single pages', 'Remove pages'],hint:'Move, turn or remove pages.',accept:'.pdf',action:'Create PDF'},
 'rotate-pdf':{can:['All or some pages'],hint:'Rotate all pages or a selected range.',accept:'.pdf',action:'Rotate PDF',pages:true},
 'compress-pdf':{can:['Four levels', 'A maximum size in MB', 'Several files at once'],hint:'Make PDFs smaller, for email or upload limits.',accept:'.pdf',multi:true,action:'Compress PDFs'},
 'image-to-pdf':{can:['Remove shadows', 'Straighten the page', 'A4 or original size', 'Smaller file'],hint:'Turn photos and scans into a single PDF.',accept:'.png,.jpg,.jpeg,.webp,.bmp,.gif,.heic,.heif',multi:true,action:'Create PDF'},
 'to-pdf':{can:['Word, Excel, PowerPoint','Photos','E-books, text and tables','Several files at once'],hint:'Turn almost any file into a PDF. Different kinds can go together.',accept:'.'+[...TO_PDF_TYPES,...Object.keys(OWN_PAGE),...Object.keys(NOT_CONVERTIBLE)].join(',.'),shelf:[...TO_PDF_TYPES,...Object.keys(OWN_PAGE)],kinds:'Word, Excel, PowerPoint, photos, e-books, text and more',multi:true,action:'Convert to PDF'},
 'from-pdf':{can:['Word and Excel','Pictures','Text'],hint:'Get an editable document, pictures or the text out of a PDF.',accept:'.pdf',multi:true,action:'Convert',pages:true},
 'crop-pdf':{can:['Each side separately', 'All or some pages'],hint:'Trim the edges of pages.',accept:'.pdf',action:'Crop PDF',pages:true},
 'add-watermark':{can:['Text or logo', 'Once or repeated', 'Direction, strength and colour'],hint:'Put text or a logo across your pages.',accept:'.pdf',action:'Add watermark',pages:true},
 'protect-pdf':{hint:'Encrypt a PDF with 256-bit AES and an open password.',accept:'.pdf',action:'Protect PDF'},
 'sign-pdf':{can:['Draw, type or use a photo', 'Choose the size and place', 'All or some pages'],hint:'Draw or type a visible signature mark. This is not a digital certificate signature.',accept:'.pdf',action:'Apply signature',pages:true},
 'deskew-pdf':{hint:'Automatically straighten scanned pages with the advanced module.',accept:'.pdf',multi:true,action:'Straighten PDF'},
 'ocr-pdf':{can:['English, German and Bangla', 'Searchable PDF and text file', 'Small print'],hint:'Recognize English, German or Bangla text in scanned pages and create a searchable PDF plus text file.',accept:'.pdf',action:'Recognize text',pages:true},
};
/* One finished file: preview, save, download and share. */
function resultRow(out,startFolder,password='',onSaved,large=false,onTaken){
  const row=el('div','native-file-row'+(large?' large':'')),info=el('div','native-file-info'),actions=el('div','buttons');info.append(large?nameLine(out.name):el('strong','',out.name),el('small','muted',large&&/→/.test(out.note||'')?out.note:size(out.blob.size)+(out.note?' · '+out.note:'')));
  const saveButton=button('Save in Folio',async()=>{saveButton.disabled=true;try{const dest=(startFolder?startFolder+'/':'')+safeName(out.name);const r=await request('/workspace-api/import?path='+encodeURIComponent(dest),out.blob);saveButton.textContent=large?'Saved in Folio':'Saved';toast('Saved '+r.path,true);await refresh();const kept=large&&state.files.find(f=>f.path===r.path);if(kept&&row.isConnected){const next=actionCircles(kept);next.classList.add('next-steps');row.append(next)}onTaken?.();onSaved?.()}catch(e){saveButton.disabled=false;toast(e.message)}},large?'primary':'secondary');
  const load=()=>{downloadBlob(out.blob,out.name);onTaken?.()},send=()=>shareDocument(out.blob,out.name,'',onTaken),dl=button('Download',load),share=button('Share',send);
  const preview=()=>previewUnsaved(out.blob,out.name,[...(saveButton.disabled?[]:[['Save in Folio',e=>{e.currentTarget.disabled=true;saveButton.click()},'primary']]),['Download',load,'secondary'],['Share',send,'secondary']],password);
  const tile=button('',preview,'result-thumb');tile.setAttribute('aria-label','Preview '+out.name);tile.append(icon('file'));fillThumb(tile,out.blob,out.name,password,large?[300,phone.matches?Math.max(200,Math.min(420,innerHeight-420)):460]:undefined);
  actions.append(...(large?[saveButton,button('Preview',preview,'secondary'),share,dl]:[button('Preview',preview,'primary'),saveButton,dl,share]));row.append(tile,info,actions);
 return row
}
async function imageCanvas(file,side){const bitmap=await photoBitmap(file),k=Math.min(1,side/Math.max(bitmap.width,bitmap.height)),c=el('canvas');c.width=Math.max(1,Math.round(bitmap.width*k));c.height=Math.max(1,Math.round(bitmap.height*k));c.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0,c.width,c.height);bitmap.close();return c}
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
 nativeSession?.keep();delete $('#native-workbench').dataset.step; nativeSerial++;nativeSession=null;$('#native-workbench').querySelectorAll('.scan-editor,.native-page-preview').forEach(n=>n._dispose?.());$('#native-workbench').replaceChildren();document.querySelector('.native-undo')?.remove();$('#native-workbench').hidden=true;frame.hidden=false;$('#open-tab').hidden=false;$('#tool-title').hidden=false;
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)nativeSession?.keep()});
function openNative(id,name,initial=[],goOn=false,preset=''){
 const spec=nativeSpecs[id],serial=++nativeSerial;const startFolder=folder;
 toolFrame('about:blank');frame.hidden=true;$('#open-tab').hidden=true;$('#tool-title').hidden=true;
 const root=$('#native-workbench');root.hidden=false;root.replaceChildren();
 const shell=el('div','native-shell');root.append(shell);
 const heading=el('div','native-heading'),headingText=el('div');
 headingText.append(el('h1','',name),el('p','muted',spec.hint));if(spec.can){const can=el('ul','tool-abilities');for(const text of spec.can)can.append(el('li','',text));headingText.append(can)}heading.append(headingText);
 shell.append(heading);
 const gate=el('div','native-gate');shell.append(gate);
 const layout=el('div','native-layout'),main=el('div','native-main'),side=el('aside','native-side');layout.append(main,side);shell.append(layout);
 const input=el('input');input.type='file';input.id='native-file-input';input.accept=spec.accept;input.multiple=!!spec.multi;input.hidden=true;
 const accepted=new Set(spec.accept.split(','));const accepts=f=>accepted.has('.'+extensionOf(f.name));
 const shelfTypes=spec.shelf||spec.accept.slice(1).split(',.');
 main.append(filePicker({types:shelfTypes,note:spec.kinds,multi:!!spec.multi,capture:id==='image-to-pdf'?'environment':'',input,take:files=>{if(serial===nativeSerial)add(files)}}));
 const moreFiles=()=>pickSheet({title:spec.multi?'Add a file':'Choose another file',types:shelfTypes,multi:!!spec.multi,take:files=>{if(serial===nativeSerial)add(files)}});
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
 function picture(label,key,convert,home){const v=field(label,el('input'),home);v.type='file';v.accept='image/*';v.onchange=async()=>{delete options[key];v.parentElement.querySelector('.kept')?.remove();if(!v.files[0])return;try{options[key]=await convert(v.files[0]);keepSoon()}catch{v.value='';toast('This image could not be read. Try a JPEG or PNG.')}};return v}
 let fitKind=()=>{};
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
 if(id==='to-pdf')pickOne('join','Several files',[['each','One PDF for each file','They stay separate'],['one','Everything in one PDF','In the order of the list']],'each');
 if(id==='from-pdf'){
  const pages=config.querySelector('.native-field'),size=choose('quality','Picture size',[['1','Standard'],['1.5','High'],['2.5','Very high']],'1.5').parentElement;pickOne('kind','Turn it into',FROM_PDF,FROM_PDF.some(k=>k[0]===preset)?preset:'word');
  config.querySelector('h3').after(config.querySelector('.native-field-title'),config.querySelector('.pick-one'));
  fitKind=()=>{const picture=['jpg','png'].includes(options.kind);size.hidden=!picture;pages.hidden=files.length>1||!picture&&options.kind!=='text';run.textContent=options.kind==='excel'?'Continue':spec.action};
  config.addEventListener('change',e=>{if(e.target.name==='pick-kind'){fitKind();checkModules()}});
  config.append(button('Other formats',()=>openSheet('Other formats',toolNames(moreGroups().find(g=>g[0]==='Convert from PDF')[1],n=>n.replace(/^PDF to /,''))),'link'))
 }
 if(id==='image-to-pdf'){choose('enhance','Look',[['none','Original'],...SCAN_FILTERS.filter(f=>f[0]!=='none').map(([k,n])=>[k,k==='auto'?'Clean document (removes shadows)':n])],'none');choose('paper','Page size',[['fit','Same as the image'],['a4','A4'],['letter','US Letter']],'fit');choose('quality','Image quality',[['','Keep original'],['high','High'],['balanced','Balanced'],['small','Smallest file']],'');const crop=field('Trim every edge (%)',el('input'));crop.type='number';crop.min=0;crop.max=20;crop.value=0;options.trim=0;crop.oninput=()=>options.trim=crop.value}
 if(config.childElementCount===1)config.append(el('p','muted',id==='organize-pdf'?'Arrange the pages, then create the new PDF.':'Nothing to set up. Each file is processed separately.'));
 const status=el('p','native-status');status.setAttribute('role','status');
 const run=button(spec.action,process,'primary native-run');config.append(run,status);
 const resultPanel=el('div','panel native-results');resultPanel.hidden=true;main.append(resultPanel);
 const ranges=new WeakMap();let pageKey='',scanList='',files=[],busy=false,ready=true;
 /* Files and settings are kept while they change. A finished task stays until its result was taken. */
 let mine=false,wait=0;const controls=()=>[...config.querySelectorAll('input,select')],plain=x=>!['file','password','checkbox'].includes(x.type);
 function keep(){
  clearTimeout(wait);if(serial!==nativeSerial||busy||root.dataset.step==='done')return;
  if(!files.length){if(mine){mine=false;unfinished.drop(id)}return}
  const {position,order,quads,signature,image}=options;mine=true;
  unfinished.save(id,name,files,structuredClone({fields:controls().map(x=>!plain(x)?null:x.type==='radio'?x.checked:x.value),ranges:files.map(f=>ranges.get(f)||''),more:{position,order,quads,signature,image}}))
 }
 const keepSoon=()=>{clearTimeout(wait);wait=setTimeout(keep,400)};
 for(const type of ['input','change','click','pointerup'])layout.addEventListener(type,keepSoon);
 async function goBack(){
  const kept=await unfinished.load(id);if(serial!==nativeSerial||files.length)return;if(!kept){toast('This unfinished work is no longer here.');main.querySelector('.unfinished')?.remove();return}
  const {fields=[],ranges:pages=[],more={}}=kept.state,all=controls();
  if(fields.length===all.length)all.forEach((x,i)=>{if(fields[i]===null)return;if(x.type==='radio'){if(fields[i]){x.checked=true;x.dispatchEvent(new Event('change'))}return}x.value=fields[i];x.dispatchEvent(new Event('input'));x.dispatchEvent(new Event('change'))});
  for(const [key,value] of Object.entries(more))if(value!==undefined)options[key==='order'?'wanted':key]=value;
  kept.files.forEach((f,i)=>ranges.set(f,pages[i]||''));
  if(more.signature||more.image){for(const x of all)if(x.type==='file')x.parentElement.append(el('small','muted kept','Your picture from last time is still used.'));const pad=config.querySelector('.signature-pad');if(pad&&more.signature){const img=new Image;img.onload=()=>{const k=Math.min(pad.width/img.width,pad.height/img.height,1);pad.getContext('2d').drawImage(img,(pad.width-img.width*k)/2,(pad.height-img.height*k)/2,img.width*k,img.height*k)};img.src=more.signature}}
  add(kept.files)
 }
 nativeSession={serial,keep};
 /* One pattern for every tool: choose a file, adjust it below the page, get the result in the same place. */
 function step(name){root.dataset.step=name;$('#tool-title').hidden=name==='pick';document.querySelector('.native-undo')?.remove();if(name==='done'){const undo=roundButton('undo','Change the settings again',()=>{resultPanel.hidden=true;step('set')});undo.classList.add('native-undo');$('.tool-header').append(undo)}}
 let stageKey='';
 function drawStage(){
  const key=files.map(scanKey).join(';');if(key===stageKey)return;stageKey=key;stage.replaceChildren();if(!files.length||hasPagePreview||id==='image-to-pdf')return;
  const pile=el('div','stage-pile');for(const f of files.slice(0,3).reverse())pile.append(paper({name:f.name,path:f.name,size:f.size,modified:0,blob:f}));stage.append(pile);if(files.length>1)stage.append(el('span','stage-count',files.length+' files'))
 }
 function draw(){
  if(id==='to-pdf'){const several=files.length>1;for(const n of [config.querySelector('.pick-one'),config.querySelector('.native-field-title')])n.hidden=!several}fitKind();checkModules();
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
  if(busy)return;
  if(id==='to-pdf'){
   const other=incoming.find(f=>OWN_PAGE[extensionOf(f.name)]),never=incoming.find(f=>NOT_CONVERTIBLE[extensionOf(f.name)]);
   if(other&&!files.length&&incoming.length===1){openTool(...OWN_PAGE[extensionOf(other.name)],[other],true);return}
   if(other||never){toast(other?other.name+' can only be converted on its own.':'Folio can’t convert this file. '+NOT_CONVERTIBLE[extensionOf(never.name)]);incoming=incoming.filter(f=>wayToPdf(f.name));if(!incoming.length)return}
  }
  const big=incoming.some(f=>f.size>150*1024*1024),valid=incoming.filter(f=>accepts(f)&&f.size<=150*1024*1024);if(valid.length!==incoming.length)toast(big?'Files over 150 MB are too large here.':incoming.some(f=>/\.pdf$/i.test(f.name))&&id==='to-pdf'?'That is a PDF already.':'This kind of file doesn’t fit here.');
  if(spec.multi)files.push(...valid);else if(valid.length)files=[valid[0]];
  if(files.length>30){files=files.slice(0,30);toast('Maximum 30 files per task.')}
  if(valid.length&&root.dataset.step==='done'){resultPanel.hidden=true;root.dataset.step='set'}
  draw();if(valid.length)keep();
 }
 input.onchange=()=>{add([...input.files]);input.value=''};
 function showResults(results,usedPassword){
  resultPanel.hidden=false;const left=new Set(results),ready=el('div','ready');ready.append(icon('check'),results.length===1?'Ready':results.length+' files are ready');resultPanel.replaceChildren(ready);step('done');window.scrollTo(0,0);
  for(const out of results){
   resultPanel.append(resultRow(out,startFolder,id==='protect-pdf'?usedPassword:'',null,results.length===1,()=>{left.delete(out);if(!left.size&&mine){mine=false;unfinished.drop(id)}}));
  }
  resultPanel.append(el('p','muted centre','Your original is unchanged.'),doneRow(()=>openTool(id,name)));
 }
 async function process(){
  if(busy||!ready||files.length<(spec.min||1))return;
  if(options.kind==='excel'){if(files.length>1)return toast('Excel takes one PDF at a time.');openTool('pdf-to-excel','PDF to Excel',[...files]);return}
  keep();busy=true;run.textContent='Working…';stage.classList.add('is-working');status.textContent='Preparing files…';draw();resultPanel.hidden=true;
  try{const used=structuredClone(options);if(id==='merge-pdf')used.ranges=files.map(f=>ranges.get(f)||'');const results=await executeNative(id,[...files],used,message=>{status.textContent=message});if(serial!==nativeSerial)return;showResults(results,used.password||'');status.textContent='Ready. Originals are unchanged.'}
  catch(e){if(serial===nativeSerial){status.textContent=e.message||'Processing failed.';toast(status.textContent)}}
  finally{busy=false;stage.classList.remove('is-working');run.textContent=spec.action;fitKind();if(serial===nativeSerial)draw()}
 }
 /* Asks for a download only once the chosen files need it. */
 let wanted='';
 async function checkModules(again){
  const need=modulesFor(id,files,options),key=need.join();if(key===wanted&&!again)return;wanted=key;if(!need.length){ready=true;gate.replaceChildren();return}
  ready=false;
  try{
   const states=await Promise.all(need.map(extraStatus));if(serial!==nativeSerial||wanted!==key)return;const missing=need.filter((_,i)=>!states[i].installed);ready=!missing.length;gate.replaceChildren();
   if(missing.length){
    const get=button('Download',async()=>{get.disabled=true;get.textContent='Downloading…';try{for(const m of missing)await request('/workspace-api/'+m+'-pack?action=install')}catch(e){toast(e.message)}if(serial===nativeSerial)checkModules(true)},'primary');
    gate.append(el('div','gate-text',missing.map((m,i)=>(i?MODULES[m][0].replace('The','the'):MODULES[m][0])+' ('+MODULES[m][1]+')').join(' and ')+' is downloaded once. After that this works offline.'.replace('is',missing.length>1?'are':'is')),get)
   }
  }catch(e){if(serial===nativeSerial&&wanted===key)gate.replaceChildren(el('p','muted',e.message),button('Try again',()=>checkModules(true),'secondary'))}
  run.disabled=busy||!ready||files.length<(spec.min||1)
 }
 if(goOn)goBack();else{if(!initial.length){const card=unfinished.card(id,goBack);if(card)main.prepend(card)}add(initial)}draw()
}
