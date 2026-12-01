export function isPaymentConfigured() {
  return Boolean(window.PAYSTACK_PUBLIC_KEY);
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
