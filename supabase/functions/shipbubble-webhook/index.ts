import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
function safeEqual(a:string,b:string){const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);let diff=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]||0)^(y[i]||0);return diff===0;}
async function signatureFor(body:string,key:string){const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(key),{name:"HMAC",hash:"SHA-512"},false,["sign"]);const digest=await crypto.subtle.sign("HMAC",cryptoKey,new TextEncoder().encode(body));return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 const apiKey=Deno.env.get("SHIPBUBBLE_API_KEY"),url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!apiKey||!url||!serviceKey)return reply({error:"Webhook is not configured."},503);
 const raw=await req.text(),signature=req.headers.get("x-ship-signature")||"";
 try{
  const expected=await signatureFor(raw,apiKey);
  if(!signature||!safeEqual(expected,signature))return reply({error:"Invalid Shipbubble signature."},401);
  const payload=JSON.parse(raw),providerId=String(payload.order_id||"");
  if(!providerId)return reply({error:"Shipment order ID is missing."},400);
  const admin=createClient(url,serviceKey);
  const {data:shipment,error:lookupError}=await admin.from("shipments").select("id,order_id,status").eq("provider","shipbubble").eq("provider_order_id",providerId).maybeSingle();
  if(lookupError)throw lookupError;
  if(!shipment)return reply({received:true,ignored:true});
  const rawStatus=String(payload.status||"").toLowerCase();
  const mapped:Record<string,string>={pending:"pending",confirmed:"confirmed",picked_up:"shipped",in_transit:"in_transit",completed:"delivered",cancelled:"cancelled"};
  const status=mapped[rawStatus];
  const courier=payload.courier||{};
  const trackingUrl=payload.tracking_url||null;
  const {error:updateError}=await admin.from("shipments").update({
    status:status||shipment.status,raw_provider_status:rawStatus||null,
    carrier:courier.name||undefined,tracking_number:courier.tracking_code||undefined,
    tracking_code:courier.tracking_code||undefined,tracking_url:trackingUrl||undefined,
    waybill_url:payload.waybill_document||undefined,
    delivered_at:rawStatus==="completed"?new Date().toISOString():undefined,
    notes:courier.tracking_message||undefined
  }).eq("id",shipment.id);
  if(updateError)throw updateError;
  const events=[...(Array.isArray(payload.package_status)?payload.package_status:[]),...(Array.isArray(payload.events)?payload.events:[])];
  for(const event of events){
    const statusText=String(event.status||event.message||"Shipment update");
    const eventAt=event.datetime||event.captured||new Date().toISOString();
    const providerEventId=[statusText,eventAt,event.location||""].join("|").slice(0,240);
    const {error:eventError}=await admin.from("shipment_tracking_events").upsert({
      shipment_id:shipment.id,status:statusText,message:event.message||statusText,
      location:event.location||null,event_at:eventAt,source:"shipbubble",
      provider_event_id:providerEventId,raw_payload:event
    },{onConflict:"shipment_id,provider_event_id",ignoreDuplicates:true});
    if(eventError)throw eventError;
  }
  return reply({received:true});
 }catch(error){console.error("shipbubble-webhook",error);return reply({error:error instanceof Error?error.message:"Webhook processing failed."},500);}
});
