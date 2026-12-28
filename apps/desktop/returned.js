/* Shown in the person's own browser when Google sends it back to the desktop app. Only hands the answer on; the app decides whether it asked for it. */
(async()=>{
 const answer=location.hash.slice(1)||location.search.slice(1),say=(title,more)=>{document.querySelector('#said').textContent=title;document.querySelector('#more').textContent=more};
 history.replaceState(null,'',location.pathname);
 try{if(!answer)throw 0;const r=await fetch('/returned',{method:'POST',body:answer});if(!r.ok)throw 0;say('Go back to Folio','You can close this page.')}
 catch{say('This is the Folio app on your computer','There is nothing to see here. Open Folio itself, and try again from there if you wanted to sign in.')}
})();
