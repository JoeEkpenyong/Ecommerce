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
    message.textContent = "Your enquiry has been saved. Your reference is " + enquiry.id + ". Keep it to check support replies on this page.";
    form.reset();
  } catch {
    message.textContent = "We could not save your enquiry in this browser. Please try again.";
  }
});

document.querySelector(".announcement-close")?.addEventListener("click", () => {
  document.querySelector(".announcement-bar")?.remove();
});


const lookupForm = document.querySelector("#contact-lookup-form");
const lookupResult = document.querySelector("#contact-lookup-result");
lookupForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!lookupForm.reportValidity()) return;
  const values = Object.fromEntries(new FormData(lookupForm).entries());
  const reference = String(values.reference || "").trim();
  const email = String(values.email || "").trim().toLowerCase();
  let enquiries = [];
  try {
    const saved = JSON.parse(localStorage.getItem("shopco-enquiries") || "[]");
    enquiries = Array.isArray(saved) ? saved : [];
  } catch {
    enquiries = [];
  }
  const enquiry = enquiries.find((item) => item.id === reference && item.email === email);
  lookupResult.replaceChildren();
  if (!enquiry) {
    lookupResult.textContent = "We could not find a request matching that reference and email in this browser.";
    return;
  }
  const heading = document.createElement("strong");
  heading.textContent = enquiry.id + " — " + (enquiry.status || "New");
  lookupResult.append(heading);
  const original = document.createElement("p");
  original.textContent = "Your message: " + enquiry.message;
  lookupResult.append(original);
  (enquiry.replies || []).forEach((reply) => {
    const response = document.createElement("p");
    response.textContent = "Support reply: " + reply.message;
    lookupResult.append(response);
  });
  if (!(enquiry.replies || []).length) {
    const waiting = document.createElement("p");
    waiting.textContent = "No support reply has been added yet.";
    lookupResult.append(waiting);
  }
});
