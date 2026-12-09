import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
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

function constantTimeEqual(left: string, right: string) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;

  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    difference |= (a[index] || 0) ^ (b[index] || 0);
  }

  return difference === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const signature = req.headers.get("x-paystack-signature");
  const rawBody = await req.text();

  if (!secret || !signature) return reply({ error: "Unauthorized." }, 401);

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"],
    );
    const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
    const expectedSignature = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");

    if (!constantTimeEqual(expectedSignature, signature)) {
      return reply({ error: "Invalid webhook signature." }, 401);
    }

    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return reply({ error: "Invalid webhook payload." }, 400);
    }

    // Ignore unrelated events. Paystack will receive an acknowledgement.
    if (event?.event !== "charge.success" && event?.event !== "charge.failed") return reply({ received: true });

    const reference = event?.data?.reference;
    if (typeof reference !== "string" || reference.length < 5 || reference.length > 100) {
      return reply({ error: "Invalid payment reference." }, 400);
    }
    if (event.event === "charge.success" && event?.data?.status !== "success") {
      return reply({ error: "Invalid successful-payment event." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return reply({ error: "Payment processing is not configured." }, 503);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: payment, error: lookupError } = await admin
      .from("payments")
      .select("id, order_id, amount, currency, orders!inner(user_id, order_number, currency, status)")
      .eq("reference", reference)
      .maybeSingle();

    if (lookupError) throw lookupError;
    // A webhook can arrive for a reference that was never stored; do not create an order from it.
    if (!payment) return reply({ received: true });
    if (String(payment.currency || "").trim().toUpperCase() !== "NGN" || String(payment.orders.currency || "").trim().toUpperCase() !== "NGN") {
      console.error("Rejected non-NGN payment/order for reference:", reference);
      return reply({ error: "SHOP.CO only accepts NGN payments." }, 400);
    }
    if (event.event === "charge.failed") {
      const { error: failedUpdateError } = await admin.from("payments").update({
        status: "failed",
        failure_message: String(event.data.gateway_response || "Paystack reported a failed payment."),
        failure_code: event.data.gateway_response_code || null,
        provider_response: event.data,
      }).eq("id", payment.id).in("status", ["pending", "processing"]);
      if (failedUpdateError) throw failedUpdateError;
      return reply({ received: true });
    }

    if (payment.orders.status !== "pending_payment" && payment.orders.status !== "paid") {
      console.error("Rejected payment for non-payable order:", reference);
      return reply({ error: "Order is no longer awaiting payment." }, 409);
    }

    const expectedAmount = Math.round(Number(payment.amount) * 100);
    const receivedAmount = Number(event.data.amount);
    const expectedCurrency = String(payment.currency).trim().toUpperCase();
    const receivedCurrency = String(event.data.currency || "").trim().toUpperCase();

    if (
      !Number.isSafeInteger(expectedAmount) ||
      !Number.isSafeInteger(receivedAmount) ||
      receivedAmount !== expectedAmount ||
      receivedCurrency !== expectedCurrency
    ) {
      console.error("Paystack webhook amount/currency mismatch for reference:", reference);
      return reply({ error: "Payment amount or currency mismatch." }, 400);
    }

    const { error: updateError } = await admin
      .from("payments")
      .update({
        status: "success",
        paid_at: new Date().toISOString(),
        provider_response: event.data,
      })
      .eq("id", payment.id)
      .in("status", ["pending", "processing", "failed", "cancelled"]);

    if (updateError) throw updateError;

    // This RPC commits only reservations still marked as reserved, so retries are safe.
    const { error: finalizeError } = await admin.rpc("finalize_shopco_order", {
      p_order_id: payment.order_id,
      p_action: "paid",
    });
    if (finalizeError) throw finalizeError;

    await sendOrderConfirmation(supabaseUrl, serviceRoleKey, payment.order_id);

    // Book the already-selected courier after Paystack confirms payment.
    // Shipment failure is logged for administrator retry and never reverses a successful payment.
    try {
      const shipmentResponse = await fetch(supabaseUrl + "/functions/v1/create-shipment", {
        method: "POST",
        headers: { Authorization: "Bearer " + serviceRoleKey, apikey: serviceRoleKey, "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: payment.order_id }),
      });
      if (!shipmentResponse.ok) console.error("Shipbubble shipment creation failed:", await shipmentResponse.text());
      else {
        const shipmentResult = await shipmentResponse.json();
        if (shipmentResult?.error) console.error("Shipbubble shipment creation failed:", shipmentResult.error);
      }
    } catch (shipmentError) {
      console.error("Shipbubble shipment request failed:", shipmentError);
    }
    return reply({ received: true });
  } catch (error) {
    console.error("payment-webhook", error);
    // A 500 response lets Paystack retry transient database failures.
    return reply({ error: "Payment event could not be processed." }, 500);
  }
});
