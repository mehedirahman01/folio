/* Undo, redo and back to the start, for every editor that belongs to Folio. `read` gives a fresh copy of everything that can
   change, `write` puts such a copy back. A drag or a brush stroke is one step, however long it takes. */
function stepHistory(read,write,{area=null,changed=null,limit=80}={}){
 let steps=[],at=-1,timer=0,held=false;const box=el('div','history');
 const state=()=>{const value=read();return {value,key:JSON.stringify(value)}};
 const show=()=>{undo.disabled=at<1;redo.disabled=at>=steps.length-1;first.disabled=steps[at]?.key===steps[0]?.key};
 const h={box,start(){clearTimeout(timer);steps=[state()];at=0;show()},
  note(){clearTimeout(timer);if(at<0)return;const now=state();if(now.key===steps[at].key)return;steps=[...steps.slice(0,at+1),now];if(steps.length>limit)steps.splice(1,1);at=steps.length-1;show();changed?.()},
  touch(){clearTimeout(timer);if(at>=0)timer=setTimeout(()=>held?h.touch():h.note(),350)},
  go(by){h.note();const step=steps[at+by];if(!step)return;at+=by;write(step.value);show();changed?.()},
  reset(){h.note();write(steps[0].value);h.note()},
  get value(){return steps[at]?.value},get length(){return steps.length},get original(){return steps[at]?.key===steps[0]?.key}};
 const undo=roundButton('undo','Undo',()=>h.go(-1)),redo=roundButton('undo','Redo',()=>h.go(1)),first=button('Reset all',()=>h.reset(),'history-reset');redo.classList.add('history-redo');box.append(undo,redo,first);
 if(area){area.addEventListener('pointerdown',()=>held=true,true);for(const t of ['pointerup','pointercancel'])area.addEventListener(t,()=>held=false,true);
  area.addEventListener('keydown',e=>{if(!(e.metaKey||e.ctrlKey)||e.altKey||/^(text|number|search)$/.test(e.target.type||''))return;const k=e.key.toLowerCase();if(k==='z'||k==='y'){e.preventDefault();h.go(k==='y'||e.shiftKey?1:-1)}})}
 show();return h
}
