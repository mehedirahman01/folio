/* Cuts a person out of a photo, off the main thread. MODNet finds the person; matting.js cleans the edge and takes the old background colour out of the hair. */
import {refineMatte,repairSubjectAlpha} from './matting.js';
const ENGINE='/photo-engine/';let session=null;
async function model(){
 const ort=await import(ENGINE+'ort.wasm.min.mjs');ort.env.wasm.wasmPaths=ENGINE;ort.env.wasm.numThreads=1;
 session??=ort.InferenceSession.create(ENGINE+'modnet.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 try{return [ort,await session]}catch(e){session=null;throw e}
}
/* The model works at 512 on the short side, with both sides a multiple of 32. */
async function personMask(bitmap){
 const [ort,s]=await model(),k=512/Math.min(bitmap.width,bitmap.height),fit=v=>Math.min(1536,Math.max(32,Math.round(v*k/32)*32)),w=fit(bitmap.width),h=fit(bitmap.height),n=w*h;
 const c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(bitmap,0,0,w,h);const d=x.getImageData(0,0,w,h).data,input=new Float32Array(3*n);
 for(let i=0;i<n;i++)for(let p=0;p<3;p++)input[p*n+i]=d[i*4+p]/127.5-1;
 const out=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',input,[1,3,h,w])}))[s.outputNames[0]],[, ,mh,mw]=out.dims,data=Float32Array.from(out.data,a=>Math.min(1,Math.max(0,a)));
 repairSubjectAlpha(data,mw,mh);return {data,mw,mh}
}
onmessage=async({data:{id,bitmap}})=>{
 try{
  const mask=await personMask(bitmap),w=bitmap.width,h=bitmap.height,c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.drawImage(bitmap,0,0);bitmap.close();
  const image=x.getImageData(0,0,w,h),{alpha,fg}=refineMatte(image,mask.data,mask.mw,mask.mh,{tighten:.35,featherPx:0});let sum=0;
  for(let i=0;i<alpha.length;i++){const o=i*4;for(let p=0;p<3;p++)image.data[o+p]=Math.round(fg[i*3+p]*255);image.data[o+3]=Math.round(alpha[i]*255);sum+=alpha[i]}
  postMessage({id,image,covered:sum/alpha.length},[image.data.buffer])
 }catch(e){postMessage({id,error:e.message||String(e)})}
};
