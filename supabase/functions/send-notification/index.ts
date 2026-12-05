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
 const {data:profile}=await admin.from("profiles").select("role").eq("id",user.id).single();
 if(profile?.role!=="admin")return reply({error:"Administrator access required."},403);
 try{
  const {user_id,title,message,email}=await req.json();
  if(!user_id||!title||!message)return reply({error:"Recipient, title and message are required."},400);
  const {error}=await admin.from("notifications").insert({user_id,title:String(title).slice(0,160),message:String(message).slice(0,2000)});
  if(error)throw error;
  const apiKey=Deno.env.get("RESEND_API_KEY");
  if(apiKey&&email){
   const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from:Deno.env.get("NOTIFICATION_FROM_EMAIL")||"SHOP.CO <notifications@resend.dev>",to:[email],subject:String(title).slice(0,160),text:String(message).slice(0,5000)})});
   if(!response.ok)console.error("Email provider rejected notification",await response.text());
  }
  return reply({sent:true,email_attempted:Boolean(apiKey&&email)});
 }catch(error){console.error(error);return reply({error:error instanceof Error?error.message:"Notification failed."},500);}
});
