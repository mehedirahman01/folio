/* One way to choose a file, the same in every tool: from this device, or one that is already in Folio. */
const extensionOf=name=>name.split('.').pop().toLowerCase();
const fittingFiles=types=>state.files.filter(f=>!types||types.includes(extensionOf(f.name)));
async function fileFrom(f){const blob=await fileBlob(f);return new File([blob],f.name,{type:blob.type||({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'})[extensionOf(f.name)]||''})}
/* The device's own chooser. */
function deviceChooser({types,multi,capture,take}){
 const input=el('input');input.type='file';input.hidden=true;input.multiple=!!multi;if(capture){input.accept='image/*';input.setAttribute('capture',capture)}else if(types)input.accept='.'+types.join(',.');
 input.onchange=()=>{const files=[...input.files];input.value='';if(files.length)take(files)};return input
}
/* Files in Folio as small sheets of paper, a first screenful and the rest on demand. */
function fileShelf(types,use,chosen){
 const all=fittingFiles(types),box=el('div','shelf'),holder=el('div');let shown=0;
 const more=button('',()=>grow(48),'secondary');more.classList.add('shelf-more');
 function grow(by){for(const f of all.slice(shown,shown+=by)){const b=button('',()=>use(f,b),'shelf-open'),hold=el('span','shelf-hold');hold.append(paper(f));b.append(hold,el('span','two-lines',f.name));b.setAttribute('aria-label','Use '+f.name);if(chosen)b.setAttribute('aria-pressed',String(chosen.includes(f)));box.append(b)}more.textContent='Show more ('+(all.length-shown)+')';more.hidden=shown>=all.length}
 grow(12);holder.append(box,more);return holder
}
/* The page part: a box with "Choose a file", and the fitting files of Folio below it.
   take() gets files, use() gets one file of the library; without use() it is read and given to take(). */
function filePicker({types,note,multi=false,photo=false,capture,collect=false,take,use,input}){
 const box=el('div','file-picker'),drop=el('div','native-drop'),fits=f=>!types||types.includes(extensionOf(f.name));
 const accept=files=>{const good=files.filter(fits);if(good.length<files.length)toast(good.length?'Some files don’t fit here and were left out.':'This kind of file doesn’t fit here.');if(good.length)take(multi?good:good.slice(0,1))};
 input??=deviceChooser({types,multi,take:accept});
 drop.append(icon('plus','drop-icon ic'),el('h2','',touchOnly?(multi?'Which files?':'Which file?'):multi?'Drop files here':'Drop a file here'),el('p','muted',note||(types?types.map(t=>t.toUpperCase()).join(', '):'Any kind of file')),button(photo?'Choose a photo':multi?'Choose files':'Choose a file',()=>input.click(),'primary'));
 if((photo||capture)&&matchMedia('(pointer:coarse)').matches){const camera=deviceChooser({capture:capture||'environment',multi:false,take});drop.append(button('Take a photo',()=>camera.click(),'secondary'),camera)}
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag-over')};drop.ondragleave=()=>drop.classList.remove('drag-over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag-over');accept([...e.dataTransfer.files])};
 box.append(drop,input);if(!fittingFiles(types).length)return box;
 let reading=false;const read=async list=>{if(reading)return;reading=true;try{take(await Promise.all(list.map(fileFrom)))}catch(e){toast(e.message)}finally{reading=false}};
 const own=el('div','native-own');own.append(el('h2','list-title','From your files'));
 if(collect&&multi){
  const chosen=[],go=button('',()=>read(chosen),'primary');go.classList.add('pick-go');go.hidden=true;
  own.append(fileShelf(types,(f,b)=>{const i=chosen.indexOf(f);if(i<0)chosen.push(f);else chosen.splice(i,1);b.setAttribute('aria-pressed',String(i<0));go.hidden=!chosen.length;go.textContent='Continue with '+chosen.length+(chosen.length===1?' file':' files')},chosen),go)
 }else own.append(fileShelf(types,use||(f=>read([f]))));
 box.append(own);return box
}
/* The same choice in a panel, for places that already show something else. Without fitting files it goes straight to the device. */
function pickSheet({title,types,multi=false,note='',take,use}){
 let d;const input=deviceChooser({types,multi,take:files=>{d?.close();input.remove();take(files)}});document.body.append(input);
 if(!fittingFiles(types).length){input.click();return}
 const rows=el('div','line-list');rows.append(lineRow('phone','Choose from this device',note,()=>input.click()));
 d=openSheet(title,rows,el('h3','','From your files'),fileShelf(types,async f=>{d.close();if(use)return use(f);try{take([await fileFrom(f)])}catch(e){toast(e.message)}}));d.addEventListener('close',()=>setTimeout(()=>input.remove(),6e5))
}
