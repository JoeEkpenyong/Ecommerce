import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Sign in is required." }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);

  try {
    const body = await req.json();
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) return reply({ error: "Your cart is empty or too large." }, 400);
    const items = body.items.map((item: any) => ({
      product_slug: item.product_slug || item.productSlug || null,
      product_id: item.product_id || item.productId || null,
      size: item.size || null,
      color: item.color || null,
      quantity: Number(item.quantity),
    }));
    if (items.some((item: any) => (!item.product_id && !item.product_slug) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 50)) return reply({ error: "One or more cart items are invalid." }, 400);
    const shippingFee = Number(body.shipping_fee ?? 0);
    if (!Number.isFinite(shippingFee) || shippingFee < 0) return reply({ error: "Shipping fee is invalid." }, 400);

    const admin = createClient(url, serviceKey);
    const { data: quote, error } = await admin.rpc("quote_shopco_checkout", {
      p_user_id: user.id,
      p_items: items,
      p_coupon_code: String(body.coupon_code || "").trim().toUpperCase() || null,
      p_shipping_fee: shippingFee,
    });
    if (error) throw error;

    const { data: taxSetting, error: taxError } = await admin.from("store_settings")
      .select("setting_value").eq("setting_key", "tax").maybeSingle();
    if (taxError) throw taxError;
    const taxConfig = taxSetting?.setting_value || {};
    const taxRate = taxConfig.enabled ? Number(taxConfig.rate_percent || 0) : 0;
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new Error("Store tax configuration is invalid.");
    const taxableAmount = Math.max(0, Number(quote.subtotal) - Number(quote.discount));
    quote.tax_amount = Math.round(taxableAmount * taxRate) / 100;
    quote.tax_amount = Math.round(quote.tax_amount * 100) / 100;
    quote.total = Math.round((Number(quote.total) + quote.tax_amount) * 100) / 100;
    return reply({ quote });
  } catch (error) {
    console.error("quote-checkout", error);
    return reply({ error: error instanceof Error ? error.message : "Unable to review your cart." }, 200);
  }
});
