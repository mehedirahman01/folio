// Deletes the caller's own account. Deploy with --no-verify-jwt; the caller's access token is checked here.
// Files are removed first: once the account is gone, nothing would point to them any more.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST","Content-Type":"application/json","Cache-Control":"no-store"};
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return json({message:"Method not allowed"},405);
 try{
  const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const bearer=req.headers.get("Authorization")||"";if(!bearer.startsWith("Bearer "))return json({message:"Sign in"},401);
  const {data:{user},error}=await sb.auth.getUser(bearer.slice(7));if(error||!user)return json({message:"Sign in"},401);
  if((await req.json()).action!=="delete")return json({message:"Unknown action"},400);
  for(const [table,side] of [["folio_transfers","sender"],["folio_transfers","recipient"],["folio_links","owner"]]){
   const {data,error:e}=await sb.from(table).select("object_path").eq(side,user.id);if(e)throw e;
   const paths=(data||[]).map(r=>r.object_path);
   for(let i=0;i<paths.length;i+=100){const {error:r}=await sb.storage.from("folio-transfers").remove(paths.slice(i,i+100));if(r)throw r}
  }
  const {error:gone}=await sb.auth.admin.deleteUser(user.id);if(gone)throw gone; // Everything else goes with it (on delete cascade).
  return json({deleted:true});
 }catch{return json({message:"The account could not be deleted. Try again."},500)}
});
