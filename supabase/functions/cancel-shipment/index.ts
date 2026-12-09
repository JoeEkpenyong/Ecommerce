import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),apiKey=Deno.env.get("SHIPBUBBLE_API_KEY");
 if(!url||!serviceKey)return reply({error:"Supabase service configuration is missing."},503);
 const authorization=req.headers.get("Authorization")||"";
 if(authorization!=="Bearer "+serviceKey){
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
  if(!anonKey)return reply({error:"Supabase authentication is not configured."},503);
  const userClient=createClient(url,anonKey,{global:{headers:{Authorization:authorization}}});
  const {data:{user}}=await userClient.auth.getUser();
  if(!user)return reply({error:"Sign in is required."},401);
  const {data:allowed,error:permissionError}=await userClient.rpc("admin_has_permission",{required_permission:"shipping.manage"});
  if(permissionError||allowed!==true)return reply({error:"Shipping management permission required."},403);
 }
 if(!apiKey)return reply({error:"Shipbubble is not configured."},503);
 try{
  const {order_id}=await req.json();
  if(typeof order_id!=="string")return reply({error:"Order ID is required."},400);
  const admin=createClient(url,serviceKey);
  const {data:shipment,error}=await admin.from("shipments").select("id,provider_order_id,status").eq("order_id",order_id).eq("provider","shipbubble").maybeSingle();
  if(error)throw error;
  if(!shipment?.provider_order_id)return reply({success:true,skipped:true,message:"No Shipbubble label exists for this order."});
  if(["delivered","completed","cancelled","returned"].includes(shipment.status))return reply({success:true,already_final:true,shipment});
  const response=await fetch("https://api.shipbubble.com/v1/shipping/labels/cancel/"+encodeURIComponent(shipment.provider_order_id),{
   method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"}
  });
  const result=await response.json();
  if(!response.ok||result?.status!=="success")return reply({error:result?.message||"Shipbubble could not cancel this label. The courier may already have processed it."},409);
  const {data:updated,error:updateError}=await admin.from("shipments").update({
   status:"cancelled",raw_provider_status:"cancelled",notes:"Shipment label cancelled following approved customer cancellation."
  }).eq("id",shipment.id).select().single();
  if(updateError)throw updateError;
  return reply({success:true,shipment:updated});
 }catch(error){console.error("cancel-shipment",error);return reply({error:error instanceof Error?error.message:"Shipment cancellation failed."},500);}
});
