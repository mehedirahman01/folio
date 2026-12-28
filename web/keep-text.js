/* BentoPDF's colour tools redraw every page as a picture, so its text could no longer be searched, copied or changed, and the page size grew.
   Folio starts from the original page instead. Greyscale and inverted colours are one layer over it, text gets its colour in the page itself.
   What no layer can do (brightness, scanner look) is still a picture, but it lies on the original page, whose text stays in place under it. */
import * as lib from '/assets/es-CPD-7Unk.js';
lib.n();const {l:PDFDocument,xa:Name,Ta:List,_a:Dict,pa:Stream,gi:unpack}=lib;
const name=s=>Name.of(s),number=n=>+n.toFixed(5)+'',plain=v=>v?.decodeText?.()??'';
const latin=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return s};
const bytesOf=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const contentOf=stream=>latin(stream instanceof Stream?unpack(stream).decode():stream.getUnencodedContents());

/* Filled in fields, stamps and comments are drawn above every layer, so they become part of the page first. Links stay links. */
function settleNotes(doc,page){
 const notes=page.node.Annots();if(!notes)return '';const at=doc.context,kept=[];let drawn='';
 for(const ref of notes.asArray()){
  const note=at.lookup(ref);if(!(note instanceof Dict))continue;const kind=plain(note.lookup(name('Subtype'))),flags=note.lookup(name('F'))?.asNumber?.()||0;
  if(kind==='Link'){kept.push(ref);continue}if(kind==='Popup'||flags&34)continue;
  const looks=note.lookup(name('AP'));let key=looks instanceof Dict&&looks.get(name('N')),look=key&&at.lookup(key);
  if(look instanceof Dict){const state=note.lookup(name('AS'));key=state&&look.get(state);look=key&&at.lookup(key)}
  if(!look?.dict){if(kind!=='Widget')kept.push(ref);continue}
  const rect=note.lookup(name('Rect'))?.asArray().map(n=>at.lookup(n).asNumber()),box=look.dict.lookup(name('BBox'))?.asArray().map(n=>at.lookup(n).asNumber()),m=look.dict.lookup(name('Matrix'))?.asArray().map(n=>at.lookup(n).asNumber())||[1,0,0,1,0,0];if(!rect||!box)continue;
  const xs=[],ys=[];for(const x of [box[0],box[2]])for(const y of [box[1],box[3]]){xs.push(m[0]*x+m[2]*y+m[4]);ys.push(m[1]*x+m[3]*y+m[5])}
  const left=Math.min(...xs),low=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-low;if(!w||!h)continue;
  const sx=Math.abs(rect[2]-rect[0])/w,sy=Math.abs(rect[3]-rect[1])/h;look.dict.set(name('Subtype'),name('Form'));
  drawn+=`q ${[sx,0,0,sy,Math.min(rect[0],rect[2])-left*sx,Math.min(rect[1],rect[3])-low*sy].map(number).join(' ')} cm ${page.node.newXObject('Note',key)} Do Q\n`
 }
 page.node.set(name('Annots'),at.obj(kept));return drawn
}

/* ---- Text colour ---- */
const PARTS=/%[^\r\n]*|\((?:\\[\s\S]|[^\\()])*\)|<<|>>|<[0-9A-Fa-f\s]*>|\/[^\s()<>[\]{}/%]*|[[\]{}]|[^\s()<>[\]{}/%]+|\(/g;
const PAINT={g:1,rg:3,k:4,G:1,RG:3,K:4};
const darkness=(kind,v)=>{ // Is this colour dark in the same sense as before: every channel under 120 of 255?
 const rgb=kind===1?[v[0],v[0],v[0]]:kind===3?v:kind===4?[0,1,2].map(i=>(1-v[i])*(1-v[3])):null;return !!rgb&&rgb.every(x=>x<.47)
};
/** Colour spaces by name: how many numbers they take, 'ink' for single inks, 0 when the colour can't be known. */
function spaceOf(at,resources,key){
 let s=name(key);const own=resources?.lookup(name('ColorSpace'));if(own instanceof Dict&&own.has(s))s=own.lookup(s);
 if(s instanceof Name)return {DeviceGray:1,CalGray:1,G:1,DeviceRGB:3,CalRGB:3,RGB:3,DeviceCMYK:4,CMYK:4}[plain(s)]||0;
 if(!(s instanceof List))return 0;const kind=plain(s.lookup(0));if(kind==='ICCBased')return s.lookup(1).dict.lookup(name('N')).asNumber();
 return kind==='Separation'?'ink':{CalGray:1,CalRGB:3}[kind]||0
}
/** Gives dark text the colour. Returns the new content, and whether any text is visible at all. */
function paintText(at,code,resources,rgb,into){
 const set=rgb.map(number).join(' '),black=op=>({dark:true,back:'0 '+op});let state={fill:black('g'),line:black('G'),mode:0},out='',from=0,start=0,args=[],shown=false,m;const stack=[];
 const TOKEN=new RegExp(PARTS); // Its own place in the text: pieces inside pieces are read in between.
 while((m=TOKEN.exec(code))){
  let t=m[0];if(t[0]==='%')continue;
  if(t==='('){ // Brackets inside a text.
   let depth=1,i=m.index+1;for(;i<code.length&&depth;i++){if(code[i]==='\\')i++;else if(code[i]==='(')depth++;else if(code[i]===')')depth--}TOKEN.lastIndex=i;t='()'
  }
  if(!args.length)start=m.index;
  if(!/^[A-Za-z'"]/.test(t)||/^(true|false|null)$/.test(t)){args.push(t);continue}
  const raw=code.slice(start,TOKEN.lastIndex),v=args.map(Number);
  if(t==='BI'){const data=/\sID[\s]/g;data.lastIndex=TOKEN.lastIndex;const a=data.exec(code);const end=/\sEI(?=[\s]|$)/g;end.lastIndex=a?data.lastIndex:TOKEN.lastIndex;const b=end.exec(code);TOKEN.lastIndex=b?end.lastIndex:code.length}
  else if(t==='q')stack.push({...state});else if(t==='Q')state=stack.pop()||state;
  else if(t==='Tr')state.mode=v[0];
  else if(PAINT[t])state[t<'a'?'line':'fill']={dark:darkness(PAINT[t],v),back:raw};
  else if(t==='cs'||t==='CS'){const space=spaceOf(at,resources,args[0].slice(1));state[t==='cs'?'fill':'line']={space,set:raw,dark:space!==0,back:raw}}
  else if(/^(sc|scn|SC|SCN)$/.test(t)){const side=t<'a'?'line':'fill',{space=0,set:before=''}=state[side];state[side]={space,set:before,back:before+' '+raw,dark:space==='ink'?v[0]>.53:darkness(space,v)}}
  else if(/^(Tj|TJ|'|")$/.test(t)&&state.mode!==3&&state.mode!==7){
   shown=true;const {fill,line}=state,both=[1,2,5,6].includes(state.mode)&&line.dark;
   if(fill.dark||both){out+=code.slice(from,start)+`\n${fill.dark?set+' rg ':''}${both?set+' RG ':''}`+raw+`\n${fill.dark?fill.back+' ':''}${both?line.back:''}\n`;from=TOKEN.lastIndex}
  }else if(t==='Do'){
   const things=resources?.lookup(name('XObject')),key=things instanceof Dict&&things.get(name(args[0].slice(1)));if(key&&into(key))shown=true
  }
  args=[]
 }
 return {code:out+code.slice(from),shown}
}
function textColour(doc,rgb){
 const at=doc.context,done=new Map();
 const into=(key,outer)=>{ // Pieces used on several pages are painted once.
  if(done.has(key))return done.get(key);done.set(key,false);const form=at.lookup(key);if(!form?.dict||plain(form.dict.lookup(name('Subtype')))!=='Form')return false;
  const own=form.dict.lookup(name('Resources'))||outer,r=paintText(at,contentOf(form),own,rgb,k=>into(k,own));
  const next=at.flateStream(bytesOf(r.code));for(const [k,v] of form.dict.entries())if(!['Length','Filter','DecodeParms'].includes(plain(k)))next.dict.set(k,v);at.assign(key,next);done.set(key,r.shown);return r.shown
 };
 return page=>{
  const resources=page.node.Resources(),list=page.node.Contents(),parts=!list?[]:list instanceof List?list.asArray().map(x=>at.lookup(x)):[list];
  const r=paintText(at,parts.map(contentOf).join('\n'),resources,rgb,k=>into(k,resources));page.node.set(name('Contents'),at.obj([at.register(at.flateStream(bytesOf(r.code)))]));return r.shown
 }
}

/** tool: the page's name. Returns the new PDF, or null when the original can't be used. */
export async function keepText(tool,original,result,colour){
 const doc=await PDFDocument.load(await original.arrayBuffer(),{updateMetadata:false}),drawn=await PDFDocument.load(await result.arrayBuffer()),at=doc.context,pages=doc.getPages();
 if(pages.length!==drawn.getPageCount())return null;
 const layer={'pdf-to-greyscale':['Color','.5 g'],'invert-colors':['Difference','1 g']}[tool],text=tool==='text-color'&&textColour(doc,colour);
 for(const [i,page] of pages.entries()){
  const had=page.node.Contents();page.node.set(name('Contents'),at.obj(had instanceof List?[...had.asArray()]:had?[page.node.get(name('Contents'))]:[]));page.node.normalize();const notes=settleNotes(doc,page),{x,y,width:w,height:h}=page.getCropBox(),put=code=>at.register(at.flateStream(bytesOf(code)));
  let over='',under='';
  if(notes)page.node.wrapContentStreams(put('q\n'),put('\nQ\n'+notes));
  if(layer){
   const all=page.getMediaBox(),area=[all.x-1,all.y-1,all.width+2,all.height+2].map(number).join(' ')+' re f';
   page.node.set(name('Group'),at.obj({Type:'Group',S:'Transparency',CS:'DeviceRGB',I:true}));
   under=`q 1 g ${area} Q\n`;over=`q ${page.node.newExtGState('Layer',at.obj({Type:'ExtGState',BM:layer[0],ca:1}))} gs ${layer[1]} ${area} Q\n`
  }else if(!text||!text(page)){
   const [picture]=await doc.embedPdf(drawn,[i]),turn=(page.getRotation().angle%360+360)%360;
   const m={0:[w,0,0,h,x,y],90:[0,h,-w,0,x+w,y],180:[-w,0,0,-h,x+w,y+h],270:[0,-h,w,0,x,y+h]}[turn];
   over=`q ${m.map(number).join(' ')} cm ${number(1/picture.width)} 0 0 ${number(1/picture.height)} 0 0 cm ${page.node.newXObject('Picture',picture.ref)} Do Q\n`
  }
  if(over)page.node.wrapContentStreams(put(under+'q\n'),put('\nQ\n'+over))
 }
 if(pages.every(p=>!p.node.Annots()?.size()||!p.node.Annots().asArray().some(r=>plain(at.lookup(r)?.lookup?.(name('Subtype')))==='Widget')))doc.catalog.delete(name('AcroForm'));
 return new Blob([await doc.save()],{type:'application/pdf'})
}
