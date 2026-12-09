import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function normalizePhone(value: string) {
  let phone = String(value || "").replace(/[^0-9+]/g, "");
  if (phone.startsWith("0")) phone = "+234" + phone.slice(1);
  if (/^234/.test(phone)) phone = "+" + phone;
  if (!phone.startsWith("+")) phone = "+" + phone;
  if (!/^\+[1-9]\d{9,14}$/.test(phone)) throw new Error("Enter a valid international phone number for delivery.");
  return phone;
}

async function shipbubble(path: string, method: string, body?: unknown) {
  const key = Deno.env.get("SHIPBUBBLE_API_KEY");
  if (!key) throw new Error("Shipbubble is not configured. Add SHIPBUBBLE_API_KEY to Supabase secrets.");
  const response = await fetch("https://api.shipbubble.com/v1" + path, {
    method,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok || result?.status !== "success") {
    throw new Error(result?.message || "Shipbubble could not calculate delivery rates.");
  }
  return result.data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Sign in is required." }, 401);
  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);

  try {
    const body = await req.json();
    const recipient = body.recipient || {};
    const items = body.items;
    if (!Array.isArray(items) || !items.length || items.length > 50) return reply({ error: "Your cart is empty or invalid." }, 400);
    const senderAddressCode = Number(Deno.env.get("SHIPBUBBLE_SENDER_ADDRESS_CODE"));
    const categoryId = Number(Deno.env.get("SHIPBUBBLE_PACKAGE_CATEGORY_ID") || "98246239");
    if (!Number.isSafeInteger(senderAddressCode) || senderAddressCode <= 0) {
      return reply({ error: "Add the registered SHOP.CO sender address code as SHIPBUBBLE_SENDER_ADDRESS_CODE in Supabase secrets." }, 503);
    }
    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) return reply({ error: "SHIPBUBBLE_PACKAGE_CATEGORY_ID is invalid." }, 503);

    const name = String(recipient.name || "").trim();
    const phone = normalizePhone(recipient.phone);
    const address = [recipient.address_line1, recipient.address_line2, recipient.city, recipient.state, recipient.postal_code, recipient.country || "Nigeria"].filter(Boolean).join(", ");
    if (!name || !address || !user.email) return reply({ error: "Complete your name, email and delivery address before requesting rates." }, 400);

    const admin = createClient(supabaseUrl, serviceKey);
    const ids = items.map((item: any) => item.product_id).filter(Boolean);
    const slugs = items.map((item: any) => item.product_slug).filter(Boolean);
    let query = admin.from("products").select("id,slug,name,description,price,shipping_weight_kg,active");
    if (ids.length && !slugs.length) query = query.in("id", ids);
    else if (slugs.length && !ids.length) query = query.in("slug", slugs);
    else if (ids.length && slugs.length) query = query.or("id.in.(" + ids.join(",") + "),slug.in.(" + slugs.join(",") + ")");
    else return reply({ error: "Cart products could not be identified." }, 400);
    const { data: products, error: productsError } = await query;
    if (productsError) throw productsError;

    const packageItems = items.map((item: any) => {
      const product = products?.find((row: any) => row.id === item.product_id || row.slug === item.product_slug);
      const quantity = Number(item.quantity);
      if (!product?.active || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) throw new Error("A cart item is invalid or unavailable.");
      return {
        name: product.name,
        description: String(product.description || product.name).slice(0, 250),
        unit_weight: String(Number(product.shipping_weight_kg || 0.5)),
        unit_amount: String(Number(product.price)),
        quantity: String(quantity),
      };
    });
    const totalWeight = packageItems.reduce((sum: number, item: any) => sum + Number(item.unit_weight) * Number(item.quantity), 0);
    const dimension = {
      length: Number(Deno.env.get("SHIPBUBBLE_PACKAGE_LENGTH_CM") || "30"),
      width: Number(Deno.env.get("SHIPBUBBLE_PACKAGE_WIDTH_CM") || "25"),
      height: Number(Deno.env.get("SHIPBUBBLE_PACKAGE_HEIGHT_CM") || "10"),
    };
    if (Object.values(dimension).some((value) => !Number.isFinite(value) || value <= 0)) throw new Error("Shipbubble package dimensions are invalid.");

    const validated = await shipbubble("/shipping/address/validate", "POST", {
      name, email: user.email, phone, address,
    });
    if (!validated?.address_code) throw new Error("Shipbubble did not validate this delivery address.");

    const pickupDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const ratesData = await shipbubble("/shipping/fetch_rates", "POST", {
      sender_address_code: senderAddressCode,
      reciever_address_code: Number(validated.address_code),
      pickup_date: pickupDate,
      category_id: categoryId,
      package_items: packageItems,
      delivery_instructions: String(recipient.delivery_instructions || "").slice(0, 500),
      package_dimension: dimension,
    });
    const rates = Array.isArray(ratesData?.couriers) ? ratesData.couriers : [];
    const usableRates = rates
      .filter((rate: any) => ["NGN", "₦"].includes(String(rate.rate_card_currency || rate.currency || "NGN").toUpperCase()) && Number(rate.rate_card_amount ?? rate.total) > 0)
      .map((rate: any) => ({ ...rate, currency: "NGN", rate_card_amount: Number(rate.rate_card_amount ?? rate.total) }));
    if (!ratesData?.request_token || !usableRates.length) throw new Error("Shipbubble returned no available delivery services for this address.");

    const { data: savedQuote, error: saveError } = await admin.from("shipping_quotes").insert({
      user_id: user.id,
      request_token: ratesData.request_token,
      recipient_address_code: Number(validated.address_code),
      recipient_address: validated,
      rates: usableRates,
      expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    }).select("id,expires_at").single();
    if (saveError) throw saveError;

    return reply({
      shipping_quote_id: savedQuote.id,
      expires_at: savedQuote.expires_at,
      recipient: validated,
      package_weight_kg: totalWeight,
      rates: usableRates.map((rate: any) => ({
        courier_id: String(rate.courier_id),
        courier_name: rate.courier_name,
        service_code: rate.service_code,
        service_type: rate.service_type,
        amount: Number(rate.rate_card_amount ?? rate.total),
        currency: "NGN",
        delivery_eta: rate.delivery_eta || "Delivery estimate unavailable",
        pickup_eta: rate.pickup_eta || null,
        tracking_level: rate.tracking_level ?? null,
      })),
    });
  } catch (error) {
    console.error("quote-shipping", error);
    return reply({ error: error instanceof Error ? error.message : "Could not retrieve delivery options." }, 200);
  }
});
