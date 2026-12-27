/* Reads a HEIC photo of an iPhone with libheif, away from the page, so that a broken or prepared photo can't hold it up. */
importScripts('/assets/libheif-1.23.7.js');
const heif=new Promise(ready=>{const engine=self.libheif({locateFile:()=>'/assets/libheif-1.23.7.wasm',onRuntimeInitialized:()=>queueMicrotask(()=>ready(engine))})});
self.onmessage=async e=>{
 try{
  const engine=await heif,photo=new engine.HeifDecoder().decode(new Uint8Array(e.data))[0];if(!photo)throw Error('No picture found in this file');
  const width=photo.get_width(),height=photo.get_height();if(!width||!height||width*height>2e8)throw Error('The picture is too large');
  const pixels=await new Promise((good,bad)=>photo.display({data:new Uint8ClampedArray(width*height*4),width,height},r=>r?good(r.data):bad(Error('The picture could not be read'))));
  self.postMessage({width,height,pixels},[pixels.buffer])
 }catch(error){self.postMessage({error:String(error?.message||error)})}
};
