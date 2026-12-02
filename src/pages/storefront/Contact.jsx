import { useState } from "react";
import { Link } from "react-router-dom";

function Contact() {
  const [message, setMessage] = useState("");
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const messages = JSON.parse(localStorage.getItem("shopco-contact-messages") || "[]");
    messages.push({ ...values, createdAt: new Date().toISOString() });
    localStorage.setItem("shopco-contact-messages", JSON.stringify(messages));
    event.currentTarget.reset();
    setMessage("Your message has been saved in this browser demo.");
  }
  return <section className="info-page page-container"><nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><span>Contact</span></nav><header className="info-page-heading"><p className="eyebrow">WE'RE HERE TO HELP</p><h1>GET IN TOUCH.</h1><p>Send us a message and tell us how we can help.</p></header><form className="contact-form" onSubmit={submit}><label className="auth-field">Your name<input name="name" required /></label><label className="auth-field">Email address<input type="email" name="email" required /></label><label className="auth-field">Subject<input name="subject" required /></label><label className="auth-field">Message<textarea name="message" rows="6" required /></label><p role="status" aria-live="polite">{message}</p><button className="button button-primary" type="submit">Send Message</button></form></section>;
}

export default Contact;
