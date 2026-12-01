/* Product detail page interactions */
document.addEventListener("DOMContentLoaded", () => {
  const wishlistButton = document.querySelector("#product-wishlist-toggle");
  const wishlistProduct = { id: "one-life-graphic-tshirt", name: "One Life Graphic T-Shirt", price: 260000, currency: "NGN", image: "images/image%201.png", rating: 4.5, colour: "olive", sizes: ["S","M","L","XL"] };
  function readWishlist(){try{return JSON.parse(localStorage.getItem("shopco-wishlist")||"[]");}catch{return [];}}
  function updateWishlistButton(){const saved=readWishlist().some(item=>item.id===wishlistProduct.id);if(wishlistButton){wishlistButton.setAttribute("aria-pressed",String(saved));wishlistButton.textContent=saved?"♥ Saved":"♡ Save";}}
  updateWishlistButton();
  wishlistButton?.addEventListener("click",()=>{let saved=readWishlist();const exists=saved.some(item=>item.id===wishlistProduct.id);saved=exists?saved.filter(item=>item.id!==wishlistProduct.id):[...saved,wishlistProduct];localStorage.setItem("shopco-wishlist",JSON.stringify(saved));updateWishlistButton();});

  const mainImage = document.querySelector("#main-product-image");
  const thumbnails = document.querySelectorAll(".product-thumbnail");

  thumbnails.forEach((thumbnail) => {
    thumbnail.addEventListener("click", () => {
      const image = thumbnail.querySelector("img");
      if (!image || !mainImage) return;
      mainImage.src = image.src;
      mainImage.alt = image.alt || thumbnail.getAttribute("aria-label") || "Product image";
      thumbnails.forEach((item) => {
        item.classList.remove("is-active");
        item.setAttribute("aria-pressed", "false");
      });
      thumbnail.classList.add("is-active");
      thumbnail.setAttribute("aria-pressed", "true");
    });
  });

  const quantityInput = document.querySelector("#product-quantity");
  document.querySelector(".quantity-decrease")?.addEventListener("click", () => {
    quantityInput.value = Math.max(1, Number(quantityInput.value || 1) - 1);
  });
  document.querySelector(".quantity-increase")?.addEventListener("click", () => {
    quantityInput.value = Math.min(99, Number(quantityInput.value || 1) + 1);
  });
  quantityInput?.addEventListener("change", () => {
    quantityInput.value = Math.min(99, Math.max(1, Number(quantityInput.value || 1)));
  });

  const tabs = [...document.querySelectorAll(".product-tab")];
  const panels = [...document.querySelectorAll(".product-tab-panel")];
  function activateTab(tab) {
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.getAttribute("aria-controls");
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const next = tabs[(index + direction + tabs.length) % tabs.length];
        activateTab(next);
        next.focus();
      }
    });
  });

  const productForm = document.querySelector(".product-options");
  productForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const colour = document.querySelector('input[name="product-colour"]:checked')?.value || "olive";
    const size = document.querySelector('input[name="product-size"]:checked')?.value || "large";
    const quantity = Number(quantityInput?.value || 1);
    const item = {
      id: "one-life-graphic-tshirt",
      name: "One Life Graphic T-Shirt",
      price: 260000,
      currency: "NGN",
      colour,
      size,
      quantity,
      image: "images/image%201.png"
    };
    let cart = [];
    try { cart = JSON.parse(localStorage.getItem("shopco-cart") || "[]"); } catch { cart = []; }
    const existing = cart.find((entry) => entry.id === item.id && entry.colour === colour && entry.size === size);
    if (existing) existing.quantity += quantity;
    else cart.push(item);
    localStorage.setItem("shopco-cart", JSON.stringify(cart));
    const button = document.querySelector(".add-to-cart");
    const originalText = button.textContent;
    button.textContent = "Added to Cart ✓";
    window.setTimeout(() => { button.textContent = originalText; }, 1600);
  });

  document.querySelector("#review-sort")?.addEventListener("change", (event) => {
    const grid = document.querySelector(".review-grid");
    const cards = [...(grid?.querySelectorAll(".review-card") || [])];
    const rating = (card) => {
      const stars = card.querySelector(".review-stars")?.textContent || "";
      return (stars.match(/★/g) || []).length + (stars.includes("½") ? 0.5 : 0);
    };
    if (event.target.value === "highest") cards.sort((a, b) => rating(b) - rating(a));
    if (event.target.value === "lowest") cards.sort((a, b) => rating(a) - rating(b));
    if (event.target.value === "latest") cards.reverse();
    cards.forEach((card) => grid.append(card));
  });

  document.querySelector(".load-more-reviews")?.addEventListener("click", (event) => {
    event.currentTarget.textContent = "No more reviews to show";
    event.currentTarget.disabled = true;
  });

  document.querySelector(".write-review-button")?.addEventListener("click", () => {
    const name = window.prompt("What name should appear on your review?");
    if (!name) return;
    const comment = window.prompt("Write your review:");
    if (!comment) return;
    const card = document.createElement("article");
    card.className = "review-card";
    const heading = document.createElement("div");
    heading.className = "review-card-heading";
    const stars = document.createElement("p");
    stars.className = "review-stars";
    stars.textContent = "★★★★★";
    heading.append(stars);
    const title = document.createElement("h3");
    title.textContent = name;
    const text = document.createElement("p");
    text.className = "review-text";
    text.textContent = comment;
    const date = document.createElement("p");
    date.className = "review-date";
    date.textContent = "Posted just now";
    card.append(heading, title, text, date);
    document.querySelector(".review-grid")?.prepend(card);
  });

  document.querySelector(".review-filter-button")?.addEventListener("click", () => {
    const cards = [...document.querySelectorAll(".review-card")];
    const query = window.prompt("Show reviews with at least how many stars? Enter 1 to 5, or 0 for all.");
    if (query === null) return;
    const minimum = Number(query);
    if (!Number.isInteger(minimum) || minimum < 0 || minimum > 5) {
      window.alert("Please enter a number from 0 to 5.");
      return;
    }
    cards.forEach((card) => {
      const starText = card.querySelector(".review-stars")?.textContent || "";
      const score = (starText.match(/★/g) || []).length + (starText.includes("½") ? 0.5 : 0);
      card.hidden = minimum > 0 && score < minimum;
    });
  });

  document.querySelector(".announcement-close")?.addEventListener("click", () => {
    document.querySelector(".announcement-bar")?.remove();
  });
});