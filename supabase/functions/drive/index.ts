// Server-side OAuth broker. Deploy with --no-verify-jwt; every POST independently
// verifies the user's Supabase access token. Google returns to GET, which only forwards the
// code to the web app that started the link; the app finishes with an authenticated POST, so a
// link started by one Folio account can never attach another person's Drive to it.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw new Error("Missing configuration");return v};
const sb=()=>createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
// Only the files that Folio itself creates.
const SCOPE="https://www.googleapis.com/auth/drive.file";
// Google returns straight to the site that started the link (states that begin with "drive."). Versions before 1.11 return here first.
const redirect=(state:string,origin:string)=>state.startsWith("drive.")?origin+"/workspace/":env("SUPABASE_URL")+"/functions/v1/drive";
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
const unb64=(s:string)=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const rand=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async(s:string)=>b64(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))));
// The key that encrypts stored Google tokens: a function secret, or one the database made up and keeps in its vault.
let tokenKey="";
async function keyText(){if(!tokenKey){tokenKey=Deno.env.get("FOLIO_TOKEN_KEY")||(await sb().rpc("folio_token_key")).data||"";if(tokenKey.length<43)throw new Error("Missing configuration")}return tokenKey}
const key=async()=>crypto.subtle.importKey("raw",unb64(await keyText()),{name:"AES-GCM"},false,["encrypt","decrypt"]);
async function seal(s:string,uid:string){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+"."+b64(new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(uid)},await key(),enc.encode(s))))}
async function open(s:string,uid:string){const [iv,ct]=s.split(".");return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(iv),additionalData:enc.encode(uid)},await key(),unb64(ct)))}
// The sites that may link a Drive: change the default for your own site, or set FOLIO_WEB_ORIGINS.
const SITES="https://foliospace.pages.dev,https://folio-workspace-e9o.pages.dev";
const origins=()=>(Deno.env.get("FOLIO_WEB_ORIGINS")||SITES).split(",").map(x=>x.trim()).filter(Boolean);
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const page=(_ok:false)=>new Response("<!doctype html><meta charset=utf-8><title>Folio connection</title><h1>Connection not completed</h1><p>Return to Folio and connect again.</p>",{status:400,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'"}});
async function google(params:Record<string,string>){
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({...params,client_id:env("GOOGLE_CLIENT_ID"),client_secret:env("GOOGLE_CLIENT_SECRET")})});
 if(!r.ok)throw Error("Google authorization failed");return await r.json();
}
async function handle(req: Request): Promise<Response>{
 try{
  const c=sb(),u=new URL(req.url);
  if(req.method==="GET"){
   const state=u.searchParams.get("state"),code=u.searchParams.get("code");
   if(!state||!code)return page(false);
   const {data,error}=await c.from("folio_oauth_states").select("return_origin").eq("state_hash",await hash(state)).gt("expires_at",new Date().toISOString()).maybeSingle();
   if(error||!data?.return_origin||!origins().includes(data.return_origin))return page(false);
   return new Response(null,{status:302,headers:{Location:data.return_origin+"/workspace/#drive-link?"+new URLSearchParams({code,state}),"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  }
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  const bearer=req.headers.get("Authorization")||"";
  if(!bearer.startsWith("Bearer "))return json({error:"Sign in"},401);
  const {data:{user},error}=await c.auth.getUser(bearer.slice(7));
  if(error||!user)return json({error:"Sign in"},401);
  const {action,code,state:returned,direct}=await req.json();
  if(action==="complete"){
   if(typeof code!=="string"||typeof returned!=="string")return json({error:"Drive link incomplete"},400);
   const {data,error:e}=await c.from("folio_oauth_states").delete().eq("state_hash",await hash(returned)).eq("user_id",user.id).gt("expires_at",new Date().toISOString()).select().maybeSingle();
   if(e||!data)return json({error:"This Drive link was not started by your account, or it expired. Connect again."},403);
   const t=await google({grant_type:"authorization_code",code,code_verifier:data.verifier,redirect_uri:redirect(returned,data.return_origin)});
   if(!t.refresh_token)return json({error:"Google did not grant offline access. Connect again."},400);
   const {error:x}=await c.from("folio_drive_connections").upsert({user_id:user.id,sealed_token:await seal(t.refresh_token,user.id),connection_id:crypto.randomUUID()});
   if(x)throw Error("Save failed");
   return json({connected:true});
  }
  if(action==="connect"){
   const origin=req.headers.get("Origin");
   if(!origin||!origins().includes(origin))return json({error:"Connect Google Drive from the Folio web app. Other devices then reuse the connection."},400);
   const state=(direct===true?"drive.":"")+rand(),verifier=rand();
   await c.from("folio_oauth_states").delete().eq("user_id",user.id);
   const {error:e}=await c.from("folio_oauth_states").insert({state_hash:await hash(state),user_id:user.id,verifier,return_origin:origin,expires_at:new Date(Date.now()+600000).toISOString()});
   if(e)throw Error("State failed");
   const q=new URLSearchParams({client_id:env("GOOGLE_CLIENT_ID"),redirect_uri:redirect(state,origin),response_type:"code",scope:SCOPE,access_type:"offline",prompt:"select_account consent",state,code_challenge:await hash(verifier),code_challenge_method:"S256"});
   return json({url:"https://accounts.google.com/o/oauth2/v2/auth?"+q});
  }
  const {data:row,error:e}=await c.from("folio_drive_connections").select("sealed_token,connection_id").eq("user_id",user.id).maybeSingle();
  if(e)throw Error("Read failed");
  if(action==="status")return json({connected:!!row});
  if(action==="disconnect"){
   if(row){
    const t=await open(row.sealed_token,user.id);
    const r=await fetch("https://oauth2.googleapis.com/revoke",{method:"POST",body:new URLSearchParams({token:t})});
    if(!r.ok&&r.status!==400)throw Error("Revocation failed");
    const {error:e}=await c.from("folio_drive_connections").delete().eq("user_id",user.id);if(e)throw Error("Disconnect failed");
   }
   await c.from("folio_oauth_states").delete().eq("user_id",user.id);
   return json({connected:false});
  }
  if(action==="token"&&row){
   const t=await google({grant_type:"refresh_token",refresh_token:await open(row.sealed_token,user.id)});
   return json({access_token:t.access_token,expires_in:t.expires_in,connection_id:row.connection_id});
  }
  return json({error:"Drive not connected"},400);
 }catch{return req.method==="GET"?page(false):json({error:"Provider setup or authorization failed"},400)}
}
Deno.serve(async req=>{
 const origin=req.headers.get("Origin");
 if(origin&&!origins().includes(origin))return new Response("Origin not allowed",{status:403});
 const cors=origin?{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}:{};
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const r=await handle(req);const headers=new Headers(r.headers);for(const [k,v] of Object.entries(cors))headers.set(k,v);
 return new Response(r.body,{status:r.status,headers});
});
