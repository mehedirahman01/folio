/* Integration layer for the separately installed upstream engine. */
(() => {
  // BentoPDF includes this library in the pinned release. Prefer that installed copy.
  try {const k='bentopdf:wasm-providers', config=JSON.parse(localStorage.getItem(k)||'{}');config.cpdf=location.origin+'/';config.pymupdf=location.origin+'/folio-advanced/pymupdf/';config.ghostscript=location.origin+'/folio-advanced/gs/assets/';localStorage.setItem(k,JSON.stringify(config));}catch{}
  // Give every upstream page Folio's look, whether it is embedded or opened full screen.
  const root=document.documentElement,embedded=window.parent!==window;root.classList.toggle('folio-embedded',embedded);
  const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';stylesheet.href='/workspace/tool-theme.css';document.head.appendChild(stylesheet);
  const syncTheme=()=>{let dark=false;try{dark=embedded?window.parent.document.documentElement.classList.contains('dark'):(localStorage.getItem('folio-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark'}catch{}root.classList.toggle('folio-light',!dark)};syncTheme();
  const rebrand=()=>{
    if(document.head.lastElementChild!==stylesheet)document.head.appendChild(stylesheet);if(document.title.includes('BentoPDF'))document.title=document.title.replace(/BentoPDF/g,'Folio');
    const logo=document.querySelector('#nav-logo'),brand=document.querySelector('#nav-brand a,#nav-brand');if(logo&&!logo.src.endsWith('/icons/icon-192.png')){logo.src='/icons/icon-192.png';logo.alt=''}if(brand&&brand.textContent!=='Folio'){brand.textContent='Folio';if(brand.href)brand.href='/workspace/'}
    const scope=document.querySelector('#tool-uploader,#uploader');if(!scope)return;
    const walk=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);while(walk.nextNode())if(walk.currentNode.data.includes('BentoPDF'))walk.currentNode.data=walk.currentNode.data.replace(/BentoPDF/g,'Folio')
  };
  /* The page's own texts arrive late on a slow device, so it is looked at again whenever something is added in the first half minute. */
  document.addEventListener('DOMContentLoaded',()=>{rebrand();let wait=0;const late=new MutationObserver(()=>{if(!wait)wait=setTimeout(()=>{wait=0;rebrand()},50)});late.observe(document.body,{subtree:true,childList:true,characterData:true});setTimeout(()=>{late.disconnect();clearTimeout(wait);rebrand()},30000)});
  // Pages that convert Office files get the same protection against a stalled converter as Folio's own tools.
  const loader=()=>performance.getEntriesByType('resource').find(r=>/\/libreoffice-loader-[^/]*\.js$/.test(r.name))?.name;
  window.addEventListener('load',()=>{const url=loader();if(url)Promise.all([import(url),import('/workspace/office-guard.js')]).then(([m,g])=>g.guardOffice(m.t('/libreoffice-wasm/'))).catch(()=>{})});
  if (!embedded) return;
  document.addEventListener('keydown', e => {if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();window.parent.postMessage({kind:'folio-command'},location.origin);}});
  try{new MutationObserver(syncTheme).observe(window.parent.document.documentElement,{attributes:true,attributeFilter:["class"]})}catch{}
  const original = HTMLAnchorElement.prototype.click;
  const blobs = new Map(), makeURL=URL.createObjectURL.bind(URL), revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = value => {const url=makeURL(value); if(value instanceof Blob) blobs.set(url,value); return url;};
  URL.revokeObjectURL = url => {blobs.delete(url); return revoke(url);};
  /* A tool hands over its result by "downloading" it, which makes an iPhone open its own preview and share screen.
     Folio shows the result instead and downloads only when asked to. */
  let given=0,chosen=null,turn=Promise.resolve();
  /* These pages turn every page into a picture. Folio puts the text back, see keep-text.js. */
  const redraws=location.pathname.match(/^\/(pdf-to-greyscale|invert-colors|text-color|adjust-colors|scanner-effect)(\.html)?$/)?.[1];
  const textTint=()=>(document.querySelector('#text-color-input')?.value||'#000000').match(/\w\w/g).map(x=>parseInt(x,16)/255);
  /* Folio's own result panel says it worked, so the page's extra "Success" window closes itself. Errors stay. */
  const quietSuccess=()=>{const box=document.querySelector('#alert-modal');if(box&&!box.classList.contains('hidden')&&Date.now()-given<4000&&/^success/i.test(document.querySelector('#alert-title')?.textContent.trim()||''))document.querySelector('#alert-ok')?.click()};
  document.addEventListener('DOMContentLoaded',()=>{const box=document.querySelector('#alert-modal');if(box)new MutationObserver(quietSuccess).observe(box,{attributes:true,attributeFilter:['class']});
    if(matchMedia('(hover:none) and (pointer:coarse)').matches){const tap=()=>document.querySelectorAll('[data-i18n="upload.clickToSelect"]').forEach(n=>{const t=n.textContent.replace(/^Click/,'Tap');if(t!==n.textContent)n.textContent=t});tap();for(const wait of [300,1000,2500])setTimeout(tap,wait)}});
  const capture = a => {
    if (!a.download || !a.href.startsWith('blob:')) return false;
    const url = a.href, name = a.download, existing = blobs.get(url), give=async blob=>{given=Date.now();let note='';if(redraws)try{const kept=await (await import('/workspace/keep-text.js')).keepText(redraws,chosen,blob,textTint());if(!kept)throw Error('Other pages');blob=kept}catch(e){console.warn(e);window.folioPictures=true}if(window.folioPictures){window.folioPictures=false;note='The pages are pictures now, their text can’t be searched or copied'}given=Date.now();window.parent.postMessage({kind:'folio-output',name,blob,note},location.origin);quietSuccess()};
    /* Several results at once stay in the order in which the tool made them. */
    const got=existing?Promise.resolve(existing):fetch(url).then(r=>r.blob());got.catch(()=>{});turn=turn.then(()=>got).then(give).catch(()=>original.call(a));
    return true;
  };
  const watch = proto => {const click=proto.click,dispatch=proto.dispatchEvent;
    proto.click=function(){if(!capture(this))return click.call(this)};
    proto.dispatchEvent=function(e){return e.type==='click'&&!e.isTrusted&&capture(this)?true:dispatch.call(this,e)}};
  watch(HTMLAnchorElement.prototype);
  document.addEventListener('change',e=>{if(e.target.type==='file'&&e.target.files.length)chosen=e.target.files[0];if(e.target.type==='file'&&e.target.files.length)window.parent.postMessage({kind:'folio-selected',files:[...e.target.files]},location.origin)},true);
  document.addEventListener('drop',e=>{if(e.dataTransfer?.files.length)chosen=e.dataTransfer.files[0]},true);
  document.addEventListener('click', e => {const a=e.target.closest?.('a[download]'); if(a && e.isTrusted && capture(a))e.preventDefault();},true);
  // Form filling, stamps and advanced signing save from a viewer inside the tool page; preview those results too.
  document.addEventListener('load',e=>{
    if(e.target.tagName!=='IFRAME')return;
    try{watch(e.target.contentWindow.HTMLAnchorElement.prototype)}catch{}
  },true);
  window.addEventListener('message', e => {
    if(e.origin !== location.origin || e.source !== window.parent || e.data?.kind !== 'folio-input')return;
    const fields = [...document.querySelectorAll('input[type=file]')];
    const input=fields.find(x=>x.id==='file-input')||fields.find(x=>x.multiple)||fields[0];
    if(!input || !Array.isArray(e.data.files)||(!input.multiple&&e.data.files.length>1)){
      window.parent.postMessage({kind:'folio-input-failed'},location.origin);return;
    }
    try {const transfer=new DataTransfer(); e.data.files.forEach(f=>transfer.items.add(f));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));window.parent.postMessage({kind:'folio-input-loaded'},location.origin);}
    catch {window.parent.postMessage({kind:'folio-input-failed'},location.origin);}
  });
})();
