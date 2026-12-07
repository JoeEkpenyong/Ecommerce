import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!secret) return reply({ error: "Payment provider is not configured. Contact the store administrator." }, 503);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization");
  if (!auth) return reply({ error: "Sign in is required." }, 401);
  const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await client.auth.getUser();
  if (!user) return reply({ error: "Please sign in again." }, 401);
  try {
    const { order_id } = await req.json();
    const admin = createClient(url, serviceKey);
    const { data: order, error } = await admin.from("orders").select("*").eq("id", order_id).eq("user_id", user.id).single();
    if (error || !order) return reply({ error: "Order not found." }, 404);
    if (order.status !== "pending_payment") return reply({ error: "This order is not awaiting payment." }, 409);
    if (String(order.currency || "").trim().toUpperCase() !== "NGN") return reply({ error: "This order is not denominated in NGN. Please create a new order." }, 409);
    const reference = "SHOPCO-" + crypto.randomUUID().replaceAll("-", "");
    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) return reply({ error: "The order amount is invalid." }, 400);
    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, amount, currency: "NGN", reference, callback_url: Deno.env.get("PAYSTACK_CALLBACK_URL"), metadata: { order_id: order.id, order_number: order.order_number } })
    });
    const result = await response.json();
    if (!response.ok || !result.status) return reply({ error: result.message || "Could not start payment." }, 502);
    const { error: paymentError } = await admin.from("payments").insert({ order_id: order.id, reference, amount: order.total, currency: "NGN" });
    if (paymentError) throw paymentError;
    return reply({ authorization_url: result.data.authorization_url, reference, order_number: order.order_number });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Payment initialization failed." }, 500);
  }
});
