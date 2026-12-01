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
  if (!newsletterForm.reportValidity()) return;
  if (newsletterMessage) {
    newsletterMessage.textContent =
      "Thanks for subscribing! Newsletter sign-up will be connected to the store backend later.";
  }
  newsletterForm.reset();
});
