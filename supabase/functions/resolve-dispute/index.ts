import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");if(!auth)return reply({error:"Sign in is required."},401);
 const url=Deno.env.get("SUPABASE_URL")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const userClient=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}}});
 const {data:{user}}=await userClient.auth.getUser();if(!user)return reply({error:"Invalid session."},401);
 const admin=createClient(url,service);
 const {data:allowed,error:permissionError}=await userClient.rpc("admin_has_permission",{required_permission:"disputes.manage"});
 if(permissionError||allowed!==true)return reply({error:"Dispute management permission required."},403);
 try{const {dispute_id,status,resolution}=await req.json();
  const {data,error}=await userClient.rpc("admin_resolve_shopco_dispute",{p_dispute_id:dispute_id,p_status:status,p_resolution:String(resolution||"").slice(0,5000)});
  if(error)throw error;
  await admin.from("notifications").insert({user_id:data.user_id,title:"Dispute updated",message:"Your dispute status is now "+status+"."});
  return reply({dispute:data});
 }catch(error){return reply({error:error instanceof Error?error.message:"Could not resolve dispute."},400);}
});
