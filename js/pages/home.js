// Homepage-only interactions for SHOP.CO.
// This file does not control the shop or category pages.

const announcementCloseButton = document.querySelector(".announcement-close");
const announcementBar = document.querySelector(".announcement-bar");

announcementCloseButton?.addEventListener("click", () => {
    announcementBar?.remove();
});

const testimonialList = document.querySelector(".testimonial-list");
const testimonialButtons = document.querySelectorAll(".testimonial-controls button");

testimonialButtons[0]?.addEventListener("click", () => {
    testimonialList?.scrollBy({ left: -320, behavior: "smooth" });
});

testimonialButtons[1]?.addEventListener("click", () => {
    testimonialList?.scrollBy({ left: 320, behavior: "smooth" });
});

const newsletterForm = document.querySelector(".newsletter-form");

newsletterForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const emailInput = newsletterForm.querySelector('input[type="email"]');

    if (emailInput?.checkValidity()) {
        alert("Thanks for subscribing! Newsletter sign-up will be connected to the store backend later.");
        newsletterForm.reset();
    } else {
        emailInput?.reportValidity();
    }
});
