const form = document.querySelector("#contact-form");
const message = document.querySelector("#contact-message");
form.addEventListener("submit", (event) => {
  event.preventDefault();
  message.textContent = "";
  if (!form.reportValidity()) return;
  message.textContent =
    "Your message is ready. Message delivery will be available when the support backend is connected.";
  form.reset();
});
document
  .querySelector(".announcement-close")
  ?.addEventListener("click", () =>
    document.querySelector(".announcement-bar")?.remove(),
  );
