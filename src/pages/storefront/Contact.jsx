import { useState } from 'react';
import { Link } from 'react-router-dom';
import { submitContactMessage } from '../../services/commerceService.js';
import { useToast } from '../../context/ToastContext.jsx';
import { validateFields, requiredRule, emailRule } from '../../utils/validation.js';
import '../../styles/checkout.css';

const initialForm = { name: '', email: '', subject: 'Order enquiry', message: '' };

export default function Contact() {
  const [form, setForm] = useState(initialForm);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const { notify } = useToast();
  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validation = validateFields(form, {
      name: [requiredRule('Enter your name.')],
      email: [requiredRule('Enter your email address.'), emailRule()],
      message: [requiredRule('Enter a message before submitting.')],
    });
    if (!validation.valid) {
      const message = Object.values(validation.errors)[0];
      setNotice(message);
      notify(message, 'warning');
      return;
    }
    setLoading(true);
    setNotice('');
    try {
      await submitContactMessage(form);
      setForm(initialForm);
      setNotice('Your message has been sent to the store support inbox.');
      notify('Your message has been sent.', 'success');
    } catch (error) {
      const message = error.message || 'We could not send your message. Please try again.';
      setNotice(message);
      notify(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="contact-page section-container">
      <header className="contact-heading"><span className="about-eyebrow about-dark-eyebrow">WE'RE HERE TO HELP</span><h1>Contact us</h1><p>Have a question about a product or an order? Send us a message using the form below.</p></header>
      <div className="contact-layout">
        <section className="contact-intro">
          <h2>Let's talk about it.</h2>
          <p>Whether you need help finding the right item or have a question about shopping with SHOP.CO, this is the place to start.</p>
          <div className="contact-help-card"><span>SHOPPING HELP</span><h3>Looking for something?</h3><p>Browse the collection and explore product details, available sizes and colours.</p><Link to="/shop">Explore products →</Link></div>
          <div className="contact-help-card"><span>ORDER HELP</span><h3>Need to review your cart?</h3><p>Check the items and options you have selected before checkout.</p><Link to="/cart">View your cart →</Link></div>
        </section>
        <form className="contact-form" onSubmit={handleSubmit}>
          <h2>Send a message</h2>
          <label>Your name<input name="name" value={form.name} onChange={updateField} required /></label>
          <label>Email address<input name="email" type="email" value={form.email} onChange={updateField} required /></label>
          <label>What is this about?<select name="subject" value={form.subject} onChange={updateField}><option>Order enquiry</option><option>Product question</option><option>Returns and refunds</option><option>Website feedback</option><option>Other</option></select></label>
          <label>Your message<textarea name="message" rows="5" value={form.message} onChange={updateField} required /></label>
          {notice && <p className="contact-notice" role="status">{notice}</p>}
          <button className="contact-submit" type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send message'} <span>→</span></button>
        </form>
      </div>
    </main>
  );
}
