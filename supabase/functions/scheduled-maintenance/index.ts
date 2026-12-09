import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const secret=Deno.env.get("SCHEDULED_TASK_SECRET"),auth=req.headers.get("Authorization");
 if(!secret||auth!=="Bearer "+secret)return reply({error:"Unauthorized"},401);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const {data:expired,error}=await admin.from("inventory_reservations").select("order_id").eq("status","reserved").lt("expires_at",new Date().toISOString()).limit(200);
 if(error)return reply({error:error.message},500);
 const ids=[...new Set((expired||[]).map((row:any)=>row.order_id))];
 let released=0;
 for(const id of ids){
  const {error:rpcError}=await admin.rpc("finalize_shopco_order",{p_order_id:id,p_action:"release"});
  if(!rpcError){
   released++;
   await admin.from("payments").update({
    status:"cancelled",
    cancelled_at:new Date().toISOString(),
    failure_message:"The order expired before payment was confirmed."
   }).eq("order_id",id).in("status",["pending","processing"]);
  }
 }
 return reply({processed:ids.length,released});
});
