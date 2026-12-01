// Shared storefront behaviour loaded by every customer-facing page.
const CART_STORAGE_KEY = "shopco-cart";

function getCartItemCount() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(cart)) return 0;
    return cart.reduce(
      (total, item) => total + Math.max(1, Number(item.quantity || 1)),
      0,
    );
  } catch {
    return 0;
  }
}

function updateCartCount() {
  const count = getCartItemCount();
  document.querySelectorAll("[data-cart-count]").forEach((badge) => {
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count === 0;
    badge.setAttribute(
      "aria-label",
      count + (count === 1 ? " item in cart" : " items in cart"),
    );
  });
}

updateCartCount();
window.addEventListener("storage", updateCartCount);
window.addEventListener("cart:updated", updateCartCount);
window.addEventListener("pageshow", updateCartCount);
