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
      size: item.size || null, color: item.color || null, quantity: Number(item.quantity)
    }));
    if (items.some((item: any) => (!item.product_id && !item.product_slug) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50)) return reply({ error: "One or more cart items are invalid." }, 400);

    const admin = createClient(url, serviceKey);
    const { data: shippingSetting, error: shippingSettingError } = await admin.from("store_settings").select("setting_value").eq("setting_key", "shipping").maybeSingle();
    if (shippingSettingError) throw shippingSettingError;
    const configuredShippingFee = shippingSetting?.setting_value?.default_fee ?? Deno.env.get("SHOPCO_SHIPPING_FEE") ?? "22500";
    const shippingFee = Number(configuredShippingFee);
    if (!Number.isFinite(shippingFee) || shippingFee < 0) return reply({ error: "Shipping is not configured correctly." }, 503);

    const { data: order, error } = await admin.rpc("create_shopco_order_with_coupon", {
      p_user_id: user.id,
      p_items: items,
      p_address: body.address,
      p_shipping_fee: shippingFee,
      p_customer_note: String(body.customer_note || "").slice(0, 1000) || null,
      p_coupon_code: String(body.coupon_code || "").trim().toUpperCase() || null,
      p_expected_quote: body.expected_quote
    });
    if (error) throw error;
    return reply({ order });
  } catch (error) {
    console.error("create-order", error);
    const message = error instanceof Error ? error.message : "Unable to create your order.";
    // Keep application validation messages in the JSON body so the storefront can
    // display the exact reason and request customer confirmation when needed.
    return reply({ error: message }, 200);
  }
});
