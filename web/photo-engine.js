/* Photo work without any page elements: finding the face, cutting out the person, drawing, checking and writing files. Runs on the device (see tools/photo_engine.py). */
const PHOTO_ENGINE='/photo-engine/';
/* Head sizes are from the top of the hair to the chin. Every rule names where it comes from; people must still ask the office that takes the photo. */
const PHOTO_TYPES=[
 {id:'europe',name:'European biometric photo',short:'biometric-photo',note:'35 × 45 mm. Visas, residence permits, IDs and licences in Germany and the EU',sizes:[['35 × 45 mm',35,45,'mm',{head:[32,36],aim:34,gap:4}]],back:'#f2f2f2',
  hint:'Germany: passports and ID cards only accept photos sent digitally by a photo studio or taken at the office. A photo made here is still useful for many other applications.',source:['German rules for photos','https://www.berlin.de/einwanderung/_assets/fotomustertafel.pdf']},
 {id:'india',name:'Indian visa photo',short:'indian-visa-photo',note:'2 × 2 inch square on white, ready for the online form',sizes:[['2 × 2 inch (51 × 51 mm)',50.8,50.8,'mm',{head:[25,35],aim:32,eyes:30,eyeBand:[28.5,34]}]],back:'#ffffff',maxKB:300,
  hint:'The online form takes a square JPEG between 10 and 300 KB. India asks for an unedited photo, so stand in front of a white wall if you can.',source:['Indian visa website','https://indianvisaonline.gov.in/visa/VSS_IMAGE.pdf']},
 {id:'bangladesh',name:'Bangladesh passport size photo',short:'bangladesh-photo',note:'For application forms, passports, visas, schools and jobs',back:'#ffffff',sizes:[
  ['45 × 55 mm, passport form',45,55,'mm',{head:[31,38],aim:34,gap:9}],['40 × 50 mm, larger passport size',40,50,'mm',{head:[30,37],aim:34,gap:5}],['35 × 45 mm, visa and common forms',35,45,'mm',{head:[31,36],aim:34,gap:4}],['25 × 30 mm, children',25,30,'mm',{head:[19,24],aim:22,gap:2.5}],['20 × 25 mm, stamp size',20,25,'mm',{head:[15,19.5],aim:18,gap:2.5}]],
  hint:'Offices in Bangladesh ask for different sizes, so check your form. For an e-passport the photo is taken at the appointment.',source:['Bangladesh passport office','http://www.passport.gov.bd/']},
 {id:'custom',name:'Custom size',short:'photo',note:'Your own width, height and head size',back:'#ffffff',sizes:[]}
];
const PHOTO_BACKS=[['#ffffff','White'],['#f2f2f2','Off-white'],['#dcdfe3','Light grey'],['#cfe2f3','Light blue'],['#2f6db3','Blue'],['#c8313a','Red']];
let photoFaces=null,photoWorker=null,photoJobs=new Map(),photoJob=0;
async function photoReady(){return !!(await catalog()).packs.photo}
/* Cuts out the person in one part of the picture. Gives back a picture with a see-through background and where it belongs. */
function photoCutout(source,area){
 const k=Math.min(1,1600/Math.max(area.w,area.h)),c=el('canvas');c.width=Math.max(1,Math.round(area.w*k));c.height=Math.max(1,Math.round(area.h*k));
 const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(source,area.x,area.y,area.w,area.h,0,0,c.width,c.height);
 if(!photoWorker){photoWorker=new Worker('/workspace/photo/worker.js',{type:'module'});photoWorker.onmessage=({data})=>{const j=photoJobs.get(data.id);photoJobs.delete(data.id);if(j)data.error?j.reject(Error(data.error)):j.resolve(data)};photoWorker.onerror=()=>{for(const j of photoJobs.values())j.reject(Error('The photo engine could not start. Check your connection and try again.'));photoJobs.clear();photoWorker=null}}
 return createImageBitmap(c).then(bitmap=>new Promise((resolve,reject)=>{const id=++photoJob;photoJobs.set(id,{resolve,reject});photoWorker.postMessage({id,bitmap},[bitmap])})).then(({image,covered})=>{c.getContext('2d').putImageData(image,0,0);return {canvas:c,...area,covered}})
}
async function photoFaceFinder(){
 photoFaces??=(async()=>{const {FaceLandmarker}=await import(PHOTO_ENGINE+'vision_bundle.mjs');return FaceLandmarker.createFromOptions({wasmLoaderPath:PHOTO_ENGINE+'vision_wasm_internal.js',wasmBinaryPath:PHOTO_ENGINE+'vision_wasm_internal.wasm'},{canvas:el('canvas'),baseOptions:{modelAssetPath:PHOTO_ENGINE+'face_landmarker.task'},runningMode:'IMAGE',numFaces:3,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true})})();
 try{return await photoFaces}catch(e){photoFaces=null;throw e}
}
/* Largest face: eyes, chin, tilt, direction and expression, in pixels of the source picture. */
async function photoFace(source){
 const k=Math.min(1,1280/Math.max(source.width,source.height)),c=el('canvas');c.width=Math.round(source.width*k);c.height=Math.round(source.height*k);const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(source,0,0,c.width,c.height);
 const r=(await photoFaceFinder()).detect(c);if(!r.faceLandmarks.length)return null;
 const width=p=>Math.max(...p.map(q=>q.x))-Math.min(...p.map(q=>q.x)),sizes=r.faceLandmarks.map(width),n=sizes.indexOf(Math.max(...sizes)),p=r.faceLandmarks[n],at=(...ids)=>({x:ids.reduce((s,i)=>s+p[i].x,0)/ids.length*c.width/k,y:ids.reduce((s,i)=>s+p[i].y,0)/ids.length*c.height/k});
 const a=at(33,133),b=at(362,263),[l,right]=a.x<b.x?[a,b]:[b,a],m=r.facialTransformationMatrixes?.[n]?.data,shape=name=>r.faceBlendshapes?.[n]?.categories.find(s=>s.categoryName===name)?.score||0,deg=180/Math.PI;
 const span=width(p)*c.width,light=q=>{const s=Math.max(2,Math.round(span*.06)),d=x.getImageData(Math.max(0,Math.round(q.x*k-s)),Math.max(0,Math.round(q.y*k-s)),2*s,2*s).data;let v=0;for(let i=0;i<d.length;i+=4)v+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];return v/(d.length/4)};
 const up=at(10),chin=at(152),turned=(q,o,t)=>({x:(q.x-o.x)*Math.cos(t)+(q.y-o.y)*Math.sin(t),y:-(q.x-o.x)*Math.sin(t)+(q.y-o.y)*Math.cos(t)}),roll=Math.atan2(right.y-l.y,right.x-l.x),eyes=at(468,473),side=[turned(at(234),eyes,roll).x,turned(at(454),eyes,roll).x];
 return {count:sizes.filter(s=>s>sizes[n]*.45).length,eyes,roll,down:turned(chin,eyes,roll).y,forehead:-turned(up,eyes,roll).y,middle:(side[0]+side[1])/4,width:span/k,yaw:m?Math.atan2(m[8],m[10])*deg:0,pitch:m?Math.atan2(m[9],m[10])*deg:0,blink:Math.max(shape('eyeBlinkLeft'),shape('eyeBlinkRight')),jaw:shape('jawOpen'),smile:(shape('mouthSmileLeft')+shape('mouthSmileRight'))/2,cheeks:[light(at(50)),light(at(280))]}
}
/* Draws the picture around the eyes with level eyes, `span` source pixels wide, and hands back the pixels. */
function photoAround(cut,face,span,side){
 const c=el('canvas');c.width=c.height=side;const x=c.getContext('2d',{willReadFrequently:true}),k=side/span;x.translate(side/2,side/2);x.scale(k,k);x.rotate(-face.roll);x.translate(-face.eyes.x,-face.eyes.y);x.drawImage(cut.canvas,cut.x,cut.y,cut.w,cut.h);return x.getImageData(0,0,side,side).data
}
/* Top of the hair above the eyes. Without a clear outline it is estimated from the forehead. */
function photoCrown(cut,face){
 const guess=face.forehead*1.45,span=face.width*4.4,side=440,d=photoAround(cut,face,span,side),half=Math.round(face.width*.5/span*side),need=Math.max(3,half*.3);let run=0;
 for(let y=0;y<side/2;y++){let n=0;for(let x=side/2-half;x<=side/2+half;x++)if(d[(y*side+x)*4+3]>90)n++;run=n>=need?run+1:0;if(run===3){const up=(side/2-y+2)/side*span;return up>face.forehead*1.02&&up<face.forehead*3.2?up:guess}}
 return guess
}
/* Where the photo must be cut so that the head has the size and place the rule asks for. Lengths are in the unit of the rule. */
function photoPlacement(face,crown,h,rule){
 const head=crown+face.down,tall=head/(rule.aim/h);let eyesFromTop=rule.eyes?1-rule.eyes/h:rule.gap/h+crown/tall;
 eyesFromTop=Math.max(eyesFromTop,.03+crown/tall);const down=(.5-eyesFromTop)*tall,c=Math.cos(face.roll),s=Math.sin(face.roll);
 return {tall,angle:-face.roll,x:face.eyes.x+c*face.middle-s*down,y:face.eyes.y+s*face.middle+c*down}
}
function photoMatrix(place,w,h){return new DOMMatrix().translate(w/2,h/2).scale(h/place.tall).rotate(place.angle*180/Math.PI).translate(-place.x,-place.y)}
/* Every point an office looks at. ok: true, false (fix it) or null (look yourself). */
function photoChecks({face,crown,place,w,h,rule,source,cut,back,out}){
 if(!face)return [['Position',false,'No face was found. Use a photo that shows one person from the front.']];
 const head=(crown+face.down)/place.tall*h,off=(face.eyes.x-place.x)*Math.cos(place.angle)-(face.eyes.y-place.y)*Math.sin(place.angle),centre=(off+face.middle)/(place.tall*w/h),tilt=Math.abs(face.roll+place.angle)*180/Math.PI,mm=v=>Math.round(v*10)/10,list=[],add=(...r)=>list.push(r);
 const eyesUp=(.5-((face.eyes.x-place.x)*Math.sin(place.angle)+(face.eyes.y-place.y)*Math.cos(place.angle))/place.tall)*h,top=h-eyesUp-crown/place.tall*h;
 if(face.count>1)add('Position',false,'More than one person is in the photo.');
 add('Position',head>=rule.head[0]&&head<=rule.head[1],`Head is ${mm(head)} mm high, ${rule.head[0]} to ${rule.head[1]} mm is right.`);
 if(rule.eyeBand)add('Position',eyesUp>=rule.eyeBand[0]&&eyesUp<=rule.eyeBand[1],`Eyes are ${mm(eyesUp)} mm above the lower edge, ${rule.eyeBand[0]} to ${rule.eyeBand[1]} mm is right.`);
 add('Position',top>h*.01,top>h*.01?'The whole head is in the picture.':'The top of the head is cut off.');
 add('Position',Math.abs(centre)<.05,Math.abs(centre)<.05?'Face is in the middle.':'Face is not in the middle.');add('Position',tilt<2.5,tilt<2.5?'Eyes are level.':'Head is tilted. Press “Align automatically”.');
 add('Look',Math.abs(face.yaw)<9&&Math.abs(face.pitch)<16,Math.abs(face.yaw)>=9?'The head is turned to one side. Take the photo again, facing the camera.':Math.abs(face.pitch)>=16?'The chin is too high or too low. Take the photo again with the camera at eye level.':'Facing the camera.');
 add('Look',face.blink<.5,face.blink<.5?'Eyes are open.':'Eyes look closed. Take the photo again.');
 add('Look',face.jaw<.12&&face.smile<.45,face.jaw>=.12?'The mouth is open. Take the photo again with a closed mouth.':face.smile>=.45?'You are smiling. Offices want a neutral face.':'Neutral face, mouth closed.');
 const [a,b]=face.cheeks,uneven=Math.abs(a-b)/Math.max(a,b,1),dark=Math.max(a,b)<45;add('Look',uneven<.3&&!dark,dark?'The face is very dark. Raise the brightness or take the photo in daylight.':uneven<.3?'Light on the face is even.':'One side of the face is darker. Turn towards a window and take it again.');
 const inverse=photoMatrix(place,w,h).inverse(),outside=[[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>inverse.transformPoint({x,y})).map(p=>p.x<-2||p.y<-2||p.x>source.width+2||p.y>source.height+2);
 if(back)add('Background',true,'Plain and even, replaced by Folio.');
 else{const s=photoBackground(source,cut,place,w,h);add('Background',s.even&&s.light,!s.even?'The background is not plain. Choose a colour above to replace it.':!s.light?'The background is too dark. Choose a light colour above.':'Plain and light.')}
 if(outside[2]||outside[3]||!back&&(outside[0]||outside[1]))add('Background',false,'The photo ends before the edge. Take it from further away, with the shoulders in the picture.');
 const sharp=place.tall/out;add('Quality',sharp>.75,sharp>.75?'The photo has enough detail.':'The photo is too small and will look soft. Use a larger one, or stand closer.');
 add('Check yourself',null,'No reflections or frames over the eyes, no hat (except for religious reasons), and a photo from the last six months.');
 return list
}
/* Is the wall behind the person plain and light? Measured only where no person is. */
function photoBackground(source,cut,place,w,h){
 const W=120,H=Math.round(W*h/w),m=photoMatrix(place,W,H),draw=f=>{const c=el('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.setTransform(m);f(x);return x.getImageData(0,0,W,H).data},p=draw(x=>x.drawImage(source,0,0)),a=draw(x=>x.drawImage(cut.canvas,cut.x,cut.y,cut.w,cut.h));let n=0,s=0,q=0;
 for(let i=0;i<p.length;i+=4)if(p[i+3]>250&&a[i+3]<8){const v=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];n++;s+=v;q+=v*v}
 if(n<40)return {even:true,light:true};const mean=s/n;return {even:Math.sqrt(Math.max(0,q/n-mean*mean))<16,light:mean>165}
}
/* Light and colour. Values go from -100 to 100. Works on the pixels because Safari has no canvas filters. */
function photoAdjust(ctx,w,h,{light=0,contrast=0,colour=0,warmth=0,sharp=0}){
 if(!light&&!contrast&&!colour&&!warmth&&!sharp)return;const image=ctx.getImageData(0,0,w,h),d=image.data,gamma=2**(-light/100),c=1+contrast/(contrast>0?80:140),s=1+colour/100,table=new Float32Array(256);
 for(let i=0;i<256;i++)table[i]=((i/255)**gamma-.5)*c*255+127.5;
 const old=sharp>0?new Uint8ClampedArray(d):null,k=sharp/100;
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  if(!d[i+3])continue;let v=[d[i],d[i+1],d[i+2]];
  if(old&&x&&y&&x<w-1&&y<h-1&&d[i+3]>250)for(let p=0;p<3;p++)v[p]=Math.min(255,Math.max(0,Math.round(v[p]+k*(4*old[i+p]-old[i+p-4]-old[i+p+4]-old[i+p-w*4]-old[i+p+w*4])*.35)));
  let r=table[v[0]]+warmth*.25,g=table[v[1]],b=table[v[2]]-warmth*.25;if(s!==1){const l=.2126*r+.7152*g+.0722*b;r=l+(r-l)*s;g=l+(g-l)*s;b=l+(b-l)*s}d[i]=r;d[i+1]=g;d[i+2]=b
 }ctx.putImageData(image,0,0)
}
/* Suggests light and contrast from the brightness of the person or the whole picture. */
function photoAutoLight(canvas){
 const c=el('canvas');c.width=c.height=96;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(canvas,0,0,96,96);const d=x.getImageData(0,0,96,96).data,v=[];for(let i=0;i<d.length;i+=4)if(d[i+3]>200)v.push(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2]);
 v.sort((a,b)=>a-b);if(!v.length)return {light:0,contrast:0};const at=p=>v[Math.floor(p*(v.length-1))],mid=Math.min(.9,Math.max(.1,at(.5)/255)),range=(at(.97)-at(.03))/255;
 return {light:Math.round(Math.max(-40,Math.min(60,-Math.log2(Math.log(.47)/Math.log(mid))*60))),contrast:Math.round(Math.max(0,Math.min(35,(.82-range)*60)))}
}
/* Draws picture, adjustments and background in the right order. Colours of the new background stay exact. */
function photoDraw({source,cut,matrix,w,h,adjust,back,erased}){
 const layer=el('canvas');layer.width=w;layer.height=h;const x=layer.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.setTransform(matrix);
 if(cut&&back)x.drawImage(cut.canvas,cut.x,cut.y,cut.w,cut.h);else x.drawImage(source,0,0);x.resetTransform();photoAdjust(x,w,h,adjust);
 if(!back||back==='none')return layer;const c=el('canvas');c.width=w;c.height=h;const o=c.getContext('2d');o.imageSmoothingQuality='high';
 if(back==='blur'){const s=el('canvas');s.width=Math.max(8,Math.round(w/Math.max(w,h)*36));s.height=Math.max(8,Math.round(h/Math.max(w,h)*36));const q=s.getContext('2d');q.imageSmoothingQuality='high';q.setTransform(new DOMMatrix().scale(s.width/w,s.height/h).multiply(matrix));q.drawImage(source,0,0);photoAdjust(q,s.width,s.height,{...adjust,sharp:0});o.drawImage(s,0,0,w,h)}
 else if(back instanceof HTMLCanvasElement){const k=Math.max(w/back.width,h/back.height);o.drawImage(back,(w-back.width*k)/2,(h-back.height*k)/2,back.width*k,back.height*k)}
 else{o.fillStyle=back;o.fillRect(0,0,w,h)}
 o.drawImage(layer,0,0);return c
}
const canvasFile=(c,type,q)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('The picture could not be written.')),type,q));
/* Writes a JPEG, PNG or WebP, as good as fits into maxKB. JPEGs carry the print resolution. */
async function photoFile(canvas,{type='image/jpeg',maxKB=0,dpi=0}={}){
 let c=canvas;if(type==='image/jpeg'){c=el('canvas');c.width=canvas.width;c.height=canvas.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(canvas,0,0)}
 let blob=await canvasFile(c,type,.94);if(blob.type!==type)throw Error('This browser cannot write that format. Choose JPEG or PNG.');
 if(maxKB&&blob.size>maxKB*1024){
  if(type==='image/png')throw Error(`The picture is ${size(blob.size)}. PNG cannot be made smaller this way: choose JPEG or a smaller size.`);
  let lo=.2,hi=.94,best=null;for(let i=0;i<7;i++){const q=(lo+hi)/2,b=await canvasFile(c,type,q);if(b.size<=maxKB*1024){best=b;lo=q}else hi=q}
  if(!best)throw Error(`It does not fit into ${maxKB} KB at this size. Choose a smaller picture size.`);blob=best
 }
 if(dpi&&type==='image/jpeg'){const b=new Uint8Array(await blob.arrayBuffer());if(b[6]===0x4a&&b[7]===0x46&&b[8]===0x49&&b[9]===0x46){b[13]=1;b[14]=b[16]=dpi>>8;b[15]=b[17]=dpi&255;blob=new Blob([b],{type})}}
 return blob
}
const PHOTO_PAPERS=[['10x15','10 × 15 cm photo paper',100,150],['13x18','13 × 18 cm photo paper',130,180],['a4','A4 sheet',210,297],['letter','US Letter sheet',215.9,279.4]];
/* As many copies as fit, with room for scissors. Tries both directions of the paper. */
function photoSheet(w,h,paper){
 const [, ,pw,ph]=PHOTO_PAPERS.find(p=>p[0]===paper),plan=(W,H)=>{const edge=4,gap=2,cols=Math.floor((W-2*edge+gap)/(w+gap)),rows=Math.floor((H-2*edge+gap)/(h+gap));return {W,H,gap,cols,rows,count:Math.max(0,cols*rows),x:(W-cols*(w+gap)+gap)/2,y:(H-rows*(h+gap)+gap)/2}},a=plan(pw,ph),b=plan(ph,pw);return b.count>a.count?b:a
}
async function photoSheetFile(photo,w,h,paper,kind){
 const s=photoSheet(w,h,paper);if(!s.count)throw Error('The photo is larger than this paper.');
 if(kind==='jpg'){const k=300/25.4,c=el('canvas');c.width=Math.round(s.W*k);c.height=Math.round(s.H*k);const x=c.getContext('2d'),img=await createImageBitmap(photo);x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.strokeStyle='#bbb';for(let i=0;i<s.count;i++){const px=(s.x+i%s.cols*(w+s.gap))*k,py=(s.y+Math.floor(i/s.cols)*(h+s.gap))*k;x.drawImage(img,px,py,w*k,h*k);x.strokeRect(px,py,w*k,h*k)}return photoFile(c,{dpi:300})}
 const {PDFDocument}=await pdfLib(),doc=await PDFDocument.create(),pt=72/25.4,page=doc.addPage([s.W*pt,s.H*pt]),img=await doc.embedJpg(await photo.arrayBuffer());
 for(let i=0;i<s.count;i++){const x=(s.x+i%s.cols*(w+s.gap))*pt,y=(s.H-s.y-h-Math.floor(i/s.cols)*(h+s.gap))*pt;page.drawImage(img,{x,y,width:w*pt,height:h*pt});for(const [a,b] of [[[x,y],[x+w*pt,y]],[[x,y+h*pt],[x+w*pt,y+h*pt]],[[x,y],[x,y+h*pt]],[[x+w*pt,y],[x+w*pt,y+h*pt]]])page.drawLine({start:{x:a[0],y:a[1]},end:{x:b[0],y:b[1]},thickness:.3,opacity:.35})}
 return new Blob([await doc.save()],{type:'application/pdf'})
}
