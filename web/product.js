/* Sharing and limited loss-preserving Office editing inside the Folio shell. */
let sharePoll;
function drawShare(){
 section('Nearby transfer');
 const panel=el('div','panel product-panel');content.append(panel);
 let transfer=null;
 const mode=el('select');mode.setAttribute('aria-label','Transfer mode');for(const [v,label] of [['send','Send a document'],['receive','Receive a document']]){const o=el('option','',label);o.value=v;mode.append(o)}
 const address=el('input');address.placeholder='Local IPv4 address';address.setAttribute('aria-label','LAN address');
 const choices=el('select');choices.setAttribute('aria-label','File or folder');
 const field=(label,control)=>{const d=el('label','native-field');d.append(el('span','',label),control);return d};
 const linkPanel=el('div','share-result'),start=button('Create temporary link',begin,'primary'),buttons=el('div','buttons');
 const rebuild=()=>{choices.replaceChildren();const entries=mode.value==='send'?state.files.map(f=>[f.path,f.path]):[['','Main library'],...state.folders.map(f=>[f,f])];for(const [v,n] of entries){const o=el('option','',n);o.value=v;choices.append(o)}};mode.onchange=rebuild;rebuild();
 panel.append(field('Action',mode),field('File or destination',choices),field('Your local network address',address),el('p','muted','Only use trusted private Wi-Fi. HTTP is not encrypted. Anyone with the one-time link can transfer one file before it expires (10 minutes). The main document library is never exposed. Do not forward the transfer port.'),start,linkPanel);
 async function begin(){
  if(mode.value==='send'&&!choices.value)return toast('Select a document');
  if(!await askFirst('Start the transfer?','It is not encrypted. Use it only in a network you trust, such as at home.','Start'))return;
  start.disabled=true;try{const q=new URLSearchParams({mode:mode.value,address:address.value.trim(),path:choices.value});transfer=await request('/workspace-api/share?'+q);display(transfer)}catch(e){toast(e.message)}finally{start.disabled=false}
 }
 function display(t){
  if(!linkPanel.isConnected)return;linkPanel.replaceChildren();if(!t)return;
  linkPanel.append(el('h3','',t.mode==='send'?'Send link':'Receive link'),el('p','muted',t.result));
  if(t.url){const val=el('input');val.value=t.url;val.readOnly=true;val.setAttribute('aria-label','Temporary transfer link');linkPanel.append(val,button('Copy link',async()=>{try{await navigator.clipboard.writeText(t.url);toast('Link copied')}catch{val.select();toast('Copy the selected link manually')}},'secondary'),el('p','muted','Open this link on the other device before it expires.'))}
  linkPanel.append(button('Stop transfer',async()=>{try{await request('/workspace-api/share?mode=stop');linkPanel.replaceChildren();await refresh()}catch(e){toast(e.message)}},'secondary'))
 }
 async function poll(){
  try{const r=await fetch('/workspace-api/share',{cache:'no-store'});const d=await r.json();if(!panel.isConnected)return;if(!address.value&&d.addresses.length)address.value=d.addresses[0];const changed=JSON.stringify(d.transfer)!==JSON.stringify(transfer);transfer=d.transfer;if(changed){display(transfer);if(transfer?.used&&transfer.result?.startsWith('Received'))await refresh()}}catch{}
 }
 clearInterval(sharePoll);sharePoll=setInterval(()=>{if(panel.isConnected)poll();else clearInterval(sharePoll)},1500);poll();
}
