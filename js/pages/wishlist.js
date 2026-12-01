const WISHLIST_KEY = "shopco-wishlist";
const CART_KEY = "shopco-cart";
const grid = document.querySelector("#wishlist-grid");
const empty = document.querySelector("#wishlist-empty");
const count = document.querySelector("#wishlist-count");

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (key === CART_KEY) window.dispatchEvent(new Event("cart:updated"));
    return true;
  } catch {
    return false;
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

function getProductURL(item) {
  const id = encodeURIComponent(String(item.id || ""));
  return item.id && item.id !== "one-life-graphic-tshirt"
    ? "product.html?product=" + id
    : "product.html";
}

function renderWishlist() {
  const items = readStorage(WISHLIST_KEY);
  const catalogue = readStorage("shopco-products");
  count.textContent =
    items.length + " saved " + (items.length === 1 ? "product" : "products");
  empty.hidden = items.length > 0;
  grid.innerHTML = items
    .map((item) => {
      const image =
        typeof item.image === "string" && item.image.startsWith("images/")
          ? item.image
          : "images/image%201.png";
      const liveProduct = catalogue.find((product) => product.id === item.id);
      const stock = liveProduct ? Number(liveProduct.stock || 0) : Number(item.stock ?? 0);
      const available = (!liveProduct || liveProduct.status !== "archived") && stock > 0;
      const currency = item.currency === "NGN" ? "NGN" : "USD";
      const amount = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(Number(item.price || 0));

      return `
      <article class="wishlist-card">
        <a class="wishlist-card-image" href="${getProductURL(item)}">
          <img src="${escapeHTML(image)}" alt="${escapeHTML(item.name || "SHOP.CO product")}" loading="lazy" decoding="async">
        </a>
        <h2>${escapeHTML(item.name || "SHOP.CO product")}</h2>
        <p class="wishlist-price">${amount}</p>
        <p class="wishlist-availability">${available ? stock + " in stock" : "Currently unavailable"}</p>
        <div class="wishlist-card-actions">
          <button class="wishlist-add" type="button" data-add="${escapeHTML(item.id)}" ${available ? "" : "disabled"}>${available ? "Add to Cart" : "Unavailable"}</button>
          <button class="wishlist-remove" type="button" data-remove="${escapeHTML(item.id)}">Remove</button>
        </div>
      </article>`;
    })
    .join("");
}

grid.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove]");
  if (removeButton) {
    const next = readStorage(WISHLIST_KEY).filter(
      (item) => String(item.id) !== removeButton.dataset.remove,
    );
    if (writeStorage(WISHLIST_KEY, next)) renderWishlist();
    return;
  }

  const addButton = event.target.closest("[data-add]");
  if (!addButton) return;

  const product = readStorage(WISHLIST_KEY).find(
    (item) => String(item.id) === addButton.dataset.add,
  );
  if (!product) return;

  const liveProduct = readStorage("shopco-products").find((item) => item.id === product.id);
  const stock = Number(liveProduct?.stock ?? product.stock ?? 0);
  if (liveProduct?.status === "archived" || stock <= 0) {
    addButton.textContent = "Unavailable";
    addButton.disabled = true;
    return;
  }

  const cart = readStorage(CART_KEY);
  const size =
    Array.isArray(product.sizes) && product.sizes.includes("M")
      ? "M"
      : Array.isArray(product.sizes)
        ? product.sizes[0]
        : "M";
  const colour = product.colour || "default";
  if (
    cart.some(
      (item) =>
        (item.currency || product.currency || "USD") !==
        (product.currency || "USD"),
    )
  ) {
    addButton.textContent = "Cart uses another currency";
    return;
  }

  const existing = cart.find(
    (item) =>
      item.id === product.id && item.colour === colour && item.size === size,
  );

  if (Number(existing?.quantity || 0) >= stock) {
    addButton.textContent = "Stock limit reached";
    return;
  }
  if (existing)
    existing.quantity = Math.max(1, Number(existing.quantity || 1)) + 1;
  else cart.push({ ...product, stock, quantity: 1, size, colour });

  if (writeStorage(CART_KEY, cart)) {
    addButton.textContent = "Added ✓";
    addButton.disabled = true;
  } else {
    addButton.textContent = "Try again";
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

renderWishlist();
