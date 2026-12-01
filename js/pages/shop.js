import { getProducts } from "../api/products.js";

let products = [];

const grid = document.querySelector("#store-product-grid");
const count = document.querySelector("#result-count");
const heading = document.querySelector("#category-heading");
const empty = document.querySelector("#empty-products");
const range = document.querySelector("#price-range");
const priceValue = document.querySelector("#price-value");
const sortSelect = document.querySelector("#sort-products");
const loadButton = document.querySelector("#load-products");
const params = new URLSearchParams(window.location.search);
const categoryParam = params.get("category");
const requestedSort = params.get("sort");

const categoryFilter = document.querySelector('input[name="category"]')?.closest(".filter-options");
if (categoryFilter) {
  try {
    const savedCategories = JSON.parse(localStorage.getItem("shopco-categories") || "[]");
    if (Array.isArray(savedCategories)) {
      savedCategories.filter((category) => category.active !== false).forEach((category) => {
        if (categoryFilter.querySelector('input[value="' + CSS.escape(category.id) + '"]')) return;
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = "category";
        input.value = category.id;
        label.append(input, document.createTextNode(" " + category.name));
        categoryFilter.append(label);
      });
    }
  } catch {
    // Keep the built-in category filters if browser storage is unavailable.
  }
}

const categoryNames = {
  casual: "Casual",
  formal: "Formal",
  party: "Party",
  gym: "Gym",
  "t-shirts": "T-shirts",
  shirts: "Shirts",
  jeans: "Jeans",
  shorts: "Shorts",
};

if (categoryNames[categoryParam])
  heading.textContent = categoryNames[categoryParam];
else if (params.get("filter") === "sale") heading.textContent = "On Sale";
else if (requestedSort === "newest") heading.textContent = "New Arrivals";
else if (requestedSort === "popular") heading.textContent = "Top Selling";
else if (params.get("q")) heading.textContent = "Search results";

if (["newest", "price-low", "price-high", "rating", "popular"].includes(requestedSort)) {
  sortSelect.value = requestedSort;
}

function readWishlist() {
  try {
    const value = JSON.parse(localStorage.getItem("shopco-wishlist") || "[]");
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

function selectedValues(name) {
  return [
    ...document.querySelectorAll('input[name="' + name + '"]:checked'),
  ].map((input) => input.value);
}

function getFilteredProducts() {
  let list = [...products];
  const categories = selectedValues("category");
  const colours = selectedValues("colour");
  const sizes = selectedValues("size");
  const availability = selectedValues("availability");
  const ratings = selectedValues("rating");
  const search = (params.get("q") || "").trim().toLowerCase();

  if (categoryParam === "casual") {
    list = list.filter((product) =>
      ["t-shirts", "shorts"].includes(product.category),
    );
  } else if (categoryParam === "formal") {
    list = list.filter((product) =>
      ["shirts", "jeans"].includes(product.category),
    );
  } else if (categoryParam === "party") {
    list = list.filter((product) =>
      ["shirts", "jeans"].includes(product.category),
    );
  } else if (categoryParam === "gym") {
    list = list.filter((product) =>
      ["t-shirts", "shorts"].includes(product.category),
    );
  } else if (categoryParam) {
    list = list.filter((product) => product.category === categoryParam);
  }

  if (params.get("filter") === "sale")
    list = list.filter((product) => product.sale);
  if (categories.length)
    list = list.filter((product) => categories.includes(product.category));
  if (colours.length)
    list = list.filter((product) => colours.includes(product.colour));
  if (sizes.length)
    list = list.filter((product) =>
      sizes.some((size) => product.sizes.includes(size)),
    );
  if (availability.length && availability.length < 2) {
    list = list.filter((product) => availability[0] === "in-stock"
      ? Number(product.stock || 0) > 0
      : Number(product.stock || 0) <= 0);
  }
  if (ratings.length)
    list = list.filter((product) =>
      ratings.some((minimum) => product.rating >= Number(minimum)),
    );
  if (range)
    list = list.filter((product) => product.price <= Number(range.value));
  if (search)
    list = list.filter((product) =>
      [product.name, product.description, product.sku, product.id, product.category]
        .some((value) => String(value || "").toLowerCase().includes(search)),
    );

  if (search) {
    try {
      const saved = JSON.parse(localStorage.getItem("shopco-recent-searches") || "[]");
      const recent = Array.isArray(saved) ? saved : [];
      const next = [search, ...recent.filter((item) => item !== search)].slice(0, 8);
      localStorage.setItem("shopco-recent-searches", JSON.stringify(next));
    } catch {
      // Search still works when browser storage is unavailable.
    }
  }

  const sort = sortSelect.value;
  if (sort === "newest") list.reverse();
  if (sort === "price-low") list.sort((a, b) => a.price - b.price);
  if (sort === "price-high") list.sort((a, b) => b.price - a.price);
  if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
  if (sort === "popular") {
    const orders = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem("shopco-orders") || "[]");
        return Array.isArray(saved) ? saved : [];
      } catch { return []; }
    })();
    const sales = new Map();
    orders.forEach((order) => (order.items || []).forEach((item) => {
      sales.set(item.id, (sales.get(item.id) || 0) + Number(item.quantity || 1));
    }));
    list.sort((a, b) => (sales.get(b.id) || 0) - (sales.get(a.id) || 0) || Number(b.rating || 0) - Number(a.rating || 0));
  }
  return list;
}

let visibleProducts = 6;

function renderProducts() {
  const savedIDs = new Set(readWishlist().map((item) => item.id));
  const filtered = getFilteredProducts();

  count.textContent =
    "Showing " +
    filtered.length +
    " " +
    (filtered.length === 1 ? "product" : "products");
  grid.innerHTML = filtered
    .slice(0, visibleProducts)
    .map((product) => {
      const isSaved = savedIDs.has(product.id);
      return `
      <article class="store-product-card">
        <button class="wishlist-toggle" type="button" data-wishlist-id="${escapeHTML(product.id)}"
          aria-label="${isSaved ? "Remove from" : "Add to"} wishlist" aria-pressed="${isSaved}">${isSaved ? "♥" : "♡"}</button>
        <a class="store-product-image" href="product.html?product=${encodeURIComponent(product.id)}">
          <img src="${escapeHTML(product.image || "images/image%201.png")}" alt="${escapeHTML(product.name)}" loading="lazy" decoding="async">
        </a>
        <h3><a href="product.html?product=${encodeURIComponent(product.id)}">${escapeHTML(product.name)}</a></h3>
        <p class="rating"><span aria-label="${Number(product.rating || 0)} out of 5 stars">★★★★★</span> <small>${Number(product.rating || 0).toFixed(1)}/5</small></p>
        <p class="price">$${product.price}${product.oldPrice ? ` <del>$${product.oldPrice}</del><span class="sale-tag">Sale</span>` : ""}</p>
        <p class="product-availability">${Number(product.stock || 0) > 0 ? Number(product.stock) + " in stock" : "Out of stock"}</p>
        <button class="quick-add-button" type="button" data-add-cart="${escapeHTML(product.id)}" ${Number(product.stock || 0) <= 0 ? "disabled" : ""}>${Number(product.stock || 0) > 0 ? "Add to cart" : "Unavailable"}</button>
      </article>`;
    })
    .join("");

  empty.hidden = filtered.length > 0;
  loadButton.hidden = filtered.length <= visibleProducts;
}

grid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-wishlist-id]");
  if (!button) return;

  const product = products.find(
    (item) => item.id === button.dataset.wishlistId,
  );
  if (!product) return;

  const saved = readWishlist();
  const exists = saved.some((item) => item.id === product.id);
  const next = exists
    ? saved.filter((item) => item.id !== product.id)
    : [...saved, { ...product, currency: "USD" }];

  try {
    localStorage.setItem("shopco-wishlist", JSON.stringify(next));
    renderProducts();
  } catch {
    button.textContent = "Unavailable";
    button.disabled = true;
  }
});

grid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add-cart]");
  if (!button) return;

  const product = products.find((item) => item.id === button.dataset.addCart);
  if (!product) return;
  if (Number(product.stock || 0) <= 0) {
    button.textContent = "Out of stock";
    button.disabled = true;
    return;
  }

  let cart = [];
  try {
    const stored = JSON.parse(localStorage.getItem("shopco-cart") || "[]");
    cart = Array.isArray(stored) ? stored : [];
  } catch {
    cart = [];
  }

  if (cart.some((item) => (item.currency || "USD") !== "USD")) {
    button.textContent = "Cart uses another currency";
    return;
  }

  const size = product.sizes.includes("M") ? "M" : product.sizes[0];
  const existing = cart.find(
    (item) =>
      item.id === product.id &&
      item.colour === product.colour &&
      item.size === size,
  );
  const currentQuantity = Number(existing?.quantity || 0);
  if (currentQuantity >= Number(product.stock || 0)) {
    button.textContent = "Stock limit reached";
    return;
  }
  if (existing)
    existing.quantity = currentQuantity + 1;
  else cart.push({ ...product, currency: "USD", quantity: 1, size });

  try {
    localStorage.setItem("shopco-cart", JSON.stringify(cart));
    window.dispatchEvent(new Event("cart:updated"));
    button.textContent = "Added ✓";
    button.disabled = true;
    window.setTimeout(() => {
      button.textContent = "Add to cart";
      button.disabled = false;
    }, 1200);
  } catch {
    button.textContent = "Try again";
  }
});

document.querySelector("#apply-filters").addEventListener("click", () => {
  visibleProducts = 6;
  renderProducts();
});

sortSelect.addEventListener("change", () => {
  visibleProducts = 6;
  renderProducts();
});

range.addEventListener("input", () => {
  priceValue.textContent = "$" + range.value;
});

document.querySelector("#clear-filters").addEventListener("click", () => {
  document
    .querySelectorAll('.filter-sidebar input[type="checkbox"]')
    .forEach((input) => {
      input.checked = false;
    });
  range.value = range.max;
  priceValue.textContent = "$" + range.max;
  visibleProducts = 6;
  renderProducts();
});

loadButton.addEventListener("click", () => {
  visibleProducts += 6;
  renderProducts();
});

const filterToggle = document.querySelector("#toggle-filters");
filterToggle?.addEventListener("click", () => {
  const expanded = document
    .querySelector(".filter-sidebar")
    .classList.toggle("filters-expanded");
  filterToggle.setAttribute("aria-expanded", String(expanded));
  filterToggle.textContent = expanded ? "Hide filters" : "Show filters";
});

const newsletterForm = document.querySelector(".newsletter-form");
newsletterForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const emailInput = newsletterForm.querySelector('input[type="email"]');
  const email = emailInput?.value.trim().toLowerCase();
  const message = newsletterForm.querySelector(".newsletter-message");
  try {
    const saved = JSON.parse(localStorage.getItem("shopco-newsletter-subscribers") || "[]");
    const subscribers = Array.isArray(saved) ? saved : [];
    if (subscribers.some((subscriber) => subscriber.email === email)) {
      if (message) message.textContent = "This email is already subscribed in this browser.";
    } else {
      subscribers.push({ email, createdAt: new Date().toISOString() });
      localStorage.setItem("shopco-newsletter-subscribers", JSON.stringify(subscribers));
      if (message) message.textContent = "Thanks for subscribing! Your email has been saved in this browser demo.";
    }
  } catch {
    if (message) message.textContent = "We could not save your subscription in this browser. Please try again.";
  }
  newsletterForm.reset();
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

grid.innerHTML = '<p class="loading-state" role="status">Loading products…</p>';
count.setAttribute("aria-live", "polite");

getProducts()
  .then((records) => {
    products = records.map((product) => ({
      ...product,
      colour: product.colour || "black",
      sizes: product.sizes || ["S", "M", "L", "XL"],
      sale: Boolean(product.sale || product.oldPrice),
    }));
    renderProducts();
  })
  .catch((error) => {
    console.error("Unable to load the product catalogue:", error);
    grid.replaceChildren();
    const state = document.createElement("p");
    state.className = "error-state";
    state.setAttribute("role", "alert");
    state.textContent = "We couldn't load products. " + (error.message || "Check your connection and try again.");
    grid.append(state);
    empty.hidden = true;
  });
