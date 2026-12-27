/* Starts the LibreOffice engine with the Bangla fonts it lacks; without them Bangla comes out as empty boxes.
   They are added here, outside the engine's own files, so nobody has to download the large module again. */
const FONTS=['NotoSansBengali-Regular.ttf','NotoSansBengali-Bold.ttf'];
const addFonts=()=>{
 const engine=self.Module;engine.addRunDependency('folio-fonts');
 Promise.all(FONTS.map(async name=>{const r=await fetch('/fonts/bengali/'+name);if(r.ok)engine.FS.writeFile('/instdir/share/fonts/truetype/'+name,new Uint8Array(await r.arrayBuffer()))}))
  .catch(e=>console.warn('Bangla fonts',e)).finally(()=>engine.removeRunDependency('folio-fonts'))
};
let engine;Object.defineProperty(self,'Module',{configurable:true,get:()=>engine,set(value){engine=value;if(value&&!value.preRun)value.preRun=[addFonts]}});
importScripts('/libreoffice-wasm/browser.worker.global.js');
