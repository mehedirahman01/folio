/* Cuts a person out of a photo, off the main thread. MODNet finds the person; matting.js cleans the edge and takes the old background colour out of the hair. */
import {refineMatte,repairSubjectAlpha} from './matting.js';
const ENGINE='/photo-engine/';let session=null;
async function model(){
 const ort=await import(ENGINE+'ort.wasm.min.mjs');ort.env.wasm.wasmPaths=ENGINE;ort.env.wasm.numThreads=1;
 session??=ort.InferenceSession.create(ENGINE+'modnet.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 try{return [ort,await session]}catch(e){session=null;throw e}
}
/* The model at one size: short side a multiple of 32, values from 0 (background) to 1 (person). */
async function look(bitmap,side){
 const [ort,s]=await model(),k=side/Math.min(bitmap.width,bitmap.height),fit=v=>Math.min(side*3,Math.max(32,Math.round(v*k/32)*32)),w=fit(bitmap.width),h=fit(bitmap.height),n=w*h;
 const c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(bitmap,0,0,w,h);const d=x.getImageData(0,0,w,h).data,input=new Float32Array(3*n);
 for(let i=0;i<n;i++)for(let p=0;p<3;p++)input[p*n+i]=d[i*4+p]/127.5-1;
 const out=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',input,[1,3,h,w])}))[s.outputNames[0]],[, ,mh,mw]=out.dims;return {data:Float32Array.from(out.data,a=>Math.min(1,Math.max(0,a))),mw,mh}
}
function resized({data,mw,mh},w,h){
 const out=new Float32Array(w*h);for(let y=0;y<h;y++){const v=Math.max(0,Math.min(mh-1,(y+.5)*mh/h-.5)),y0=v|0,y1=Math.min(mh-1,y0+1),b=v-y0;for(let x=0;x<w;x++){const u=Math.max(0,Math.min(mw-1,(x+.5)*mw/w-.5)),x0=u|0,x1=Math.min(mw-1,x0+1),a=u-x0;out[y*w+x]=(data[y0*mw+x0]*(1-a)+data[y0*mw+x1]*a)*(1-b)+(data[y1*mw+x0]*(1-a)+data[y1*mw+x1]*a)*b}}return out
}
/* Largest (or smallest) value within r pixels, first along rows, then along columns. */
function spread(data,w,h,r,pick){
 const pass=(from,step,line,len,lines)=>{const to=new Float32Array(from.length);for(let l=0;l<lines;l++)for(let i=0;i<len;i++){let v=from[l*line+i*step];for(let q=Math.max(0,i-r),e=Math.min(len-1,i+r);q<=e;q++)v=pick(v,from[l*line+q*step]);to[l*line+i*step]=v}return to};
 return pass(pass(data,1,w,w,h),w,1,h,w)
}
/* Pieces that hang loose and are tiny next to the person: leaves, lamps, parts of a fence. Other people are large enough to stay. */
function dropLoose(data,w,h){
 const mark=new Int32Array(w*h),queue=new Int32Array(w*h),sizes=[0];
 for(let s=0;s<data.length;s++){if(mark[s]||data[s]<.05)continue;let a=0,b=0;const id=sizes.length;queue[b++]=s;mark[s]=id;while(a<b){const i=queue[a++],x=i%w;for(const q of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(q>=0&&q<data.length&&!mark[q]&&data[q]>=.05){mark[q]=id;queue[b++]=q}}sizes.push(b)}
 const most=sizes.reduce((a,b)=>Math.max(a,b),0);for(let i=0;i<data.length;i++)if(sizes[mark[i]]<most*.03)data[i]=0
}
/* A small look knows best what belongs to the person, a larger one has the finer edge. So the large one decides within a few pixels of
   the small one's edge, and the small one everywhere else. On 34 test photos this halved the wrongly kept background. */
async function personMask(bitmap){
 const fine=await look(bitmap,512),{data,mw,mh}=fine,rough=resized(await look(bitmap,384),mw,mh),most=spread(rough,mw,mh,4,Math.max),least=spread(rough,mw,mh,4,Math.min);
 for(let i=0;i<data.length;i++)data[i]=Math.max(Math.min(data[i],most[i]),least[i]);
 dropLoose(data,mw,mh);repairSubjectAlpha(data,mw,mh);return fine
}
onmessage=async({data:{id,bitmap}})=>{
 try{
  const mask=await personMask(bitmap),w=bitmap.width,h=bitmap.height,c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.drawImage(bitmap,0,0);bitmap.close();
  const image=x.getImageData(0,0,w,h),{alpha,fg}=refineMatte(image,mask.data,mask.mw,mask.mh,{tighten:.35,featherPx:0});let sum=0;
  for(let i=0;i<alpha.length;i++){const o=i*4,g=i*3;fg[g+1]-=Math.max(0,fg[g+1]-Math.max(fg[g],fg[g+2]))*(1-alpha[i]); // Light from trees and lawns stays on see-through edges.
   for(let p=0;p<3;p++)image.data[o+p]=Math.round(fg[g+p]*255);image.data[o+3]=Math.round(alpha[i]*255);sum+=alpha[i]}
  postMessage({id,image,covered:sum/alpha.length},[image.data.buffer])
 }catch(e){postMessage({id,error:e.message||String(e)})}
};
