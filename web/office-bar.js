/* A short toolbar for Word, Excel and PowerPoint on phones. The editor brings the menus of a computer, which cover a third of a
   phone's screen. Folio hides them, puts the everyday buttons above the keyboard and keeps "All menus" for the rest. */
const smallScreen=matchMedia('(max-width:700px),(max-height:500px) and (pointer:coarse)');
/* Only fonts that look here as they do on a computer, and Bangla fonts that also hold Latin letters. */
const OFFICE_FONTS=['Arial','Calibri','Cambria','Courier New','Open Sans','Times New Roman','Verdana'],BANGLA_FONTS=['Jamrul','Likhan','Mukti Narrow'];
const OFFICE_SIZES=[8,9,10,11,12,14,16,18,20,24,28,36,48,72],OFFICE_COLORS=[['Automatic',null],['Red',[192,0,0]],['Orange',[214,106,0]],['Green',[34,112,74]],['Blue',[31,78,155]],['Purple',[112,48,160]],['Grey',[110,110,118]],['White',[255,255,255]]];
const officeBarIcons={
 bold:'<path d="M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z" stroke-width="2.200"/>',italic:'<path d="M10 5h7M7 19h7M14 5l-4 14"/>',underline:'<path d="M7 4v7a5 5 0 0 0 10 0V4M6 20h12"/>',
 letters:'<path d="M3 18 8 6l5 12M4.700 14h6.600"/><circle cx="17.500" cy="15" r="3"/><path d="M20.500 11.500V18"/>',left:'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',center:'<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
 right:'<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',justify:'<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',bullets:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01" stroke-width="3"/>',
 numbers:'<path d="M10 6h10M10 12h10M10 18h10M4 4.500 5.500 4v4M4 14.500c0-1.500 2.500-1.500 2.500 0 0 1-2.500 1.500-2.500 3h2.500"/>',wrap:'<path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.500 12.500 18l2.500 2.500M4 18h5"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>'};
/* The three editors name the same commands differently. Objects have to be made in the editor's own frame, or it ignores them. */
const officeCommands={
 DOCX:({w,api})=>({undo:'asc_onCanUndo',redo:'asc_onCanRedo',Undo:()=>api.Undo(),Redo:()=>api.Redo(),bold:v=>api.put_TextPrBold(v),italic:v=>api.put_TextPrItalic(v),line:v=>api.put_TextPrUnderline(v),
  font:v=>api.put_TextPrFontName(v),size:v=>api.put_TextPrFontSize(v),color:v=>api.put_TextColor(v),align:v=>api.put_PrAlign(v),
  list:v=>api.put_ListTypeCustom(w.JSON.parse(JSON.stringify({Type:v||'remove'}))),resize:()=>api.Resize(),caret:()=>api.WordControl.m_oDrawingDocument.scrollToTarget()}),
 PPTX:t=>({...officeCommands.DOCX(t),list:v=>t.api.put_ListType(v==='number'?1:0,v?0:-1)}),
 XLSX:({api})=>({undo:'asc_onCanUndoChanged',redo:'asc_onCanRedoChanged',Undo:()=>api.asc_Undo(),Redo:()=>api.asc_Redo(),bold:v=>api.asc_setCellBold(v),italic:v=>api.asc_setCellItalic(v),line:v=>api.asc_setCellUnderline(v),
  font:v=>api.asc_setCellFontName(v),size:v=>api.asc_setCellFontSize(v),color:v=>api.asc_setCellTextColor(v),align:v=>api.asc_setCellAlign(v),resize:()=>api.asc_Resize(),caret(){}})};
/* The editor sits in a frame inside a frame, both from this site. Without its commands the usual menus simply stay. */
function editorInside(frame,kind='DOCX'){try{const w=frame.contentWindow.document.querySelector('iframe')?.contentWindow,api=w?.editor||w?.Asc?.editor;return api&&(kind==='XLSX'?api.wb&&api.asc_setCellBold:api.WordControl?.m_oLogicDocument&&api.put_TextPrBold)?{w,api}:null}catch{return null}}
function officeBar(frame,kind,d){
 const found=editorInside(frame,kind);if(!found)return null;const {w,api}=found,run=officeCommands[kind](found),word=kind==='DOCX',sheet=kind==='XLSX';
 const root=w.document.documentElement,bar=el('div','office-bar'),row=el('div','office-bar-row');let all=false,panel=null,placed=false,plain=false;
 const wide='left:0!important;width:100%!important;',style=el('style');style.textContent='.folio-simple :is(#toolbar,#left-menu,#right-menu'+(sheet?'':',#statusbar')+'){display:none!important}'+(sheet
  ?'.folio-simple #viewport .layout-item.middle{'+wide+'top:0!important;height:calc(100% - 25px)!important}.folio-simple #viewport-hbox-layout{'+wide+'height:100%!important}.folio-simple #viewport-hbox-layout>.layout-item:has(#editor_sdk){'+wide+'height:100%!important}.folio-simple :is(#viewport-hbox-layout .layout-ct.vbox){'+wide+'height:100%!important}.folio-simple #cell-editing-box{width:100%!important}.folio-simple #editor_sdk{'+wide+'height:auto!important;bottom:0!important}'
  :'.folio-simple :is(#viewport .layout-item.middle,#viewport-hbox-layout,#editor-container,#editor_sdk){'+wide+'top:0!important;height:100%!important}');w.document.head.append(style);
 Object.assign(iconPaths,officeBarIcons);
 const act=fn=>()=>{try{fn()}catch(e){console.warn(e)}w.focus();api.asc_enableKeyEvents?.(true)};
 const key=(name,label,fn,parent)=>{const b=button('',fn);b.append(icon(name));b.setAttribute('aria-label',label);b.title=label;parent.append(b);return b};
 const press=(b,on)=>b.setAttribute('aria-pressed',String(!!on)),pressed=b=>b.getAttribute('aria-pressed')==='true';
 /* The keyboard stays open only if the text keeps the focus. */
 for(const t of ['pointerdown','mousedown'])bar.addEventListener(t,e=>{if(!e.target.closest('select'))e.preventDefault()});
 const undo=key('undo','Undo',act(run.Undo),row),redo=key('undo','Redo',act(run.Redo),row);redo.classList.add('history-redo');undo.disabled=redo.disabled=true;
 const toggle=(name,label,set,parent=row)=>{const b=key(name,label,act(()=>set(!pressed(b))),parent);press(b,false);return b};
 const bold=toggle('bold','Bold',run.bold),italic=toggle('italic','Italic',run.italic),line=toggle('underline','Underline',run.line);
 // Letters
 const letters=el('div','office-panel'),font=el('select'),sizes=el('select'),colors=el('div','office-colors'),known=new Set((w.AscFonts?.g_font_infos||[]).map(f=>f.Name));
 const group=(label,names)=>{const g=document.createElement('optgroup');g.label=label;g.append(...names.filter(n=>known.has(n)).map(n=>new Option(n,n)));if(g.children.length)font.append(g)};group('Fonts',OFFICE_FONTS);group('Bangla',BANGLA_FONTS);
 sizes.append(...OFFICE_SIZES.map(n=>new Option(n,n)));font.setAttribute('aria-label','Font');sizes.setAttribute('aria-label','Size');
 const choose=(s,v)=>{if(v==null||v===''){s.selectedIndex=-1;return}v=String(v);if(![...s.options].some(o=>o.value===v))s.prepend(new Option(v,v));s.value=v};
 font.onchange=act(()=>run.font(font.value));sizes.onchange=act(()=>run.size(Number(sizes.value)));
 for(const [name,rgb] of OFFICE_COLORS){const b=button('',act(()=>{const c=rgb?new w.Asc.asc_CColor(...rgb):new w.Asc.asc_CColor();if(!rgb)c.put_auto(true);run.color(c)}));b.setAttribute('aria-label',name);b.title=name;b.style.setProperty('--dot',rgb?'rgb('+rgb+')':'#131316');colors.append(b)}
 const picks=el('div','office-picks');picks.append(font,sizes);letters.append(picks,colors);
 // Lines
 const lines=el('div','office-panel office-lines'),aligns=[['left','Align left',1],['center','Centre',2],['right','Align right',0],...(sheet?[]:[['justify','Justify',3]])].map(([n,label,v])=>[key(n,label,act(()=>run.align(v)),lines),v]);
 const lined=v=>aligns.forEach(([b,a])=>press(b,a===v)),wrap=sheet&&toggle('wrap','Wrap text',v=>api.asc_setCellTextWrap(v),lines);
 const bullets=!sheet&&toggle('bullets','Bullet list',v=>run.list(v&&'bullet'),lines),numbers=!sheet&&toggle('numbers','Numbered list',v=>run.list(v&&'number'),lines);
 // The rest
 const rest=el('div','office-panel office-rest'),more=(label,fn)=>rest.append(button(label,fn,'secondary'));
 if(word){more('Whole page',act(()=>api.zoomFitToPage()));more('Large text',act(read))}
 else if(sheet)more('Add up (sum)',act(()=>api.asc_insertInCell('SUM',w.Asc.c_oAscPopUpSelectorType.Func,true)));
 else{more('Add slide',act(()=>api.AddSlide()));more('Whole slide',act(()=>api.zoomFitToPage()))}
 more('All menus',()=>full(true));
 const opener=(name,label,p)=>{const b=key(name,label,()=>{const was=panel===p;shutPanel();if(!was){panel=p;bar.prepend(p);press(b,true);b.setAttribute('aria-expanded','true');fit()}},row);press(b,false);b.setAttribute('aria-expanded','false');return b};
 const openers=[opener('letters','Font, size and colour',letters),opener('left',sheet?'Alignment':'Alignment and lists',lines),opener('more','More',rest)];
 function shutPanel(){if(!panel)return;panel.remove();panel=null;openers.forEach(b=>{press(b,false);b.setAttribute('aria-expanded','false')});fit()}
 const simple=button('Simple toolbar',()=>full(false),'secondary office-simple');bar.append(row,simple);
 let timer;const fit=()=>{clearTimeout(timer);timer=setTimeout(()=>{w.dispatchEvent(new w.Event('resize'));try{run.resize();if(writing())run.caret()}catch{}},60)};
 /* The keyboard is open for the text itself, not for a field in the editor's own menus. */
 const writing=()=>'typing' in d.dataset&&/^(area_id|ce-cell-content)$/.test(w.document.activeElement?.id||'');
 /* As large as the lines of text allow: the empty margins of the page stay outside the screen. */
 function read(){
  const c=api.WordControl,p=api.asc_GetSectionProps?.(),mm=96/25.4,width=(p?.get_W?.()||210)*mm,left=(p?.get_LeftMargin?.()??25)*mm,right=(p?.get_RightMargin?.()??25)*mm;
  api.zoom(Math.max(20,Math.min(130,Math.floor((frame.clientWidth-26)/(width-left-right)*100))));setTimeout(()=>{try{const max=c.m_dScrollX_max;if(max>0)c.m_oScrollHorApi?.scrollToX?.(Math.round(max*left/(left+right||1)))}catch{}},120)
 }
 /* The full menus and the keyboard don't fit on a phone together: the keyboard closes, and while writing the short toolbar is back. */
 function full(on){all=on;shutPanel();if(on)w.document.activeElement?.blur?.();apply()}
 function apply(){
  const small=smallScreen.matches,short=small&&(!all||writing());bar.hidden=!small;row.hidden=!short;simple.hidden=short;if(!short)shutPanel();if(short!==plain){plain=short;root.classList.toggle('folio-simple',short)}fit();
  if(word&&short&&!placed){placed=true;setTimeout(settle,400)}
 }
 /* While it starts, the editor shows the whole page once more. Text would be too small to read then. */
 const began=Date.now(),settle=()=>{try{read()}catch{}};
 const on=(name,fn)=>api.asc_registerCallback(name,fn);on(run.undo,v=>undo.disabled=!v);on(run.redo,v=>redo.disabled=!v);
 const letter=(b,i,u,f,s)=>{press(bold,b);press(italic,i);press(line,u);choose(font,f);choose(sizes,s)};
 if(sheet){
  const show=info=>{const x=info?.asc_getXfs?.();if(!x)return;letter(x.asc_getFontBold(),x.asc_getFontItalic(),x.asc_getFontUnderline(),x.asc_getFontName(),x.asc_getFontSize());lined(x.asc_getHorAlign());press(wrap,x.asc_getWrapText())};
  on('asc_onSelectionChanged',show);on('asc_onEditorSelectionChanged',x=>{try{press(bold,x.asc_getFontBold());press(italic,x.asc_getFontItalic());press(line,x.asc_getFontUnderline())}catch{}});try{show(api.asc_getCellInfo())}catch{}
 }else{
  on('asc_onBold',v=>press(bold,v));on('asc_onItalic',v=>press(italic,v));on('asc_onUnderline',v=>press(line,v));on('asc_onFontFamily',v=>choose(font,v?.get_Name?.()));on('asc_onFontSize',v=>choose(sizes,v));on('asc_onPrAlign',lined);
  if(word){
   on('asc_onZoomChange',(v,type)=>{if(type&&placed&&plain&&Date.now()-began<4000)setTimeout(settle,50)});
   on('asc_onFocusObject',()=>{try{const id=api.asc_GetCurrentNumberingId(),none=w.Asc.c_oAscNumberingFormat.None,f=id===null?none:api.asc_GetNumberingPr(id).get_Lvl(api.asc_GetCurrentNumberingLvl()).get_Format(),dot=w.Asc.c_oAscNumberingFormat.Bullet;press(bullets,id!==null&&(f===dot||f===none));press(numbers,f!==none&&f!==dot)}catch{}});
  }else on('asc_onListType',t=>{const type=t?.get_ListType?.(),some=t?.get_ListSubType?.()!==-1;press(bullets,type===0&&some);press(numbers,type===1&&some)});
  try{const t=api.get_TextPr?.();if(t)letter(t.get_Bold?.(),t.get_Italic?.(),t.get_Underline?.(),t.get_FontFamily?.()?.get_Name?.(),t.get_FontSize?.())}catch{}
 }
 smallScreen.addEventListener('change',apply);d.addEventListener('folio-keyboard',apply);apply();bar._stop=()=>{clearTimeout(timer);smallScreen.removeEventListener('change',apply)};return bar
}
