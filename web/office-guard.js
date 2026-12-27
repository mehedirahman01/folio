/* The LibreOffice engine sometimes stops answering or breaks, most often on its first document, and never recovers by itself.
   Folio waits a fair time, starts the engine again and repeats the document. The last try gets ten minutes, for big files on slow devices. */
const START_WAIT=[40,80,240],CONVERT_WAIT=[20,40,600],PER_MB=4;
const STALLED=Symbol('stalled');
// Messages of an engine that broke, as opposed to a document it can't read.
const BROKEN=/^(Error: )?unwind$|unreachable|memory access out of bounds|^Aborted/i;

export function guardOffice(engine){
 if(engine.folioGuard)return engine;engine.folioGuard=true;
 const start=engine.initialize.bind(engine),convert=engine.convertToPdf.bind(engine);
 let busy=null;
 const stop=()=>{engine.converter?.worker?.terminate();engine.converter=null;engine.initialized=false;engine.initializing=false};
 const again=e=>{if(e===STALLED)return;if(!BROKEN.test(e?.message||''))throw e;stop()};
 // Runs one step. Every beat() restarts the clock.
 const within=(seconds,step)=>new Promise((resolve,reject)=>{
  let clock;const beat=()=>{clearTimeout(clock);clock=setTimeout(()=>{if(!engine.converter)return beat();stop();reject(STALLED)},seconds*1000)};
  beat();step(beat).then(resolve,reject).finally(()=>clearTimeout(clock));
 });
 const gaveUp=()=>Error('The converter stopped working. Close other apps or tabs and try again.');
 const ready=async(progress)=>{
  for(const wait of START_WAIT){
   try{return await within(wait,beat=>start(p=>{beat();progress?.(p)}))}catch(e){again(e)}
  }
  throw gaveUp();
 };
 engine.initialize=progress=>{
  if(engine.initialized)return Promise.resolve();
  return busy??=ready(progress).finally(()=>{busy=null});
 };
 engine.convertToPdf=async file=>{
  for(const wait of CONVERT_WAIT){
   await engine.initialize();
   try{return await within(wait+PER_MB*file.size/1048576,()=>convert(file))}catch(e){again(e)}
  }
  throw gaveUp();
 };
 return engine;
}
