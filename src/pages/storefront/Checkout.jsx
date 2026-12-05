import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getProduct, readCart } from '../../data/products.js';
import '../../styles/checkout.css';

const initialForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'Nigeria',
};

export default function Checkout() {
  const [form, setForm] = useState(initialForm);
  const [items] = useState(readCart);
  const [notice, setNotice] = useState('');

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + (getProduct(item.id)?.price || 0) * item.quantity, 0),
    [items],
  );
  const delivery = subtotal > 0 ? 15 : 0;
  const total = subtotal + delivery;

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setNotice('Your delivery details have been checked. Online payment is not connected yet, so no order or charge has been created.');
  };

  if (!items.length) {
    return (
      <main className="checkout-page section-container">
        <nav className="checkout-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link><span>/</span><Link to="/cart">Cart</Link><span>/</span><span>Checkout</span>
        </nav>
        <section className="checkout-empty">
          <span className="checkout-step-label">CHECKOUT</span>
          <h1>Your cart is empty</h1>
          <p>Add something you love before continuing to checkout.</p>
          <Link className="checkout-primary-button" to="/shop">Continue shopping</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="checkout-page section-container">
      <nav className="checkout-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span>/</span><Link to="/cart">Cart</Link><span>/</span><span>Checkout</span>
      </nav>

      <header className="checkout-heading">
        <span className="checkout-step-label">ALMOST THERE</span>
        <h1>Checkout</h1>
        <p>Enter your delivery details and review your order.</p>
      </header>

      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit}>
          <section className="checkout-card">
            <div className="checkout-section-heading">
              <span>01</span>
              <div><h2>Contact information</h2><p>How can we reach you about your order?</p></div>
            </div>
            <div className="checkout-fields two-columns">
              <label>First name<input name="firstName" autoComplete="given-name" value={form.firstName} onChange={updateField} required /></label>
              <label>Last name<input name="lastName" autoComplete="family-name" value={form.lastName} onChange={updateField} required /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" value={form.email} onChange={updateField} required /></label>
              <label>Phone number<input name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={updateField} required /></label>
            </div>
          </section>

          <section className="checkout-card">
            <div className="checkout-section-heading">
              <span>02</span>
              <div><h2>Delivery address</h2><p>Where should we deliver your items?</p></div>
            </div>
            <div className="checkout-fields two-columns">
              <label className="field-full">Street address<input name="address" autoComplete="street-address" value={form.address} onChange={updateField} required /></label>
              <label>City<input name="city" autoComplete="address-level2" value={form.city} onChange={updateField} required /></label>
              <label>State<input name="state" autoComplete="address-level1" value={form.state} onChange={updateField} required /></label>
              <label>Postal code <span className="optional-label">(optional)</span><input name="postalCode" autoComplete="postal-code" value={form.postalCode} onChange={updateField} /></label>
              <label>Country<input name="country" autoComplete="country-name" value={form.country} onChange={updateField} required /></label>
            </div>
          </section>

          <div className="checkout-security-note"><span aria-hidden="true">🔒</span><p>Your information is used for this checkout preview. Payment processing has not yet been enabled.</p></div>
          {notice && <p className="checkout-notice" role="status">{notice}</p>}
          <button className="checkout-primary-button checkout-submit" type="submit">Review delivery details <span>→</span></button>
        </form>

        <aside className="checkout-order-card">
          <h2>Your order</h2>
          <div className="checkout-order-items">
            {items.map((item) => {
              const product = getProduct(item.id);
              return (
                <div className="checkout-order-item" key={item.key}>
                  <img src={product.image} alt={product.name} />
                  <div><strong>{product.name}</strong><small>Size: {item.size} · Qty: {item.quantity}</small></div>
                  <b>${(product.price * item.quantity).toFixed(2)}</b>
                </div>
              );
            })}
          </div>
          <div className="checkout-total-row"><span>Subtotal</span><strong>${subtotal.toFixed(2)}</strong></div>
          <div className="checkout-total-row"><span>Delivery</span><strong>${delivery.toFixed(2)}</strong></div>
          <div className="checkout-total-row checkout-grand-total"><span>Total</span><strong>${total.toFixed(2)}</strong></div>
          <Link className="checkout-edit-cart" to="/cart">← Return to cart</Link>
        </aside>
      </div>
    </main>
  );
}
