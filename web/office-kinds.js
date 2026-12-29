/* What Word, Excel and PowerPoint each add on phones (see office-bar.js). The three editors name the same commands differently.
   Objects have to be made in the editor's own frame, or it ignores them. */
const officeCommands={
 DOCX:({w,api})=>{
  let numbered=null;const A=w.Asc,logic=()=>api.WordControl.m_oLogicDocument,settings=(text)=>{const s=new w.AscCommon.CSearchSettings();s.put_Text(text);return s};
  return {undo:'asc_onCanUndo',redo:'asc_onCanRedo',Undo:()=>api.Undo(),Redo:()=>api.Redo(),bold:v=>api.put_TextPrBold(v),italic:v=>api.put_TextPrItalic(v),line:v=>api.put_TextPrUnderline(v),strike:v=>api.put_TextPrStrikeout(v),
   raised:v=>api.put_TextPrBaseline(v?1:0),lowered:v=>api.put_TextPrBaseline(v?2:0),plain:()=>api.ClearFormating(),font:v=>api.put_TextPrFontName(v),size:v=>api.put_TextPrFontSize(v),color:v=>api.put_TextColor(v),
   mark:rgb=>rgb?api.put_LineHighLight(true,...rgb):api.put_LineHighLight(false),align:v=>api.put_PrAlign(v),list:v=>api.put_ListTypeCustom(w.JSON.parse(JSON.stringify({Type:v||'remove'}))),
   more:()=>api.IncreaseIndent(),less:()=>api.DecreaseIndent(),space:v=>api.put_PrLineSpacing(1,v),picture:url=>api.AddImageUrl([url]),table:(c,r)=>api.put_Table(c,r),shape:t=>api.AddShapeOnCurrentPage(t),
   linkText:old=>{if(old)return old.text;const t=api.can_AddHyperlink();return typeof t==='string'?t:null},unlink:old=>api.remove_Hyperlink(old.raw),
   link:(url,text,old)=>{const p=new A.CHyperlinkProperty();p.put_Value(url);p.put_Text(text);p.put_ToolTip('');if(old){p.put_InternalHyperlink?.(old.raw.get_InternalHyperlink?.());api.change_Hyperlink(p)}else api.add_Hyperlink(p)},
   object:p=>api.ImgApply(p),whole:()=>{(logic().GetCurrentSlideController?.()||logic().DrawingObjects)?.resetInternalSelection?.();logic().Document_UpdateSelectionState?.()},search:(t,on)=>{const n=api.asc_findText(settings(t),on);api.asc_selectSearchingResults(true);return n},endSearch:()=>{api.asc_endFindText();api.asc_selectSearchingResults(false)},replace:(t,by,every)=>api.asc_replaceText(settings(t),by,every),
   clip:name=>officeClip(w,api,{Cut:'Cut',Copy:'Copy',Paste:'Paste',All:'asc_EditSelectAll',Remove:'asc_Remove'},name),resize:()=>api.Resize(),caret:()=>api.WordControl.m_oDrawingDocument.scrollToTarget()}},
 PPTX:t=>{const {w,api}=t;return {...officeCommands.DOCX(t),list:v=>api.put_ListType(v==='number'?1:0,v?0:-1),shapeProps:p=>api.ShapeApply(p),mark:rgb=>rgb?api.put_LineHighLight?.(true,...rgb):api.put_LineHighLight?.(false)}},
 XLSX:({w,api})=>{
  const A=w.Asc,options=(t,on)=>{const o=new A.asc_CFindOptions();o.asc_setFindWhat(t);o.asc_setScanForward(on);o.asc_setIsMatchCase(false);o.asc_setIsWholeCell(false);o.asc_setScanOnOnlySheet(A.c_oAscSearchBy.Workbook);o.asc_setScanByRows(true);o.asc_setLookIn(A.c_oAscFindLookIn.Formulas);return o};
  return {undo:'asc_onCanUndoChanged',redo:'asc_onCanRedoChanged',Undo:()=>api.asc_Undo(),Redo:()=>api.asc_Redo(),bold:v=>api.asc_setCellBold(v),italic:v=>api.asc_setCellItalic(v),line:v=>api.asc_setCellUnderline(v),strike:v=>api.asc_setCellStrikeout(v),
   raised:v=>api.asc_setCellSuperscript(v),lowered:v=>api.asc_setCellSubscript(v),plain:()=>api.asc_emptyCells(A.c_oAscCleanOptions.Format),font:v=>api.asc_setCellFontName(v),size:v=>api.asc_setCellFontSize(v),color:v=>api.asc_setCellTextColor(v),mark:null,
   align:v=>api.asc_setCellAlign(v),picture:url=>api.asc_addImageDrawingObject([url]),shape:t=>api.asc_addShapeOnSheet(t),linkText:old=>old?old.text:api.asc_getCellInfo().asc_getText()||'',unlink:()=>api.asc_removeHyperlink(),
   link:(url,text)=>{const h=new A.asc_CHyperlink();h.asc_setType(A.c_oAscHyperlinkType.WebLink);h.asc_setHyperlinkUrl(url);h.asc_setText(text);h.asc_setTooltip('');api.asc_insertHyperlink(h)},object:p=>api.asc_setGraphicObjectProps(p),whole:()=>api.wb.getWorksheet().objectRender.controller.resetInternalSelection?.(),
   search:(t,on)=>{const n=api.asc_findText(options(t,on));api.asc_selectSearchingResults?.(true);return n},endSearch:()=>{api.asc_endFindText();api.asc_selectSearchingResults?.(false)},replace:(t,by,every)=>{const o=options(t,true);o.asc_setReplaceWith(by);o.asc_setIsReplaceAll(every);api.asc_replaceText(o)},
   clip:name=>officeClip(w,api,{Cut:'asc_Cut',Copy:'asc_Copy',Paste:'asc_Paste',All:'asc_EditSelectAll',Remove:'asc_Remove'},name),resize:()=>api.asc_Resize(),caret(){}}}
};
/* Browsers let a page read the clipboard only after a tap, and some not at all. What was copied inside the editor always works. */
async function officeClip(w,api,names,name){
 if(name==='Remove'&&names.All==='asc_EditSelectAll'&&names.Cut==='asc_Cut'&&!(api.asc_getSelectedDrawingObjectsCount?.()>0))return api.asc_emptyCells(w.Asc.c_oAscCleanOptions.Text);
 if(name!=='Paste'){api[names[name]]();return}
 const format=w.AscCommon.c_oAscClipboardDataFormat,own=w.AscCommon.g_clipboardBase.LastCopyBinary,mine=own?.find(x=>x.type===format.Text)?.data;let text=null;try{text=await navigator.clipboard.readText()}catch{}
 const same=t=>String(t).replace(/\s+/g,'');if(text&&(!own||same(text)!==same(mine||'')))api.asc_PasteData(format.Text,text);else if(own)api[names.Paste]();else throw Error('empty')
}
/* A selected picture or shape: the same panel in all three. A tap on a shape also puts the cursor in its text; deleting and copying mean the shape. */
function officeObject(k,run,extra=(apply)=>[]){
 const A=k.w.Asc,o=()=>k.now.object,isShape=()=>o()?.shape,apply=set=>{const p=new A.asc_CImgProperty();set(p);run.object(p)},shape=set=>{const p=new A.asc_CShapeProperty();set(p);if(run.shapeProps)run.shapeProps(p);else apply(i=>i.put_ShapeProperties(p))};
 const size=by=>()=>{const x=o();if(!x?.width)return;x.width*=by;x.height*=by;const set=p=>{p.put_Width(x.width);p.put_Height(x.height)};isShape()&&run.shapeProps?shape(set):apply(set)},turn=()=>isShape()&&run.shapeProps?shape(p=>p.put_RotAdd(Math.PI/2)):apply(p=>p.put_RotAdd(Math.PI/2));
 const solid=c=>{const f=new A.asc_CShapeFill();if(c){f.put_type(A.c_oAscFill.FILL_TYPE_SOLID);const s=new A.asc_CFillSolid();s.put_color(c);f.put_fill(s)}else{f.put_type(A.c_oAscFill.FILL_TYPE_NOFILL);f.put_fill(null)}return f},stroke=c=>{const s=new A.asc_CStroke();if(c){s.put_type(A.c_oAscStrokeType.STROKE_COLOR);s.put_color(c);s.put_width(.7)}else s.put_type(A.c_oAscStrokeType.STROKE_NONE);return s};
 const palette=[['None',null],...OFFICE_COLORS.slice(1)];
 return ()=>[k.tiles(['bigger','Bigger',size(1.15),true],['smaller','Smaller',size(1/1.15),true],['turn','Turn',turn,true],...extra(apply),['trash','Delete',()=>{run.whole();k.api.asc_Remove()}]),...isShape()?[k.label('Fill'),k.colors('Fill',palette,(rgb,c)=>shape(p=>p.put_fill(solid(rgb&&c)))),k.label('Line'),k.colors('Line',palette,(rgb,c)=>shape(p=>p.put_stroke(stroke(rgb&&c))))]:[]]
}
const officeTable=(k,name='Table')=>()=>{const {api,w}=k;return [k.tiles(['rowplus','Row above',()=>api.addRowAbove(1),true],['rowplus','Row below',()=>api.addRowBelow(1),true],['colplus','Column left',()=>api.addColumnLeft(1),true],['colplus','Column right',()=>api.addColumnRight(1),true],['rowminus','Delete row',()=>api.remRow()],['colminus','Delete column',()=>api.remColumn()],['merge','Join cells',()=>api.MergeCells()],['cells','Split cell',()=>api.SplitCell(2,1)],['trash','Delete table',()=>api.remTable()]),
 k.label('Cell colour'),k.colors('Cell colour',OFFICE_MARKS,(rgb,c)=>{const p=new w.Asc.CTableProp(),b=new w.Asc.CBackground();b.put_Value(rgb?0:1);if(rgb)b.put_Color(c);p.put_CellsBackground(b);p.put_CellSelect(true);api.tblApply(p)})]};
/* Reads the list the editor sends with every new selection. */
function officeFocus(k,list){
 const T=k.w.Asc.c_oAscTypeSelectElement,find=t=>list.filter(x=>x.get_ObjectType()===t).pop()?.get_ObjectValue(),image=find(T.Image),shape=find(T.Shape)||image?.get_ShapeProperties?.(),box=image||shape,link=find(T.Hyperlink);
 const object=box&&(!shape||!shape.get_FromChart?.())?{shape:!!shape,width:box.get_Width?.(),height:box.get_Height?.(),wrap:image?.get_WrappingStyle?.()}:null;
 return {object,table:!!find(T.Table),text:!!find(T.Paragraph),link:link?{raw:link,url:link.get_Value?.()||'',text:link.get_Text?.()??null}:null}
}
const officeKinds={
 DOCX(k){
  const {w,api,run,on,mark,frame,d}=k,logic=()=>api.WordControl.m_oLogicDocument;const review=officeReview(k,'DOCX'),changes=officeChanges(k,review);let text=true,scale=1.1,width=0,context='',selected=false,began=0,timer,back=false;
  /* Two ways to look at a page. "Fit to screen" breaks the lines anew for this width, as a web page does; only what is on the
     screen changes, the file keeps its paper. "Paper" shows the page as it is printed. */
  const layout=()=>{
   const W=api.WordControl,L=logic(),max=W.m_dScrollY_max||0,part=max>0?W.m_dScrollY/max:0;width=frame.clientWidth;
   if(k.isPlain()&&text&&L.SetDocumentReadMode){const mm=25.4/96;L.SetDocumentReadMode(width*mm,Math.max(500,frame.clientHeight*1.3)*mm,scale);api.zoom(100)}else{L.SetDocumentPrintMode?.();if(k.isPlain())api.zoomFitToWidth()}
   if(part>0)setTimeout(()=>{if(!k.isStopped())try{W.m_oScrollVerApi.scrollToY(Math.round(W.m_dScrollY_max*part))}catch{}},120)};
  const soon=(ms=60)=>{clearTimeout(timer);timer=setTimeout(()=>{if(!k.isStopped())k.busy(layout)},ms)};
  const paper=()=>{text=!text;soon(0);k.busy(own.shade)};
  const letterSize=by=>()=>{scale=Math.max(.8,Math.min(2.4,scale+by));if(!text)text=true;soon(0)};
  const view=()=>[k.tiles(['fit','Fit to screen',()=>{text=true;soon(0)}],['page','Paper',()=>{text=false;soon(0)}],['smaller','Smaller letters',letterSize(-.2),true],['bigger','Larger letters',letterSize(.2),true]),officeMark()];
  const contents=()=>{
   const m=api.asc_ShowDocumentOutline(),n=el('div','office-list'),total=m?.get_ElementsCount?.()||0;for(let i=0;i<total;i++){const t=(m.get_Text(i)||'').trim();if(!t)continue;const b=button(t,()=>{k.shut();k.busy(()=>m.goto(i))},'link');b.style.paddingLeft=14+Math.max(0,m.get_Level(i))*16+'px';n.append(b)}
   return [n.children.length?n:el('p','muted','Text with the style "Heading 1" to "Heading 9" appears here, so you can jump to it.')]};
  const styles=()=>{const all=api.asc_GetStylesArray().filter(s=>s.get_QFormat()&&s.get_Type()===1).map(s=>[s.get_Name(),s.get_TranslatedName?.()||s.get_Name()]);return all.map(([v,t])=>new Option(t==='Normal'?'Normal text':t,v))};
  const spacing=v=>{const n=v?.get_LineRule?.()===1?v.get_Line():null,pt=x=>x>=0&&x!=null?String(Math.round(x*72/25.4)):null;mark({space:n?Math.round(n*100)/100:null,gap0:pt(v?.get_Before?.()),gap1:pt(v?.get_After?.())})};
  const paragraph=()=>{k.busy(()=>spacing(api.getSelectedElements().find(x=>x.get_ObjectType()===w.Asc.c_oAscTypeSelectElement.Paragraph)?.get_ObjectValue().get_Spacing()));const box=el('div','office-picks');box.append(k.pick('Style','style',styles(),v=>api.put_Style(v)),k.pick('Line spacing','space',[1,1.15,1.5,2,2.5,3].map(n=>new Option(n+' ×',String(n))),v=>run.space(Number(v))));
   const gaps=el('div','office-picks office-gaps');for(const [n,label] of ['Space above','Space below'].entries()){const s=k.pick(label,'gap'+n,[0,6,8,10,12,18,24].map(v=>new Option(String(v),String(v))),v=>api.put_LineSpacingBeforeAfter(n,Number(v)*25.4/72)),l=el('label','',label);l.append(s);gaps.append(l)}
   return [box,k.line(...officeAligns(k,run)),k.line(k.toggle('bullets','Bullet list',v=>{mark({numbers:false});run.list(v&&'bullet')}),k.toggle('numbers','Numbered list',v=>{mark({bullets:false});run.list(v&&'number')}),k.key('outdent','Less indent',k.act(run.less)),k.key('indent','More indent',k.act(run.more))),gaps]};
  /* The top and bottom of a page exist only on paper. Afterwards the view is as it was. The editor's own way out imitates a double tap,
     which on a small sheet still lands in the margin. */
  const edge=top=>()=>{back=back||text;text=false;clearTimeout(timer);layout();const page=api.getCurrentPage();top?api.GoToHeader(page):api.GoToFooter(page)},leave=()=>{logic().EndHdrFtrEditing(true);context='';setTimeout(()=>{if(!k.isStopped())k.draw()},0);if(back){back=false;text=true;soon(0)}};
  const paperNow=()=>{if(text){text=false;soon(0)}},page=officePaper(k,paperNow);
  const outline=()=>{if(api.asc_GetTableOfContentsPr()){api.asc_UpdateTableOfContents(false);toast('The list of contents is up to date',true);return}const p=new w.Asc.CTableOfContentsPr();p.put_OutlineRange(1,3);p.put_Hyperlink(true);p.put_ShowPageNumbers(true);p.put_RightAlignTab(true);p.put_TabLeader(w.Asc.c_oAscTabLeader.Dot);api.asc_AddTableOfContents(null,p)};
  const inserts=()=>[['image','Picture',()=>k.picture(run.picture),true],['table','Table',()=>k.table(run.table),true],['link','Link',k.link,true],['shapes','Shape',()=>k.shapes(run.shape),true],['comment','Comment',review.add,true],['newpage','New page',()=>api.put_AddPageBreak()],['top','Top of page',edge(true)],['bottom','Bottom of page',edge(false)],['pagenumber','Page numbers',()=>api.put_PageNum(1,1)],['footnote','Footnote',()=>{paperNow();api.asc_AddFootnote()}],['contents','List of contents',outline]],insert=()=>[k.tiles(...inserts())];
  const wraps=apply=>[['page','In the text',()=>apply(p=>p.put_WrappingStyle(w.Asc.c_oAscWrapStyle2.Inline))],['left','Text around',()=>apply(p=>p.put_WrappingStyle(w.Asc.c_oAscWrapStyle2.Square))],['behind','Behind text',()=>apply(p=>p.put_WrappingStyle(w.Asc.c_oAscWrapStyle2.Behind))]];
  on('asc_onStrikeout',v=>mark({strike:!!v}));on('asc_onVerticalAlign',v=>mark({raised:v===1,lowered:v===2}));on('asc_onParaStyleName',v=>mark({style:typeof v==='string'?v:''}));on('asc_onParaSpacingLine',spacing);
  officeText(k,run);
  on('asc_onFocusObject',list=>{
   const f=officeFocus(k,list);mark({object:f.object,table:f.table,link:f.link});
   try{const id=api.asc_GetCurrentNumberingId(),F=w.Asc.c_oAscNumberingFormat,x=id===null?F.None:api.asc_GetNumberingPr(id).get_Lvl(api.asc_GetCurrentNumberingLvl()).get_Format();mark({bullets:id!==null&&(x===F.Bullet||x===F.None),numbers:x!==F.None&&x!==F.Bullet})}catch{}
   const T=w.Asc.c_oAscTypeSelectElement,next=list.some(x=>x.get_ObjectType()===T.Header)?'edge':f.object?'object':f.table?'table':f.link?'link':note?'note':'';context=next;selected=officeSelected(logic());if(!k.isReading())k.follows()});
  /* While it starts, the editor shows the whole page once more. */
  on('asc_onZoomChange',(v,type)=>{if(type&&k.isPlain()&&text&&Date.now()-began<4000)soon(50)});
  on('asc_onHyperlinkClick',url=>{if(k.isReading()&&officeAddress(url||''))window.open(officeAddress(url),'_blank','noopener')});
  on('asc_onDocInfo',x=>{const n=x?.get_WordsCount?.();if(counting&&n>=0){counting=false;toast(n===1?'1 word':n.toLocaleString()+' words',true)}});let counting=false;
  let note=null;on('asc_onShowComment',ids=>{note=ids?.[0]??null;if(note&&!context){context='note';k.draw()}});on('asc_onHideComment',()=>{note=null;if(context==='note'){context='';k.draw()}});
  const PAGE=['margins','Page',page,true],TEXT=['letters','Text',k.letters],PARA=['left','Paragraph',paragraph],open=p=>k.opener(p[0],p[1],p[2],null,p[3]);
  const own={
   state:()=>[k.isReading(),context,selected,!!k.now.object?.shape].join(),
   row:()=>{
    if(k.isReading()){const edit=button('Edit',()=>{k.setReading(false);k.back()},'primary office-edit');edit.prepend(icon('pen'));return [k.key('search','Search',k.search),k.opener('contents','Contents',contents,null,true),k.opener('letters','View',view),review.count()?k.key('comment','Comments',review.list):null,edit]}
    const here=context==='edge'?k.key('check','Back to the text',k.act(leave)):context==='object'?k.opener('image','Picture or shape',officeObject(k,run,wraps),null,true):context==='table'?k.opener('table','Table',officeTable(k),null,true):context==='link'?k.key('link','Link',k.link):context==='note'?k.key('comment','Show comment',()=>review.only(note)):null,chosen=selected&&context!=='object';
    return [k.opener('plus','Insert',insert,null,true),...chosen?[k.toggle('bold','Bold',run.bold),open(TEXT),here||k.key('comment','Comment',review.add)]:here?[here,open(TEXT),open(PARA)]:[open(TEXT),open(PARA),open(PAGE)],k.opener('more','More',k.rest,null,true)]},
   panels:()=>[TEXT,PARA,PAGE],tools:()=>inserts(),
   rest:()=>[['contents','Contents',()=>k.show('Contents',contents(),null,true),true],['eye','Read',()=>k.setReading(true)],['comment','Comments',review.list,true],['changes',changes.tracking()?'Changes (on)':'Changes',changes.show,true],text?['page','Paper view',paper]:['fit','Fit to screen',paper],['text','Count words',()=>{counting=true;api.startGetDocInfo()}]],
   shade:dark=>api.asc_setContentDarkMode((dark??document.documentElement.classList.contains('dark'))&&k.isPlain()),
   plain:short=>{began=Date.now();if(!short&&k.isReading())k.setReading(false);soon(short?300:0)},
   fit:()=>{if(k.isPlain()&&frame.clientWidth!==width)soon()},start:()=>{if(!k.fresh&&k.isPlain())k.setReading(true)},stop:()=>clearTimeout(timer)};
  return own
 },
 XLSX(k){
  const {w,api,run,on,mark,strip}=k,A=w.Asc;const review=officeReview(k,'XLSX');let editing=false,formula=false,several='',drawn='',keys=true;
  /* A tap only chooses a cell. The keyboard comes when something is to be typed, or it would cover half of the sheet all the time. */
  const area=()=>w.document.getElementById('area_id'),hush=on=>{const a=area();if(a)a.inputMode=on&&k.isPlain()?'none':'text';if(on)k.quiet()};
  const edit=()=>{hush(false);const a=area();a?.blur();a?.focus({preventScroll:true});const o=new w.AscCommonExcel.CEditorEnterOptions();o.focus=true;api.wb._onEditCell(o)};
  const type=t=>api.asc_enterText([...t].map(c=>c.codePointAt(0))),closeEdit=ok=>{api.asc_closeCellEditor(!ok);hush(true);area()?.blur();setTimeout(()=>k.back(),0)};
  const cell=()=>[k.line(...officeAligns(k,run,true),k.toggle('wrap','Wrap text',v=>api.asc_setCellTextWrap(v)),k.toggle('merge','Join cells',v=>api.asc_mergeCells(v?A.c_oAscMergeOptions.Merge:A.c_oAscMergeOptions.None))),
   k.line(...[['alignTop','At the top',A.c_oAscVAlign.Top],['alignMiddle','In the middle',A.c_oAscVAlign.Center],['alignBottom','At the bottom',A.c_oAscVAlign.Bottom]].map(([i,t,v])=>k.choice(i,t,'valign',v,v=>api.asc_setCellVertAlign(v))),k.key('borders','Lines around cells',k.act(()=>borders(true))),k.key('frame','Line around the outside',k.act(()=>borders(true,['Left','Top','Right','Bottom']))),k.key('plain','No lines',k.act(()=>borders(false)))),k.label('Cell colour'),k.colors('Cell colour',OFFICE_MARKS,(rgb,c)=>api.asc_setCellBackgroundColor(rgb?c:null))];
  const borders=(onoff,which=['Left','Top','Right','Bottom','InnerV','InnerH'])=>{const B=A.c_oAscBorderOptions,list=[];for(const n of which)list[B[n]]=new A.asc_CBorder(onoff?A.c_oAscBorderStyles.Thin:A.c_oAscBorderStyles.None,k.color([0,0,0]));api.asc_setCellBorders(list)};
  const formats=[['Automatic','General'],['1,234.50','#,##0.00'],['12 %','0%'],['12.50 %','0.00%'],['€','#,##0.00\\ [$€-407]'],['$','[$$-409]#,##0.00'],['£','[$£-809]#,##0.00'],['₹','[$₹-4009]#,##0.00'],['৳','[$৳-845]#,##0.00'],['Date','m/d/yyyy'],['Time','h:mm'],['Text','@']];
  const numbers=()=>{const n=el('div','office-chips');n.append(...formats.map(([t,f])=>{const b=button(t,k.act(()=>api.asc_setCellFormat(f)));k.follow(b,'format',f);return b}));return [n,k.line(button('Fewer decimals',k.act(()=>api.asc_decreaseCellDigitNumbers())),button('More decimals',k.act(()=>api.asc_increaseCellDigitNumbers())))]};
  const FN=()=>A.c_oAscPopUpSelectorType.Func,put=(name,auto)=>{if(!editing)hush(false);api.asc_insertInCell(name,FN(),auto)};
  const functions=()=>{
   const quick=k.tiles(...[['SUM','Sum'],['AVERAGE','Average'],['COUNT','Count'],['MAX','Highest'],['MIN','Lowest']].map(([f,t])=>['sum',t,()=>put(f,true)])),find=el('input'),list=el('div','office-list');find.type='text';find.placeholder='Search all functions';find.setAttribute('aria-label','Search all functions');find.autocapitalize='off';find.autocomplete='off';
   const all=api.asc_getFormulasInfo().flatMap(g=>g.asc_getFormulasArray()).map(f=>[f.asc_getName(),f.asc_getLocaleName()]),usual=['IF','ROUND','VLOOKUP','SUMIF','COUNTIF','IFERROR','CONCAT','TODAY','LEFT','RIGHT'];
   const draw=()=>{const q=find.value.trim().toUpperCase(),hits=q?all.filter(([a,b])=>a.includes(q)||b.includes(q)).sort((a,b)=>b[1].startsWith(q)-a[1].startsWith(q)).slice(0,40):usual.map(n=>all.find(f=>f[0]===n)).filter(Boolean);list.replaceChildren(...hits.map(([n,local])=>button(local,()=>{k.shut();k.busy(()=>put(n,false));k.back()},'link')));if(!hits.length)list.append(el('p','muted','Nothing found'))};
   find.oninput=draw;draw();return [quick,find,list]};
  const sort=way=>()=>{const x=api.asc_sortCellsRangeExpand(),E=A.c_oAscSelectionSortExpand;if(x===E.showLockMessage)throw Error('This part of the sheet is protected.');api.asc_sortColFilter(way,'',undefined,undefined,x===E.showExpandMessage||x===E.expandAndNotShowMessage)};
  const filter=()=>{const f=api.asc_getCellInfo().asc_getAutoFilterInfo();if(f?.asc_getIsAutoFilter?.())api.asc_changeAutoFilter(f.asc_getTableName(),A.c_oAscChangeFilterOptions.filter,false);else api.asc_addAutoFilter()};
  const chart=()=>{const C=A.c_oAscChartTypeSettings;k.show('Chart',[k.tiles(...[['Columns',C.barNormal],['Bars',C.hBarNormal],['Line',C.lineNormal],['Area',C.areaNormal],['Pie',C.pie]].map(([t,type])=>['chart',t,()=>{const c=api.asc_getChartSettings(true);c.putType(type);const range=c.getRange();if(!range||!/:/.test(range)||api.asc_checkDataRange(A.c_oAscSelectionDialogType.Chart,range,true,c.getInRows(),c.getType())!==A.c_oAscError.ID.No){toast('First select the cells with the names and numbers.');return}api.asc_addChartDrawingObject(c)}]))],null,true)};
  const sizes=()=>{const text=v=>v==null?'':String(Math.round(v*10)/10),was=[text(api.asc_getColumnWidth()),text(api.asc_getRowHeight())];k.show('Width and height',[k.form([['Column width',was[0],'text',{inputMode:'decimal'}],['Row height',was[1],'text',{inputMode:'decimal'}]],'Set',(...v)=>{const n=v.map(x=>x.trim()===''?null:Number(x.replace(',','.')));if(n.some((x,i)=>x!==null&&!(x>=0&&x<=(i?409:255)))){toast('Widths go up to 255, heights up to 409.');return false}if(n[0]!==null&&v[0]!==was[0])api.asc_setColumnWidth(n[0]);if(n[1]!==null&&v[1]!==was[1])api.asc_setRowHeight(n[1])})],null,true)};
  /* How the sheet comes out of a printer or as a PDF. */
  const print=()=>{
   const i=()=>api.asc_getActiveWorksheetIndex(),o=()=>api.asc_getPageOptions(i()),read=()=>{const p=o(),s=p.asc_getPageSetup(),m=p.asc_getPageMargins(),W=s.asc_getWidth(),H=s.asc_getHeight(),short=Math.min(W,H),long=Math.max(W,H);mark({paper:OFFICE_PAPER.find(x=>officeNear(x[1],short)&&officeNear(x[2],long))?.[0]??'',turn:s.asc_getOrientation()===A.c_oAscPageOrientation.PageLandscape?'wide':'tall',margins:officeNear(m.asc_getLeft(),6.4)?'Narrow':officeNear(m.asc_getLeft(),25.4)?'Wide':'Normal',fit:s.asc_getFitToWidth()===1&&s.asc_getFitToHeight()===0?'width':s.asc_getFitToWidth()===1?'one':'none'})};read();
   const set=fn=>v=>{fn(v);setTimeout(()=>{if(!k.isStopped())k.busy(read)},120)};
   return [k.label('Paper'),officeChips(k,'Paper','paper',OFFICE_PAPER.map(p=>[p[0],p[0]]),set(v=>{const p=OFFICE_PAPER.find(p=>p[0]===v);api.asc_changeDocSize(p[1],p[2],i())})),k.label('Direction'),officeChips(k,'Direction','turn',[['Upright','tall'],['Sideways','wide']],set(v=>api.asc_changePageOrient(v==='tall',i()))),
    k.label('Margins'),officeChips(k,'Margins','margins',[['Normal','Normal'],['Narrow','Narrow'],['Wide','Wide']],set(v=>{const [t,l]={Normal:[19.1,17.8],Narrow:[19.1,6.4],Wide:[25.4,25.4]}[v],m=new A.asc_CPageMargins();m.asc_setTop(t);m.asc_setBottom(t);m.asc_setLeft(l);m.asc_setRight(l);api.asc_changePageMargins(m,undefined,undefined,undefined,undefined,i())})),
    k.label('Make it fit'),officeChips(k,'Make it fit','fit',[['As it is','none'],['One page wide','width'],['All on one page','one']],set(v=>v==='none'?api.asc_SetPrintScale(0,0,100):api.asc_SetPrintScale(1,v==='one'?1:0,100))),
    k.label('What is printed'),k.line(button('Only these cells',k.act(()=>{api.asc_ChangePrintArea(A.c_oAscChangePrintAreaType.set);toast('Only the selected cells will be printed.')})),button('Everything',k.act(()=>{api.asc_ChangePrintArea(A.c_oAscChangePrintAreaType.clear);toast('The whole sheet will be printed.')})))]};
  const I=A.c_oAscInsertOptions,D=A.c_oAscDeleteOptions,grids=()=>[['rowplus','Insert row',()=>api.asc_insertCells(I.InsertRows)],['colplus','Insert column',()=>api.asc_insertCells(I.InsertColumns)],['rowminus','Delete rows',()=>api.asc_deleteCells(D.DeleteRows)],['colminus','Delete columns',()=>api.asc_deleteCells(D.DeleteColumns)],
    ['trash','Empty cells',()=>api.asc_emptyCells(A.c_oAscCleanOptions.Text)],['fit','Fit width',()=>api.asc_autoFitColumnWidth()],['resize','Set size',sizes,true],['sort','Sort A to Z',sort(A.c_oAscSortOptions.Ascending)],['sort','Sort Z to A',sort(A.c_oAscSortOptions.Descending)],['filter','Filter',filter],['freeze','Keep in view',()=>api.asc_freezePane()],
    ['hide','Hide rows',()=>api.asc_hideRows()],['hide','Hide columns',()=>api.asc_hideColumns()],['eye','Show hidden',()=>{api.asc_showRows();api.asc_showColumns()}]],inserts=()=>[['chart','Chart',chart,true],['image','Picture',()=>k.picture(run.picture),true],['link','Link',k.link,true],['shapes','Shape',()=>k.shapes(run.shape),true],['comment','Comment',review.add,true]];
  // Sheets
  const names=()=>[...Array(api.asc_getWorksheetsCount()).keys()].map(i=>({i,name:api.asc_getWorksheetName(i),hidden:api.asc_isWorksheetHidden(i)}));
  const tabs=()=>{
   const now=api.asc_getActiveWorksheetIndex(),list=names(),key=JSON.stringify([now,list]);if(key===drawn)return;drawn=key;const box=el('div','office-tabs');box.setAttribute('role','tablist');box.setAttribute('aria-label','Sheets');
   for(const s of list.filter(s=>!s.hidden)){const b=button(s.name,()=>{if(s.i===api.asc_getActiveWorksheetIndex())sheetMenu(s);else{k.shut();api.asc_showWorksheet(s.i)}},'');b.setAttribute('role','tab');b.setAttribute('aria-selected',String(s.i===now));box.append(b)}
   box.append(k.key('plus','Add sheet',()=>{k.shut();api.asc_addWorksheet(api.asc_createSheetName?.()||free('Sheet'))}));strip.replaceChildren(box);box.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})};
  const free=base=>{const used=new Set(names().map(s=>s.name.toLowerCase()));for(let i=1;;i++){const n=base+(base==='Sheet'?i:' ('+(i+1)+')');if(!used.has(n.toLowerCase()))return n}};
  const rename=s=>k.show('Rename sheet',[k.form([['Name',s.name,'text',{maxLength:31}]],'Rename',v=>{v=v.trim();if(!v||/[\\/?*[\]:]|^'|'$/.test(v)){toast('Use a name without \\ / ? * [ ] :');return false}if(names().some(x=>x.i!==s.i&&x.name.toLowerCase()===v.toLowerCase())){toast('Another sheet has this name.');return false}api.asc_renameWorksheet(v)})],null,true);
  const sheetMenu=s=>{const list=names(),seen=list.filter(x=>!x.hidden),at=seen.findIndex(x=>x.i===s.i),gone=list.filter(x=>x.hidden),move=to=>()=>api.asc_moveWorksheet(to,[s.i]);
   k.show('Sheet "'+s.name+'"',[k.tiles(['pen','Rename',()=>rename(s),true],['copy','Duplicate',()=>api.asc_copyWorksheet(s.i+1,[free(s.name.slice(0,26))],[s.i])],at>0&&['back','Move left',move(seen[at-1].i)],at<seen.length-1&&['next','Move right',move(seen[at+1].i+1)],seen.length>1&&['hide','Hide',()=>api.asc_hideWorksheet([s.i])],seen.length>1&&['trash','Delete',async()=>{if(await askFirst('Delete the sheet “'+s.name+'”?','Everything on it goes with it.','Delete',true))api.asc_deleteWorksheet([s.i])}],...gone.map(g=>['eye','Show "'+g.name+'"',()=>api.asc_showWorksheet(g.i)]))],null,true)};
  on('asc_onSheetsChanged',tabs);on('asc_onActiveSheetChanged',tabs);on('asc_onHidePopMenus',()=>{});
  const show=info=>{
   const x=info?.asc_getXfs?.();if(!x)return;const S=A.c_oAscSelectionType,t=info.asc_getSelectionType(),obj=[S.RangeImage,S.RangeShape,S.RangeShapeText,S.RangeChart].includes(t),h=info.asc_getHyperlink?.(),m=info.asc_getMerge();let object=null;
   if(obj){const g=api.asc_getGraphicObjectProps().map(o=>o.asc_getObjectValue?.()).find(v=>v?.asc_getWidth||v?.get_Width);object={shape:!!g?.get_ShapeProperties?.()&&t!==S.RangeChart,width:g?.get_Width?.(),height:g?.get_Height?.()}}
   mark({bold:x.asc_getFontBold(),italic:x.asc_getFontItalic(),line:x.asc_getFontUnderline(),strike:x.asc_getFontStrikeout(),raised:x.asc_getFontSuperscript(),lowered:x.asc_getFontSubscript(),font:x.asc_getFontName(),size:x.asc_getFontSize(),align:x.asc_getHorAlign(),valign:x.asc_getVertAlign(),wrap:x.asc_getWrapText(),merge:m===A.c_oAscMergeOptions.Merge||m===A.c_oAscMergeOptions.MergeCenter,format:x.asc_getNumFormat(),object,link:h?{raw:h,url:h.asc_getHyperlinkUrl()||'',text:h.asc_getText()}:null});several=obj?'':t===S.RangeCol||t===S.RangeRow||t===S.RangeMax?'lines':officeSeveral(api)?'cells':'';k.follows()};
  const now=()=>k.now.object?'object':k.now.link?'link':'';
  on('asc_onSelectionChanged',show);on('asc_onEditorSelectionChanged',x=>mark({bold:x.asc_getFontBold(),italic:x.asc_getFontItalic(),line:x.asc_getFontUnderline()}));
  on('asc_onEditCell',state=>{const E=A.c_oAscCellEditorState,was=editing;if(state===E.editEnd)editing=formula=false;else{editing=true;if(state===E.editFormula)formula=true;else if(state===E.editText||state===E.editEmptyCell)formula=false}if(was!==editing){hush(!editing);if(editing&&k.isPlain()&&!/^(area_id|ce-cell-content)$/.test(w.document.activeElement?.id))area()?.focus({preventScroll:true});if(!editing)tabs();k.draw()}});
  /* Letters, the cell and its number in one panel: three words at its top, and it opens where it was left. */
  let part='Text';const format=()=>{const parts={Text:k.letters,Cell:cell,Number:numbers},box=el('div'),fill=()=>{box.replaceChildren(...parts[part]().filter(Boolean));mark({part})};fill();return [officeChips(k,'Format','part',Object.keys(parts).map(n=>[n,n]),v=>{part=v;fill();k.fit()}),box]};
  const TEXT=['letters','Text',k.letters],FORMAT=['letters','Format',format],ROWS=['cells','Rows',()=>[k.tiles(...grids())],true],FUNCS=['sum','Functions',functions,true],SORT=['sort','Sort',()=>[k.tiles(...grids().filter(t=>/^(Sort|Filter)/.test(String(t[1]))))],true],INSERT=['plus','Insert',()=>[k.tiles(...inserts())],true],open=p=>k.opener(p[0],p[1],p[2],null,p[3]);
  const own={
   row:()=>editing?[k.key('close','Leave the cell as it was',()=>closeEdit(false)),(()=>{const n=el('div','office-signs');for(const [t,name] of [['=','Equals'],['+','Plus'],['-','Minus'],['*','Times'],['/','Divided by'],['(','Open bracket'],[')','Close bracket'],[':','To, as in A1:A5'],[A.asc_getFunctionArgumentSeparator?.()||api.asc_getFunctionArgumentSeparator?.()||';','Next value'],['%','Percent'],['$','Keep fixed']]){const b=button({'*':'×','/':'÷','-':'−'}[t]||t,()=>k.busy(()=>type(t)),'');b.setAttribute('aria-label',name);n.append(b)}return n})(),k.key('check','Done',()=>closeEdit(true))]
    :(()=>{const pen=k.key('pen','Edit cell',()=>k.busy(edit)),object=now()==='object',more=k.opener('more','More',k.rest,null,true);pen.disabled=object;if(object)return [pen,k.opener('image','Picture or shape',officeObject(k,run),null,true),open(TEXT),open(INSERT),more];
     return [pen,now()==='link'?k.key('link','Link',k.link):several?k.key('sum','Sum',k.act(()=>put('SUM',true))):open(FUNCS),open(FORMAT),several==='cells'?open(SORT):open(ROWS),more]})(),
   state:()=>[editing,now(),several,!!k.now.object?.shape].join(),panels:()=>[FORMAT,ROWS,FUNCS,SORT,INSERT],tools:()=>[...grids(),...inserts()],
   rest:()=>[['bigger','Zoom in',()=>api.asc_setZoom(Math.min(3,api.asc_getZoom()+.2)),true],['smaller','Zoom out',()=>api.asc_setZoom(Math.max(.4,api.asc_getZoom()-.2)),true],['fit','Normal size',()=>api.asc_setZoom(1)],['comment','Comments',review.list,true],['margins','Page',()=>k.show('Page',print(),null,true),true],['cells',api.asc_getSheetViewSettings().asc_getShowGridLines()?'Hide grid':'Show grid',()=>api.asc_setDisplayGridlines(!api.asc_getSheetViewSettings().asc_getShowGridLines())]],
   plain:short=>{hush(short&&!editing)},start:()=>{tabs();hush(true);try{show(api.asc_getCellInfo())}catch{}}};
  return own
 },
 PPTX(k){
  const {w,api,run,on,mark,strip,frame}=k,logic=()=>api.WordControl.m_oLogicDocument;const T=w.Asc,review=officeReview(k,'PPTX');let context='',selected=false,timer,shown='';
  const count=()=>api.getCountPages(),at=()=>api.getCurrentPage(),go=i=>{api.WordControl.GoToPage(i);k.fit()};
  /* Presentations made with Folio up to 1.12 carry the editor's Chinese layout names in the file. */
  const old={'标题幻灯片':'Title Slide','标题和内容':'Title and Content','节标题':'Section Header','两栏内容':'Two Content','比较':'Comparison','仅标题':'Title Only','空白':'Blank','内容与标题':'Content with Caption','图片与标题':'Picture with Caption','标题和竖排文字':'Title and Vertical Text','竖排标题与文本':'Vertical Title and Text'};
  const layouts=()=>{const s=logic().Slides[at()]||logic().Slides[0];return (s?.Layout?.Master?.sldLayoutLst||[]).map((l,i)=>[i,old[l.cSld?.name]||l.cSld?.name||'Layout '+(i+1)])};
  const chooseLayout=(title,use)=>k.show(title,[(()=>{const n=el('div','office-list');for(const [i,name] of layouts())n.append(button(name,()=>{k.shut();k.busy(()=>use(i));later()},'link'));return n})()],null,true);
  // The slides
  const box=el('div','office-slides');box.setAttribute('role','listbox');box.setAttribute('aria-label','Slides');const seen=new IntersectionObserver(list=>{for(const e of list)if(e.isIntersecting)paint(e.target)},{root:box,rootMargin:'200px'});
  const paint=b=>{const s=logic().Slides[b._at];if(!s||b._from===s&&b._mark===b._new)return;b._from=s;b._mark=b._new;try{const src=s.getBase64Img();if(typeof src==='string'&&src.startsWith('data:image/'))b.querySelector('img').src=src}catch{}};
  const slides=(fresh=false)=>{
   const n=count();while(box.children.length>n){const last=box.lastChild;seen.unobserve(last);last.remove()}
   while(box.children.length<n){const b=button('',()=>{if(b._at===at())slideMenu();else{k.shut();go(b._at)}},'');b._at=box.children.length;b._new=0;b.setAttribute('role','option');const i=el('img');i.alt='';b.append(i,el('span','',String(b._at+1)));b.setAttribute('aria-label','Slide '+(b._at+1));box.append(b);seen.observe(b)}
   const here=at();[...box.children].forEach((b,i)=>{b.setAttribute('aria-selected',String(i===here));b.classList.toggle('office-hidden',!!logic().Slides[i]&&!logic().IsVisibleSlide(i));if(fresh||i===here){b._new++;const r=b.getBoundingClientRect(),v=box.getBoundingClientRect();if(r.right>v.left-200&&r.left<v.right+200&&r.bottom>v.top-200&&r.top<v.bottom+200)paint(b);else if(fresh){seen.unobserve(b);seen.observe(b)}}});
   const key=here+'/'+n;if(shown!==key){shown=key;box.children[here]?.scrollIntoView({block:'nearest',inline:'nearest'})}};
  const later=(ms=350,fresh=true)=>{clearTimeout(timer);timer=setTimeout(()=>{if(!k.isStopped())k.busy(()=>slides(fresh))},ms)};
  const step=name=>()=>{api[name]();later()};
  const slide=()=>logic().Slides[at()];
  /* What the speaker reads. The editor has no command for it, so its own text box behind the slide is filled, as one step to undo. */
  const notesOf=s=>s?.notes?.getBodyShape?.()?.getDocContent?.(),notesText=s=>{const c=notesOf(s);return c?c.Content.map(p=>p.GetText({ParaSeparator:''}).replace(/[\r\n]+$/,'')).join('\n'):''};
  const notes=()=>{const s=slide();if(!s)return;k.show('Notes for slide '+(at()+1),[k.form([['Only you see these while you speak',notesText(s),'textarea',{rows:5}]],'Save notes',v=>{
   if(v===notesText(s))return;const L=logic();L.StartAction(0);try{
    if(!s.notes){const n=w.AscCommonSlide.CreateNotes();L.notesMasters?.[0]&&n.setNotesMaster(L.notesMasters[0]);n.setSlide(s);s.setNotes(n)}
    if(!s.notes.getBodyShape())s.notes.createBodyShape();const c=notesOf(s);while(c.Content.length>1)c.Internal_Content_Remove(c.Content.length-1,1);c.Content[0].Internal_Content_Remove2?.(0,c.Content[0].Content.length-1);w.AscFormat.AddToContentFromString(c,v)
   }finally{L.FinalizeAction()}later()})],null,true)};
  const look=set=>{const p=new T.CAscSlideProps();set(p);api.SetSlideProps(p);later()};
  const backdrop=()=>{let last=null;const every=button('The same on all slides',()=>{k.shut();k.busy(()=>look(p=>{if(last)p.put_background(last());p.put_ApplyBackgroundToAll(true)}))});every.hidden=true;return [k.colors('Background',[['White',[255,255,255]],['Light grey',[242,242,240]],['Cream',[250,243,224]],['Light blue',[222,235,247]],['Light green',[226,240,217]],['Dark blue',[31,56,100]],['Dark grey',[59,59,64]],['Black',[0,0,0]]],(rgb,c)=>{last=()=>{const f=new T.asc_CShapeFill();f.put_type(T.c_oAscFill.FILL_TYPE_SOLID);f.put_fill(new T.asc_CFillSolid());f.get_fill().put_color(k.color(rgb));return f};look(p=>p.put_background(last()));every.hidden=false}),every,button('As in the design',()=>{k.shut();k.busy(()=>look(p=>p.put_ResetBackground(true)))})]};
  const moving=()=>{const X=T.c_oAscSlideTransitionTypes,Y=T.c_oAscSlideTransitionParams,kinds={None:[X.None],Fade:[X.Fade,Y.Fade_Smoothly],Push:[X.Push,Y.Param_Bottom],Wipe:[X.Wipe,Y.Param_Right],Cover:[X.Cover,Y.Param_Right],Zoom:[X.Zoom,Y.Zoom_In]},now=slide()?.transition?.TransitionType??X.None;mark({moving:Object.keys(kinds).find(n=>kinds[n][0]===now)??''});
   return [officeChips(k,'How the slide appears','moving',Object.keys(kinds).map(n=>[n,n]),n=>look(p=>{const t=new T.CAscSlideTransition(),[type,option]=kinds[n];t.put_TransitionType(type);if(option!==undefined)t.put_TransitionOption(option);t.put_TransitionDuration(600);p.put_transition(t)})),el('p','muted','You see it when you present in PowerPoint, not here.'),button('The same on all slides',()=>{k.shut();k.busy(()=>api.SlideTransitionApplyToAll())})]};
  const shape=()=>{const wide=()=>{const L=logic();return L.GetWidthMM()/L.GetHeightMM()>1.5?'wide':'old'};mark({ratio:wide()});return [officeChips(k,'Shape of the slides','ratio',[['Wide, 16:9','wide'],['Older, 4:3','old']],v=>{const Z=T.c_oAscSlideSZType,H=190.5;v==='wide'?api.changeSlideSize(338.67,H,Z.SzCustom,1):api.changeSlideSize(254,H,Z.SzScreen4x3,1);later();setTimeout(()=>{if(!k.isStopped())k.busy(()=>{api.WordControl.GoToPage(at());api.zoomFitToPage()})},250)}),k.label('Numbers on the slides'),k.line(button('Show',()=>k.busy(()=>number(true))),button('Hide',()=>k.busy(()=>number(false))))]};
  const number=v=>{const p=api.asc_getHeaderFooterProperties();p.get_Slide().put_ShowSlideNum(v);api.asc_setHeaderFooterProperties(p,true);later()};
  const slideMenu=()=>{const i=at(),n=count(),hidden=!logic().IsVisibleSlide(i);k.show('Slide '+(i+1),[k.tiles(['slide','New after this',()=>chooseLayout('New slide',v=>api.AddSlide(v)),true],['copy','Duplicate',step('DublicateSlide')],i>0&&['back','Move earlier',step('asc_moveSlidesPrevPos')],i<n-1&&['next','Move later',step('asc_moveSlidesNextPos')],['layers','Layout',()=>chooseLayout('Layout',v=>api.ChangeLayout(v)),true],['notes','Notes',notes,true],['fill','Background',()=>k.show('Background',backdrop(),null,true),true],['moving','Transition',()=>k.show('Transition',moving(),null,true),true],[hidden?'eye':'hide',hidden?'Show in talk':'Skip in talk',()=>{api.asc_HideSlides(!hidden);later()}],n>1&&['trash','Delete slide',step('DeleteSlide')])],null,true)};
  strip.append(box,k.key('plus','Add slide',()=>{k.shut();k.busy(()=>api.AddSlide());later()}));
  const paragraph=()=>[k.line(...officeAligns(k,run)),k.line(k.toggle('bullets','Bullet list',v=>{mark({numbers:false});run.list(v&&'bullet')}),k.toggle('numbers','Numbered list',v=>{mark({bullets:false});run.list(v&&'number')}),k.key('outdent','Less indent',k.act(run.less)),k.key('indent','More indent',k.act(run.more)))];
  const newSlide=()=>chooseLayout('New slide',v=>api.AddSlide(v)),relay=()=>chooseLayout('Layout',v=>api.ChangeLayout(v)),TEXT=['letters','Text',k.letters],ALIGN=['left','Align',paragraph],open=p=>k.opener(p[0],p[1],p[2],null,p[3]);
  const inserts=()=>[['slide','Slide',newSlide,true],['text','Text box',()=>run.shape('textRect')],['image','Picture',()=>k.picture(run.picture),true],['shapes','Shape',()=>k.shapes(run.shape),true],['table','Table',()=>k.table(run.table),true],['link','Link',k.link,true],['comment','Comment',review.add,true]],insert=()=>[k.tiles(...inserts())];
  /* Not by copy and paste: the clipboard answers late or asks the person, and then nothing is duplicated. */
  const copyObject=()=>{run.whole();const p=logic(),own=p.GetSelectedContent2();if(!own[0]?.Drawings.length)return;p.StartAction(0);p.InsertContent2(own,0);p.FinalizeAction();p.Document_UpdateInterfaceState()};
  const place=()=>[['front','To the front',()=>api.shapes_bringToFront()],['behind','To the back',()=>api.shapes_bringToBack()],['center','Centre',()=>{api.put_ShapesAlign(T.c_oAscAlignShapeType.ALIGN_CENTER,T.c_oAscObjectsAlignType.Slide);api.put_ShapesAlign(T.c_oAscAlignShapeType.ALIGN_MIDDLE,T.c_oAscObjectsAlignType.Slide)}],['copy','Duplicate',copyObject]];
  officeText(k,run);on('asc_onStrikeout',v=>mark({strike:!!v}));on('asc_onVerticalAlign',v=>mark({raised:v===1,lowered:v===2}));on('asc_onListType',t=>{const type=t?.get_ListType?.(),some=t?.get_ListSubType?.()!==-1;mark({bullets:type===0&&some,numbers:type===1&&some})});
  on('asc_onFocusObject',list=>{const f=officeFocus(k,list),next=f.table?'table':f.object?'object':'';mark(f);const a=w.document.getElementById('area_id');if(a)a.inputMode=k.isPlain()&&!f.text&&!f.object&&!f.table?'none':'text';k.quiet();context=next;selected=officeSelected(logic(),logic().Slides[at()]);k.follows();later(600,false)});
  /* An empty slide shows small buttons for a table, a picture and so on. On a computer they open menus made for a mouse. */
  const spots=api.WordControl.m_oDrawingDocument.placeholders,P=w.AscCommon.PlaceholderButtonType,usual=spots.callCallback,spotPicture=place=>k.picture(url=>api.AddImageUrl([url],undefined,undefined,place));
  const spot={[P.Table]:place=>k.table((c,r)=>api.put_Table(c,r,place)),[P.Image]:spotPicture,[P.ImageUrl]:spotPicture};
  spots.callCallback=function(type,place,...x){if(k.isStopped()||!k.isPlain())return usual.call(this,type,place,...x);setTimeout(()=>spots.closeAllActive(),0);if(spot[type])k.busy(()=>spot[type](place));else toast('This can only be added on a computer.')};
  on('asc_onCountPages',()=>later(200));on('asc_onCurrentPage',()=>later(60,false));on('asc_onCanUndo',()=>later(700));
  return {
   state:()=>[context,selected,!!k.now.object?.shape].join(),
   row:()=>[k.opener('plus','Insert',insert,null,true),...!context&&!selected?[k.key('slide','New slide',newSlide),k.key('layers','Layout',relay),k.key('notes','Notes',notes)]
    :[selected?k.toggle('bold','Bold',run.bold):context==='table'?k.opener('table','Table',officeTable(k),null,true):k.opener('image','Picture or shape',officeObject(k,run,place),null,true),open(TEXT),open(ALIGN)],k.opener('more','More',k.rest,null,true)],
   panels:()=>[TEXT,ALIGN,...context==='object'?[['image','Picture or shape',officeObject(k,run,place),true]]:context==='table'?[['table','Table',officeTable(k),true]]:[]],tools:()=>[...inserts(),['layers','Layout',relay,true]],
   rest:()=>[['layers','This slide',slideMenu,true],['notes','Notes',notes,true],['comment','Comments',review.list,true],['slide','All slides',()=>k.show('All slides',shape(),null,true),true],['fit','Whole slide',()=>api.zoomFitToPage()]],
   plain:short=>{if(short)setTimeout(()=>{if(!k.isStopped())k.busy(()=>api.zoomFitToPage())},350)},start:()=>later(300),stop:()=>{clearTimeout(timer);seen.disconnect()}}
 }
};
const officeAligns=(k,run,short=false)=>[['left','Align left',1],['center','Centre',2],['right','Align right',0],...short?[]:[['justify','Justify',3]]].map(([i,text,v])=>k.choice(i,text,'align',v,run.align));
/* Whether words are selected, not only a place between them. A selected picture is not text. */
function officeSelected(logic,slide){try{const t=slide?slide.graphicObjects.getTargetDocContent():logic;return !!(slide?t.IsSelectionUse():t.IsTextSelectionUse())&&!t.IsSelectionEmpty()}catch{return false}}
function officeSeveral(api){try{const s=api.wbModel.getActiveWs().selectionRange,r=s.ranges;return r.length>1||!r[0].isOneCell()&&!api.wbModel.getActiveWs().getMergedByCell(r[0].r1,r[0].c1)?.isEqual(r[0])}catch{return false}}
/* Word and PowerPoint tell about their letters one by one. */
function officeText(k,run){
 const {api,on,mark}=k;on('asc_onBold',v=>mark({bold:!!v}));on('asc_onItalic',v=>mark({italic:!!v}));on('asc_onUnderline',v=>mark({line:!!v}));on('asc_onFontFamily',v=>mark({font:v?.get_Name?.()}));on('asc_onFontSize',v=>mark({size:v}));on('asc_onPrAlign',v=>mark({align:v}));
 try{const t=api.get_TextPr?.();if(t)mark({bold:!!t.get_Bold?.(),italic:!!t.get_Italic?.(),line:!!t.get_Underline?.(),font:t.get_FontFamily?.()?.get_Name?.(),size:t.get_FontSize?.()})}catch{}
}
