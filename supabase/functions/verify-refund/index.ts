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
    const { refund_id } = await req.json();
    const { data: refund, error } = await admin.from("refunds")
      .select("*,payments(id,amount,status),orders(id,total,status)")
      .eq("id", refund_id).single();
    if (error || !refund) return reply({ error: "Refund request not found." }, 404);
    if (refund.provider === "manual") return reply({ error: "This refund was recorded manually and cannot be verified through Paystack." }, 409);
    if (!["pending", "processing", "failed", "needs_attention"].includes(refund.status)) return reply({ error: "Only non-finalized provider refunds can be verified." }, 409);
    if (!refund.provider_reference) return reply({ error: "Paystack refund reference is not available yet." }, 409);

    const numericProviderId = /^\d+$/.test(String(refund.provider_reference));
    const endpoint = numericProviderId
      ? "https://api.paystack.co/refund/" + encodeURIComponent(refund.provider_reference)
      : "https://api.paystack.co/refund?reference=" + encodeURIComponent(refund.provider_reference);
    const response = await fetch(endpoint, { headers: { Authorization: "Bearer " + secret } });
    const body = await response.json();
    if (!response.ok || !body.status) return reply({ error: body.message || "Paystack refund status could not be verified." }, 502);
    const providerRefund = Array.isArray(body.data)
      ? body.data.find((item: any) => item.reference === refund.provider_reference) || body.data[0]
      : body.data;
    if (!providerRefund) return reply({ error: "Paystack has not returned a refund record for this reference yet." }, 404);

    const providerStatus = String(providerRefund.status || "pending").toLowerCase();
    const successful = ["processed", "successful", "success", "completed"].includes(providerStatus);
    const needsAttention = providerStatus === "needs-attention";
    const failed = ["failed", "rejected", "cancelled"].includes(providerStatus);
    const nextStatus = successful ? "succeeded" : failed ? "failed" : needsAttention ? "needs_attention" : providerStatus === "pending" ? "pending" : "processing";

    const { error: updateError } = await admin.from("refunds").update({
      status: nextStatus,
      provider_response: providerRefund,
      provider_reference: providerRefund.id ? String(providerRefund.id) : refund.provider_reference,
      processed_at: successful ? new Date().toISOString() : null,
    }).eq("id", refund.id);
    if (updateError) throw updateError;

    if (successful) {
      const { data: totals, error: totalsError } = await admin.from("refunds")
        .select("amount").eq("payment_id", refund.payment_id).eq("status", "succeeded");
      if (totalsError) throw totalsError;
      const total = (totals || []).reduce((sum: number, row: any) => sum + Number(row.amount), 0);
      const paymentStatus = total >= Number(refund.payments.amount) ? "refunded" : "partially_refunded";
      const { error: paymentError } = await admin.from("payments").update({ status: paymentStatus }).eq("id", refund.payment_id);
      if (paymentError) throw paymentError;

      const { data: orderTotals, error: orderTotalsError } = await admin.from("refunds")
        .select("amount").eq("order_id", refund.order_id).eq("status", "succeeded");
      if (orderTotalsError) throw orderTotalsError;
      const orderTotal = (orderTotals || []).reduce((sum: number, row: any) => sum + Number(row.amount), 0);
      if (orderTotal >= Number(refund.orders?.total || 0)) {
        const { error: orderError } = await admin.from("orders").update({ status: "refunded" }).eq("id", refund.order_id);
        if (orderError) throw orderError;
      }
    }

    return reply({ success: true, status: nextStatus, provider_status: providerStatus });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Refund verification failed." }, 500);
  }
});
