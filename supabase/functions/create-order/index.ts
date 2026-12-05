import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization");
  if (!auth) return reply({ error: "Sign in is required to place an order." }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);

  try {
    const body = await req.json();
    const items = Array.isArray(body.items) ? body.items : [];
    const address = body.address;
    if (!items.length || !address?.recipient_name || !address?.phone || !address?.address_line1 || !address?.city || !address?.state) return reply({ error: "Please provide products and complete delivery details." }, 400);
    const admin = createClient(url, serviceKey);
    const ids = [...new Set(items.map((i: any) => String(i.product_id)))];
    const { data: products, error: productError } = await admin.from("products").select("id,name,price,currency,stock_quantity,active,sku,sizes,colors").in("id", ids);
    if (productError) throw productError;
    if (!products || products.length !== ids.length) return reply({ error: "One or more products are no longer available." }, 400);
    let subtotal = 0;
    const normalized = [];
    for (const item of items) {
      const p = products.find((x: any) => x.id === item.product_id);
      const qty = Math.floor(Number(item.quantity));
      if (!p || !p.active || !Number.isFinite(qty) || qty < 1) return reply({ error: "A product or quantity is invalid." }, 400);
      if (p.stock_quantity < qty) return reply({ error: p.name + " does not have enough stock." }, 409);
      if (item.size && p.sizes?.length && !p.sizes.includes(item.size)) return reply({ error: "Selected size is unavailable for " + p.name }, 400);
      if (item.color && p.colors?.length && !p.colors.includes(item.color)) return reply({ error: "Selected colour is unavailable for " + p.name }, 400);
      subtotal += Number(p.price) * qty;
      normalized.push({ product_id: p.id, product_name: p.name, sku: p.sku, unit_price: p.price, quantity: qty, size: item.size || null, color: item.color || null });
    }
    const currency = products[0].currency || "NGN";
    if (products.some((p: any) => p.currency !== currency)) return reply({ error: "All items in an order must use the same currency." }, 400);
    const shippingFee = Number(Deno.env.get("SHOPCO_SHIPPING_FEE") || "0");
    const total = subtotal + shippingFee;
    const { data: order, error: orderError } = await admin.from("orders").insert({
      user_id: user.id, customer_name: String(address.recipient_name), email: user.email,
      phone: String(address.phone), shipping_address: address, subtotal, shipping_fee: shippingFee,
      total, currency, customer_note: body.customer_note || null
    }).select("id,order_number,total,currency").single();
    if (orderError) throw orderError;
    const { error: lineError } = await admin.from("order_items").insert(normalized.map((line) => ({ ...line, order_id: order.id })));
    if (lineError) { await admin.from("orders").delete().eq("id", order.id); throw lineError; }
    return reply({ order });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Unable to create your order." }, 500);
  }
});
