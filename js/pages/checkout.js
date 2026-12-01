import { createOrder, getOrderById } from "../api/orders.js";
import { isPaymentReady, processPayment } from "../api/payments.js";

const CART_KEY = "shopco-cart";
const PROMO_KEY = "shopco-promo-code";
const GUEST_DRAFT_KEY = "shopco-guest-checkout-draft";
const PENDING_ORDER_KEY = "shopco-pending-checkout-order";

function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

const money = (amount, currency = "NGN") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

const cart = readCart();
const currency = cart[0]?.currency || "NGN";
const mixedCurrencies =
  new Set(cart.map((item) => item.currency || currency)).size > 1;
const subtotal = cart.reduce(
  (sum, item) =>
    sum + Number(item.price || 0) * Math.max(1, Number(item.quantity || 1)),
  0,
);
let promoCode = sessionStorage.getItem(PROMO_KEY) || "";
let appliedCoupon = null;
let discount = 0;

function validateCoupon(code) {
  const coupons = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("shopco-coupons") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  })();
  const coupon = coupons.find((item) => item.name === String(code || "").trim().toUpperCase());
  if (!coupon || coupon.active === false) throw new Error("This coupon is invalid or inactive.");
  const now = new Date();
  if (coupon.startsAt && now < new Date(coupon.startsAt + "T00:00:00")) throw new Error("This coupon is not active yet.");
  if (coupon.expiresAt && now > new Date(coupon.expiresAt + "T23:59:59")) throw new Error("This coupon has expired.");
  if (Number(coupon.usageLimit || 0) > 0 && Number(coupon.usageCount || 0) >= Number(coupon.usageLimit)) throw new Error("This coupon has reached its usage limit.");
  if (subtotal < Number(coupon.minimumOrder || 0)) throw new Error("Your order does not meet this coupon's minimum spend.");
  if (coupon.scope === "category" && coupon.targetId && !cart.some((item) => item.category === coupon.targetId)) throw new Error("This coupon does not apply to items in your cart.");
  if (coupon.scope === "product" && coupon.targetId && !cart.some((item) => item.id === coupon.targetId)) throw new Error("This coupon does not apply to items in your cart.");
  let amount = coupon.type === "fixed" ? Number(coupon.discount) : subtotal * Number(coupon.discount) / 100;
  if (Number(coupon.maximumDiscount) > 0) amount = Math.min(amount, Number(coupon.maximumDiscount));
  return { ...coupon, calculatedDiscount: Math.min(subtotal, Math.max(0, amount)) };
}

if (promoCode) {
  try {
    appliedCoupon = validateCoupon(promoCode);
    discount = appliedCoupon.calculatedDiscount;
  } catch {
    promoCode = "";
    sessionStorage.removeItem(PROMO_KEY);
  }
}
const shippingSettings = (() => {
  try { return JSON.parse(localStorage.getItem("shopco-settings") || "{}"); }
  catch { return {}; }
})();
const deliveryFees = currency === "NGN"
  ? {
      standard: Math.max(0, Number(shippingSettings.standardShippingNGN ?? 5000)),
      express: Math.max(0, Number(shippingSettings.expressShippingNGN ?? 10000))
    }
  : {
      standard: Math.max(0, Number(shippingSettings.standardShippingOther ?? 10)),
      express: Math.max(0, Number(shippingSettings.expressShippingOther ?? 20))
    };
const fallbackImages = {
  "tape-tee": "images/image%207.png",
  "skinny-jeans": "images/image%208.png",
  "checkered-shirt": "images/image%209.png",
  "striped-tee": "images/image%2010%202.png",
  "vertical-shirt": "images/image%207%203.png",
  "courage-tee": "images/image%208%205.png",
  "bermuda-shorts": "images/image%209%205.png",
  "faded-jeans": "images/image%2010-1.png",
};

const form = document.querySelector("#checkout-form");
const itemsNode = document.querySelector("#checkout-items");
const error = document.querySelector("#checkout-error");

const paymentNote = document.querySelector(".checkout-payment-note");
const placeOrderButton = form?.querySelector('button[type="submit"]');
if (paymentNote) {
  paymentNote.textContent = isPaymentReady()
    ? "Card payments will open in Paystack's secure payment window. Your order is confirmed only after server-side verification."
    : "Payments are not fully configured yet. You can create a demo order, but no money will be collected.";
}
if (placeOrderButton && isPaymentReady()) {
  placeOrderButton.innerHTML = "Continue to secure payment <span>→</span>";
}

function updateTotals() {
  const method =
    document.querySelector('input[name="delivery"]:checked')?.value ||
    "standard";
  let fee = deliveryFees[method] ?? deliveryFees.standard;
  const freeThreshold = Number(shippingSettings.freeShippingThreshold || 0);
  if (freeThreshold > 0 && subtotal >= freeThreshold) fee = 0;

  document.querySelector("#standard-delivery-price").textContent = money(
    deliveryFees.standard,
    currency,
  );
  document.querySelector("#express-delivery-price").textContent = money(
    deliveryFees.express,
    currency,
  );
  document.querySelector("#checkout-subtotal").textContent = money(
    subtotal,
    currency,
  );
  document.querySelector("#checkout-discount").textContent =
    "-" + money(discount, currency);
  document.querySelector("#checkout-delivery").textContent = money(
    fee,
    currency,
  );
  document.querySelector("#checkout-total").textContent = money(
    Math.max(0, subtotal - discount) + fee,
    currency,
  );
  const couponMessage = document.querySelector("#checkout-coupon-message");
  if (couponMessage && appliedCoupon) couponMessage.textContent = "Coupon " + appliedCoupon.name + " applied successfully.";
}

document.querySelector("#checkout-coupon-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.currentTarget.querySelector("[name='couponCode']");
  const message = document.querySelector("#checkout-coupon-message");
  try {
    appliedCoupon = validateCoupon(input.value);
    promoCode = appliedCoupon.name;
    discount = appliedCoupon.calculatedDiscount;
    sessionStorage.setItem(PROMO_KEY, promoCode);
    if (message) message.textContent = "Coupon applied. You save " + money(discount, currency) + ".";
    updateTotals();
  } catch (couponError) {
    appliedCoupon = null;
    promoCode = "";
    discount = 0;
    sessionStorage.removeItem(PROMO_KEY);
    if (message) message.textContent = couponError.message;
    updateTotals();
  }
});

function renderCheckout() {
  if (!cart.length) {
    itemsNode.innerHTML =
      '<p class="checkout-empty-message">Your cart is empty. <a href="shop.html">Continue shopping</a>.</p>';
    form
      .querySelectorAll("input, select, textarea, button")
      .forEach((element) => {
        element.disabled = true;
      });
    document.querySelector("#checkout-subtotal").textContent = money(
      0,
      currency,
    );
    document.querySelector("#checkout-discount").textContent = money(
      0,
      currency,
    );
    document.querySelector("#checkout-delivery").textContent = money(
      0,
      currency,
    );
    document.querySelector("#checkout-total").textContent = money(0, currency);
    return;
  }

  itemsNode.innerHTML = cart
    .map((item) => {
      const quantity = Math.max(1, Number(item.quantity || 1));
      const image =
        typeof item.image === "string" && item.image.startsWith("images/")
          ? item.image
          : fallbackImages[item.id] || "images/image%201.png";

      return `
      <article class="checkout-item">
        <img src="${escapeHTML(image)}" alt="${escapeHTML(item.name || "SHOP.CO product")}" loading="lazy" decoding="async">
        <div>
          <h3>${escapeHTML(item.name || "SHOP.CO Product")}</h3>
          <p>Qty: ${quantity}${item.size ? " · " + escapeHTML(item.size) : ""}</p>
        </div>
        <strong>${money(Number(item.price || 0) * quantity, item.currency || currency)}</strong>
      </article>`;
    })
    .join("");

  updateTotals();
  if (mixedCurrencies) {
    error.textContent =
      "Your cart contains different currencies. Return to your cart and remove items until only one currency remains.";
    form
      .querySelectorAll("input, select, textarea, button")
      .forEach((element) => {
        element.disabled = true;
      });
  }
}

document.querySelectorAll('input[name="delivery"]').forEach((input) => {
  input.addEventListener("change", updateTotals);
});

function loadSavedAddresses() {
  const selector = document.querySelector("#saved-address-select");
  if (!selector) return;
  let addresses = [];
  try {
    const saved = JSON.parse(localStorage.getItem("shopco-addresses") || "[]");
    addresses = Array.isArray(saved) ? saved : [];
  } catch {
    addresses = [];
  }
  addresses.forEach((address) => {
    const option = document.createElement("option");
    option.value = address.id;
    option.textContent = [address.recipient, address.line1, address.city, address.isDefault ? "Default" : ""].filter(Boolean).join(" — ");
    selector.append(option);
  });
  selector.addEventListener("change", () => {
    const address = addresses.find((item) => item.id === selector.value);
    if (!address) return;
    const parts = String(address.recipient || "").trim().split(/\s+/);
    const values = {
      firstName: parts.shift() || "",
      lastName: parts.join(" "),
      phone: address.phone || "",
      address: address.line1 || "",
      city: address.city || "",
      state: address.state || "",
      postcode: address.postalCode || "",
      country: address.country || "Nigeria",
    };
    Object.entries(values).forEach(([name, value]) => {
      const field = form.elements.namedItem(name);
      if (field) field.value = value;
    });
  });
  const defaultAddress = addresses.find((address) => address.isDefault);
  if (defaultAddress) {
    selector.value = defaultAddress.id;
    selector.dispatchEvent(new Event("change"));
  }
}

function restoreGuestDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(GUEST_DRAFT_KEY) || "null");
    if (!saved || typeof saved !== "object") return;
    Object.entries(saved.customer || {}).forEach(([name, value]) => {
      const field = form.elements.namedItem(name);
      if (field && typeof value === "string") field.value = value;
    });
    if (saved.delivery) {
      const delivery = form.querySelector('input[name="delivery"][value="' + saved.delivery + '"]');
      if (delivery) delivery.checked = true;
    }
    if (saved.payment) {
      const payment = form.querySelector('input[name="payment"][value="' + saved.payment + '"]');
      if (payment) payment.checked = true;
    }
    const terms = form.elements.namedItem("terms");
    if (terms) terms.checked = Boolean(saved.terms);
    updateTotals();
  } catch {
    sessionStorage.removeItem(GUEST_DRAFT_KEY);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";
  error.style.color = "";

  if (!cart.length) {
    error.textContent = "Your cart is empty. Add a product before checkout.";
    return;
  }
  if (mixedCurrencies) {
    error.textContent = "Your cart must contain products in one currency.";
    return;
  }
  if (!form.reportValidity()) return;

  let currentProducts = [];
  try {
    const savedProducts = JSON.parse(localStorage.getItem("shopco-products") || "null");
    currentProducts = Array.isArray(savedProducts) ? savedProducts : [];
  } catch {
    currentProducts = [];
  }

  for (const item of cart) {
    const current = currentProducts.find((product) => product.id === item.id);
    if (!current) continue;
    if (current.status === "archived" || Number(current.stock || 0) <= 0) {
      error.textContent = item.name + " is no longer available. Please return to your cart.";
      return;
    }
    if (Number(item.quantity || 1) > Number(current.stock || 0)) {
      error.textContent = "Only " + current.stock + " unit(s) of " + item.name + " remain. Update your cart before continuing.";
      return;
    }
    if (Number(current.price) !== Number(item.price)) {
      error.textContent = "The price of " + item.name + " has changed. Return to your cart and review the updated price.";
      return;
    }
  }

  const submitButton = form.querySelector('button[type="submit"]');
  const originalButtonText = submitButton?.textContent || "";
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Creating your order...";
  }

  try {
    const formData = new FormData(form);
    const customer = {};
    ["email", "phone", "firstName", "lastName", "address", "city", "state", "postcode", "country", "instructions"].forEach((name) => {
      customer[name] = String(formData.get(name) || "").trim();
    });
    const delivery = String(formData.get("delivery") || "standard");
    const paymentMethod = String(formData.get("payment") || "card");
    let deliveryFee = deliveryFees[delivery] ?? deliveryFees.standard;
    const freeThreshold = Number(shippingSettings.freeShippingThreshold || 0);
    if (freeThreshold > 0 && subtotal >= freeThreshold) deliveryFee = 0;
    const total = Math.max(0, subtotal - discount) + deliveryFee;

    let order = null;
    const pendingOrderId = sessionStorage.getItem(PENDING_ORDER_KEY);
    if (pendingOrderId) order = await getOrderById(pendingOrderId);

    if (!order) {
      order = await createOrder({
        items: cart,
        customer,
        shipping: {
          method: delivery,
          cost: deliveryFee,
          address: {
            recipient: [customer.firstName, customer.lastName].filter(Boolean).join(" "),
            phone: customer.phone,
            line1: customer.address,
            city: customer.city,
            state: customer.state,
            postalCode: customer.postcode,
            country: customer.country
          },
          instructions: customer.instructions
        },
        paymentMethod,
        couponCode: promoCode || null,
        subtotal,
        discount,
        currency,
        total
      });
      sessionStorage.setItem(PENDING_ORDER_KEY, order.id);
    }

    let paymentCompleted = false;
    if (paymentMethod === "card" && isPaymentReady()) {
      await processPayment({
        email: customer.email,
        amount: total,
        orderId: order.id
      });
      paymentCompleted = true;
    }

    const couponCountedKey = "shopco-coupon-counted-" + order.id;
    if (appliedCoupon && !sessionStorage.getItem(couponCountedKey)) {
      const savedCoupons = JSON.parse(localStorage.getItem("shopco-coupons") || "[]");
      localStorage.setItem("shopco-coupons", JSON.stringify(savedCoupons.map((coupon) =>
        coupon.id === appliedCoupon.id ? { ...coupon, usageCount: Number(coupon.usageCount || 0) + 1 } : coupon
      )));
      sessionStorage.setItem(couponCountedKey, "true");
    }

    localStorage.removeItem(CART_KEY);
    sessionStorage.removeItem(GUEST_DRAFT_KEY);
    sessionStorage.removeItem(PROMO_KEY);
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    error.style.color = "#236b38";
    error.textContent = paymentCompleted
      ? "Payment verified successfully. Order " + order.orderNumber + " is confirmed. View your order in My Orders."
      : "Order " + order.orderNumber + " has been created. Payment is still pending; no money has been collected. View your order in My Orders.";
    itemsNode.innerHTML = '<p class="checkout-empty-message">Your order has been recorded. <a href="account/orders.html">View My Orders</a>.</p>';
    updateTotals();
    if (submitButton) submitButton.textContent = paymentCompleted ? "Payment successful" : "Order created";
  } catch (submissionError) {
    error.textContent = submissionError.message || "We could not create your order. Please try again.";
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = sessionStorage.getItem(PENDING_ORDER_KEY) && isPaymentReady()
        ? "Retry secure payment →"
        : originalButtonText;
    }
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

loadSavedAddresses();
restoreGuestDraft();
renderCheckout();
