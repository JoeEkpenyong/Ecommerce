// Render the latest promotional announcement saved from the admin content page.
try {
  const promo = JSON.parse(localStorage.getItem("shopco-content") || "null");
  const main = document.querySelector("main");
  if (promo && (promo.title || promo.value) && main) {
    const banner = document.createElement("section");
    banner.className = "admin-promotion-banner";
    banner.setAttribute("aria-label", "Store promotion");
    const link = document.createElement("a");
    link.href = promo.link || "shop.html";
    if (promo.image) {
      const image = document.createElement("img");
      image.src = promo.image;
      image.alt = "";
      image.loading = "lazy";
      link.append(image);
    }
    const copy = document.createElement("span");
    const heading = document.createElement("strong");
    heading.textContent = promo.title || "Special offer";
    const message = document.createElement("span");
    message.textContent = promo.value || "";
    copy.append(heading, message);
    link.append(copy);
    banner.append(link);
    main.prepend(banner);
  }
} catch {
  // Ignore unavailable or malformed browser storage.
}

// Interactions used only by the SHOP.CO homepage.
const announcementClose = document.querySelector(".announcement-close");
announcementClose?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});

const testimonialTrack = document.querySelector(".testimonial-list");
document.querySelectorAll(".testimonial-controls button").forEach((button) => {
  button.addEventListener("click", () => {
    const direction = button.dataset.direction === "next" ? 1 : -1;
    testimonialTrack?.scrollBy({ left: direction * 310, behavior: "smooth" });
  });
});

const newsletterForm = document.querySelector(".newsletter-form");
const newsletterMessage = document.querySelector(".newsletter-message");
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


// Personalised-style recommendations: use the saved catalogue when available,
// otherwise show the same starter catalogue used by the storefront.
const recommendationGrid = document.querySelector("#recommended-product-grid");
if (recommendationGrid) {
  const starterRecommendations = [
    { id: "tape-tee", name: "T-shirt with Tape Details", price: 120, currency: "USD", image: "images/image%207.png", rating: 4.5, stock: 24 },
    { id: "skinny-jeans", name: "Skinny Fit Jeans", price: 240, oldPrice: 260, currency: "USD", image: "images/image%208.png", rating: 3.5, stock: 12 },
    { id: "checkered-shirt", name: "Checkered Shirt", price: 180, currency: "USD", image: "images/image%209.png", rating: 4.5, stock: 18 },
    { id: "striped-tee", name: "Sleeve Striped T-shirt", price: 130, oldPrice: 160, currency: "USD", image: "images/image%2010%202.png", rating: 4.5, stock: 30 }
  ];
  let recommendationProducts = starterRecommendations;
  try {
    const saved = JSON.parse(localStorage.getItem("shopco-products") || "null");
    if (Array.isArray(saved) && saved.length) recommendationProducts = saved;
  } catch {
    recommendationProducts = starterRecommendations;
  }
  recommendationProducts = recommendationProducts
    .filter((product) => product.status !== "archived" && Number(product.stock || 0) > 0)
    .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
    .slice(0, 4);
  recommendationProducts.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-card";
    const link = document.createElement("a");
    link.className = "product-image";
    link.href = "product.html?product=" + encodeURIComponent(product.id);
    const image = document.createElement("img");
    image.src = String(product.image || "images/image%201.png").replace(/^\.\.\//, "");
    image.alt = product.name || "SHOP.CO product";
    image.loading = "lazy";
    image.decoding = "async";
    link.append(image);
    const title = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = link.href;
    titleLink.textContent = product.name || "SHOP.CO product";
    title.append(titleLink);
    const rating = document.createElement("p");
    rating.className = "product-rating";
    const stars = document.createElement("span");
    stars.textContent = "★★★★★";
    stars.setAttribute("aria-label", Number(product.rating || 0) + " out of 5 stars");
    const score = document.createElement("small");
    score.textContent = Number(product.rating || 0).toFixed(1) + "/5";
    rating.append(stars, score);
    const price = document.createElement("p");
    price.className = "product-price";
    price.textContent = new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency || "USD", maximumFractionDigits: 0 }).format(Number(product.price || 0));
    if (product.oldPrice && Number(product.oldPrice) > Number(product.price)) {
      const oldPrice = document.createElement("del");
      oldPrice.textContent = new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency || "USD", maximumFractionDigits: 0 }).format(Number(product.oldPrice));
      price.append(oldPrice);
    }
    card.append(link, title, rating, price);
    recommendationGrid.append(card);
  });
  if (!recommendationProducts.length) {
    recommendationGrid.textContent = "No recommended products are available right now.";
  }
}
