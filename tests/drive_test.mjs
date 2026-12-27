// Runs the Drive broker with stubbed Supabase, Google and Deno. Usage: node tests/drive_test.mjs (Node 22.18+)
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert';
const db={folio_oauth_states:[],folio_drive_connections:[]};
class Q{constructor(t){this.t=t;this.f=[];this.op='select'}select(){return this}delete(){this.op='delete';return this}insert(r){db[this.t].push(r);return Promise.resolve({})}
 upsert(r){db[this.t]=db[this.t].filter(x=>x.user_id!==r.user_id);db[this.t].push(r);return Promise.resolve({})}eq(k,v){this.f.push(r=>r[k]===v);return this}gt(k,v){this.f.push(r=>r[k]>v);return this}
 run(){const hit=db[this.t].filter(r=>this.f.every(f=>f(r)));if(this.op==='delete')db[this.t]=db[this.t].filter(r=>!hit.includes(r));return hit}
 maybeSingle(){return Promise.resolve({data:this.run()[0]??null})}then(a,b){return Promise.resolve({data:this.run()}).then(a,b)}}
globalThis.stub=()=>({from:t=>new Q(t),auth:{getUser:async t=>({data:{user:t.startsWith('user-')?{id:t}:null}})}});
const env={SUPABASE_URL:'https://p.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'x',GOOGLE_CLIENT_ID:'c',GOOGLE_CLIENT_SECRET:'s',FOLIO_TOKEN_KEY:'A'.repeat(43),FOLIO_WEB_ORIGINS:'https://folio.example'};
let serve;globalThis.Deno={env:{get:k=>env[k]},serve:f=>serve=f};
let lastRedirect='';globalThis.fetch=async(u,o)=>u.includes('/token')&&(lastRedirect=o.body.get('redirect_uri')||lastRedirect,true)?Response.json(o.body.get('grant_type')==='authorization_code'?{refresh_token:'refresh-secret'}:{access_token:'access',expires_in:3599}):Response.json({});
const src=readFileSync(new URL('../supabase/functions/drive/index.ts',import.meta.url),'utf8').replace(/import \{ createClient \}.*/,'const createClient:any=(globalThis as any).stub;');
const file=join(mkdtempSync(join(tmpdir(),'folio-')),'drive.ts');writeFileSync(file,src);await import(pathToFileURL(file));
const O='https://folio.example',post=async(user,body,origin=O)=>{const r=await serve(new Request('https://p.supabase.co/functions/v1/drive',{method:'POST',headers:{Authorization:'Bearer '+user,...(origin?{Origin:origin}:{})},body:JSON.stringify(body)}));return {status:r.status,body:r.headers.get('content-type')?.includes('json')?await r.json():await r.text()}};
const start=async u=>new URL((await post(u,{action:'connect'})).body.url).searchParams.get('state');
const back=(state,code='abc')=>serve(new Request(`https://p.supabase.co/functions/v1/drive?state=${state}&code=${code}`));
let s=await start('user-a');let r=await back(s);assert.equal(r.status,302);assert.ok(r.headers.get('location').startsWith(O+'/workspace/#drive-link?code=abc&state='));assert.equal(db.folio_drive_connections.length,0);console.log('ok  callback alone links nothing');
assert.equal((await post('user-b',{action:'complete',code:'abc',state:s})).status,403);assert.equal(db.folio_drive_connections.length,0);console.log('ok  another account cannot finish the link (hijack blocked)');
assert.equal((await post('user-a',{action:'complete',code:'abc',state:s})).status,200);assert.ok(!db.folio_drive_connections[0].sealed_token.includes('refresh-secret'));console.log('ok  same account finishes; refresh token stored encrypted');
assert.equal((await post('user-a',{action:'complete',code:'abc',state:s})).status,403);console.log('ok  a link works once');
s=await start('user-a');db.folio_oauth_states[0].expires_at='2000';assert.equal((await back(s)).status,400);assert.equal((await post('user-a',{action:'complete',code:'abc',state:s})).status,403);console.log('ok  expired link refused');
assert.equal((await post('user-a',{action:'connect'},null)).status,400);assert.equal((await post('user-a',{action:'connect'},'https://evil.example')).status,403);assert.equal((await post('nobody',{action:'status'})).status,401);console.log('ok  foreign origin and signed-out calls refused');
{const x=new URL((await post('user-a',{action:'connect'})).body.url).searchParams.get('scope').split(' ').map(v=>v.split('/').pop());assert.deepEqual(x,['drive.file']);console.log('ok  asks only for its own Drive files')}
{const u=new URL((await post('user-a',{action:'connect',direct:true})).body.url).searchParams,st=u.get('state');assert.equal(u.get('redirect_uri'),O+'/workspace/');assert.ok(st.startsWith('drive.'));assert.equal((await post('user-b',{action:'complete',code:'abc',state:st})).status,403);assert.equal((await post('user-a',{action:'complete',code:'abc',state:st})).status,200);assert.equal(lastRedirect,O+'/workspace/');console.log('ok  Google returns straight to the site, still only for the account that started it')}
assert.equal((await post('user-a',{action:'token'})).body.access_token,'access');assert.equal((await post('user-b',{action:'token'})).status,400);console.log('ok  only the linked account gets a Drive token');
assert.equal((await post('user-a',{action:'disconnect'})).body.connected,false);assert.equal(db.folio_drive_connections.length,0);console.log('ok  disconnect removes the credential');
