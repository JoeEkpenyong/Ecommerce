import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!serviceKey || authorization !== "Bearer " + serviceKey) return reply({ error: "Unauthorized." }, 401);
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return reply({ error: "Resend is not configured. Add RESEND_API_KEY to Supabase secrets." }, 503);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!supabaseUrl) return reply({ error: "Supabase is not configured." }, 503);

  const admin = createClient(supabaseUrl, serviceKey);
  let orderId: string;
  try {
    const body = await req.json();
    orderId = String(body.order_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return reply({ error: "A valid order ID is required." }, 400);

    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,order_number,user_id,email,customer_name,total,subtotal,discount,shipping_fee,tax_amount,currency,status,shipping_address,shipping_courier_name,shipping_delivery_eta,order_items(product_name,quantity,size,color,line_total)")
      .eq("id", orderId).single();
    if (orderError || !order) return reply({ error: "Order not found." }, 404);
    if (order.status !== "paid") return reply({ error: "Order payment has not been confirmed." }, 409);
    if (!order.email) return reply({ error: "The order has no customer email address." }, 422);

    const { data: successfulPayment, error: paymentError } = await admin.from("payments")
      .select("id").eq("order_id", order.id).eq("status", "success").limit(1).maybeSingle();
    if (paymentError) throw paymentError;
    if (!successfulPayment) return reply({ error: "No successful payment record exists for this order." }, 409);

    const { error: insertError } = await admin.from("order_confirmation_events")
      .insert({ order_id: order.id, status: "pending" });
    if (insertError && insertError.code !== "23505") throw insertError;

    const { data: existing, error: eventError } = await admin.from("order_confirmation_events")
      .select("status,attempts,updated_at").eq("order_id", order.id).single();
    if (eventError) throw eventError;
    if (existing.status === "sent") return reply({ sent: true, already_sent: true });

    const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: claimed, error: claimError } = await admin.from("order_confirmation_events")
      .update({ status: "processing", attempts: Number(existing.attempts || 0) + 1, last_error: null, updated_at: new Date().toISOString() })
      .eq("order_id", order.id)
      .or("status.in.(pending,failed),and(status.eq.processing,updated_at.lt." + staleBefore + ")")
      .select("order_id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return reply({ sent: false, in_progress: true });

    const address = order.shipping_address || {};
    const itemLines = (order.order_items || []).map((item: any) =>
      "- " + item.product_name + " (" + [item.size, item.color].filter(Boolean).join(" / ") + ") x " + item.quantity + " — NGN " + Number(item.line_total || 0).toLocaleString("en-NG")
    ).join("\n");
    const textBody = [
      "Hello " + (order.customer_name || "Customer") + ",",
      "",
      "Your payment has been confirmed and your SHOP.CO order is now confirmed.",
      "Order: " + order.order_number,
      "",
      "Items:",
      itemLines,
      "",
      "Subtotal: NGN " + Number(order.subtotal || 0).toLocaleString("en-NG"),
      "Discount: NGN " + Number(order.discount || 0).toLocaleString("en-NG"),
      "Shipping: NGN " + Number(order.shipping_fee || 0).toLocaleString("en-NG"),
      "Tax: NGN " + Number(order.tax_amount || 0).toLocaleString("en-NG"),
      "Total paid: NGN " + Number(order.total || 0).toLocaleString("en-NG"),
      "",
      "Delivery address: " + [address.address_line1, address.address_line2, address.city, address.state, address.country].filter(Boolean).join(", "),
      "Courier: " + (order.shipping_courier_name || "To be assigned"),
      "Estimated delivery: " + (order.shipping_delivery_eta || "To be confirmed"),
      "",
      "Thank you for shopping with SHOP.CO.",
    ].join("\n");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("NOTIFICATION_FROM_EMAIL") || "SHOP.CO <notifications@resend.dev>",
        to: [order.email],
        subject: "Order confirmed — " + order.order_number,
        text: textBody,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = String(result?.message || "Resend could not send the confirmation email.");
      await admin.from("order_confirmation_events").update({ status: "failed", last_error: message, updated_at: new Date().toISOString() }).eq("order_id", order.id);
      return reply({ error: message }, 502);
    }

    const now = new Date().toISOString();
    const { error: sentError } = await admin.from("order_confirmation_events")
      .update({ status: "sent", sent_at: now, last_error: null, updated_at: now }).eq("order_id", order.id);
    if (sentError) throw sentError;
    await admin.from("orders").update({ payment_confirmation_sent_at: now }).eq("id", order.id);
    return reply({ sent: true, order_number: order.order_number });
  } catch (error) {
    console.error("send-order-confirmation", error);
    return reply({ error: error instanceof Error ? error.message : "Order confirmation could not be sent." }, 500);
  }
});
