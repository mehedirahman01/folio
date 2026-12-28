/* Page detection, flattening and scan filters. Runs on the device, in plain JavaScript.
   Corners are always returned as [top-left, top-right, bottom-right, bottom-left] in 0..1. */
const fullQuad=()=>[[0,0],[1,0],[1,1],[0,1]];
function quadArea(q){return Math.abs(q.reduce((sum,p,i)=>sum+p[0]*q[(i+1)%4][1]-p[1]*q[(i+1)%4][0],0))/2}
function validQuad(q){
 if(!q||q.length!==4||quadArea(q)<.025)return false;
 return q.every((a,i)=>{const b=q[(i+1)%4],c=q[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>0})
}
const isFullQuad=q=>!q||q.every(([x,y],i)=>Math.abs(x-fullQuad()[i][0])<.004&&Math.abs(y-fullQuad()[i][1])<.004);
function shrunk(source,side){
 const sw=source.videoWidth||source.width,sh=source.videoHeight||source.height,scale=Math.min(1,side/Math.max(sw,sh)),w=Math.max(8,Math.round(sw*scale)),h=Math.max(8,Math.round(sh*scale));
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(source,0,0,w,h);return {w,h,data:x.getImageData(0,0,w,h).data}
}
/* Running maximum (or minimum) over a square window: fills in text so only the page outline is left. */
function spread(a,w,h,r,sign){
 const pass=(src,n,m,at)=>{const out=new Float32Array(src.length),q=new Int32Array(m+2*r+1);
  for(let k=0;k<n;k++){let head=0,tail=0;for(let i=0;i<m+r;i++){if(i<m){const v=src[at(k,i)]*sign;while(tail>head&&src[at(k,q[tail-1])]*sign<=v)tail--;q[tail++]=i}const o=i-r;if(o>=0){while(q[head]<o-r)head++;out[at(k,o)]=src[at(k,q[head])]}}}return out};
 return pass(pass(a,h,w,(k,i)=>k*w+i),w,h,(k,i)=>i*w+k)
}
function gradients({w,h,data},close){
 const gx=new Float32Array(w*h),gy=new Float32Array(w*h),mag=new Float32Array(w*h);
 for(let c=0;c<3;c++){
  let a=new Float32Array(w*h);for(let i=0;i<a.length;i++)a[i]=data[i*4+c];
  if(close)a=spread(spread(a,w,h,close,1),w,h,close,-1);
  const b=new Float32Array(a);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;b[i]=(a[i-w-1]+2*a[i-w]+a[i-w+1]+2*a[i-1]+4*a[i]+2*a[i+1]+a[i+w-1]+2*a[i+w]+a[i+w+1])/16}
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,p=(b[i-w+1]+2*b[i+1]+b[i+w+1]-b[i-w-1]-2*b[i-1]-b[i+w-1])/4,q=(b[i+w-1]+2*b[i+w]+b[i+w+1]-b[i-w-1]-2*b[i-w]-b[i-w+1])/4,m=Math.hypot(p,q);if(m>mag[i]){mag[i]=m;gx[i]=p;gy[i]=q}}
 }
 return {gx,gy,mag}
}
/* A line is [nx,ny,d]: nx*x+ny*y=d, with the normal pointing into the (brighter) page. */
const crossLines=(a,b)=>{const det=a[0]*b[1]-a[1]*b[0];return Math.abs(det)<1e-6?null:[(a[2]*b[1]-a[1]*b[2])/det,(a[0]*b[2]-a[2]*b[0])/det]};
function strongLines({gx,gy,mag},w,h,count){
 const T=180,R=Math.ceil(Math.hypot(w,h)),votes=new Float32Array(T*(2*R+1)),cos=[],sin=[];for(let t=0;t<T;t++){cos.push(Math.cos(t*Math.PI/90));sin.push(Math.sin(t*Math.PI/90))}
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const i=y*w+x,m=mag[i];if(m<7)continue;
  const ax=Math.abs(gx[i])>Math.abs(gy[i])?1:w;if(m<mag[i-ax]||m<mag[i+ax])continue; // keep ridge pixels only
  const t0=Math.round(Math.atan2(gy[i],gx[i])*90/Math.PI),v=Math.min(m,40)**.6;for(let k=-4;k<=4;k++){const t=(t0+k+T)%T;votes[t*(2*R+1)+Math.round(x*cos[t]+y*sin[t])+R]+=v}}
 const S=2*R+1,smooth=new Float32Array(votes.length);for(let t=0;t<T;t++)for(let r=1;r<S-1;r++){const i=t*S+r;smooth[i]=votes[i]+.6*(votes[i-1]+votes[i+1])}
 const lines=[];for(let n=0;n<count;n++){let best=0,at=-1;for(let i=0;i<smooth.length;i++)if(smooth[i]>best){best=smooth[i];at=i}if(best<60)break;
  const t=Math.floor(at/S),r=at%S-R;lines.push([cos[t],sin[t],r]);for(let k=-5;k<=5;k++)for(let j=-6;j<=6;j++){const q=r+R+j;if(q>=0&&q<S)smooth[((t+k+T)%T)*S+q]=0}}
 return lines
}
/* The edge of a hard shadow looks like the edge of a page. The difference: a shadow darkens all colours about alike,
   and the writing goes on behind it. This tells for a side, 0 to 1, how much it looks like that. */
function shadowTest({w,h,data}){
 const paper=[],ink=new Float32Array(w*h);for(let c=0;c<3;c++){const a=new Float32Array(w*h);for(let i=0;i<a.length;i++)a[i]=data[i*4+c];const p=spread(spread(a,w,h,5,1),w,h,5,-1);paper.push(p);for(let i=0;i<a.length;i++)ink[i]+=(p[i]-a[i])/Math.max(p[i],12)/3}
 const sum=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=ink[y*w+x]>.22?1:0;sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row}}
 const written=(x,y,r=6)=>{const l=x-r,t=y-r,R=x+r+1,B=y+r+1;return (sum[B*(w+1)+R]-sum[t*(w+1)+R]-sum[B*(w+1)+l]+sum[t*(w+1)+l])/((R-l)*(B-t))};
 /* Between two pages of a book the paper gets dark only towards the fold and is bright again on both sides. */
 const fold=(line,a,b)=>{let hits=0,n=0;const light=(x,y)=>{const i=y*w+x;return paper[0][i]+paper[1][i]+paper[2][i]},raw=(x,y)=>{const i=(y*w+x)*4;return data[i]+data[i+1]+data[i+2]};for(let k=1;k<24;k++){const x=a[0]+(b[0]-a[0])*k/24,y=a[1]+(b[1]-a[1])*k/24,v=[-6,1,2,3,20].map(o=>[Math.round(x+line[0]*o),Math.round(y+line[1]*o)]);if(v.some(([u,z])=>u<0||z<0||u>=w||z>=h))continue;
   n++;const out=light(...v[0]),far=light(...v[4]),dark=Math.min(...v.slice(1,4).map(z=>raw(...z)));if(dark<out*.9&&dark<far*.9&&far>out*.7&&far<out*1.4)hits++}return n<8?0:hits/n};
 const shadow=(line,a,b)=>{let inside=0,outside=0,n=0,even=0;for(let k=1;k<24;k++){const x=a[0]+(b[0]-a[0])*k/24,y=a[1]+(b[1]-a[1])*k/24,at=o=>[Math.round(x+line[0]*o),Math.round(y+line[1]*o)],p=at(13),q=at(-13);if([p,q].some(([u,v])=>u<6||v<6||u>w-7||v>h-7))continue;
   n++;inside+=written(...p);outside+=written(...q);const [u,v]=[at(5),at(-5)].map(z=>z[1]*w+z[0]),r=paper.map(c=>c[v]/Math.max(1,c[u])),low=Math.min(...r),top=Math.max(...r);if(low>.1&&top<1.05&&top/low<1.35)even++}
  if(n<6)return 0;return Math.min(1,Math.max(0,Math.min(inside,outside)/n-.04)/.05)*Math.min(1,Math.max(0,even/n-.3)/.3)};
 return {fold,shadow}
}
function sideSupport(g,w,h,line,a,b,reach=2){
 if(line.frame)return .3;const n=36,face=line.fold?-1:1;let sum=0,seen=0;
 for(let k=1;k<n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n;if(x<3||y<3||x>w-4||y>h-4)continue;seen++;
  let best=0;for(let o=-reach;o<=reach;o++){const i=Math.round(y+line[1]*o)*w+Math.round(x+line[0]*o),v=(g.gx[i]*line[0]+g.gy[i]*line[1])*face;if(v>best)best=v}sum+=Math.min(1,best/18)}
 if(seen<n*.25)return .3;const s=sum/seen*(.55+.45*seen/(n-1));if(!g.look)return s;const crease=s<.7||line.fold?Math.min(1,g.look.fold(line,a,b)*1.3):0;return line.fold?Math.max(s*crease,.7*crease):Math.max(.7*crease,s<.3?s:s*(1-.75*g.look.shadow(line,a,b)))
}
function refineQuad(image,q,lines){
 const g=gradients(image,0),{w,h}=image,reach=Math.max(4,Math.round(Math.max(w,h)/110)),fitted=[];
 for(let s=0;s<4;s++){const a=[q[s][0]*(w-1),q[s][1]*(h-1)],b=[q[(s+1)%4][0]*(w-1),q[(s+1)%4][1]*(h-1)],[nx,ny]=lines[s],base=[nx,ny,nx*(a[0]+b[0])/2+ny*(a[1]+b[1])/2];if(lines[s].frame){fitted.push(base);continue}
  let points=[];for(let k=3;k<=77;k++){const x=a[0]+(b[0]-a[0])*k/80,y=a[1]+(b[1]-a[1])*k/80;let best=6,at=null;for(let o=-reach;o<=reach;o++){const px=Math.round(x+nx*o),py=Math.round(y+ny*o);if(px<2||py<2||px>w-3||py>h-3)continue;const i=py*w+px,v=(g.gx[i]*nx+g.gy[i]*ny)*(1-.35*Math.abs(o)/reach);if(v>best){best=v;at=[px,py]}}if(at)points.push(at)}
  let line=base;for(let round=0;round<4&&points.length>=12;round++){
   let mx=0,my=0;for(const p of points){mx+=p[0];my+=p[1]}mx/=points.length;my/=points.length;let xx=0,xy=0,yy=0;for(const p of points){const u=p[0]-mx,v=p[1]-my;xx+=u*u;xy+=u*v;yy+=v*v}
   const t=Math.atan2(2*xy,xx-yy)/2,l=[-Math.sin(t),Math.cos(t)];if(l[0]*nx+l[1]*ny<0){l[0]*=-1;l[1]*=-1}l.push(l[0]*mx+l[1]*my);if(l[0]*nx+l[1]*ny<.985)break;line=l;
   const off=points.map(p=>Math.abs(l[0]*p[0]+l[1]*p[1]-l[2])),limit=Math.max(1.2,[...off].sort((m,n)=>m-n)[Math.floor(off.length*.6)]*2);points=points.filter((_,i)=>off[i]<=limit)}
  fitted.push(line)}
 const out=q.map((p,i)=>{const c=crossLines(fitted[(i+3)%4],fitted[i]);return c&&Math.hypot(c[0]/(w-1)-p[0],c[1]/(h-1)-p[1])<.05?[c[0]/(w-1),c[1]/(h-1)]:p});return validQuad(out)?out:q
}
/* A small neural network (DocCornerNet, run by scanic) says roughly where the page is. It copes with clutter that
   confuses line finding, but it is imprecise and mistakes the margin of lined paper for an edge, so its answers only
   guide detectPage. Asking three times, once mirrored and once with space around the photo, cancels many of its mistakes. */
const PAGE_FINDER='/workspace/page-finder/scanic-mlDetector.js',PAGE_WEIGHTS='/workspace/page-finder/doccornernet_lean.bin';
async function pageHints(source){
 const {detectDocumentMl}=await import(PAGE_FINDER),w=source.videoWidth||source.width,h=source.videoHeight||source.height,hints=[];
 for(const [flip,zoom] of [[false,1],[true,1],[false,.76]]){
  const c=document.createElement('canvas');c.width=c.height=448;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#777';x.fillRect(0,0,448,448);x.imageSmoothingQuality='high';x.translate(224,224);x.scale(flip?-zoom:zoom,zoom);x.drawImage(source,0,0,w,h,-224,-224,448,448);
  const found=await detectDocumentMl(c,{modelUrl:PAGE_WEIGHTS,numThreads:1});if(!found.success)continue;
  const k=found.corners,p=[k.topLeft,k.topRight,k.bottomRight,k.bottomLeft].map(v=>[(v.x/448-.5)/zoom*(flip?-1:1)+.5,(v.y/448-.5)/zoom+.5]),quad=flip?[p[1],p[0],p[3],p[2]]:p;if(validQuad(quad))hints.push(quad)}
 return hints
}
async function findPage(source){let hints=[];try{hints=await pageHints(source)}catch(e){console.warn('Page finder unavailable:',e.message)}return detectPage(source,true,hints)}
/* Finds the page. `sure` is false when the outline is too weak to trust; the full photo is returned then. */
function detectPage(source,refine=true,hints=[]){
 const small=shrunk(source,320),{w,h}=small,g=gradients(small,5),lines=strongLines(g,w,h,16);g.look=shadowTest(small);
 // Between two pages of a book the paper gets dark towards the fold. There the edge that shows best belongs to the other page.
 for(const l of lines.slice(0,8)){const f=[-l[0],-l[1],-l[2]];f.fold=true;lines.push(f)}
 for(const f of [[1,0,0],[-1,0,1-w],[0,1,0],[0,-1,1-h]]){f.frame=true;lines.push(f)}
 for(const q of hints)q.forEach((a,i)=>{const b=q[(i+1)%4],dx=(b[0]-a[0])*(w-1),dy=(b[1]-a[1])*(h-1),n=Math.hypot(dx,dy)||1,l=[-dy/n,dx/n];l.push(l[0]*a[0]*(w-1)+l[1]*a[1]*(h-1));const hug=v=>v<.03?1:v>.97?2:0;if((hug(a[0])&&hug(a[0])===hug(b[0]))||(hug(a[1])&&hug(a[1])===hug(b[1])))return;lines.push(l)}); // the photo's own border is already listed
 // How well a candidate fits the network's best matching answer, corner by corner.
 // An answer counts only as far as its own sides lie on a visible edge.
 const trust=hints.map(t=>{const p=t.map(v=>[v[0]*(w-1),v[1]*(h-1)]),s=p.map((a,i)=>{const b=p[(i+1)%4],n=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return sideSupport(g,w,h,[(a[1]-b[1])/n,(b[0]-a[0])/n],a,b,6)}),own=s.reduce((x,y)=>x+y,0)/4*.6+Math.min(...s)*.4;return Math.max(0,Math.min(1,(own-.35)/.25))});
 const agreement=q=>Math.max(0,...hints.map((t,k)=>trust[k]*q.reduce((sum,p,i)=>sum+Math.exp(-Math.pow(Math.hypot(p[0]-t[i][0],p[1]-t[i][1])/.1,2)),0)/4));
 const angle=l=>Math.atan2(l[1],l[0]),sorted=lines.map(l=>[angle(l),l]).sort((a,b)=>a[0]-b[0]),n=sorted.length,turn=(a,b)=>{let d=b-a;if(d<0)d+=2*Math.PI;return d},ok=d=>d>.85&&d<2.3;let best=null;
 for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){if(!ok(turn(sorted[a][0],sorted[b][0])))continue;for(let c=b+1;c<n;c++){if(!ok(turn(sorted[b][0],sorted[c][0])))continue;for(let d=c+1;d<n;d++){
  if(!ok(turn(sorted[c][0],sorted[d][0]))||!ok(turn(sorted[d][0],sorted[a][0])))continue;const L=[sorted[a][1],sorted[b][1],sorted[c][1],sorted[d][1]];if(L.filter(x=>x.frame).length>2||L.filter(x=>x.fold).length>1)continue;
  // Side i runs from corner i to corner i+1; corner i is where side i-1 meets side i.
  const P=L.map((l,i)=>crossLines(L[(i+3)%4],l));if(P.some(p=>!p||p[0]<-w*.06||p[1]<-h*.06||p[0]>w*1.06||p[1]>h*1.06))continue;
  const q=P.map(p=>[p[0]/(w-1),p[1]/(h-1)]);if(!validQuad(q))continue;const area=quadArea(q);if(area<.07)continue;
  const s=L.map((l,i)=>sideSupport(g,w,h,l,P[i],P[(i+1)%4])),outline=(s.reduce((x,y)=>x+y,0)/4*.6+Math.min(...s)*.4)*(.7+.3*Math.sqrt(area));if(best&&outline+.35<=best.score)continue;
  let first=0;q.forEach((p,i)=>{if(p[0]+p[1]<q[first][0]+q[first][1])first=i});const score=outline+.35*(hints.length?agreement(q.map((_,i)=>q[(i+first)%4])):0);if(!best||score>best.score)best={score,q,L}}}}
 if(!best||best.score<.36)return {quad:fullQuad(),sure:false,score:best?.score||0};
 let shift=0;best.q.forEach((p,i)=>{if(p[0]+p[1]<best.q[shift][0]+best.q[shift][1])shift=i});const roll=a=>a.map((_,i)=>a[(i+shift)%4]);let quad=roll(best.q);const L=roll(best.L);
 if(refine)quad=refineQuad(shrunk(source,1200),quad,L);
 return {quad:quad.map(p=>p.map(v=>Math.max(0,Math.min(1,v)))),sure:true,score:best.score}
}
function solve8(a){
 for(let k=0;k<8;k++){let pivot=k;for(let i=k+1;i<8;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;[a[k],a[pivot]]=[a[pivot],a[k]];const div=a[k][k];if(Math.abs(div)<1e-10)throw Error('Invalid corner placement');for(let j=k;j<=8;j++)a[k][j]/=div;for(let i=0;i<8;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=8;j++)a[i][j]-=f*a[k][j]}}
 return a.map(row=>row[8])
}
/* A page photographed at an angle looks shorter than it is. Recover its true width/height from the perspective
   (Zhang & He, 2003), assuming a phone lens when the photo itself gives no usable estimate. */
function pageRatio(p,w,h,seen){
 const [a,b,d,c]=p.map(([x,y])=>[x-w/2,y-h/2,1]),cross=(m,n)=>[m[1]*n[2]-m[2]*n[1],m[2]*n[0]-m[0]*n[2],m[0]*n[1]-m[1]*n[0]],dot=(m,n)=>m[0]*n[0]+m[1]*n[1]+m[2]*n[2],long=Math.max(w,h);
 const k2=dot(cross(a,d),c)/dot(cross(b,d),c),k3=dot(cross(a,d),b)/dot(cross(c,d),b),n2=b.map((v,i)=>k2*v-a[i]),n3=c.map((v,i)=>k3*v-a[i]);
 let f=Math.sqrt(-(n2[0]*n3[0]+n2[1]*n3[1])/(n2[2]*n3[2]));if(!(f>.55*long&&f<1.5*long))f=.76*long;
 const len=n=>(n[0]*n[0]+n[1]*n[1])/(f*f)+n[2]*n[2],ratio=Math.sqrt(len(n2)/len(n3));return ratio>seen*.55&&ratio<seen*1.8?ratio:seen
}
/* Cuts the page out of the photo and flattens it. */
function warpPage(source,q,side=3000){
 const trim=.003; // half a millimetre, so that no rim of the desk stays at the border
 if(!validQuad(q))throw Error('Arrange the four corners around the page in order.');
 const image=shrunk(source,4000),{w:sw,h:sh,data}=image,p=q.map(([x,y])=>[x*(sw-1),y*(sh-1)]),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 let w=Math.max(dist(p[0],p[1]),dist(p[3],p[2])),h=Math.max(dist(p[0],p[3]),dist(p[1],p[2]));const real=pageRatio(p,sw,sh,w/h);if(real>w/h)w=h*real;else h=w/real;const factor=Math.min(1,side/Math.max(w,h));w=Math.max(2,Math.round(w*factor));h=Math.max(2,Math.round(h*factor));
 const m=[];[[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{const [x,y]=p[i];m.push([u,v,1,0,0,0,-u*x,-v*x,x],[0,0,0,u,v,1,-u*y,-v*y,y])});const a=solve8(m);
 const out=document.createElement('canvas');out.width=w;out.height=h;const c=out.getContext('2d',{willReadFrequently:true}),result=c.createImageData(w,h),t=result.data;
 for(let y=0;y<h;y++){const v=trim+y/(h-1)*(1-2*trim);for(let x=0;x<w;x++){const u=trim+x/(w-1)*(1-2*trim),d=a[6]*u+a[7]*v+1,px=Math.max(0,Math.min(sw-1.001,(a[0]*u+a[1]*v+a[2])/d)),py=Math.max(0,Math.min(sh-1.001,(a[3]*u+a[4]*v+a[5])/d)),x0=px|0,y0=py|0,fx=px-x0,fy=py-y0,s=(y0*sw+x0)*4,b=s+sw*4,i=(y*w+x)*4,k0=(1-fx)*(1-fy),k1=fx*(1-fy),k2=(1-fx)*fy,k3=fx*fy;
  t[i]=data[s]*k0+data[s+4]*k1+data[b]*k2+data[b+4]*k3;t[i+1]=data[s+1]*k0+data[s+5]*k1+data[b+1]*k2+data[b+5]*k3;t[i+2]=data[s+2]*k0+data[s+6]*k1+data[b+2]*k2+data[b+6]*k3;t[i+3]=255}}
 c.putImageData(result,0,0);return out
}
/* A page that is not flat, such as one in an open book, stays wavy when only its corners are pulled straight. The lines of
   writing show how the paper bends: their slope is measured in many places, a smooth surface is laid through it, and the page
   is evened out along it. Without enough writing, or when the page is flat already, nothing is changed. */
function pageSlopes(canvas){
 const small=shrunk(canvas,1000),{w,h,data}=small,a=new Float32Array(w*h),found=[];for(let i=0;i<a.length;i++)a[i]=.3*data[i*4]+.59*data[i*4+1]+.11*data[i*4+2];
 const paper=spread(spread(a,w,h,9,1),w,h,9,-1),ink=new Float32Array(w*h);for(let i=0;i<a.length;i++){const v=(paper[i]-a[i])/Math.max(20,paper[i]);ink[i]=v>.14?Math.min(v,.5):0}
 const cw=Math.round(w/5),ch=Math.round(h/9),T=26;
 for(let row=0;row<17;row++)for(let col=0;col<13;col++){
  const x0=Math.round((w-cw)*col/12),y0=Math.round((h-ch)*row/16),pts=[];let left=cw,right=0;for(let y=y0;y<y0+ch;y+=1)for(let x=x0;x<x0+cw;x+=2){const v=ink[y*w+x];if(v){pts.push(x-x0-cw/2,y-y0,v);if(x-x0<left)left=x-x0;if(x-x0>right)right=x-x0}}
  if(pts.length<3*cw*ch*.012||pts.length>3*cw*ch*.2||right-left<cw*.55)continue;const score=[];
  for(let t=-T;t<=T;t++){const k=t/100,p=new Float32Array(ch+cw);for(let i=0;i<pts.length;i+=3)p[Math.round(pts[i+1]-k*pts[i]+cw/2)]+=pts[i+2];let s=0;for(let i=1;i<p.length;i++)s+=(p[i]-p[i-1])**2;score.push(s)}
  let at=0;score.forEach((s,i)=>{if(s>score[at])at=i});if(at<2||at>2*T-2)continue;const mid=[...score].sort((m,n)=>m-n)[T],[l,c,r]=[score[at-1],score[at],score[at+1]],sure=c/mid-1;if(sure<.35)continue;
  found.push([(x0+cw/2)/w,(y0+ch/2)/h,(at-T+(l-r)/(2*(l-2*c+r)||1))/100,Math.min(2,sure)])
 }
 return found.map(f=>[f[0],f[1],f[2]*w/h,f[3]]) // slope as part of the height for the whole width
}
function bendOf(found){
 if(found.length<18)return null;const cols=new Set(found.map(f=>Math.round(f[0]*12)));if(cols.size<6)return null;
 const terms=(x,y)=>{const u=2*x-1,v=2*y-1,p=[1,u,1.5*u*u-.5,2.5*u**3-1.5*u];return [...p,...p.map(q=>q*v)]},N=8;let trust=found.map(f=>f[3]),k=null;
 for(let round=0;round<8;round++){const A=Array.from({length:N},(_,i)=>{const r=new Array(N+1).fill(0);r[i]=[.02,.3,.5,1.2,.6,1,2,3][i];return r});found.forEach(([x,y,s],n)=>{const t=terms(x,y);for(let i=0;i<N;i++){for(let j=0;j<N;j++)A[i][j]+=trust[n]*t[i]*t[j];A[i][N]+=trust[n]*t[i]*s}});k=solve8(A);
  const off=found.map(([x,y,s])=>Math.abs(terms(x,y).reduce((z,t,i)=>z+t*k[i],0)-s)),limit=Math.max(.012,[...off].sort((a,b)=>a-b)[off.length>>1]*2);trust=found.map((f,n)=>f[3]/(1+(off[n]/limit)**4))}
 const slope=(x,y)=>terms(Math.max(0,Math.min(1,x)),Math.max(0,Math.min(1,y))).reduce((z,t,i)=>z+t*k[i],0),good=found.filter(([x,y,s])=>Math.abs(slope(x,y)-s)<.02).length;
 return good<found.length*.5||good<14?null:slope
}
const pageBend=canvas=>{const slope=bendOf(pageSlopes(canvas));return slope&&bendPaths(slope).most>=.006?slope:null};
function bendPaths(slope){
 const G=48,half=G/2,path=y=>{const p=new Float32Array(G+1);p[half]=y;for(const d of [1,-1])for(let i=half,v=y;d>0?i<G:i>0;i+=d){const m=v+d*slope(i/G,v)/G/2;v+=d*slope((i+d/2)/G,m)/G;p[i+d]=v}return p};
 return {G,path,most:Math.max(...[.1,.5,.9].map(y=>{const p=path(y);return Math.max(...p)-Math.min(...p)}))}
}
function evenPage(canvas,slope){
 if(!slope)return canvas;const {G,path}=bendPaths(slope);
 // The new page is as tall as it takes to keep every corner of the old one.
 let top=0,bottom=1;while(top>-.15&&Math.max(...path(top))>.001)top-=.004;while(bottom<1.15&&Math.min(...path(bottom))<.999)bottom+=.004;
 const w=canvas.width,h=canvas.height,H=Math.round(h*(bottom-top)),x=canvas.getContext('2d',{willReadFrequently:true}),data=x.getImageData(0,0,w,h).data,out=document.createElement('canvas');out.width=w;out.height=H;const c=out.getContext('2d',{willReadFrequently:true}),image=c.createImageData(w,H),t=image.data,R=64,paths=Array.from({length:R+1},(_,i)=>path(top+(bottom-top)*i/R)),inset=Math.round(h*.004);
 for(let v=0;v<H;v++){const r=Math.min(R-1e-6,v/(H-1)*R),r0=r|0,fr=r-r0,p=paths[r0],q=paths[r0+1];
  for(let u=0;u<w;u++){const g=Math.min(G-1e-6,u/(w-1)*G),g0=g|0,fg=g-g0,y=((p[g0]*(1-fg)+p[g0+1]*fg)*(1-fr)+(q[g0]*(1-fg)+q[g0+1]*fg)*fr)*(h-1),yy=y<0?inset:y>h-1?h-1-inset:y,y0=Math.min(h-2,yy|0),fy=yy-y0,a=(y0*w+u)*4,b=a+w*4,i=(v*w+u)*4;t[i]=data[a]*(1-fy)+data[b]*fy;t[i+1]=data[a+1]*(1-fy)+data[b+1]*fy;t[i+2]=data[a+2]*(1-fy)+data[b+2]*fy;t[i+3]=255}}
 c.putImageData(image,0,0);canvas.width=canvas.height=1;return out
}
const SCAN_FILTERS=[['auto','Auto'],['bw','Black & white'],['gray','Grayscale'],['none','Original']];
/* Estimates how the paper itself is lit, then divides that out: shadows and colour casts go, ink stays. */
function applyFilter(canvas,mode){
 if(!mode||mode==='none')return canvas;
 const w=canvas.width,h=canvas.height,c=canvas.getContext('2d',{willReadFrequently:true}),small=shrunk(canvas,640),n=small.w*small.h,r=Math.max(4,Math.round(Math.max(small.w,small.h)/34)),soft=2,light=[];
 const paper=[],raw=[0,1,2].map(k=>{let a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=small.data[i*4+k];a=spread(spread(a,small.w,small.h,r,1),small.w,small.h,r,-1);paper.push(Math.max(1,[...a].sort((x,y)=>x-y)[Math.floor(n*.9)]));return a});
 // A shadow darkens all colours alike. Where one colour drops far more than another, it is ink such as a tinted table row, so keep it.
 for(let i=0;i<n;i++){const p=raw.map((a,k)=>a[i]/paper[k]),top=Math.max(...p),own=Math.max(0,Math.min(1,(Math.min(...p)/top-.8)/.1));for(let k=0;k<3;k++)raw[k][i]=paper[k]*Math.max(.32,p[k]*own+top*(1-own))} // Below .32 it is a photo or a black area, not shadow.
 const blur=(src,cols,rows,at)=>{const out=new Float32Array(n);for(let q=0;q<rows;q++){let sum=0,count=0;for(let i=-soft;i<cols;i++){if(i+soft<cols){sum+=src[at(q,i+soft)];count++}if(i-soft-1>=0){sum-=src[at(q,i-soft-1)];count--}if(i>=0)out[at(q,i)]=sum/count}}return out};
 for(const a of raw)light.push(blur(blur(a,small.w,small.h,(q,i)=>q*small.w+i),small.h,small.w,(q,i)=>i*small.w+q));
 const image=c.getImageData(0,0,w,h),d=image.data,col=new Int32Array(w),mix=new Float32Array(w);for(let x=0;x<w;x++){const s=Math.min(small.w-1.001,Math.max(0,(x+.5)*small.w/w-.5));col[x]=s|0;mix[x]=s-col[x]}
 for(let y=0;y<h;y++){const s=Math.min(small.h-1.001,Math.max(0,(y+.5)*small.h/h-.5)),y0=(s|0)*small.w,fy=s-(s|0);
  for(let x=0;x<w;x++){const i=(y*w+x)*4,a=y0+col[x],fx=mix[x],v=[0,0,0];
   for(let k=0;k<3;k++){const L=light[k],bg=(L[a]*(1-fx)+L[a+1]*fx)*(1-fy)+(L[a+small.w]*(1-fx)+L[a+small.w+1]*fx)*fy;v[k]=d[i+k]/Math.max(bg,1)}
   if(mode==='auto'){for(let k=0;k<3;k++){const t=Math.max(0,Math.min(1,(v[k]-.14)/.78));d[i+k]=255*t*(.55+.45*t)}continue}
   const g=.299*v[0]+.587*v[1]+.114*v[2];d[i]=d[i+1]=d[i+2]=255*Math.max(0,Math.min(1,mode==='bw'?(g-.62)/.17:(g-.06)/.9))
  }}
 c.putImageData(image,0,0);return canvas
}
function turnCanvas(canvas,degrees){
 const t=((degrees%360)+360)%360;if(!t)return canvas;const out=document.createElement('canvas');out.width=t%180?canvas.height:canvas.width;out.height=t%180?canvas.width:canvas.height;
 const c=out.getContext('2d',{willReadFrequently:true});c.translate(out.width/2,out.height/2);c.rotate(t*Math.PI/180);c.drawImage(canvas,-canvas.width/2,-canvas.height/2);canvas.width=canvas.height=1;return out
}
