import { apiRequest } from "../config/supabase.js";
import { apiRequest } from "../config/supabase.js";
import { recordPaymentConfirmation } from "./orderService.js";

export function isPaymentConfigured() {
  return Boolean(window.PAYSTACK_PUBLIC_KEY);
}

export function isPaymentReady() {
  return isPaymentConfigured() && Boolean(window.PaystackPop) && Boolean(window.SHOPCO_API_BASE_URL);
}

export async function initializePayment({ email, amount, reference } = {}) {
  if (!email || !Number(amount) || Number(amount) <= 0) {
    throw new Error("A valid email and payment amount are required.");
  }
  if (!isPaymentConfigured() || !window.PaystackPop) {
    throw new Error("Paystack is not configured. Add your public key and approved Paystack script before accepting payments.");
  }
  return new Promise((resolve, reject) => {
    try {
      const handler = window.PaystackPop.setup({
        key: window.PAYSTACK_PUBLIC_KEY,
        email,
        amount: Math.round(Number(amount) * 100),
        ref: reference || "SHOPCO-" + Date.now(),
        onClose: () => reject(new Error("Payment window was closed.")),
        callback: (response) => resolve(response)
      });
      handler.openIframe();
    } catch (error) { reject(error); }
  });
}


// Payment verification must happen on the trusted backend. Never verify a charge
// by trusting the browser callback alone.
export async function verifyPayment({ reference, orderId } = {}) {
  if (!reference || !orderId) throw new Error("A payment reference and order ID are required.");
  const result = await apiRequest("payments/verify", {
    method: "POST",
    body: { reference, orderId, provider: "paystack" }
  });
  if (result?.verified !== true) {
    throw new Error(result?.message || "The payment provider has not confirmed this payment.");
  }
  return result;
}

export async function processPayment({ email, amount, orderId, reference } = {}) {
  if (!orderId) throw new Error("An order ID is required before payment.");
  const referenceKey = "shopco-payment-reference-" + orderId;
  const savedReference = sessionStorage.getItem(referenceKey);
  const callback = savedReference
    ? { reference: savedReference, resumed: true }
    : await initializePayment({ email, amount, reference });

  if (!callback.reference) throw new Error("The payment provider did not return a transaction reference.");
  sessionStorage.setItem(referenceKey, callback.reference);

  const verification = await verifyPayment({
    reference: callback.reference,
    orderId
  });
  const order = await recordPaymentConfirmation(orderId, {
    verified: true,
    reference: callback.reference,
    provider: "paystack",
    method: "card",
    status: "Paid",
    verification
  });
  sessionStorage.removeItem(referenceKey);
  return { callback, verification, order };
}


const REFUND_KEY = "shopco-refunds";
export const REFUND_STATUSES = ["Requested", "Under Review", "Approved", "Processing", "Processed", "Failed"];

function readRefunds() {
  try {
    const saved = JSON.parse(localStorage.getItem(REFUND_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export async function getRefunds() {
  return readRefunds().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createRefund({ orderId, amount, reason, productId = null, type = "partial" } = {}) {
  if (!orderId || !reason) throw new Error("An order and refund reason are required.");
  const orders = JSON.parse(localStorage.getItem("shopco-orders") || "[]");
  const order = orders.find((item) => item.id === orderId || item.orderNumber === orderId);
  if (!order) throw new Error("Order not found.");
  if (order.payment?.status !== "Paid") throw new Error("Only paid orders can be refunded.");
  const refunds = readRefunds();
  const refundedAmount = refunds
    .filter((item) => item.orderId === order.id && ["Processed", "Processing", "Approved"].includes(item.status))
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const requestedAmount = Number(amount);
  const remaining = Math.max(0, Number(order.total || 0) - refundedAmount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > remaining) {
    throw new Error("Refund amount must be greater than zero and cannot exceed the remaining paid balance.");
  }
  if (type === "full" && requestedAmount !== remaining) {
    throw new Error("A full refund must equal the remaining refundable balance.");
  }
  const now = new Date().toISOString();
  const record = {
    id: "REF-" + Date.now().toString(36).toUpperCase(),
    orderId: order.id, orderNumber: order.orderNumber || order.id,
    productId, type, amount: requestedAmount, currency: order.currency,
    reason: String(reason), status: "Requested",
    transactionReference: null, createdAt: now, updatedAt: now,
    history: [{ status: "Requested", at: now, actor: "customer" }]
  };
  localStorage.setItem(REFUND_KEY, JSON.stringify([...refunds, record]));
  return record;
}

export async function updateRefund(id, changes = {}) {
  if (changes.status && !REFUND_STATUSES.includes(changes.status)) {
    throw new Error("Choose a valid refund status.");
  }
  const refunds = readRefunds();
  const index = refunds.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Refund request not found.");
  const now = new Date().toISOString();
  const previous = refunds[index];
  refunds[index] = {
    ...previous, ...changes, updatedAt: now,
    history: changes.status && changes.status !== previous.status
      ? [...(previous.history || []), { status: changes.status, at: now, actor: changes.actor || "admin" }]
      : previous.history || []
  };
  localStorage.setItem(REFUND_KEY, JSON.stringify(refunds));
  return refunds[index];
}
