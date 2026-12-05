import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/checkout.css';

const initialForm = { name: '', email: '', subject: 'Order enquiry', message: '' };

export default function Contact() {
  const [form, setForm] = useState(initialForm);
  const [notice, setNotice] = useState('');

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const messages = JSON.parse(localStorage.getItem('shopco-contact-messages') || '[]');\n    messages.unshift({ ...form, createdAt: new Date().toISOString() });\n    localStorage.setItem('shopco-contact-messages', JSON.stringify(messages));\n    setForm(initialForm);\n    setNotice('Your message has been saved in this browser. It has not been emailed to support.');
  };

  return (
    <main className="contact-page section-container">
      <header className="contact-heading">
        <span className="about-eyebrow about-dark-eyebrow">WE'RE HERE TO HELP</span>
        <h1>Contact us</h1>
        <p>Have a question about a product or an order? Send us a message using the form below.</p>
      </header>

      <div className="contact-layout">
        <section className="contact-intro">
          <h2>Let's talk about it.</h2>
          <p>Whether you need help finding the right item or have a question about shopping with SHOP.CO, this is the place to start.</p>
          <div className="contact-help-card"><span>SHOPPING HELP</span><h3>Looking for something?</h3><p>Browse the collection and explore product details, available sizes and colours.</p><Link to="/shop">Explore products →</Link></div>
          <div className="contact-help-card"><span>ORDER HELP</span><h3>Need to review your cart?</h3><p>Check the items and options you have selected before checkout.</p><Link to="/cart">View your cart →</Link></div>
        </section>

        <form className="contact-form" onSubmit={handleSubmit}>
          <h2>Send a message</h2>
          <label>Your name<input name="name" value={form.name} onChange={updateField} autoComplete="name" required /></label>
          <label>Email address<input name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" required /></label>
          <label>What is this about?<select name="subject" value={form.subject} onChange={updateField}><option>Order enquiry</option><option>Product question</option><option>Returns and refunds</option><option>Website feedback</option><option>Other</option></select></label>
          <label>Your message<textarea name="message" rows="5" value={form.message} onChange={updateField} placeholder="Tell us how we can help..." required /></label>
          {notice && <p className="contact-notice" role="status">{notice}</p>}
          <button className="contact-submit" type="submit">Send message <span>→</span></button>
          <p className="contact-form-note">Your message is saved locally in this browser. Email delivery is not configured.</p>
        </form>
      </div>
    </main>
  );
}
