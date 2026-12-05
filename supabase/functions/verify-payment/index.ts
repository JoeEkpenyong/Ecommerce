import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!secret) return reply({ error: "Payment provider is not configured." }, 503);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization");
  if (!auth) return reply({ error: "Sign in is required." }, 401);
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await client.auth.getUser();
  if (!user) return reply({ error: "Please sign in again." }, 401);
  try {
    const { reference } = await req.json();
    if (!reference) return reply({ error: "Payment reference is required." }, 400);
    const admin = createClient(url, serviceKey);
    const { data: payment } = await admin.from("payments").select("*,orders!inner(id,user_id,order_number)").eq("reference", reference).single();
    if (!payment || payment.orders.user_id !== user.id) return reply({ error: "Payment not found." }, 404);
    const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), { headers: { Authorization: "Bearer " + secret } });
    const result = await response.json();
    if (!response.ok || !result.status || result.data.status !== "success") {
      await admin.from("payments").update({ status: "failed", provider_response: result }).eq("id", payment.id);
      return reply({ paid: false, error: result.message || "Payment has not been completed." }, 400);
    }
    if (Math.round(Number(result.data.amount)) !== Math.round(Number(payment.amount) * 100) || result.data.currency !== payment.currency) return reply({ error: "Payment amount or currency did not match the order." }, 409);
    await admin.from("payments").update({ status: "success", paid_at: new Date().toISOString(), provider_response: result.data }).eq("id", payment.id);
    await admin.from("orders").update({ status: "paid" }).eq("id", payment.order_id);
    await admin.from("notifications").insert({ user_id: user.id, title: "Payment received", message: "Payment for " + payment.orders.order_number + " was confirmed." });
    return reply({ paid: true, order_number: payment.orders.order_number });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Could not verify payment." }, 500);
  }
});
