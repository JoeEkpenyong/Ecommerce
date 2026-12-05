import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  const signature = req.headers.get("x-paystack-signature");
  const raw = await req.text();
  if (!secret || !signature) return reply({ error: "Unauthorized" }, 401);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  const expected = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected !== signature) return reply({ error: "Invalid signature" }, 401);
  const event = JSON.parse(raw);
  if (event.event === "charge.success") {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: payment } = await admin.from("payments").select("id,order_id,amount,currency").eq("reference", event.data.reference).single();
    if (payment && Math.round(Number(event.data.amount)) === Math.round(Number(payment.amount) * 100) && event.data.currency === payment.currency) {
      await admin.from("payments").update({ status: "success", paid_at: new Date().toISOString(), provider_response: event.data }).eq("id", payment.id);
      await admin.from("orders").update({ status: "paid" }).eq("id", payment.order_id);
    }
  }
  return reply({ received: true });
});
