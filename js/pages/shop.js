const products = [
  {
    id: "tape-tee",
    name: "T-shirt with Tape Details",
    category: "t-shirts",
    price: 120,
    image: "images/image%207.png",
    rating: 4.5,
    colour: "black",
    sizes: ["S", "M", "L", "XL"],
    sale: false,
  },
  {
    id: "skinny-jeans",
    name: "Skinny Fit Jeans",
    category: "jeans",
    price: 240,
    oldPrice: 260,
    image: "images/image%208.png",
    rating: 3.5,
    colour: "blue",
    sizes: ["S", "M", "L", "XL"],
    sale: true,
  },
  {
    id: "checkered-shirt",
    name: "Checkered Shirt",
    category: "shirts",
    price: 180,
    image: "images/image%209.png",
    rating: 4.5,
    colour: "red",
    sizes: ["S", "M", "L", "XL"],
    sale: false,
  },
  {
    id: "striped-tee",
    name: "Sleeve Striped T-shirt",
    category: "t-shirts",
    price: 130,
    oldPrice: 160,
    image: "images/image%2010%202.png",
    rating: 4.5,
    colour: "black",
    sizes: ["S", "M", "L"],
    sale: true,
  },
  {
    id: "vertical-shirt",
    name: "Vertical Striped Shirt",
    category: "shirts",
    price: 212,
    oldPrice: 232,
    image: "images/image%207%203.png",
    rating: 5,
    colour: "green",
    sizes: ["M", "L", "XL"],
    sale: true,
  },
  {
    id: "courage-tee",
    name: "Courage Graphic T-shirt",
    category: "t-shirts",
    price: 145,
    image: "images/image%208%205.png",
    rating: 4,
    colour: "orange",
    sizes: ["S", "M", "L", "XL"],
    sale: false,
  },
  {
    id: "bermuda-shorts",
    name: "Loose Fit Bermuda Shorts",
    category: "shorts",
    price: 80,
    image: "images/image%209%205.png",
    rating: 3,
    colour: "blue",
    sizes: ["S", "M", "L", "XL"],
    sale: false,
  },
  {
    id: "faded-jeans",
    name: "Faded Skinny Jeans",
    category: "jeans",
    price: 210,
    image: "images/image%2010-1.png",
    rating: 4.5,
    colour: "black",
    sizes: ["S", "M", "L"],
    sale: false,
  },
];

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

if (["newest", "price-low", "price-high", "rating"].includes(requestedSort)) {
  sortSelect.value = requestedSort;
} else if (requestedSort === "popular") {
  sortSelect.value = "rating";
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
  if (availability.length)
    list = list.filter((product) => availability.includes("in-stock"));
  if (ratings.length)
    list = list.filter((product) =>
      ratings.some((minimum) => product.rating >= Number(minimum)),
    );
  if (range)
    list = list.filter((product) => product.price <= Number(range.value));
  if (search)
    list = list.filter((product) =>
      product.name.toLowerCase().includes(search),
    );

  const sort = sortSelect.value;
  if (sort === "newest") list.reverse();
  if (sort === "price-low") list.sort((a, b) => a.price - b.price);
  if (sort === "price-high") list.sort((a, b) => b.price - a.price);
  if (sort === "rating") list.sort((a, b) => b.rating - a.rating);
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
        <button class="wishlist-toggle" type="button" data-wishlist-id="${product.id}"
          aria-label="${isSaved ? "Remove from" : "Add to"} wishlist" aria-pressed="${isSaved}">${isSaved ? "♥" : "♡"}</button>
        <a class="store-product-image" href="product.html?product=${encodeURIComponent(product.id)}">
          <img src="${product.image}" alt="${escapeHTML(product.name)}" loading="lazy" decoding="async">
        </a>
        <h3><a href="product.html?product=${encodeURIComponent(product.id)}">${escapeHTML(product.name)}</a></h3>
        <p class="rating"><span aria-label="${product.rating} out of 5 stars">★★★★★</span> <small>${product.rating.toFixed(1)}/5</small></p>
        <p class="price">$${product.price}${product.oldPrice ? ` <del>$${product.oldPrice}</del><span class="sale-tag">Sale</span>` : ""}</p>
        <p class="product-availability">In stock</p>
        <button class="quick-add-button" type="button" data-add-cart="${product.id}">Add to cart</button>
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
  if (existing)
    existing.quantity = Math.max(1, Number(existing.quantity || 1)) + 1;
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
  if (!newsletterForm.reportValidity()) return;
  const message = newsletterForm.querySelector(".newsletter-message");
  if (message)
    message.textContent =
      "Thanks for subscribing! Newsletter sign-up will be connected to the store backend later.";
  newsletterForm.reset();
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

renderProducts();
