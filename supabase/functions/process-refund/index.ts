import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization"),secret=Deno.env.get("PAYSTACK_SECRET_KEY");
 if(!auth)return reply({error:"Sign in is required."},401);
 if(!secret)return reply({error:"Paystack is not configured."},503);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const userClient=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}}});
 const {data:{user}}=await userClient.auth.getUser();if(!user)return reply({error:"Invalid session."},401);
 const {data:allowed,error:permissionError}=await userClient.rpc("admin_has_permission",{required_permission:"refunds.manage"});
 if(permissionError||allowed!==true)return reply({error:"Refund management permission required."},403);
 try{
  const {refund_id}=await req.json();if(!refund_id)return reply({error:"Refund ID is required."},400);
  const {data:refund,error}=await admin.from("refunds").select("*,payments(reference,status,amount,currency),orders(total,status)").eq("id",refund_id).single();
  if(error||!refund)return reply({error:"Refund request not found."},404);
  if(!["requested","failed"].includes(refund.status)||!["success","partially_refunded"].includes(refund.payments?.status))return reply({error:"Only requested refunds for successful payments can be processed."},409);
  const {data:prior}=await admin.from("refunds").select("amount").eq("payment_id",refund.payment_id).in("status",["processing","succeeded"]).neq("id",refund.id);
  const committed=(prior||[]).reduce((sum:any,row:any)=>sum+Number(row.amount),0);
  if(committed+Number(refund.amount)>Number(refund.payments.amount))return reply({error:"Refund amount exceeds the remaining paid amount."},409);
  await admin.from("refunds").update({status:"processing",processed_by:user.id}).eq("id",refund.id);
  if (refund.orders?.status && !["refund_processing","refunded","cancelled"].includes(refund.orders.status)) {
    const { error: orderProcessingError } = await admin.from("orders").update({ status: "refund_processing" }).eq("id", refund.order_id);
    if (orderProcessingError) throw orderProcessingError;
  }
  const response=await fetch("https://api.paystack.co/refund",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:JSON.stringify({transaction:refund.payments.reference,amount:Math.round(Number(refund.amount)*100)})});
  const result=await response.json();
  if(!response.ok||!result.status){await admin.from("refunds").update({status:"failed"}).eq("id",refund.id);return reply({error:result.message||"Paystack could not process the refund."},502);}
  await admin.from("refunds").update({status:"succeeded",provider_reference:String(result.data?.id||refund.payments.reference),processed_at:new Date().toISOString()}).eq("id",refund.id);
  const {data:completedRefunds,error:refundTotalsError}=await admin.from("refunds").select("amount").eq("payment_id",refund.payment_id).eq("status","succeeded");
  if(refundTotalsError)throw refundTotalsError;
  const refundedTotal=(completedRefunds||[]).reduce((sum:number,row:any)=>sum+Number(row.amount),0);
  const paymentStatus=refundedTotal>=Number(refund.payments.amount)?"refunded":"partially_refunded";
  const {error:paymentStatusError}=await admin.from("payments").update({status:paymentStatus}).eq("id",refund.payment_id);
  if(paymentStatusError)throw paymentStatusError;
  const {data:orderRefunds,error:orderRefundError}=await admin.from("refunds").select("amount").eq("order_id",refund.order_id).eq("status","succeeded");
  if(orderRefundError)throw orderRefundError;
  const totalRefunded=(orderRefunds||[]).reduce((sum:number,row:any)=>sum+Number(row.amount),0);
  const fullyRefunded=totalRefunded>=Number(refund.orders?.total||0);
  if(fullyRefunded){
    const {error:orderStatusError}=await admin.from("orders").update({status:"refunded"}).eq("id",refund.order_id);
    if(orderStatusError)throw orderStatusError;
  }
  return reply({success:true,provider_reference:result.data?.id||null,payment_status:paymentStatus,order_status:fullyRefunded?"refunded":"refund_processing"});
 }catch(error){console.error(error);return reply({error:error instanceof Error?error.message:"Refund failed."},500);}
});
