/* Word, Excel and PowerPoint on phones. The editor brings the menus of a computer, which cover a third of a phone's screen.
   Folio hides them and draws its own: one row above the keyboard that follows what is selected, and panels that open from it.
   This file holds what the three share, office-kinds.js what each of them adds, office-review.js comments, changes and paper. */
const smallScreen=matchMedia('(max-width:700px),(max-height:500px) and (pointer:coarse)');
/* Only fonts that look here as they do on a computer, and Bangla fonts that also hold Latin letters. */
const OFFICE_FONTS=['Arial','Calibri','Cambria','Courier New','Open Sans','Times New Roman','Verdana'],BANGLA_FONTS=['Jamrul','Likhan','Mukti Narrow'];
const OFFICE_MARKS=[['None',null],['Yellow',[255,255,0]],['Green',[146,224,140]],['Blue',[153,217,255]],['Pink',[255,170,204]],['Orange',[255,204,128]],['Grey',[217,217,217]]];
const OFFICE_SIZES=[8,9,10,11,12,14,16,18,20,24,28,36,48,72],OFFICE_COLORS=[['Automatic',null],['Red',[192,0,0]],['Orange',[214,106,0]],['Green',[34,112,74]],['Blue',[31,78,155]],['Purple',[112,48,160]],['Grey',[110,110,118]],['White',[255,255,255]]];
const officeBarIcons={
 bold:'<path d="M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z" stroke-width="2.200"/>',italic:'<path d="M10 5h7M7 19h7M14 5l-4 14"/>',underline:'<path d="M7 4v7a5 5 0 0 0 10 0V4M6 20h12"/>',
 letters:'<path d="M3 18 8 6l5 12M4.700 14h6.600"/><circle cx="17.500" cy="15" r="3"/><path d="M20.500 11.500V18"/>',left:'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',center:'<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
 right:'<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',justify:'<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',bullets:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01" stroke-width="3"/>',
 numbers:'<path d="M10 6h10M10 12h10M10 18h10M4 4.500 5.500 4v4M4 14.500c0-1.500 2.500-1.500 2.500 0 0 1-2.500 1.500-2.500 3h2.500"/>',wrap:'<path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.500 12.500 18l2.500 2.500M4 18h5"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
 strike:'<path d="M4 12h16M16.500 7.500C16 5.500 14 4.500 12 4.500c-2.600 0-4.500 1.300-4.500 3.500 0 1.200.6 2 1.600 2.600M7.500 16c.4 2.200 2.300 3.500 4.700 3.500 2.600 0 4.500-1.300 4.500-3.600 0-.6-.1-1.100-.4-1.600"/>',raised:'<path d="m4 8 8 11M12 8 4 19M16 5.500c0-2 3.500-2 3.500 0 0 1.500-3.500 2-3.500 4h3.500"/>',lowered:'<path d="m4 5 8 11M12 5 4 16M16 15.500c0-2 3.500-2 3.500 0 0 1.500-3.500 2-3.500 4h3.500"/>',
 plain:'<path d="M6 5h12M12 5l-2 9M4 4l16 16M8 19h6"/>',indent:'<path d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9.500 7 12l-3 2.500"/>',outdent:'<path d="M4 5h16M11 10h9M11 14h9M4 19h16M7 9.500 4 12l3 2.500"/>',
 table:'<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 9.500h17M3.500 14.500h17M9.200 4.500v15M14.800 4.500v15"/>',shapes:'<circle cx="8.500" cy="8.500" r="5"/><rect x="10.500" y="10.500" width="10" height="10" rx="1.500"/>',newpage:'<path d="M6 3v6h12V3M6 21v-5h12v5M3 12.500h3m3 0h2.500m3 0H17m3 0h1"/>',pagenumber:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m10.500 16 1.500-1v4"/>',
 contents:'<path d="M4 6h10M7 10.500h10M7 15h7M4 19.500h10"/>',page:'<rect x="6" y="3" width="12" height="18" rx="1.500"/><path d="M9 8h6M9 12h6M9 16h3"/>',keyboard:'<rect x="2.500" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M8 14.500h8" stroke-width="2"/>',
 cells:'<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 12h17M12 4.500v15"/>',borders:'<rect x="4" y="4" width="16" height="16"/><path d="M12 4v16M4 12h16" stroke-dasharray="1.500 2.500"/>',digits:'<path d="M4 8.500 6 7v10M9.500 9c0-2.500 4-2.500 4 0 0 2-4 4-4 8h4M17 7h3.500L18.500 11c3 0 3 6-1.500 6"/>',sum:'<path d="M17 7V4.500H6l6.500 7.500L6 19.500h11V17"/>',
 sort:'<path d="M7 4v16m0 0-3-3m3 3 3-3M13 6h7M13 11h5M13 16h3"/>',filter:'<path d="M4 5h16l-6.200 7.500V19l-3.600-2v-4.500z"/>',freeze:'<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',merge:'<path d="M4 5h16v14H4zM7 12h3.500m6.500 0h-3.500M9 10l2 2-2 2M15 10l-2 2 2 2"/>',
 rowplus:'<path d="M4 4.500h16v6H4zM12 14v6M9 17h6"/>',colplus:'<path d="M4.500 4h6v16h-6zM14 12h6M17 9v6"/>',rowminus:'<path d="M4 4.500h16v6H4zM9 17h6"/>',colminus:'<path d="M4.500 4h6v16h-6zM14 12h6"/>',fill:'<path d="m5 13 7.500-7.500 6 6L12 18a2 2 0 0 1-2.800 0L5 13.800a.6.600 0 0 1 0-.8ZM10 3l2.500 2.500M20.500 16c1.300 2 1.300 3.500 0 3.500s-1.300-1.500 0-3.500Z"/>',
 front:'<rect x="8" y="8" width="12" height="12" rx="1.500" fill="currentColor"/><path d="M5 15.500H4v-11h11v1"/>',behind:'<rect x="4" y="4" width="11" height="11" rx="1.500" fill="currentColor"/><path d="M18 9h2v11H9v-2"/>',bigger:'<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',smaller:'<path d="M19 11h-6V5M13 11l7-7M5 13h6v6M11 13l-7 7"/>',
 copy:'<rect x="8.500" y="8.500" width="12" height="12" rx="2"/><path d="M15.500 5.500v-1a1 1 0 0 0-1-1h-10a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/>',hide:'<path d="M4 4l16 16M9.500 5.300A10 10 0 0 1 12 5c5.500 0 9 7 9 7a16 16 0 0 1-2.500 3.300M6 7.500A16 16 0 0 0 3 12s3.500 7 9 7a9 9 0 0 0 4-1"/>',slide:'<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="M12 9v6M9 12h6"/>',
 minus:'<path d="M5 12h14"/>',fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'};
/* The editor sits in a frame inside a frame, both from this site. Without its commands the usual menus simply stay. */
function editorInside(frame,kind='DOCX'){try{const w=frame.contentWindow.document.querySelector('iframe')?.contentWindow,api=w?.editor||w?.Asc?.editor;return api?.isDocumentLoadComplete&&(kind==='XLSX'?api.wb&&api.asc_setCellBold:api.WordControl?.m_oLogicDocument&&api.put_TextPrBold)?{w,api}:null}catch{return null}}
/* Other words people may type into the search under More. */
const TOOL_WORDS={Text:'font size letters colour color highlight strikethrough bold italic underline',Paragraph:'heading title style line spacing align centre center list bullets numbers indent space',Align:'left right centre center list bullets numbers indent',Page:'paper size a4 a5 letter margins columns sideways landscape print',Format:'font size colour color bold italic number currency euro percent date borders lines align wrap join',Rows:'columns insert delete hide freeze width height empty',Functions:'formula sum average count if',Search:'find replace',Read:'view',Share:'send pdf download',Changes:'track review accept reject',Comments:'review notes','List of contents':'table of contents','Count words':'number of words length','New page':'page break','Top of page':'header','Bottom of page':'footer',Picture:'image photo',Link:'web address url mail',Shape:'arrow circle box star line',Chart:'diagram graph',Notes:'speaker','This slide':'layout background transition delete duplicate','All slides':'size shape 16:9 4:3 numbers','Keep in view':'freeze','Empty cells':'clear delete',Filter:'show only'};
/* One long press opens this instead of the editor's own menu, which is made for a mouse. */
const OFFICE_CLIP=[['Cut','Cut'],['Copy','Copy'],['Paste','Paste'],['All','Select all'],['Remove','Delete']];
const officeShapes=[['textRect','Text box','<path d="M4 6h16v12H4zM9 10h6M12 10v5"/>'],['rect','Rectangle','<path d="M4 6h16v12H4z"/>'],['roundRect','Rounded rectangle','<rect x="4" y="6" width="16" height="12" rx="4"/>'],['ellipse','Circle','<circle cx="12" cy="12" r="8"/>'],['triangle','Triangle','<path d="M12 5 20 19H4z"/>'],['diamond','Diamond','<path d="m12 4 8 8-8 8-8-8z"/>'],
 ['line','Line','<path d="M5 19 19 5"/>'],['lineWithArrow','Line with arrow','<path d="M5 19 19 5M12 5h7v7"/>'],['rightArrow','Arrow','<path d="M4 10h9V6l7 6-7 6v-4H4z"/>'],['star5','Star','<path d="m12 4 2.500 5.300 5.700.7-4.200 4 1.100 5.700L12 16.900l-5.100 2.800L8 14 3.800 10l5.700-.7z"/>'],['heart','Heart','<path d="M12 20C2 13 4 5 8.500 5 11 5 12 7.500 12 7.500S13 5 15.500 5C20 5 22 13 12 20Z"/>'],['wedgeRoundRectCallout','Speech bubble','<path d="M6 5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 4v-4H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>']];
/* A photo from a phone has far more dots than a page can show, and would make every later save slow. */
async function officePicture(file){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();const part=Math.min(1,1800/Math.max(img.naturalWidth,img.naturalHeight)),c=el('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*part));c.height=Math.max(1,Math.round(img.naturalHeight*part));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return c.toDataURL(/jpe?g|heic|heif/i.test(file.type)?'image/jpeg':'image/png',.86)
 }catch{throw Error('This picture could not be opened.')}finally{URL.revokeObjectURL(url)}
}
/* Only addresses that open a page or a mail. */
function officeAddress(text){text=text.trim();if(!text)return '';if(/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(text))return 'mailto:'+text;const url=/^[a-z][a-z0-9+.-]*:/i.test(text)&&!/^[^/:]+:\d/.test(text)?text:'https://'+text;try{return /^(https?|mailto):$/.test(new URL(url).protocol)?url:''}catch{return ''}}
function officeBar(frame,kind,d,fresh=false){
 const found=editorInside(frame,kind);if(!found)return null;const {w,api}=found,run=officeCommands[kind](found),word=kind==='DOCX',sheet=kind==='XLSX';
 const root=w.document.documentElement,bar=el('div','office-bar'),row=el('div','office-bar-row'),strip=el('div','office-strip');let panel=null,plain=false,reading=false,stopped=false;
 const wide='left:0!important;width:100%!important;',style=el('style');
 /* The scrollbars of a computer lie outside the screen: a finger moves the page itself. */
 style.textContent='.folio-simple :is(#toolbar,#left-menu,#right-menu,#statusbar,#viewport-hbox-layout .layout-resizer,[id^=menu-container-id-context-menu],#editor_sdk>[id^=menu-container],.asc-window:has(.comments-popover)){display:none!important}.folio-simple :is(body,#viewport){overflow:clip!important;overscroll-behavior:none}'+(sheet
  ?'.folio-simple #viewport .layout-item.middle{'+wide+'top:0!important;height:100%!important}.folio-simple #viewport-hbox-layout{'+wide+'height:100%!important}.folio-simple #viewport-hbox-layout>.layout-item:has(#editor_sdk){'+wide+'height:100%!important}.folio-simple :is(#viewport-hbox-layout .layout-ct.vbox){'+wide+'height:100%!important}.folio-simple #cell-editing-box{width:100%!important;top:0!important;height:44px!important}.folio-simple #editor_sdk{left:0!important;width:calc(100% + 14px)!important;top:44px!important;height:auto!important;bottom:-14px!important}.folio-simple #viewport-hbox-layout{overflow:clip!important}'
   +'.folio-simple :is(#ws-v-scrollbar,#ws-h-scrollbar,#ws-scrollbar-corner){visibility:hidden!important}.folio-simple #cell-editing-box *{box-sizing:border-box}.folio-simple #ce-cell-name{height:42px!important;width:76px!important;font-size:15px!important;padding:0 8px!important;pointer-events:none}.folio-simple :is(#ce-name-menu,#ce-cell-name+*,.ce-group-expand,#ce-btn-expand,.ce-group-name .btn){display:none!important}.folio-simple .ce-group-name{width:76px!important;height:44px!important}.folio-simple .ce-group-content{margin-left:76px!important;height:44px!important}.folio-simple #ce-cell-content{height:44px!important;font-size:16px!important;line-height:22px!important;padding:11px 10px!important;overflow-y:auto!important}'
  :'.folio-simple :is(#viewport .layout-item.middle,#viewport-hbox-layout,#editor_sdk){'+wide+'top:0!important;height:100%!important}.folio-simple #viewport-hbox-layout{overflow:hidden!important}.folio-simple #editor-container{left:-20px!important;width:calc(100% + 54px)!important;top:0!important;height:100%!important}.folio-simple :is(#id_vertical_scroll,#id_panel_right,#id_horscrollpanel,#id_panel_thumbnails,#id_panel_thumbnails_split,#id_panel_notes,#id_vert_scroll){visibility:hidden!important}');w.document.head.append(style);
 Object.assign(iconPaths,officeBarIcons);
 const busy=fn=>{try{const r=fn();r?.catch?.(e=>toast(e.message))}catch(e){console.warn(e)}};
 /* After a command the text has the focus again, so writing goes on and the keyboard stays. */
 const back=()=>{w.focus();api.asc_enableKeyEvents?.(true)},act=fn=>()=>{busy(fn);back()};
 const key=(name,label,fn,parent)=>{const b=button('',fn);b.append(icon(name));b.setAttribute('aria-label',label);b.title=label;parent?.append(b);return b};
 const press=(b,on)=>b.setAttribute('aria-pressed',String(!!on));
 /* What is selected right now. Buttons name the value they stand for and follow it, wherever they are. */
 const now={},follow=(b,name,value=true)=>{b.dataset.on=name;b._is=value;press(b,now[name]===value);return b};
 const mark=changes=>{Object.assign(now,changes);if(now.size>0)now.size=Math.round(now.size*2)/2;for(const b of bar.querySelectorAll('[data-on]'))press(b,now[b.dataset.on]===b._is);for(const s of bar.querySelectorAll('select[data-shows]'))choose(s,now[s.dataset.shows])};
 const toggle=(name,label,set,parent=null,value='')=>{const b=key(value||name,label,null,parent);follow(b,name);b.onclick=act(()=>{const on=now[name]!==true;mark({[name]:on});set(on)});return b};
 const choice=(iconName,label,name,value,set,parent=null)=>{const b=key(iconName,label,null,parent);follow(b,name,value);b.onclick=act(()=>{mark({[name]:value});set(value)});return b};
 const choose=(s,v)=>{if(v==null||v===''){s.selectedIndex=-1;return}v=String(v);if(![...s.options].some(o=>o.value===v))s.prepend(new Option(v,v));s.value=v};
 const pick=(text,shows,options,set)=>{const s=el('select');s.setAttribute('aria-label',text);s.append(...options);s.dataset.shows=shows;choose(s,now[shows]);s.onchange=act(()=>set(s.value));return s};
 /* The keyboard stays open only if the text keeps the focus. */
 for(const t of ['pointerdown','mousedown'])bar.addEventListener(t,e=>{if(!e.target.closest('select,input,textarea'))e.preventDefault()});
 const color=rgb=>{const c=rgb?new w.Asc.asc_CColor(...rgb):new w.Asc.asc_CColor();if(!rgb)c.put_auto(true);return c};
 const colors=(label,list,set)=>{const box=el('div','office-colors');box.setAttribute('role','group');box.setAttribute('aria-label',label);for(const [name,rgb] of list){const b=button('',act(()=>set(rgb,color(rgb))));b.setAttribute('aria-label',name);b.title=name;if(rgb)b.style.setProperty('--dot','rgb('+rgb+')');else if(name!=='Automatic')b.className='office-none';box.append(b)}return box};
 const line=(...parts)=>{const n=el('div','office-lines');n.append(...parts.filter(Boolean));return n},label=t=>el('p','office-label',t);
 const tiles=(...list)=>{const n=el('div','office-tiles');for(const [name,text,fn,stay] of list.filter(Boolean)){const b=button('',()=>{used(text);if(!stay)shut();busy(fn);if(!stay)back()});b.append(icon(name),el('span','',text));n.append(b)}return n};
 /* A small form. The first field has the focus, so the keyboard comes with it. */
 const form=(fields,name,done,extra=[])=>{
  const f=el('form','office-form'),inputs=fields.map(([text,value,type='text',more={}])=>{const l=el('label','',text),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;i.value=value??'';Object.assign(i,more);l.append(i);f.append(l);return i});
  const go=button(name,null,'primary'),buttons=el('div','office-form-end');go.type='submit';buttons.append(...extra.map(([t,fn])=>{const b=button(t,()=>{shut();busy(fn);back()});b.type='button';return b}),go);f.append(buttons);
  f.onsubmit=e=>{e.preventDefault();busy(()=>{if(done(...inputs.map(i=>i.value))!==false){shut();back()}})};setTimeout(()=>inputs[0]?.focus({preventScroll:true}),30);return f};
 const count=(text,value,min,max)=>{const n=el('div','office-count'),out=el('output','',String(value)),step=by=>()=>{value=Math.max(min,Math.min(max,value+by));out.textContent=value};n.append(el('span','',text),key('minus','Fewer: '+text,step(-1)),out,key('plus','More: '+text,step(1)));n._value=()=>value;return n};
 const picture=use=>{const i=el('input');i.type='file';i.accept='image/*';i.onchange=()=>{const f=i.files[0];if(f)officePicture(f).then(url=>{use(url);back()}).catch(e=>toast(e.message))};i.click()};
 // Panels
 const openers=[];
 const show=(title,parts,opener=null,tall=false)=>{
  shut();float.remove();const p=el('div','office-panel'+(tall?' office-tall':''));p.setAttribute('role','region');p.setAttribute('aria-label',title);
  if(tall){const top=el('div','office-panel-top');top.append(el('strong','',title),key('close','Close',()=>{shut();back()}));p.append(top);if(!p.querySelector('input'))w.document.activeElement?.blur?.()}
  p.append(...parts.filter(Boolean));panel=p;p._for=title;bar.prepend(p);d.dataset.panel='';if(opener){press(opener,true);opener.setAttribute('aria-expanded','true')}mark({});fit();return p};
 function shut(){if(!panel)return;if(run.onSearch){run.onSearch=run.onReplaced=null;busy(run.endSearch)}panel.remove();panel=null;delete d.dataset.panel;openers.forEach(b=>{press(b,false);b.setAttribute('aria-expanded','false')});fit()}
 const opener=(name,text,build,parent=null,tall=false)=>{const b=key(name,text,()=>{const was=b.getAttribute('aria-expanded')==='true';shut();if(!was)show(text,build(),b,tall)},parent);const open=panel?._for===text;press(b,open);b.setAttribute('aria-expanded',String(open));openers.push(b);return b};
 // What all three have
 const undo=key('undo','Undo',act(run.Undo)),redo=key('undo','Redo',act(run.Redo)),past=el('div','office-past');redo.classList.add('history-redo');undo.disabled=redo.disabled=true;past.append(undo,redo);
 const known=new Set((w.AscFonts?.g_font_infos||[]).map(f=>f.Name));
 const letters=()=>{
  const group=(name,names)=>{const g=document.createElement('optgroup');g.label=name;g.append(...names.filter(n=>known.has(n)).map(n=>new Option(n,n)));return g},picks=el('div','office-picks');
  picks.append(pick('Font','font',[group('Fonts',OFFICE_FONTS),group('Bangla',BANGLA_FONTS)].filter(g=>g.children.length),v=>run.font(v)),pick('Size','size',OFFICE_SIZES.map(n=>new Option(n,n)),v=>run.size(Number(v))));
  return [line(toggle('bold','Bold',run.bold),toggle('italic','Italic',run.italic),toggle('line','Underline',run.line,null,'underline'),toggle('strike','Strikethrough',run.strike),toggle('raised','Raised, like m²',run.raised),toggle('lowered','Lowered, like H₂O',run.lowered),key('plain','Remove formatting',act(run.plain))),picks,label('Colour'),colors('Colour',OFFICE_COLORS,(rgb,c)=>run.color(c)),...run.mark?[label('Highlight'),colors('Highlight',OFFICE_MARKS,run.mark)]:[]]};
 const link=()=>{
  const old=now.link,text=run.linkText(old);
  show(old?'Change link':'Link',[form([['Address',old?.url||'','url',{placeholder:'example.com',autocapitalize:'off',autocomplete:'off',spellcheck:false,inputMode:'url',type:'text'}],...text===null?[]:[['Text',text]]],old?'Change':'Insert',(address,shown)=>{const url=officeAddress(address);if(!url){toast('Type a web address or an email address.');return false}run.link(url,text===null?null:(shown||address).trim(),old)},old?[['Remove link',()=>run.unlink(old)]]:[])],null,true)};
 const shapes=use=>{const n=el('div','office-tiles office-shapes');for(const [type,name,path] of officeShapes){iconPaths['shape-'+type]=path;const b=key('shape-'+type,name,()=>{shut();busy(()=>use(type));back()});n.append(b)}show('Shape',[n],null,true)};
 const table=use=>{const r=count('Rows',3,1,50),c=count('Columns',3,1,20);show('Table',[r,c,button('Insert table',()=>{shut();busy(()=>use(c._value(),r._value()));back()},'primary')],null,true)};
 /* Search stays open while the page behind it moves from one place to the next. */
 const search=()=>{
  const find=el('input'),swap=el('input'),out=el('output','muted'),top=el('div','office-find'),low=el('div','office-find');let last='',at=null;
  find.type=swap.type='text';find.enterKeyHint='search';find.setAttribute('aria-label','Search');find.placeholder='Search';swap.placeholder='Replace with';swap.setAttribute('aria-label','Replace with');for(const i of [find,swap])i.autocomplete=i.autocapitalize='off';
  const say=()=>{const total=at?.total??0;out.textContent=!last?'':total?(at.place+1)+' of '+total:'Nothing found'};
  const go=on=>{const t=find.value;if(!t){run.endSearch();last='';say();return}at={place:0,total:0};const n=run.search(t,on);last=t;if(!at.total)at.total=Number(n)||0;say()};
  run.onSearch=(place,total)=>{if(!at)at={};at.place=Math.max(0,place);at.total=total;say()};
  let wait;find.oninput=()=>{clearTimeout(wait);wait=setTimeout(()=>{if(panel?.contains(find)){go(true);find.focus({preventScroll:true})}},350)};find.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(wait);go(!e.shiftKey);find.focus({preventScroll:true})}};
  top.append(find,out,key('back','Previous',()=>go(false)),key('next','Next',()=>go(true)));
  if(!reading)low.append(swap,button('Replace',()=>{if(find.value){if(last!==find.value)go(true);run.replace(find.value,swap.value,false);setTimeout(()=>go(true),120)}}),button('All',()=>{if(!find.value)return;run.onReplaced=(n)=>{toast(n===1?'1 place changed':n+' places changed',true);at={place:0,total:0};say()};run.replace(find.value,swap.value,true)}));
  show('Search',[top,reading?null:low],null,true);setTimeout(()=>find.focus({preventScroll:true}),30)};
 const clip=name=>run.clip(name).catch(()=>toast('Your browser did not allow this. Hold a text field to paste, or use the keyboard.'));
 const clipRow=()=>{const n=el('div','office-clip');for(const [name,text] of OFFICE_CLIP)if(!reading||name==='Copy'||name==='All')n.append(button(text,()=>{shut();float.remove();clip(name).then(back)}));return n};
 const float=el('div','office-float');let spot=[0,0];float.setAttribute('role','toolbar');float.setAttribute('aria-label','Selection');
 for(const t of ['pointerdown','mousedown'])float.addEventListener(t,e=>e.preventDefault());
 const touch=e=>{spot=[e.clientX,e.clientY];float.remove()};w.addEventListener('pointerdown',touch,true);
 const held=()=>{if(!plain||stopped)return;float.replaceChildren(...clipRow().children);d.append(float);const f=frame.getBoundingClientRect(),b=float.getBoundingClientRect(),top=f.top+spot[1]-b.height-28;float.style.left=Math.max(8,Math.min(innerWidth-b.width-8,spot[0]-b.width/2))+'px';float.style.top=(top<f.top+4?Math.min(f.top+spot[1]+28,f.bottom-b.height-8):top)+'px'};
 /* Under More is everything that has no place in the bar. A search finds every tool, whatever panel it is in, and the ones used last stand first. */
 const LAST='folio-office-last-'+kind,plainName=t=>t.replace(/ \(.*\)$/,''),lately=()=>{try{const v=JSON.parse(localStorage.getItem(LAST));return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}catch{return []}};
 const tools=()=>{const names=new Set();return [['search','Search',search,true],...own.panels().map(([name,text,build])=>[name,text,()=>show(text,build(),null,true),true]),...own.rest(),['share','Share',()=>d._share()],...own.tools()].filter(t=>t&&!names.has(t[1])&&names.add(t[1]))};
 const used=text=>{text=plainName(text);if(reading||!tools().some(t=>plainName(t[1])===text))return;try{localStorage.setItem(LAST,JSON.stringify([text,...lately().filter(t=>t!==text)].slice(0,8)))}catch{}};
 const rest=()=>{
  const all=tools(),shown=new Set([...row.querySelectorAll('button')].map(b=>b.getAttribute('aria-label'))),find=el('input'),out=el('div','office-found'),wide=Math.max(3,Math.floor((Math.min(innerWidth,620)-10)/88));
  find.type='text';find.enterKeyHint='search';find.placeholder='Find a tool';find.setAttribute('aria-label','Find a tool');find.autocomplete=find.autocapitalize='off';find.spellcheck=false;
  const draw=()=>{const q=find.value.trim().toLowerCase();if(q){const hits=all.filter(t=>t[1].toLowerCase().includes(q)||(TOOL_WORDS[plainName(t[1])]||'').split(' ').some(w=>w.startsWith(q))).sort((a,b)=>b[1].toLowerCase().startsWith(q)-a[1].toLowerCase().startsWith(q));out.replaceChildren(hits.length?tiles(...hits):el('p','muted','Nothing found'));return}
   const last=lately().filter(t=>!shown.has(t)).map(t=>all.find(x=>plainName(x[1])===t)).filter(Boolean).slice(0,wide),usual=[['search','Search',search,true],...own.panels().filter(p=>!shown.has(p[1])).map(p=>all.find(t=>t[1]===p[1])),...own.rest(),['share','Share',()=>d._share()]];
   out.replaceChildren(...last.length?[label('Used last'),tiles(...last),label('Everything else')]:[],tiles(...usual),clipRow(),officeMark())};
  find.oninput=draw;find.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(find.value.trim())out.querySelector('.office-tiles button')?.click()}};draw();return [find,out]};
 bar.append(strip,row);
 let timer;const fit=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(stopped)return;w.dispatchEvent(new w.Event('resize'));try{run.resize();own.fit?.();if(writing())run.caret()}catch{}},60)};
 /* The keyboard is open for the text itself, not for a field in the editor's own menus. */
 const writing=()=>'typing' in d.dataset&&/^(area_id|ce-cell-content)$/.test(w.document.activeElement?.id||'');
 /* The editor remembers its colours for every window. On a computer they stay as they were chosen there. */
 function shade(){
  const themes=w.Common?.UI?.Themes,dark=document.documentElement.classList.contains('dark')&&plain;if(!themes||!!themes.isDarkTheme?.()===dark)return;const names=['ui-theme-id','ui-theme','content-theme'],kept=names.map(n=>localStorage.getItem(n));
  try{themes.setTheme(dark?'theme-dark':'theme-classic-light');own.shade?.(dark)}catch(e){console.warn(e)}names.forEach((n,i)=>kept[i]===null?localStorage.removeItem(n):localStorage.setItem(n,kept[i]))
 }
 function apply(){
  if(stopped)return;const short=smallScreen.matches;bar.hidden=!short;if(!short){shut();float.remove()}
  if(short!==plain){plain=short;root.classList.toggle('folio-simple',short);d.toggleAttribute('data-short',short);api.asc_setVisiblePasteButton?.(!short);own.plain?.(short);shade()}fit()
 }
 /* Five buttons with words. The first and the last never move; only the three between them follow what is touched. */
 let drawn;const draw=()=>{drawn=own.state?.();row.replaceChildren(...own.row().filter(Boolean));for(const b of row.children)if(b.matches('button:not(.office-edit)')&&!row.querySelector('.office-signs')){const t=b.getAttribute('aria-label');b.append(el('span','',{'Edit cell':'Edit','Back to the text':'Back','Show comment':'Comment','Picture or shape':now.object?.shape?'Shape':'Picture'}[t]||t))}mark({})},follows=()=>{if(own.state()!==drawn)draw()};
 /* An iPhone lays its own bar with arrows and a tick over Folio's buttons as soon as the editor's hidden text field has the focus, even without
    a keyboard, and the editor takes the focus at every opportunity. So it doesn't get it while nothing can be typed. On a slide only the tap
    itself shows whether it is on text, so there the field lets go a moment later. */
 const field=w.document.getElementById('area_id'),iPhone=/iPhone/.test(navigator.userAgent),take=field.focus;let resting=false,letGo;
 const still=()=>plain&&!stopped&&(reading||iPhone&&field.inputMode==='none'&&(sheet||resting));field.focus=(...x)=>{if(!still())take.apply(field,x)};
 const quiet=()=>{clearTimeout(letGo);if(still())field.blur();else if(iPhone&&plain&&field.inputMode==='none')letGo=setTimeout(()=>{resting=true;quiet()},300)};
 field.addEventListener('focus',()=>{if(!still())quiet()});w.addEventListener('pointerdown',()=>{resting=false},true);
 const setReading=on=>{reading=on;d.toggleAttribute('data-reading',on);shut();api.asc_setRestriction(on?w.Asc.c_oAscRestrictionType.View:w.Asc.c_oAscRestrictionType.None);if(on)quiet();draw();fit()};
 const on=(name,fn)=>api.asc_registerCallback(name,(...x)=>{if(!stopped)try{fn(...x)}catch(e){console.warn(e)}});
 on(run.undo,v=>undo.disabled=!v);on(run.redo,v=>redo.disabled=!v);on('asc_onContextMenu',held);on('asc_onSetSearchCurrent',(a,b)=>run.onSearch?.(a,b));on('asc_onReplaceAll',(n,some)=>run.onReplaced?.(some??n));
 const kit={w,api,run,d,frame,now,mark,fresh,row,strip,act,key,toggle,choice,follow,pick,color,colors,line,label,tiles,form,count,picture,show,shut,quiet,opener,letters,link,shapes,table,search,clip,rest,fit,on,back,busy,draw,follows,setReading,writing,isReading:()=>reading,isPlain:()=>plain,isStopped:()=>stopped};
 const own=officeKinds[kind](kit);draw();d.querySelector('header .office-title').after(past);
 const turned=()=>{float.remove();fit()};window.addEventListener('resize',turned);smallScreen.addEventListener('change',apply);d.addEventListener('folio-keyboard',apply);apply();own.start?.();
 const look=new MutationObserver(shade);look.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 bar._stop=()=>{stopped=true;clearTimeout(timer);clearTimeout(letGo);own.stop?.();look.disconnect();float.remove();window.removeEventListener('resize',turned);smallScreen.removeEventListener('change',apply)};bar._own=own;return bar
}
