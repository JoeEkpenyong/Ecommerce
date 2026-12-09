import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Sign in is required." }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);
  try {
    const body = await req.json();
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) return reply({ error: "Your cart is empty or too large." }, 400);
    if (!body.expected_quote || typeof body.expected_quote !== "object") return reply({ error: "Please review your current order total before payment." }, 409);
    const items = body.items.map((item: any) => ({
      product_id: item.product_id || item.productId || null,
      product_slug: item.product_slug || item.productSlug || null,
      size: item.size || null, color: item.color || null, quantity: Number(item.quantity),
    }));
    if (items.some((item: any) => (!item.product_id && !item.product_slug) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50)) return reply({ error: "One or more cart items are invalid." }, 400);
    if (!body.shipping_quote_id || !body.shipping_service_code || body.shipping_courier_id === undefined || body.shipping_courier_id === null) {
      return reply({ error: "Choose an available delivery service before confirming your order." }, 400);
    }

    const admin = createClient(url, serviceKey);
    const { data: shippingQuote, error: quoteError } = await admin.from("shipping_quotes")
      .select("*").eq("id", body.shipping_quote_id).eq("user_id", user.id)
      .is("used_order_id", null).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (quoteError) throw quoteError;
    if (!shippingQuote) return reply({ error: "Your delivery quote has expired. Request delivery options again." }, 409);
    const selectedRate = (shippingQuote.rates || []).find((rate: any) =>
      String(rate.service_code) === String(body.shipping_service_code) &&
      String(rate.courier_id) === String(body.shipping_courier_id)
    );
    if (!selectedRate || String(selectedRate.currency || "NGN").toUpperCase() !== "NGN") {
      return reply({ error: "The selected delivery service is invalid. Request new delivery options." }, 409);
    }
    const shippingFee = Number(selectedRate.rate_card_amount ?? selectedRate.total);
    if (!Number.isFinite(shippingFee) || shippingFee < 0) return reply({ error: "The selected delivery price is invalid." }, 409);

    const { data: order, error } = await admin.rpc("create_shopco_order_with_coupon", {
      p_user_id: user.id, p_items: items, p_address: body.address,
      p_shipping_fee: shippingFee,
      p_customer_note: String(body.customer_note || "").slice(0, 1000) || null,
      p_coupon_code: String(body.coupon_code || "").trim().toUpperCase() || null,
      p_expected_quote: body.expected_quote,
    });
    if (error) throw error;
    const { error: orderUpdateError } = await admin.from("orders").update({
      shipping_quote_id: shippingQuote.id,
      shipping_courier_name: selectedRate.courier_name,
      shipping_service_code: selectedRate.service_code,
      shipping_courier_id: String(selectedRate.courier_id),
      shipping_request_token: shippingQuote.request_token,
      shipping_delivery_eta: selectedRate.delivery_eta || null,
    }).eq("id", order.id).eq("user_id", user.id);
    if (orderUpdateError) throw orderUpdateError;
    const { error: quoteUpdateError } = await admin.from("shipping_quotes").update({ used_order_id: order.id })
      .eq("id", shippingQuote.id).is("used_order_id", null);
    if (quoteUpdateError) throw quoteUpdateError;
    return reply({ order: { ...order, shipping_fee: shippingFee, shipping_courier_name: selectedRate.courier_name, shipping_delivery_eta: selectedRate.delivery_eta || null } });
  } catch (error) {
    console.error("create-order", error);
    const message = error instanceof Error ? error.message : "Unable to create your order.";
    return reply({ error: message }, 200);
  }
});
