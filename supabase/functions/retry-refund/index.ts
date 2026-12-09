import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = req.headers.get("Authorization");
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!auth) return reply({ error: "Sign in is required." }, 401);
  if (!secret) return reply({ error: "Paystack is not configured." }, 503);

  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return reply({ error: "Invalid session." }, 401);
  const { data: allowed } = await userClient.rpc("admin_has_permission", { required_permission: "refunds.manage" });
  if (allowed !== true) return reply({ error: "Refund management permission required." }, 403);

  try {
    const { refund_id, account_number, bank_id, currency } = await req.json();
    if (!refund_id) return reply({ error: "Refund ID is required." }, 400);
    if (!/^\d{10}$/.test(String(account_number || ""))) return reply({ error: "Enter the customer's 10-digit bank account number." }, 400);
    if (!/^\d+$/.test(String(bank_id || ""))) return reply({ error: "Enter a valid Paystack bank ID." }, 400);
    if (currency !== "NGN") return reply({ error: "The bank account currency must match the NGN payment." }, 400);

    const { data: refund, error } = await admin.from("refunds")
      .select("id,status,provider_reference,provider,amount,payment_id")
      .eq("id", refund_id).single();
    if (error || !refund) return reply({ error: "Refund request not found." }, 404);
    if (refund.status !== "needs_attention" || refund.provider === "manual") {
      return reply({ error: "Only Paystack refunds requiring bank details can be retried this way." }, 409);
    }
    if (!/^\d+$/.test(String(refund.provider_reference || ""))) {
      return reply({ error: "Verify the Paystack refund first so its refund ID is recorded." }, 409);
    }

    // Bank details are sent directly to Paystack and are never written to SHOP.CO tables or logs.
    const response = await fetch("https://api.paystack.co/refund/retry_with_customer_details/" + encodeURIComponent(refund.provider_reference), {
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({
        refund_account_details: {
          currency: "NGN",
          account_number: String(account_number),
          bank_id: String(bank_id),
        },
      }),
    });
    const body = await response.json();
    if (!response.ok || !body.status) return reply({ error: body.message || "Paystack could not retry this refund." }, 502);

    const providerStatus = String(body.data?.status || "processing").toLowerCase();
    const nextStatus = ["processed", "successful", "success", "completed"].includes(providerStatus)
      ? "succeeded"
      : providerStatus === "pending" ? "pending" : "processing";
    const { error: updateError } = await admin.from("refunds").update({
      status: nextStatus,
      provider_response: body.data,
      provider_reference: body.data?.id ? String(body.data.id) : refund.provider_reference,
      processed_by: user.id,
      processed_at: nextStatus === "succeeded" ? new Date().toISOString() : null,
    }).eq("id", refund.id);
    if (updateError) throw updateError;

    return reply({
      success: true,
      status: nextStatus,
      message: "Paystack accepted the retry. Verify the final provider status before marking the refund complete.",
    });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Refund retry failed." }, 500);
  }
});
