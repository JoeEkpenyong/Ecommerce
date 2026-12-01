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
