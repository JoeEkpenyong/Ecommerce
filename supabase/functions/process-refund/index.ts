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
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });

  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return reply({ error: "Invalid session." }, 401);
  const { data: allowed, error: permissionError } = await userClient.rpc("admin_has_permission", {
    required_permission: "refunds.manage",
  });
  if (permissionError || allowed !== true) return reply({ error: "Refund management permission required." }, 403);

  try {
    const { refund_id } = await req.json();
    if (!refund_id) return reply({ error: "Refund ID is required." }, 400);

    const { data: refund, error } = await admin.from("refunds")
      .select("*,payments(reference,status,amount,currency),orders(total,status)")
      .eq("id", refund_id).single();
    if (error || !refund) return reply({ error: "Refund request not found." }, 404);
    if (!["success", "partially_refunded"].includes(refund.payments?.status)) {
      return reply({ error: "Only successful payments can be refunded." }, 409);
    }

    // This RPC locks the payment row and reserves the refundable balance atomically.
    const { data: prepared, error: prepareError } = await userClient.rpc("admin_prepare_shopco_refund", {
      p_refund_id: refund_id,
    });
    if (prepareError || !prepared) return reply({ error: prepareError?.message || "This refund cannot be processed." }, 409);

    if (refund.orders?.status && !["refund_processing", "refunded", "cancelled"].includes(refund.orders.status)) {
      const { error: orderError } = await admin.from("orders")
        .update({ status: "refund_processing" }).eq("id", refund.order_id);
      if (orderError) throw orderError;
    }

    const paystackReference = "shopco_refund_" + String(refund.idempotency_key).replaceAll("-", "");
    await admin.from("refunds").update({ provider_reference: paystackReference }).eq("id", refund.id);
    const response = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction: refund.payments.reference,
        amount: Math.round(Number(refund.amount) * 100),
        reference: paystackReference,
        customer_note: refund.reason || "SHOP.CO customer refund",
        merchant_note: "SHOP.CO refund request " + refund.id,
      }),
    });
    let result = await response.json();
    if (!response.ok || !result.status) {
      // A duplicate-reference response means Paystack may already have accepted
      // this exact refund. Fetch it instead of creating another transfer.
      if (response.status === 409 || String(result.message || "").toLowerCase().includes("already exists")) {
        const lookup = await fetch("https://api.paystack.co/refund?reference=" + encodeURIComponent(paystackReference), {
          headers: { Authorization: "Bearer " + secret },
        });
        const lookupBody = await lookup.json();
        const existing = Array.isArray(lookupBody.data)
          ? lookupBody.data.find((item: any) => item.reference === paystackReference)
          : null;
        if (lookup.ok && lookupBody.status && existing) {
          result = { status: true, data: existing, message: "Existing refund retrieved by idempotent reference." };
        } else {
          await admin.from("refunds").update({ status: "processing", provider_response: lookupBody }).eq("id", refund.id);
          return reply({ success: true, status: "processing", message: "Paystack's existing refund is being looked up. Verify its status before retrying." });
        }
      } else {
        await admin.from("refunds").update({
          status: "failed",
          provider_response: result,
        }).eq("id", refund.id);
        return reply({ error: result.message || "Paystack could not accept the refund request." }, 502);
      }
    }

    const providerId = result.data?.id ? String(result.data.id) : null;
    let providerResult = result;
    let providerStatus = String(result.data?.status || "pending").toLowerCase();

    // Verify the provider's current refund state instead of treating acceptance as success.
    if (providerId) {
      const verification = await fetch("https://api.paystack.co/refund/" + encodeURIComponent(providerId), {
        headers: { Authorization: "Bearer " + secret },
      });
      const verificationBody = await verification.json();
      if (verification.ok && verificationBody.status) {
        providerResult = verificationBody;
        providerStatus = String(verificationBody.data?.status || providerStatus).toLowerCase();
      }
    }

    const successful = ["processed", "successful", "success", "completed"].includes(providerStatus);
    const needsAttention = providerStatus === "needs-attention";
    const failed = ["failed", "rejected", "cancelled"].includes(providerStatus);
    const nextStatus = successful ? "succeeded" : failed ? "failed" : needsAttention ? "needs_attention" : providerStatus === "pending" ? "pending" : "processing";

    const { error: updateError } = await admin.from("refunds").update({
      status: nextStatus,
      provider_reference: providerId || paystackReference,
      provider_response: providerResult,
      processed_by: user.id,
      processed_at: successful ? new Date().toISOString() : null,
    }).eq("id", refund.id);
    if (updateError) throw updateError;

    if (!successful) {
      return reply({
        success: true,
        status: nextStatus,
        provider_status: providerStatus,
        provider_reference: providerId,
        message: failed
          ? "Paystack reported that this refund failed. Review the provider response before retrying."
          : "Paystack accepted the refund request. Its final outcome is still pending verification.",
      });
    }

    const { data: completedRefunds, error: totalsError } = await admin.from("refunds")
      .select("amount").eq("payment_id", refund.payment_id).eq("status", "succeeded");
    if (totalsError) throw totalsError;
    const refundedTotal = (completedRefunds || []).reduce((sum: number, row: any) => sum + Number(row.amount), 0);
    const paymentStatus = refundedTotal >= Number(refund.payments.amount) ? "refunded" : "partially_refunded";
    const { error: paymentError } = await admin.from("payments").update({ status: paymentStatus }).eq("id", refund.payment_id);
    if (paymentError) throw paymentError;

    const { data: orderRefunds, error: orderTotalsError } = await admin.from("refunds")
      .select("amount").eq("order_id", refund.order_id).eq("status", "succeeded");
    if (orderTotalsError) throw orderTotalsError;
    const totalRefunded = (orderRefunds || []).reduce((sum: number, row: any) => sum + Number(row.amount), 0);
    const fullyRefunded = totalRefunded >= Number(refund.orders?.total || 0);
    if (fullyRefunded) {
      const { error: orderError } = await admin.from("orders").update({ status: "refunded" }).eq("id", refund.order_id);
      if (orderError) throw orderError;
    }
    return reply({
      success: true,
      status: "succeeded",
      provider_reference: providerId,
      payment_status: paymentStatus,
      order_status: fullyRefunded ? "refunded" : "refund_processing",
    });
  } catch (error) {
    console.error(error);
    return reply({ error: error instanceof Error ? error.message : "Refund failed." }, 500);
  }
});
