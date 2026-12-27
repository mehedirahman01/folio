/* Reads Excel workbooks (.xlsx, .xlsm) as tables: sheet names, dates, number formats and saved formula results. */
const SHEET_TYPES=new Set(['xlsx','xlsm']),SHEET_ROWS=500,SHEET_COLS=100,SHEET_PART=24*1024*1024;
const tagged=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
const child=(node,name)=>Array.from(node.children).find(n=>n.localName===name);
const BUILTIN_FORMATS={1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',5:'#,##0',6:'#,##0',7:'#,##0.00',8:'#,##0.00',9:'0%',10:'0.00%',11:'0.00E+00',14:'date',15:'d-mmm-yy',16:'d-mmm',17:'mmm-yy',18:'h:mm AM/PM',19:'h:mm:ss AM/PM',20:'h:mm',21:'h:mm:ss',22:'datetime',37:'#,##0',38:'#,##0',39:'#,##0.00',40:'#,##0.00',41:'#,##0',42:'#,##0',43:'#,##0.00',44:'#,##0.00',45:'mm:ss',46:'[h]:mm:ss',47:'mm:ss',48:'0.0E+0',49:'@'};
const columnName=n=>{let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
const columnIndex=letters=>[...letters.toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
const cellPlace=ref=>{const m=/^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(ref||'');return m&&{col:columnIndex(m[1]),row:Number(m[2])}};
/* Characters of a format that are commands, without quoted text, escapes and colour or condition marks. */
const formatCommands=code=>code.replace(/"[^"]*"|\\.|_.|\*./g,'').replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi,'');
const isDateFormat=code=>code==='date'||code==='datetime'||(!/^general$/i.test(code)&&/[ymdhs]/i.test(formatCommands(code).replace(/general/gi,'')));
function sheetDate(serial,date1904){
 // Excel counts a 29 February 1900 that never existed.
 const days=date1904?serial+1462:serial<60?serial+1:serial;return new Date(Math.round((days-25569)*86400)*1000)
}
function formatDate(serial,code,date1904){
 const d=sheetDate(serial,date1904),utc={timeZone:'UTC'},day={year:'numeric',month:'2-digit',day:'2-digit',...utc};
 if(Number.isNaN(d.getTime()))return String(serial);
 if(code==='date')return d.toLocaleDateString(undefined,day);
 if(code==='datetime')return d.toLocaleString(undefined,{...day,hour:'2-digit',minute:'2-digit'});
 const parts=code.replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi,'').match(/"[^"]*"|\\.|_.|\*.|\[[hms]+\]|AM\/PM|A\/P|y+|m+|d+|h+|s+(?:\.0+)?|./gi)||[],twelve=/AM\/PM|A\/P/i.test(code),two=n=>String(n).padStart(2,'0');
 const clock=parts.map(p=>/^\[?[hs]/i.test(p));
 return parts.map((p,i)=>{
  const k=p[0].toLowerCase(),n=p.length;
  if(p[0]==='"')return p.slice(1,-1);if(p[0]==='\\')return p[1];if(p[0]==='_')return ' ';if(p[0]==='*')return '';
  if(p[0]==='['){const total=Math.round(serial*86400);return String(Math.floor(total/{h:3600,m:60,s:1}[p[1].toLowerCase()]))}
  if(/^a/i.test(p)&&p.includes('/'))return d.getUTCHours()<12?'AM':'PM';
  if(k==='y')return n>2?String(d.getUTCFullYear()):two(d.getUTCFullYear()%100);
  if(k==='d')return n>2?d.toLocaleDateString(undefined,{weekday:n>3?'long':'short',...utc}):n>1?two(d.getUTCDate()):String(d.getUTCDate());
  if(k==='h'){const h=twelve?d.getUTCHours()%12||12:d.getUTCHours();return n>1?two(h):String(h)}
  if(k==='s')return n>1?two(d.getUTCSeconds()):String(d.getUTCSeconds());
  if(k==='m'){
   // "m" means minutes after hours or before seconds, otherwise months.
   const before=parts.slice(0,i).findLastIndex(x=>/^\[?[ymdhs]/i.test(x)),after=parts.findIndex((x,j)=>j>i&&/^\[?[ymdhs]/i.test(x));
   if((before>=0&&/^\[?h/i.test(parts[before]))||(after>=0&&clock[after]&&/^\[?s/i.test(parts[after])))return n>1?two(d.getUTCMinutes()):String(d.getUTCMinutes());
   return n>2?d.toLocaleDateString(undefined,{month:n>3?'long':'short',...utc}):n>1?two(d.getUTCMonth()+1):String(d.getUTCMonth()+1)
  }
  return p
 }).join('').trim()
}
const plainNumber=n=>Math.abs(n)>=1e15||(n&&Math.abs(n)<1e-9)?String(n):Number(n.toPrecision(11)).toLocaleString(undefined,{useGrouping:false,maximumFractionDigits:10});
function formatNumber(n,code,date1904=false){
 if(!code||/^general$/i.test(code)||code==='@')return plainNumber(n);
 if(isDateFormat(code))return n<0?String(n):formatDate(n,code,date1904);
 const sections=code.match(/(?:"[^"]*"|\\.|[^;"\\])+/g)||[code];let section=sections[0],negative=n<0;
 if(/\[[<>=]/.test(code))return plainNumber(n);
 if(n<0&&sections[1]){section=sections[1];negative=false}else if(n===0&&sections[2])section=sections[2];
 const literal=s=>s.replace(/\[\$([^\]-]*)[^\]]*\]/g,'$1').replace(/\[[^\]]*\]/g,'').replace(/"([^"]*)"|\\(.)|_.|\*./g,(m,q,e)=>q??e??(m[0]==='_'?' ':''));
 const hidden=section.replace(/"[^"]*"|\\.|_.|\*.|\[[^\]]*\]/g,m=>'\u0001'.repeat(m.length)),first=hidden.search(/[#0?]/);
 if(first<0)return literal(section).trim();
 const last=Math.max(...['#','0','?'].map(c=>hidden.lastIndexOf(c))),core=hidden.slice(first,last+1);
 if(/[\/]/.test(core))return plainNumber(n);
 let value=Math.abs(n),tail=hidden.slice(last+1);if(hidden.includes('%'))value*=100;
 const scale=/^,+/.exec(tail);if(scale)value/=1000**scale[0].length;
 const [whole,fraction='']=core.split(/E[+-]/i)[0].split('.'),most=(fraction.match(/[#0?]/g)||[]).length,least=(fraction.match(/0/g)||[]).length;
 let text;
 if(/E[+-]/i.test(core))text=value.toExponential(most).replace(/e([+-])(\d)$/,'e$10$2').toUpperCase();
 else text=value.toLocaleString(undefined,{useGrouping:whole.includes(','),minimumIntegerDigits:Math.max(1,(whole.match(/0/g)||[]).length),minimumFractionDigits:Math.min(least,20),maximumFractionDigits:Math.min(most,20)});
 return ((negative&&/[1-9]/.test(text)?'-':'')+literal(section.slice(0,first))+text+literal(section.slice(last+1+(scale?scale[0].length:0)))).trim()
}
/* Text of a string entry, without the reading aids that Japanese files add. */
const richText=node=>tagged(node,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
async function openWorkbook(blob){
 const head=new Uint8Array(await blob.slice(0,4).arrayBuffer());
 if(head[0]===0xd0&&head[1]===0xcf)throw Error('This workbook is protected with a password, or it is an old .xls file with a new name. Open it in Excel or Numbers, then save it as .xlsx without a password.');
 if(head[0]!==0x50||head[1]!==0x4b)throw Error('This is not a valid Excel file. It may be damaged or only partly downloaded.');
 const zip=await zipOffice({blob});
 // Some programs write part names with other capitals or backslashes.
 const names=new Map(Object.keys(zip.files).map(n=>[n.replace(/\\/g,'/').replace(/^\//,'').toLowerCase(),n]));
 const part=path=>names.get(path.toLowerCase());
 const read=async path=>part(path)?xmlPart(zip,part(path),SHEET_PART):null;
 const relations=async(path,base)=>{const map=new Map(),d=await read(path);if(d)for(const r of tagged(d,'Relationship')){const t=r.getAttribute('Target')||'';map.set(r.getAttribute('Id'),{type:(r.getAttribute('Type')||'').split('/').pop(),path:new URL(t.replace(/\\/g,'/'),'http://x/'+base).pathname.slice(1)})}return map};
 const main=[...(await relations('_rels/.rels','')).values()].find(r=>r.type==='officeDocument')?.path||'xl/workbook.xml';
 const workbook=await read(main);if(!workbook)throw Error('This is not a valid Excel file: it has no workbook inside.');
 const folder=main.slice(0,main.lastIndexOf('/')+1),links=await relations(folder+'_rels/'+main.slice(folder.length)+'.rels',main),linked=type=>[...links.values()].find(r=>r.type===type)?.path;
 const sheets=[];let hiddenSheets=0;
 for(const s of tagged(workbook,'sheet')){
  const link=links.get([...s.attributes].find(a=>a.localName==='id'&&a.name!=='id')?.value);
  if(link?.type!=='worksheet'||!part(link.path))continue;
  if(/hidden/i.test(s.getAttribute('state')||'')){hiddenSheets++;continue}
  sheets.push({name:s.getAttribute('name')||'Sheet '+(sheets.length+1),path:part(link.path)})
 }
 if(!sheets.length)throw Error('This workbook has no visible sheet with cells.');
 const strings=await read(linked('sharedStrings')||folder+'sharedStrings.xml'),styles=await read(linked('styles')||folder+'styles.xml');
 const custom=new Map(),formats=[],bold=[];
 if(styles){
  for(const f of tagged(styles,'numFmt'))if(f.parentNode.localName==='numFmts')custom.set(Number(f.getAttribute('numFmtId')),f.getAttribute('formatCode')||'');
  const fontList=tagged(styles,'fonts')[0],fonts=fontList?Array.from(fontList.children).map(f=>{const b=child(f,'b');return !!b&&!/^(0|false)$/.test(b.getAttribute('val')||'')}):[];
  const styleList=tagged(styles,'cellXfs')[0];
  for(const x of styleList?Array.from(styleList.children):[]){const id=Number(x.getAttribute('numFmtId')||0);formats.push(custom.get(id)??BUILTIN_FORMATS[id]??'General');bold.push(!!fonts[Number(x.getAttribute('fontId')||0)])}
 }
 return {zip,sheets,hiddenSheets,formats,bold,strings:strings?tagged(strings,'si').map(richText):[],date1904:/^(1|true)$/.test(tagged(workbook,'workbookPr')[0]?.getAttribute('date1904')||'')}
}
function readCell(book,c){
 const type=c.getAttribute('t')||'n',raw=child(c,'v')?.textContent??'',formula=child(c,'f'),style=Number(c.getAttribute('s')||0);let text,number=false;
 if(type==='s')text=book.strings[Number(raw)]??'';
 else if(type==='inlineStr')text=child(c,'is')?richText(child(c,'is')):'';
 else if(type==='b')text=raw===''?'':raw==='1'||raw==='true'?'TRUE':'FALSE';
 else if(type==='n'&&raw!==''&&Number.isFinite(Number(raw))){number=true;text=formatNumber(Number(raw),book.formats[style],book.date1904)}
 else if(type==='d'&&raw){const d=new Date(/T/.test(raw)&&!/Z$/.test(raw)?raw+'Z':raw);text=Number.isNaN(d.getTime())?raw:d.toLocaleDateString(undefined,{timeZone:'UTC'})}
 else text=raw;
 if(formula&&raw==='')text=formula.textContent?'='+formula.textContent:'';
 return {text,number,bold:!!book.bold[style],formula:!!formula}
}
/* Rows are cut from the XML before it is parsed, so a long sheet opens as fast as a short one. */
async function readSheet(book,sheet,limit=SHEET_ROWS){
 const file=book.zip.file(sheet.path);let xml=await file.async('string');if(/<!DOCTYPE|<!ENTITY/i.test(xml.slice(0,4096)))throw Error('Unsafe Excel file');
 const merges=[...xml.matchAll(/<(?:\w+:)?mergeCell\b[^>]*?\bref="([^":]+):([^"]+)"/g)].map(m=>[cellPlace(m[1]),cellPlace(m[2])]).filter(m=>m[0]&&m[1]);
 const ends=/<\/(\w+:)?row>|<(\w+:)?row\b[^>]*\/>/g;let seen=0,m,more=false;
 while((m=ends.exec(xml)))if(++seen===limit){const rest=xml.slice(ends.lastIndex,ends.lastIndex+400);if(/^\s*<(\w+:)?row\b/.test(rest)){more=true;const prefix=m[1]||m[2]||'';xml=xml.slice(0,ends.lastIndex)+'</'+prefix+'sheetData></'+prefix+'worksheet>'}break}
 const d=new DOMParser().parseFromString(xml,'application/xml');if(d.querySelector('parsererror'))throw Error('This sheet is damaged and cannot be read.');
 const rows=[];let next=1,columns=0,wide=false;
 for(const r of tagged(d,'row')){
  const n=Number(r.getAttribute('r'))||next;next=n+1;const cells=new Map();let col=0;
  for(const c of r.children){if(c.localName!=='c')continue;col=cellPlace(c.getAttribute('r'))?.col??col;if(col<SHEET_COLS){const cell=readCell(book,c);if(cell.text!==''){cells.set(col,cell);columns=Math.max(columns,col+1)}}else if(c.children.length)wide=true;col++}
  if(cells.size)rows.push({n,cells})
 }
 return {name:sheet.name,rows,columns,merges,more,wide}
}
/* Draws one sheet. Empty rows between two filled ones are kept, long gaps are folded. */
function sheetTable(data){
 const table=el('table','sheet-table'),head=el('tr'),filled=new Map(data.rows.map(r=>[r.n,r])),covered=new Set(),spans=new Map();head.append(el('th'));
 for(let c=0;c<data.columns;c++)head.append(el('th','',columnName(c)));
 const top=el('thead'),body=el('tbody');top.append(head);table.append(top,body);
 const lines=[];let last=0;for(const r of data.rows){if(r.n-last>21)lines.push(0);else for(let n=last+1;n<r.n;n++)lines.push(n);lines.push(r.n);last=r.n}
 const shown=new Set(lines);
 for(const [a,b] of data.merges){if(!shown.has(a.row)||a.col>=data.columns)continue;const right=Math.min(b.col,data.columns-1);let down=1;while(a.row+down<=b.row&&shown.has(a.row+down))down++;spans.set(a.row+':'+a.col,[right-a.col+1,down]);for(let r=a.row;r<a.row+down;r++)for(let c=a.col;c<=right;c++)if(r!==a.row||c!==a.col)covered.add(r+':'+c)}
 for(const n of lines){
  const tr=el('tr');tr.append(el('th','',n?String(n):'…'));if(!n){const gap=el('td');gap.colSpan=data.columns;tr.append(gap);body.append(tr);continue}
  for(let c=0;c<data.columns;c++){const key=n+':'+c;if(covered.has(key))continue;const cell=filled.get(n)?.cells.get(c),td=el('td',[cell?.number?'number':'',cell?.bold?'bold':''].filter(Boolean).join(' '),cell?.text||'');const span=spans.get(key);if(span){td.colSpan=span[0];td.rowSpan=span[1]}tr.append(td)}
  body.append(tr)
 }
 return table
}
function showWorkbook(stage,book){
 const view=el('div','office-preview sheet-view'),tabs=el('div','sheet-tabs'),area=el('div');view.append(tabs,area);stage.replaceChildren(view);let turn=0;
 const open=async(sheet,limit=SHEET_ROWS)=>{
  const mine=++turn;for(const b of tabs.children){const on=b.sheet===sheet;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}
  if(limit===SHEET_ROWS)area.replaceChildren(el('p','muted','Opening '+sheet.name+'…'));
  try{
   const data=await readSheet(book,sheet,limit);if(mine!==turn)return;
   if(!data.rows.length){area.replaceChildren(el('p','muted','This sheet is empty.'));return}
   const scroller=el('div','table-scroll');scroller.tabIndex=0;scroller.setAttribute('aria-label',sheet.name);scroller.append(sheetTable(data));area.replaceChildren(scroller);
   if(data.wide)area.append(el('p','muted','Showing the first '+SHEET_COLS+' columns.'));
   if(data.more)area.append(button('Show more rows',()=>open(sheet,limit*3),'secondary'));
  }catch(e){if(mine===turn)area.replaceChildren(el('p','muted',e.message))}
 };
 for(const s of book.sheets){const b=button(s.name,()=>open(s),'secondary');b.sheet=s;tabs.append(b)}
 tabs.hidden=book.sheets.length<2;
 view.append(el('p','muted','Colours, charts and pictures are not shown here.'+(book.hiddenSheets?' '+book.hiddenSheets+(book.hiddenSheets===1?' hidden sheet is':' hidden sheets are')+' left out.':'')));
 return open(book.sheets[0])
}
