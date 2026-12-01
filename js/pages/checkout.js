const CART_KEY = "shopco-cart";
const PROMO_KEY = "shopco-promo-code";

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
const promoCode = sessionStorage.getItem(PROMO_KEY) || "";
const discountRate = promoCode === "SHOP20" ? 0.2 : 0;
const discount = Math.min(subtotal, subtotal * discountRate);
const deliveryFees =
  currency === "NGN"
    ? { standard: 5000, express: 10000 }
    : { standard: 10, express: 20 };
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

function updateTotals() {
  const method =
    document.querySelector('input[name="delivery"]:checked')?.value ||
    "standard";
  const fee = deliveryFees[method] || deliveryFees.standard;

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
}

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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  error.textContent = "";

  if (!cart.length) {
    error.textContent = "Your cart is empty. Add a product before checkout.";
    return;
  }

  if (!form.reportValidity()) return;

  error.textContent =
    "Your details are valid. Secure payment and order placement are not active yet; connect the backend and payment provider before accepting real orders.";
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

renderCheckout();
