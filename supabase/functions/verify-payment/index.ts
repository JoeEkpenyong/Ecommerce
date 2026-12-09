import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });


async function sendOrderConfirmation(supabaseUrl: string, serviceRoleKey: string, orderId: string) {
  try {
    const response = await fetch(supabaseUrl + "/functions/v1/send-order-confirmation", {
      method: "POST",
      headers: { Authorization: "Bearer " + serviceRoleKey, apikey: serviceRoleKey, "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId }),
    });
    if (!response.ok) console.error("Order confirmation email was not sent:", await response.text());
  } catch (error) {
    console.error("Order confirmation email request failed:", error);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const authorization = req.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!secret || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return reply({ error: "Payment verification is not configured correctly." }, 503);
  }
  if (!authorization) return reply({ error: "Sign in is required." }, 401);

  try {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();

    if (authError || !user) return reply({ error: "Please sign in again." }, 401);

    let body: { reference?: unknown };
    try {
      body = await req.json();
    } catch {
      return reply({ error: "A valid payment reference is required." }, 400);
    }

    const reference = body.reference;
    if (
      typeof reference !== "string" ||
      reference.length < 5 ||
      reference.length > 100 ||
      !/^[A-Za-z0-9._-]+$/.test(reference)
    ) {
      return reply({ error: "A valid payment reference is required." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: payment, error: paymentLookupError } = await admin
      .from("payments")
      .select("id, order_id, reference, amount, currency, status, orders!inner(id, user_id, order_number, status, currency)")
      .eq("reference", reference)
      .maybeSingle();

    if (paymentLookupError) throw paymentLookupError;
    if (!payment || payment.orders.user_id !== user.id) {
      return reply({ error: "Payment not found." }, 404);
    }
    if (String(payment.currency || "").trim().toUpperCase() !== "NGN" || String(payment.orders.currency || "").trim().toUpperCase() !== "NGN") {
      return reply({ error: "SHOP.CO only accepts NGN payments. Please contact support about this order." }, 409);
    }

    // A previously verified payment can safely return its confirmed result.
    if (payment.status === "success" && payment.orders.status === "paid") {
      await sendOrderConfirmation(supabaseUrl, serviceRoleKey, payment.order_id);
      return reply({ paid: true, order_id: payment.order_id, order_number: payment.orders.order_number });
    }
    if (payment.orders.status !== "pending_payment") {
      return reply({ error: "This order is no longer awaiting payment." }, 409);
    }

    const providerResponse = await fetch(
      "https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference),
      { headers: { Authorization: "Bearer " + secret } },
    );
    const result = await providerResponse.json();

    if (
      !providerResponse.ok ||
      !result?.status ||
      result?.data?.status !== "success" ||
      result?.data?.reference !== reference
    ) {
      // A pending provider transaction is not marked as failed.
      if (result?.data?.status === "failed" || result?.data?.status === "abandoned") {
        const abandoned = result.data.status === "abandoned";
        const { error } = await admin.from("payments").update({
          status: abandoned ? "cancelled" : "failed",
          failure_message: String(result.data.gateway_response || result.message || (abandoned ? "Payment was abandoned." : "Payment failed.")),
          failure_code: result.data.gateway_response_code || null,
          abandoned_at: abandoned ? new Date().toISOString() : null,
          cancelled_at: abandoned ? new Date().toISOString() : null,
          provider_response: result.data,
        }).eq("id", payment.id).neq("status", "success");
        if (error) throw error;
      }

      return reply({
        paid: false,
        order_id: payment.order_id,
        order_number: payment.orders.order_number,
        can_retry: payment.orders.status === "pending_payment" && (result?.data?.status === "failed" || result?.data?.status === "abandoned"),
        payment_status: result?.data?.status || "pending",
        message: result?.message || "Paystack has not confirmed this payment yet.",
      });
    }

    const expectedAmount = Math.round(Number(payment.amount) * 100);
    const receivedAmount = Number(result.data.amount);
    const expectedCurrency = String(payment.currency).trim().toUpperCase();
    const receivedCurrency = String(result.data.currency || "").trim().toUpperCase();

    if (
      !Number.isSafeInteger(expectedAmount) ||
      !Number.isSafeInteger(receivedAmount) ||
      receivedAmount !== expectedAmount ||
      receivedCurrency !== expectedCurrency
    ) {
      return reply({ error: "The verified payment amount or currency does not match this order." }, 409);
    }

    // Only the request that changes the payment to success sends the notification.
    // The order-finalization RPC is safe to call again if a previous attempt was interrupted.
    const { error: paymentUpdateError } = await admin
      .from("payments")
      .update({
        status: "success",
        paid_at: new Date().toISOString(),
        provider_response: result.data,
      })
      .eq("id", payment.id)
      .in("status", ["pending", "processing", "failed", "cancelled"])
      .select("id");

    if (paymentUpdateError) throw paymentUpdateError;

    const { error: finalizeError } = await admin.rpc("finalize_shopco_order", {
      p_order_id: payment.order_id,
      p_action: "paid",
    });
    if (finalizeError) throw finalizeError;

    await sendOrderConfirmation(supabaseUrl, serviceRoleKey, payment.order_id);
    return reply({ paid: true, order_id: payment.order_id, order_number: payment.orders.order_number });
  } catch (error) {
    console.error("verify-payment", error);
    return reply({
      error: error instanceof Error ? error.message : "Could not verify this payment.",
    }, 500);
  }
});
