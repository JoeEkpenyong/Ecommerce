const form = document.querySelector("#contact-form");
const message = document.querySelector("#contact-message");

form?.addEventListener("submit", (event) => {
  event.preventDefault();
  message.textContent = "";
  if (!form.reportValidity()) return;

  const values = Object.fromEntries(new FormData(form).entries());
  const enquiry = {
    id: "ENQ-" + Date.now(),
    name: String(values.name || "").trim(),
    email: String(values.email || "").trim().toLowerCase(),
    subject: String(values.subject || "").trim(),
    message: String(values.message || "").trim(),
    status: "New",
    replies: [],
    evidenceRequests: [],
    createdAt: new Date().toISOString(),
  };

  try {
    const saved = JSON.parse(localStorage.getItem("shopco-enquiries") || "[]");
    const enquiries = Array.isArray(saved) ? saved : [];
    localStorage.setItem("shopco-enquiries", JSON.stringify([...enquiries, enquiry]));
    message.textContent = "Your enquiry has been saved in this browser demo. Support staff can review it in the admin dashboard.";
    form.reset();
  } catch {
    message.textContent = "We could not save your enquiry in this browser. Please try again.";
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});
