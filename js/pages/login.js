import { signIn } from "../api/auth.js";
import { isSupabaseConfigured } from "../config/supabase.js";

const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");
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

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage("");
  if (!form.reportValidity()) return;
  if (!isSupabaseConfigured) {
    showMessage("Authentication is not configured yet. Add your Supabase project URL and anon key, then try again.");
    return;
  }

  const values = Object.fromEntries(new FormData(form).entries());
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.dataset.label = submitButton.textContent;
  submitButton.textContent = "Signing in…";

  try {
    await signIn({ email: values.email, password: values.password });
    showMessage("You are signed in. Redirecting…", false);
    const requested = new URLSearchParams(window.location.search).get("redirect");
    const safeRedirect = requested && !requested.startsWith("//") && !/^[a-z]+:/i.test(requested)
      ? requested
      : "account/dashboard.html";
    window.location.assign(safeRedirect);
  } catch (error) {
    showMessage(error.message || "Unable to sign in. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = submitButton.dataset.label || "Sign In →";
    delete submitButton.dataset.label;
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () =>
  document.querySelector(".announcement-bar")?.remove(),
);
