/* The LibreOffice engine sometimes stops answering or breaks, and never recovers by itself. On a busy computer about one fresh engine in three
   hangs on its first document; one that finished a Word file hardly ever does (measured 2026-12-29, KNOWN-PROBLEMS). So every fresh engine first makes
   a PDF of a tiny Word file. A healthy one needs half a second for that, up to four when the computer is busy, so a hanging one is noticed soon and the
   person's document goes only to an engine that works. The last tries wait long, for slow devices and big files. */
const START_WAIT=[25,30,60,80,120,240],TRIAL_WAIT=[10,12,20,40,80,240],CONVERT_WAIT=[20,40,600],PER_MB=4;
const TRIAL='UEsDBBQAAAAIAKdpnV3rcyzZuwAAADIBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbJWQu44CMQxFf2WUdkWMKCjQzDQsLVDwA1bimYnIS7F5/T0ZYLfYbkv73OsjuT09MnFzDz5ypyaRvAFgM1FA1ilTrGRIJaDUsYyQ0ZxxJFgtl2swKQpFWch8Q/XtNw148dLs7nXNLsVOFfKsmu07OLs6hTl7Z1Aqh2u0fyyLj0HX5ivDk8v8VQMK+vZwpVKcpeaIRfYY6jmweob/cqRhcIZsMpdQK/qWis0lGWJ2cQxe/5KALv644fWq/glQSwMEFAAAAAgAp2mdXS/APMl/AAAA4wAAAAsAAABfcmVscy8ucmVsc43PPQoCMRAF4KuEOcDOYmEhSSobW/ECQ3ayCW5+SEbQ25tyFQvLx3t88PSVN5JYcg+xdvVMW+4Ggkg9IXYXOFGfSuU8Gl9aIhmxrVjJ3WllPMzzEdveAKv3prosBhqo26vyP3DxPjo+F/dInOWH/7UYMrWVxcAyDQrQavz4ZN9QSwMEFAAAAAgAp2mdXYhVqPxyAAAAlwAAAAUAAABkLnhtbEXOMQ7DIAwF0KtUOUAddeiAKGPvQYEmSBgj2xXt7RuSIcv7tvwH224ihQ+mqpcvliqmP6ZVtRkACWtCL1dqqW63NzF63VZeoBPHxhSSSK4LFrjN8x3Q5zo5282L4m9kG/BA3ZNKJgtjHPJu2z3qcL7i/lBLAQIUAxQAAAAIAKdpnV3rcyzZuwAAADIBAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgAp2mdXS/APMl/AAAA4wAAAAsAAAAAAAAAAAAAAIAB7AAAAF9yZWxzLy5yZWxzUEsBAhQDFAAAAAgAp2mdXYhVqPxyAAAAlwAAAAUAAAAAAAAAAAAAAIABlAEAAGQueG1sUEsFBgAAAAADAAMArQAAACkCAAAAAA==';
const STALLED=Symbol('stalled');
/* What the engine says when it broke, as opposed to a document it can't read. Its own words may stand behind others ("Failed to initialize …: unwind").
   Words that are in neither list get one more try with a fresh engine: a few seconds lost for an odd document, but no document lost to an odd break. */
const BROKEN=/\bunwind$|unreachable|out of bounds|^Aborted|signature mismatch|null function|call stack|out of memory|not initialized|WebAssembly|RuntimeError/i;
const UNREADABLE=/failed to (load|save) document|loadComponent|empty (output|document)|missing input|unsupported|password/i;

export function guardOffice(engine){
 if(engine.folioGuard)return engine;engine.folioGuard=true;
 const start=engine.initialize.bind(engine),convert=engine.convertToPdf.bind(engine);
 let busy=null;
 /* Each start puts the whole engine into memory once more, so the old one is let go. */
 const stop=()=>{const old=engine.converter;old?.worker?.terminate();for(const url of [old?.options?.sofficeWasm,old?.options?.sofficeData])if(String(url).startsWith('blob:'))URL.revokeObjectURL(url);engine.converter=null;engine.initialized=false;engine.initializing=false};
 /* Decides after a failed try whether another one makes sense. */
 const again=(e,tries)=>{if(e===STALLED)return;const said=String(e?.message||'');if(!BROKEN.test(said)&&(UNREADABLE.test(said)||tries>1))throw e;stop()};
 // Runs one step. Every beat() restarts the clock.
 const within=(seconds,step)=>new Promise((resolve,reject)=>{
  let clock;const beat=()=>{clearTimeout(clock);clock=setTimeout(()=>{if(!engine.converter)return beat();stop();reject(STALLED)},seconds*1000)};
  beat();step(beat).then(resolve,reject).finally(()=>clearTimeout(clock));
 });
 const gaveUp=()=>Error('The converter stopped working. Close other apps or tabs and try again.');
 /* While the engine starts there is no document yet, so every error is worth another try. */
 const ready=async(progress)=>{
  let last;for(const [i,wait] of START_WAIT.entries()){
   try{
    await within(wait,beat=>start(p=>{beat();progress?.(p)}));
    await within(TRIAL_WAIT[i],()=>engine.converter.convert(Uint8Array.from(atob(TRIAL),c=>c.charCodeAt(0)),{outputFormat:'pdf',inputFormat:'docx'},'trial.docx'));return
   }catch(e){last=e;if(e!==STALLED)stop()}
  }
  throw last===STALLED||BROKEN.test(last?.message||'')?gaveUp():last;
 };
 engine.initialize=progress=>{
  if(!busy&&engine.initialized)return Promise.resolve();
  return busy??=ready(progress).finally(()=>{busy=null});
 };
 engine.convertToPdf=async file=>{
  let tries=0;for(const wait of CONVERT_WAIT){
   await engine.initialize();
   try{return await within(wait+PER_MB*file.size/1048576,()=>convert(file))}catch(e){again(e,++tries)}
  }
  throw gaveUp();
 };
 return engine;
}
