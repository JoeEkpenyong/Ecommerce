const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");
document.querySelectorAll(".password-toggle").forEach((button) =>
  button.addEventListener("click", () => {
    const input = button.parentElement.querySelector("input");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.textContent = showing ? "Show" : "Hide";
    button.setAttribute(
      "aria-label",
      showing ? "Show password" : "Hide password",
    );
  }),
);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  message.classList.remove("success");
  message.textContent = "";
  if (!form.reportValidity()) return;
  message.textContent =
    "Your details are valid. Sign-in will work once Supabase authentication is connected.";
});
document
  .querySelector(".announcement-close")
  ?.addEventListener("click", () =>
    document.querySelector(".announcement-bar")?.remove(),
  );
