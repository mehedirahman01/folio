/* What stands beside the text on phones: comments in all three editors, tracked changes and paper in Word (see office-bar.js).
   The editor's own comment list is kept up to date by its hidden menus, so it is read from there. */
const OFFICE_NAME='folio-comment-name';
Object.assign(officeBarIcons,{
 comment:'<path d="M5 4.500h14a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500h-7L7.500 20v-3.500H5A1.500 1.500 0 0 1 3.500 15V6A1.500 1.500 0 0 1 5 4.500Z"/><path d="M8 9h8M8 12.500h5"/>',
 changes:'<path d="M4 19h9M4 14.500h6M4 5h16M4 9.500h9"/><path d="m13.500 17 6-6 2 2-6 6-2.500.5z"/>',top:'<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 6.500h7M5 10h14" />',bottom:'<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 17.500h7M5 14h14"/>',
 margins:'<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 3v18M15.500 3v18M5 7h14M5 17h14" stroke-dasharray="1.500 1.800"/>',alignTop:'<path d="M4 4h16M12 20V8m-3 3 3-3 3 3"/>',alignMiddle:'<path d="M4 12h16M12 3v6m-2-2 2 2 2-2M12 21v-6m-2 2 2-2 2 2"/>',alignBottom:'<path d="M4 20h16M12 4v12m-3-3 3 3 3-3"/>',frame:'<rect x="4" y="4" width="16" height="16" stroke-width="2.200"/><path d="M12 6v12M6 12h12" stroke-dasharray="1 2.500" stroke-width="1.200"/>',
 footnote:'<path d="M4 6h12M4 10h10M4 15.500h16M8 19h12M4.500 18.500l1-.5v3"/>',chart:'<path d="M4 4v16h16"/><path d="M8.500 16v-4M12.500 16V8M16.500 16v-6" stroke-width="2.400"/>',notes:'<path d="M5 3.500h14v11.500L14.500 20.500H5z"/><path d="M14.500 20.500V15H19M8.500 8h7M8.500 11.500h5"/>',
 moving:'<rect x="3" y="7" width="11" height="10" rx="1.500"/><path d="M17 9v6m0 0 2.500-2.500M17 15l-2.500-2.500" transform="rotate(-90 17.500 12)"/>',resize:'<path d="M12 4v16M4 12h16M9 7l3-3 3 3M9 17l3 3 3-3M7 9l-3 3 3 3M17 9l3 3-3 3"/>'});
function officeReview(k,kind){
 const {w,api}=k,A=w.Asc,app=w[{DOCX:'DE',XLSX:'SSE',PPTX:'PE'}[kind]],desk=()=>app?.getController?.('Common.Controllers.Comments'),all=()=>(desk()?.collection?.models||[]).filter(m=>!m.get('dummy')&&m.get('comment')!=null);
 const name=()=>{try{return localStorage.getItem(OFFICE_NAME)||''}catch{return ''}};
 /* The file names who wrote a comment or a change. Until a name was typed that is "Guest", never the account. */
 const sign=()=>{const n=name();if(!n)return;api.DocInfo?.UserInfo?.put_FullName?.(n);api.User?.setUserName?.(n);w.AscCommon.UserInfoParser?.setCurrentName?.(n)};
 const keep=n=>{n=(n||'').trim().slice(0,60);try{n?localStorage.setItem(OFFICE_NAME,n):localStorage.removeItem(OFFICE_NAME)}catch{}sign()};
 const askName=then=>k.show('Your name',[k.form([['Name on comments and changes',name(),'text',{maxLength:60,autocomplete:'name'}]],'Save',n=>{keep(n);if(!n.trim())return;setTimeout(then,0)}),el('p','muted','It is saved in the file, so others see who wrote what.')],null,true);
 const nameField=()=>name()?[]:[['Your name, saved in the file','','text',{maxLength:60,autocomplete:'name'}]];
 const write=(text)=>{
  const c=new(A.asc_CCommentDataWord||A.asc_CCommentData)(null),at=new Date();c.asc_putText(text);c.asc_putTime(String(at.getTime()-at.getTimezoneOffset()*60000));c.asc_putOnlyOfficeTime(String(at.getTime()));c.asc_putUserId(desk()?.currentUserId||'local-user');c.asc_putUserName(name()||'Guest');c.asc_putSolved(false);c.asc_putDocumentFlag?.(false);api.asc_addComment(c)};
 /* Without a selection the comment belongs to the word at the cursor, as in Word itself. */
 const add=()=>{
  if(kind==='DOCX'){const L=api.WordControl.m_oLogicDocument;for(let i=0;i<4&&!/[\p{L}\p{N}]/u.test(api.asc_GetSelectedText()||'');i++){if(i){L.RemoveSelection();L.MoveCursorLeft(false,i>1)}else if(L.IsSelectionUse())break;L.SelectCurrentWord()}}
  if(kind==='XLSX'){const old=here();if(old)return list(old.get('uid'))}
  k.show('Comment',[k.form([['Comment','','textarea'],...nameField()],'Add',(text,who)=>{text=text.trim();if(!text)return false;if(who!==undefined)keep(who);write(text);toast('Comment added',true)})],null,true)};
 const here=()=>{const cell=api.asc_getActiveRangeStr(A.referenceType?.A??1).replace(/\$/g,''),sheet=api.asc_getActiveWorksheetId?.();return all().find(m=>m.get('quote')===cell&&(!sheet||String(m.get('uid')).startsWith('sheet'+sheet+'_')))};
 const answer=m=>k.show('Answer',[k.form([['Answer','','textarea'],...nameField()],'Answer',(text,who)=>{text=text.trim();if(!text)return false;if(who!==undefined)keep(who);desk().onAddReplyComment(m.get('uid'),text);setTimeout(()=>list(m.get('uid')),60)})],null,true);
 const day=t=>{const d=new Date(Number(t));return isNaN(d.getTime())?'':d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'})};
 function list(only=null){
  const box=el('div','office-comments'),again=()=>setTimeout(()=>{if(!k.isStopped())list(only)},60),items=all().filter(m=>!only||m.get('uid')===only);
  if(only&&!items.length)return list();
  for(const m of items){
   const id=m.get('uid'),done=m.get('resolved'),card=el('article',done?'is-done':''),say=(who,when,text,p=card)=>{const t=el('p','office-says');t.append(el('strong','',who||'Guest'),el('span','muted',day(when)));p.append(t,el('p','office-said',text))};
   if(m.get('quote')){const q=button(m.get('quote'),()=>{k.shut();k.busy(()=>api.asc_selectComment(id));k.back()},'office-quote');q.setAttribute('aria-label','Go to: '+m.get('quote'));card.append(q)}
   say(m.get('username'),m.get('time'),m.get('comment'));for(const r of m.get('replys')||[]){const n=el('div','office-reply');say(r.get('username'),r.get('time'),r.get('reply'),n);card.append(n)}
   if(!k.isReading()){const ends=el('div','office-form-end');ends.append(button('Answer',()=>answer(m)),button(done?'Open again':'Done',()=>k.busy(()=>{desk().onResolveComment(id);again()})),button('Delete',()=>k.busy(()=>{api.asc_removeComment(id);again()})));card.append(ends)}
   box.append(card)}
  if(!items.length)box.append(el('p','muted','There are no comments.'));
  k.show(only?'Comment':'Comments',[box,!only&&!k.isReading()?button('Add a comment',add,'primary'):only&&all().length>1?button('All comments',()=>list()):null],null,true)}
 sign();
 return {add,list:()=>list(),only:list,count:()=>all().length,askName,name}
}
/* Tracked changes: one at a time with its place in the text, as a phone has no room for a margin. */
function officeChanges(k,review){
 const {w,api,on,mark}=k,A=w.Asc,T=A.c_oAscRevisionsChangeType,words={[T.TextAdd]:'Added',[T.TextRem]:'Deleted',[T.ParaAdd]:'New paragraph',[T.ParaRem]:'Paragraph deleted',[T.TextPr]:'Letters changed',[T.ParaPr]:'Paragraph changed',[T.TablePr]:'Table changed',[T.RowsAdd]:'Row added',[T.RowsRem]:'Row deleted'};
 let shown=[],place=null;
 const text=v=>Array.isArray(v)?v.map(x=>typeof x==='string'?x:' … ').join(''):typeof v==='string'?v:'';
 const draw=()=>{
  if(!place?.isConnected)return;const some=api.asc_HaveRevisionsChanges(true),c=shown[0];place.replaceChildren();
  if(!some){place.append(el('p','muted','No changes are waiting.'));return}
  if(c){const card=el('article'),t=el('p','office-says');t.append(el('strong','',c.get_UserName()||'Guest'),el('span','muted',words[c.get_Type()]||'Changed'));card.append(t);const s=text(c.get_Value()).trim();if(s)card.append(el('p','office-said',s.length>200?s.slice(0,200)+' …':s));place.append(card)}
  const go=name=>()=>k.busy(()=>api[name]()),one=el('div','office-form-end office-steps'),every=el('div','office-form-end');
  one.append(k.key('back','Previous change',go('asc_GetPrevRevisionsChange')),k.key('next','Next change',go('asc_GetNextRevisionsChange')));
  if(!k.isReading()&&c)one.append(button('Reject',()=>decide('asc_RejectChanges',c)),button('Accept',()=>decide('asc_AcceptChanges',c),'primary'));
  place.append(one);if(!k.isReading()){every.append(button('Reject all',()=>whole('asc_RejectAllChanges')),button('Accept all',()=>whole('asc_AcceptAllChanges')));place.append(every)}};
 const next=()=>setTimeout(()=>{if(!k.isStopped())k.busy(()=>{shown=[];if(api.asc_HaveRevisionsChanges(true))api.asc_GetNextRevisionsChange();draw()})},60);
 const decide=(name,c)=>k.busy(()=>{api[name](c);next()}),whole=name=>k.busy(()=>{api[name]();next()});
 on('asc_onShowRevisionsChange',l=>{shown=l||[];draw()});
 const tracking=()=>!!api.asc_IsTrackRevisions();
 const track=v=>{api.asc_SetLocalTrackRevisions(null);api.asc_SetGlobalTrackRevisions(v)};
 const show=()=>{
  place=el('div','office-comments');const b=button(tracking()?'Stop tracking changes':'Track changes from now on',()=>k.busy(()=>{const v=!tracking();if(v&&!review.name()){review.askName(()=>{track(true);show()});return}track(v);show()}),tracking()?'':'primary');
  k.show('Tracked changes',[place,k.isReading()?null:b],null,true);next()};
 return {show,tracking,some:()=>!!api.asc_HaveRevisionsChanges(true)}
}
/* Paper in Word. Lengths are in millimetres, as the editor counts them. */
/** @type {[string,number,number][]} */
const OFFICE_PAPER=[['A4',210,297],['A5',148,210],['A3',297,420],['Letter',215.9,279.4],['Legal',215.9,355.6]];
/** @type {[string,number,number][]} */
const OFFICE_MARGINS=[['Normal',25.4,25.4],['Narrow',12.7,12.7],['Wide',25.4,50.8]];
function officeChips(k,label,name,list,set){const n=el('div','office-chips');n.setAttribute('role','group');n.setAttribute('aria-label',label);n.append(...list.map(([text,value])=>k.follow(button(text,k.act(()=>{k.mark({[name]:value});set(value)})),name,value)));return n}
const officeNear=(a,b)=>Math.abs(a-b)<1.5;
function officePaper(k,look){
 const {w,api,mark}=k,A=w.Asc,now=()=>api.asc_GetSectionProps();
 const read=()=>{const s=now(),W=s.get_W(),H=s.get_H(),L=s.get_LeftMargin(),R=s.get_RightMargin(),t=s.get_TopMargin(),b=s.get_BottomMargin(),short=Math.min(W,H),long=Math.max(W,H);mark({paper:OFFICE_PAPER.find(p=>officeNear(p[1],short)&&officeNear(p[2],long))?.[0]??'',turn:W>H?'wide':'tall',margins:OFFICE_MARGINS.find(m=>[t,b].every(x=>officeNear(x,m[1]))&&[L,R].every(x=>officeNear(x,m[2])))?.[0]??'',columns:api.asc_GetColumnsProps()?.get_Num?.()||1})};
 const margins=(t,r,b,l)=>{const s=now();if(l+r>s.get_W()-12||t+b>s.get_H()-12)throw Error('The margins leave no room for the text.');const n=new A.CDocumentSectionProps();n.put_TopMargin(t);n.put_RightMargin(r);n.put_BottomMargin(b);n.put_LeftMargin(l);api.asc_SetSectionProps(n)};
 const done=fn=>v=>{try{fn(v);look()}catch(e){toast(e.message)}finally{setTimeout(()=>{if(!k.isStopped())k.busy(read)},120)}};
 const own=()=>{const s=now(),cm=v=>String(Math.round(v)/10),field=(t,v)=>[t+' (cm)',cm(v),'text',{inputMode:'decimal'}];k.show('Margins',[k.form([field('Top',s.get_TopMargin()),field('Right',s.get_RightMargin()),field('Bottom',s.get_BottomMargin()),field('Left',s.get_LeftMargin())],'Set',(...v)=>{v=v.map(x=>x.trim()===''?NaN:Number(x.replace(',','.'))*10);if(v.some(x=>!(x>=0&&x<=150))){toast('Type numbers from 0 to 15.');return false}try{margins(...v)}catch(e){toast(e.message);return false}look()})],null,true)};
 return ()=>{read();return [k.label('Paper'),officeChips(k,'Paper','paper',OFFICE_PAPER.map(p=>[p[0],p[0]]),done(v=>{const p=OFFICE_PAPER.find(p=>p[0]===v),s=now(),wide=s.get_W()>s.get_H(),[W,H]=wide?[p[2],p[1]]:[p[1],p[2]];if(s.get_LeftMargin()+s.get_RightMargin()>W-12||s.get_TopMargin()+s.get_BottomMargin()>H-12)throw Error('The margins are too wide for this paper.');api.change_DocSize(W,H)})),
  k.label('Direction'),officeChips(k,'Direction','turn',[['Upright','tall'],['Sideways','wide']],done(v=>api.change_PageOrient(v==='tall'))),
  k.label('Margins'),(()=>{const n=officeChips(k,'Margins','margins',OFFICE_MARGINS.map(m=>[m[0],m[0]]),done(v=>{const m=OFFICE_MARGINS.find(m=>m[0]===v);margins(m[1],m[2],m[1],m[2])}));n.append(button('Own …',own));return n})(),
  k.label('Columns'),officeChips(k,'Columns','columns',[['1',1],['2',2],['3',3]],done(v=>{const c=new A.CDocumentColumnsProps();c.put_EqualWidth(true);c.put_Num(v);c.put_Space(12.5);api.asc_SetColumnsProps(c)}))]}
}
