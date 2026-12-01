const form = document.querySelector("#register-form");
const message = document.querySelector("#register-message");
const password = document.querySelector("#register-password");
const strength = document.querySelector("#password-strength");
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
password.addEventListener("input", () => {
  const value = password.value;
  const checks = [
    value.length >= 8,
    /[A-Z]/.test(value),
    /[a-z]/.test(value),
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  strength.textContent =
    checks < 3
      ? "Password strength: weak"
      : checks < 5
        ? "Password strength: fair"
        : "Password strength: strong";
  strength.dataset.strength =
    checks < 3 ? "weak" : checks < 5 ? "fair" : "strong";
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  message.classList.remove("success");
  message.textContent = "";
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  if (data.get("password") !== data.get("confirmPassword")) {
    message.textContent =
      "Your passwords do not match. Please check and try again.";
    form.elements.confirmPassword.focus();
    return;
  }
  if (!data.get("terms")) {
    message.textContent = "Please agree to the Terms & Conditions to continue.";
    return;
  }
  message.textContent =
    "Your details are valid. Account creation will be enabled once Supabase authentication is connected.";
});
document
  .querySelector(".announcement-close")
  ?.addEventListener("click", () =>
    document.querySelector(".announcement-bar")?.remove(),
  );
