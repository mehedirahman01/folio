/* Swiping back on a phone and Android's back button go one step back inside Folio. The browser only knows what its history knows, so the
   history gets one entry for everything that lies on top of Home: the pages on the way here, folders, an open tool and every panel. */
/** @type {any[]} */
const panels=[...document.querySelectorAll('dialog[open]')];
const inLibrary=()=>trail.at(-1)==='library';
const openPanels=()=>{for(let i=panels.length;i--;)if(!panels[i].open||!panels[i].isConnected)panels.splice(i,1);return panels};
const depthNow=()=>trail.length-1+(trail.includes('library')&&folder?folder.split('/').length:0)+(inLibrary()&&trashMode?1:0)+(screen.hidden?0:1)+openPanels().length;
/* One step. A panel may refuse or first save or ask something, the same as with its own Back button. */
function stepBack(){
 const d=openPanels().at(-1);if(d){if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();return}
 if(!screen.hidden)return leaveTool();
 if(inLibrary()&&trashMode)return show('library',true);
 if(inLibrary()&&folder){pageLeaves();folder=folder.split('/').slice(0,-1).join('/');render();animateView(content);return}
 if(trail.length>1)show(trail.at(-2),true)
}
{
 /* Folio puts every page back where it was itself. The browser doing it as well makes the page jump. */
 history.scrollRestoration='manual';
 let at=history.state?.layer||0,moving=0,timer=0;
 const mark=()=>history.replaceState({...history.state,layer:at},'');
 const settle=()=>{
  clearTimeout(timer);timer=0;if(moving)return;const want=depthNow();
  while(at<want){at++;history.pushState({layer:at},'')}
  /* A slow answer is never asked for twice: two steps back at once could leave Folio.
     One panel often closes to open the next, so an entry is only given up after a moment. */
  if(at>want)timer=setTimeout(()=>{const by=at-depthNow();if(by<=0)return settle();moving=setTimeout(()=>{moving=0;at=history.state?.layer||0},4000);history.go(-by)},400)
 };
 stepNow=settle;let asked=false;noteDepth=()=>{if(asked)return;asked=true;setTimeout(()=>{asked=false;settle()},0)};
 window.addEventListener('popstate',e=>{
  if(typeof e.state?.layer!=='number'){mark();return} // A link with a # that was opened while Folio is running.
  at=e.state.layer;if(moving){clearTimeout(moving);moving=0;settle();return}
  goingBack=true;try{for(let n=depthNow();n>at;){stepBack();const now=depthNow();if(now>=n)break;n=now}}finally{goingBack=false}noteDepth()
 });
 new MutationObserver(list=>{for(const {target:d} of /** @type {any[]} */(list))if(d.tagName==='DIALOG'&&d.open&&!panels.includes(d))panels.push(d);noteDepth()}).observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['open']});
 new MutationObserver(noteDepth).observe($('#tool-screen'),{attributes:true,attributeFilter:['hidden']});
 mark();noteDepth()
}
