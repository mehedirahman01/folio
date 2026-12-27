// Opens an encrypted link without an account. Deploy with --no-verify-jwt. Only the number of the link arrives here: the key stays
// after the # in the reader's browser. The database counts and checks; the address given back works for one minute.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return json({message:"Method not allowed"},405);
 try{
  const {id}=await req.json();if(typeof id!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return json({message:"This link is not complete"},400);
  const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const {data:path,error}=await sb.rpc("folio_open_link",{link_id:id});if(error)throw error;
  if(!path)return json({message:"This link has expired, was revoked or was opened as often as allowed"},404);
  const {data,error:e}=await sb.storage.from("folio-transfers").createSignedUrl(path,60);if(e||!data)throw e;
  return json({url:data.signedUrl});
 }catch{return json({message:"The file could not be fetched. Try again."},500)}
});
