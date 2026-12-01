import { signUp } from "../api/auth.js";
import { isSupabaseConfigured } from "../config/supabase.js";

const form = document.querySelector("#register-form");
const message = document.querySelector("#register-message");
const password = document.querySelector("#register-password");
const strength = document.querySelector("#password-strength");
const submitButton = form?.querySelector('button[type="submit"]');

function showMessage(text, isError = true) {
  if (!message) return;
  message.textContent = text;
  message.classList.toggle("success", !isError);
  message.setAttribute("role", isError ? "alert" : "status");
}

document.querySelectorAll(".password-toggle").forEach((button) =>
  button.addEventListener("click", () => {
    const input = button.parentElement.querySelector("input");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.textContent = showing ? "Show" : "Hide";
    button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
  }),
);

password?.addEventListener("input", () => {
  const value = password.value;
  const checks = [
    value.length >= 8,
    /[A-Z]/.test(value),
    /[a-z]/.test(value),
    /[0-9]/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  strength.textContent = checks < 3
    ? "Password strength: weak"
    : checks < 5
      ? "Password strength: fair"
      : "Password strength: strong";
  strength.dataset.strength = checks < 3 ? "weak" : checks < 5 ? "fair" : "strong";
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("");
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  if (data.get("password") !== data.get("confirmPassword")) {
    showMessage("Your passwords do not match.");
    form.elements.confirmPassword.focus();
    return;
  }
  if (!data.get("terms")) {
    showMessage("Please agree to the Terms & Conditions to continue.");
    return;
  }
  if (!isSupabaseConfigured) {
    showMessage("Registration is not configured yet. Add your Supabase project URL and anon key, then try again.");
    return;
  }

  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.dataset.label = submitButton.textContent;
  submitButton.textContent = "Creating account…";
  try {
    const result = await signUp({
      email: data.get("email"),
      password: data.get("password"),
      name: [data.get("firstName"), data.get("lastName")].filter(Boolean).join(" "),
      phone: data.get("phone")
    });
    showMessage(
      result.session
        ? "Your account has been created. You can now sign in."
        : "Your account has been created. Check your email for the confirmation link.",
      false
    );
    form.reset();
    strength.textContent = "Use at least 8 characters, including a number.";
    delete strength.dataset.strength;
  } catch (error) {
    showMessage(error.message || "Unable to create your account. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = submitButton.dataset.label || "Create Account →";
    delete submitButton.dataset.label;
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () =>
  document.querySelector(".announcement-bar")?.remove(),
);
