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
    const {data:order,error}=await admin.from("orders").select("id,order_number,status,shipping_request_token,shipping_service_code,shipping_courier_id,shipping_courier_name,shipping_delivery_eta").eq("id",order_id).single();
    if(error||!order)return reply({error:"Order not found."},404);
    if(!["paid","confirmed","processing","ready_for_dispatch"].includes(order.status))return reply({error:"Only paid orders can be sent to the courier."},409);
    const {data:existing}=await admin.from("shipments").select("id,provider_order_id,tracking_url").eq("order_id",order_id).eq("provider","shipbubble").maybeSingle();
    if(existing?.provider_order_id)return reply({success:true,already_created:true,shipment:existing});
    if(!order.shipping_request_token||!order.shipping_service_code||!order.shipping_courier_id)return reply({error:"This order has no valid Shipbubble delivery selection."},409);
    const response=await fetch("https://api.shipbubble.com/v1/shipping/labels",{
      method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},
      body:JSON.stringify({request_token:order.shipping_request_token,service_code:order.shipping_service_code,courier_id:order.shipping_courier_id})
    });
    const result=await response.json();
    if(!response.ok||result?.status!=="success"||!result?.data?.order_id)return reply({error:result?.message||"Shipbubble could not create the shipment label."},502);
    const label=result.data;
    const rawStatus=String(label.status||"pending").toLowerCase();
    const status=rawStatus==="completed"?"delivered":rawStatus==="picked_up"?"shipped":rawStatus==="in_transit"?"in_transit":rawStatus==="confirmed"?"confirmed":"pending";
    const payload={
      order_id,provider:"shipbubble",provider_order_id:String(label.order_id),
      carrier:label.courier?.name||order.shipping_courier_name||"Shipbubble",
      tracking_number:label.courier?.tracking_code||null,tracking_code:label.courier?.tracking_code||null,
      tracking_url:label.tracking_url||null,waybill_url:label.waybill_document||null,
      status,raw_provider_status:rawStatus,
      estimated_delivery_at:order.shipping_delivery_eta?null:null,
      notes:"Shipment label created automatically after successful payment."
    };
    const {data:shipment,error:saveError}=await admin.from("shipments").insert(payload).select().single();
    if(saveError)throw saveError;
    return reply({success:true,shipment});
  }catch(error){console.error("create-shipment",error);return reply({error:error instanceof Error?error.message:"Shipment creation failed."},500);}
});
