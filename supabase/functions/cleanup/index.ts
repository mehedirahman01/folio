// Called every hour by the database (see supabase/setup/cleanup_schedule.sql), which also holds the secret.
// Uses the Storage API: never delete storage objects through SQL alone.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
Deno.serve(async req=>{
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
 if(req.method!=="POST"||!/^[a-f0-9]{64}$/.test(token))return new Response("Unauthorized",{status:401});
 const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const {data:allowed}=await sb.rpc("folio_cleanup_authorized",{candidate:token});
 if(allowed!==true)return new Response("Unauthorized",{status:401});
 // For the operator: do the Google settings work? Google names the problem without a real sign-in, and no value is shown.
 if(new URL(req.url).searchParams.get("check")==="google"){
  const id=Deno.env.get("GOOGLE_CLIENT_ID"),secret=Deno.env.get("GOOGLE_CLIENT_SECRET");if(!id||!secret)return Response.json({google:"missing",id:!!id,secret:!!secret});
  const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({grant_type:"authorization_code",code:"check",redirect_uri:Deno.env.get("SUPABASE_URL")+"/functions/v1/drive",client_id:id,client_secret:secret})});
  return Response.json({google:(await r.json()).error,trimmed:id===id.trim()&&secret===secret.trim(),client:id.slice(0,14)}); // "invalid_grant" is right: only the made-up code was refused.
 }
 // The file goes first and its record second, so that a failed run is repeated an hour later.
 let processed=0;
 for(const table of ["folio_transfers","folio_links"]){
  const {data,error}=await sb.from(table).select("object_path").lt("expires_at",new Date().toISOString()).order("expires_at").limit(100);
  if(error)return new Response("Cleanup query failed",{status:500});
  const paths=(data||[]).map(r=>r.object_path);if(!paths.length)continue;
  const {error:e}=await sb.storage.from("folio-transfers").remove(paths);if(e)return new Response("Cleanup failed",{status:500});
  const {error:update}=await sb.from(table).delete().in("object_path",paths);if(update)return new Response("Cleanup metadata failed",{status:500});processed+=paths.length;
 }
 await sb.from("folio_oauth_states").delete().lt("expires_at",new Date().toISOString());
 return new Response(JSON.stringify({processed}),{headers:{"Content-Type":"application/json"}});
});
