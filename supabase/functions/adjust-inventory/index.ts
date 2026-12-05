import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization) return reply({ error: "Sign in is required." }, 401);
  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return reply({ error: "Invalid session." }, 401);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return reply({ error: "Administrator access required." }, 403);
  try {
    const body = await req.json();
    if (!body.inventory_id || !Number.isInteger(body.quantity_on_hand) || body.quantity_on_hand < 0) {
      return reply({ error: "A valid inventory ID and non-negative whole-number stock quantity are required." }, 400);
    }
    const { data, error } = await admin.rpc("admin_adjust_shopco_inventory", {
      p_inventory_id: body.inventory_id,
      p_quantity_on_hand: body.quantity_on_hand,
      p_reorder_level: Number.isInteger(body.reorder_level) && body.reorder_level >= 0 ? body.reorder_level : null,
      p_reason: String(body.reason || "Admin adjustment").slice(0, 300)
    });
    if (error) throw error;
    return reply({ inventory: data });
  } catch (error) {
    console.error("adjust-inventory", error);
    return reply({ error: error instanceof Error ? error.message : "Inventory adjustment failed." }, 400);
  }
});
