/* Takes the place of heic2any 0.0.4 in BentoPDF, whose photo reader was from 2020. Same call and same answer; web/heic-worker.js does the reading.
   build_pwa.py puts it there. The first picture of the file is the photo itself. */
async function heic2any({blob,toType='image/png',quality=.92}){
 const data=await blob.arrayBuffer(),worker=new Worker('/workspace/heic-worker.js');let timer;
 try{
  const photo=await new Promise((good,bad)=>{
   worker.onmessage=e=>e.data.error?bad(Error(e.data.error)):good(e.data);worker.onerror=e=>bad(Error(e.message||'The photo reader did not start'));
   timer=setTimeout(()=>bad(Error('The photo takes too long')),120000);worker.postMessage(data,[data]);
  });
  const canvas=document.createElement('canvas');canvas.width=photo.width;canvas.height=photo.height;
  canvas.getContext('2d').putImageData(new ImageData(photo.pixels,photo.width,photo.height),0,0);
  const made=await new Promise(done=>canvas.toBlob(done,toType,quality));canvas.width=canvas.height=0;
  if(!made)throw Error('The picture is too large for this device');return made
 }finally{clearTimeout(timer);worker.terminate()}
}
const t=()=>heic2any;export{t};
