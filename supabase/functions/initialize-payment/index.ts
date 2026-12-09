import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!secret) return reply({ error: "Payment provider is not configured. Contact the store administrator." }, 503);
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Sign in is required." }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply({ error: "Please sign in again." }, 401);

  const admin = createClient(url, serviceKey);
  let paymentId: string | null = null;
  try {
    const body = await req.json();
    const orderId = body.order_id;
    if (typeof orderId !== "string") return reply({ error: "A valid order is required." }, 400);
    const { data: order, error } = await admin.from("orders").select("*").eq("id", orderId).eq("user_id", user.id).single();
    if (error || !order) return reply({ error: "Order not found." }, 404);
    if (order.status !== "pending_payment") return reply({ error: "This order is not awaiting payment." }, 409);
    if (String(order.currency || "").trim().toUpperCase() !== "NGN") return reply({ error: "This order is not denominated in NGN." }, 409);

    // The database locks the order row and creates one active payment attempt atomically.
    const { data: attempt, error: attemptError } = await admin.rpc("create_shopco_payment_attempt", {
      p_order_id: order.id,
      p_user_id: user.id,
    });
    if (attemptError) {
      const message = attemptError.message || "A payment attempt could not be created.";
      if (message.includes("PAYMENT_ATTEMPT_IN_PROGRESS") || message.includes("PAYMENT_ALREADY_CONFIRMED")) return reply({ error: message }, 409);
      throw attemptError;
    }
    paymentId = attempt.payment_id;
    const reference = attempt.reference;
    const amount = Math.round(Number(attempt.amount) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("The order amount is invalid.");

    const callbackUrl = Deno.env.get("PAYSTACK_CALLBACK_URL");
    const payload: Record<string, unknown> = {
      email: user.email, amount, currency: "NGN", reference,
      metadata: { order_id: order.id, order_number: order.order_number, user_id: user.id },
    };
    if (callbackUrl) payload.callback_url = callbackUrl;

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || !result?.status || !result?.data?.authorization_url) {
      await admin.from("payments").update({
        status: "failed", failure_message: String(result?.message || "Paystack initialization failed."),
        provider_response: result,
      }).eq("id", paymentId).eq("status", "pending");
      return reply({ error: result?.message || "Could not start payment. You can retry checkout." }, 502);
    }

    const { error: updateError } = await admin.from("payments").update({
      status: "processing", provider_response: result.data,
    }).eq("id", paymentId);
    if (updateError) throw updateError;
    return reply({ authorization_url: result.data.authorization_url, reference, order_number: order.order_number });
  } catch (error) {
    if (paymentId) {
      await admin.from("payments").update({
        status: "failed", failure_message: error instanceof Error ? error.message : "Payment initialization failed.",
      }).eq("id", paymentId).in("status", ["pending", "processing"]);
    }
    console.error("initialize-payment", error);
    return reply({ error: error instanceof Error ? error.message : "Payment initialization failed." }, 500);
  }
});
