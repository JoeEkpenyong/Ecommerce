import { setCart } from "../api/cart.js";

const CART_KEY = "shopco-cart";
const PROMO_KEY = "shopco-promo-code";
const money = (value, currency = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

function readCart() {
  try {
    const value = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(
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
}

function productURL(item) {
  return item.id && item.id !== "one-life-graphic-tshirt"
    ? "product.html?product=" + encodeURIComponent(item.id)
    : "product.html";
}

async function saveCart(cart) {
  try {
    await setCart(cart);
    renderCart();
  } catch (error) {
    const message = document.querySelector("#promo-message");
    if (message) {
      message.classList.add("is-warning");
      message.textContent = error.message || "Your cart could not be updated. Please try again.";
    }
  }
}

const itemsNode = document.querySelector("#cart-items");

function renderCart() {
  const cart = readCart();
  const isEmpty = cart.length === 0;
  const currency = cart[0]?.currency || "USD";
  const mixedCurrencies =
    new Set(cart.map((item) => item.currency || currency)).size > 1;
  const productImages = {
    "tape-tee": "images/image%207.png",
    "skinny-jeans": "images/image%208.png",
    "checkered-shirt": "images/image%209.png",
    "striped-tee": "images/image%2010%202.png",
    "vertical-shirt": "images/image%207%203.png",
    "courage-tee": "images/image%208%205.png",
    "bermuda-shorts": "images/image%209%205.png",
    "faded-jeans": "images/image%2010-1.png",
  };

  document.querySelector("#cart-empty").hidden = !isEmpty;
  itemsNode.hidden = isEmpty;
  itemsNode.innerHTML = cart
    .map((item, index) => {
      const image =
        typeof item.image === "string" && item.image.startsWith("images/")
          ? item.image
          : productImages[item.id] || "images/image%201.png";
      const quantity = Math.max(1, Number(item.quantity || 1));
      const liveProducts = (() => {
        try {
          const saved = JSON.parse(localStorage.getItem("shopco-products") || "[]");
          return Array.isArray(saved) ? saved : [];
        } catch { return []; }
      })();
      const liveProduct = liveProducts.find((product) => product.id === item.id);
      const stock = Number(liveProduct?.stock ?? item.stock ?? Infinity);
      const unavailable = liveProduct?.status === "archived" || stock <= 0;
      const name = item.name || "SHOP.CO Product";

      return `
      <article class="cart-item" data-index="${index}">
        <a class="cart-item-image" href="${productURL(item)}">
          <img src="${escapeHTML(image)}" alt="${escapeHTML(name)}" loading="lazy" decoding="async">
        </a>
        <div class="cart-item-info">
          <h2>${escapeHTML(name)}</h2>
          <p>Colour: ${escapeHTML(item.colour || "Not selected")}</p>
          <p>Size: ${escapeHTML(item.size || "Not selected")}</p>
          <strong>${money(item.price, item.currency || currency)}</strong>
        </div>
        <div class="cart-item-actions">
          <button type="button" class="remove-item" aria-label="Remove ${escapeHTML(name)}">×</button>
          <div class="cart-quantity">
            <button type="button" data-change="-1" aria-label="Decrease quantity">−</button>
            <span>${quantity}</span>
            <button type="button" data-change="1" aria-label="Increase quantity" ${unavailable || quantity >= stock ? "disabled" : ""}>+</button>
          </div>
        </div>
      </article>`;
    })
    .join("");

  const subtotal = cart.reduce(
    (sum, item) =>
      sum + Number(item.price || 0) * Math.max(1, Number(item.quantity || 1)),
    0,
  );
  const promoCode = sessionStorage.getItem(PROMO_KEY) || "";
  const discountRate = promoCode === "SHOP20" ? 0.2 : 0;
  const discount = subtotal * discountRate;
  const delivery = isEmpty ? 0 : currency === "NGN" ? 5000 : 10;

  if (discountRate) {
    sessionStorage.setItem("shopco-discount", String(discount));
  } else {
    sessionStorage.removeItem("shopco-discount");
  }

  document.querySelector("#cart-subtotal").textContent = money(
    subtotal,
    currency,
  );
  document.querySelector("#cart-discount").textContent =
    "-" + money(discount, currency);
  document.querySelector("#delivery-fee").textContent = money(
    delivery,
    currency,
  );
  document.querySelector("#cart-total").textContent = money(
    subtotal - discount + delivery,
    currency,
  );
  document.querySelector("#checkout-button").disabled =
    isEmpty || mixedCurrencies;

  const promoMessage = document.querySelector("#promo-message");
  if (promoMessage) {
    promoMessage.classList.toggle("is-warning", mixedCurrencies);
    if (mixedCurrencies)
      promoMessage.textContent =
        "Your cart contains different currencies. Remove items until only one currency remains before checkout.";
    else if (promoCode === "SHOP20")
      promoMessage.textContent = "SHOP20 is applied — you save 20%.";
    else if (promoMessage.textContent.includes("different currencies"))
      promoMessage.textContent = "";
  }
}

itemsNode.addEventListener("click", (event) => {
  const card = event.target.closest(".cart-item");
  if (!card) return;

  const index = Number(card.dataset.index);
  const cart = readCart();

  if (event.target.closest(".remove-item")) {
    cart.splice(index, 1);
    saveCart(cart);
    return;
  }

  const change = event.target.closest("[data-change]");
  if (change) {
    const liveProducts = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem("shopco-products") || "[]");
        return Array.isArray(saved) ? saved : [];
      } catch { return []; }
    })();
    const liveProduct = liveProducts.find((product) => product.id === cart[index].id);
    const stock = Number(liveProduct?.stock ?? cart[index].stock ?? Infinity);
    const nextQuantity = Math.max(1, Number(cart[index].quantity || 1) + Number(change.dataset.change));
    if (Number(change.dataset.change) > 0 && (liveProduct?.status === "archived" || nextQuantity > stock)) {
      const notice = document.querySelector("#promo-message");
      if (notice) {
        notice.classList.add("is-warning");
        notice.textContent = "The available stock limit for this product has been reached.";
      }
      return;
    }
    cart[index].quantity = nextQuantity;
    saveCart(cart);
  }
});

document.querySelector("#promo-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const code = document.querySelector("#promo-code").value.trim().toUpperCase();
  const message = document.querySelector("#promo-message");

  if (code === "SHOP20") {
    sessionStorage.setItem(PROMO_KEY, code);
    message.textContent = "Promo code applied — 20% off your order.";
  } else {
    sessionStorage.removeItem(PROMO_KEY);
    sessionStorage.removeItem("shopco-discount");
    message.textContent = "That promo code is not valid.";
  }

  renderCart();
});

document.querySelector("#checkout-button").addEventListener("click", () => {
  if (readCart().length) window.location.href = "checkout.html";
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

renderCart();
