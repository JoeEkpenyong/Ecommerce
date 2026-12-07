import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getProduct, readCart } from '../../data/products.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { readSession, writeSession, removeSession } from '../../utils/storage.js';
import { validateFields, requiredRule, phoneRule } from '../../utils/validation.js';
import { createCheckoutOrder, beginPaystackPayment, getMyAddresses } from '../../services/commerceService.js';
import { fetchStoreShippingFee } from '../../services/databaseService.js';
import { money } from '../../services/storeService.js';
import '../../styles/checkout.css';

const blank = { firstName: '', lastName: '', phone: '', address: '', city: '', state: '', postalCode: '', country: 'Nigeria' };
const draftKey = 'shopco-checkout-draft';

export default function Checkout() {
  const [form, setForm] = useState(() => ({ ...blank, ...readSession(draftKey, {}) }));
  const [items] = useState(readCart);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [shippingFee, setShippingFee] = useState(22500);
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + (getProduct(item.id)?.price || 0) * item.quantity, 0), [items]);
  const shipping = subtotal > 0 ? shippingFee : 0;
  const total = subtotal + shipping;

  useEffect(() => {
    fetchStoreShippingFee().then(setShippingFee).catch(() => {});
  }, []);

  useEffect(() => {
    writeSession(draftKey, form);
  }, [form]);

  useEffect(() => {
    getMyAddresses().then((rows) => {
      setSavedAddresses(rows);
      const preferred = rows.find((address) => address.is_default);
      if (!preferred) return;
      setSelectedAddressId(preferred.id);
      const nameParts = (preferred.recipient_name || '').trim().split(/\\s+/);
      setForm((current) => ({
        ...current,
        firstName: nameParts.shift() || '',
        lastName: nameParts.join(' '),
        phone: preferred.phone || '',
        address: preferred.address_line1 || '',
        city: preferred.city || '',
        state: preferred.state || '',
        postalCode: preferred.postal_code || '',
        country: preferred.country || 'Nigeria',
      }));
    }).catch(() => {});
  }, []);

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }
    const validation = validateFields(form, {
      firstName: [requiredRule('Enter your first name.')],
      lastName: [requiredRule('Enter your last name.')],
      phone: [requiredRule('Enter your phone number.'), phoneRule()],
      address: [requiredRule('Enter your delivery address.')],
      city: [requiredRule('Enter your city.')],
      state: [requiredRule('Enter your state.')],
      country: [requiredRule('Enter your country.')],
    });
    if (!validation.valid) {
      const message = Object.values(validation.errors)[0];
      setNotice(message);
      notify(message, 'warning');
      return;
    }
    setLoading(true);
    try {
      const order = await createCheckoutOrder({
        items: items.map((item) => {
          const product = getProduct(item.id);
          return {
            productSlug: product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
            size: item.size, color: item.color, quantity: item.quantity,
          };
        }),
        address: {
          recipient_name: (form.firstName + ' ' + form.lastName).trim(),
          phone: form.phone, address_line1: form.address, city: form.city,
          state: form.state, postal_code: form.postalCode, country: form.country,
        },
      });
      await beginPaystackPayment(order.id);
    } catch (error) {
      const message = error.message || 'Checkout could not be completed.';
      setNotice(message);
      notify(message, 'error');
      setLoading(false);
    }
  };

  if (!items.length) return <main className="checkout-page section-container"><section className="checkout-empty"><h1>Your cart is empty</h1><Link className="checkout-primary-button" to="/shop">Continue shopping</Link></section></main>;

  return (
    <main className="checkout-page section-container">
      <header className="checkout-heading"><span className="checkout-step-label">ALMOST THERE</span><h1>Checkout</h1></header>
      <div className="checkout-layout">
        <form id="checkout-form" className="checkout-form" onSubmit={submit}>
          <section className="checkout-card">
            <div className="checkout-section-heading"><span>01</span><div><h2>Contact information</h2><p>How can we reach you?</p></div></div>
            <div className="checkout-fields two-columns">
              <label>First name<input name="firstName" value={form.firstName} onChange={update} required /></label>
              <label>Last name<input name="lastName" value={form.lastName} onChange={update} required /></label>
              <label>Email address<input value={user?.email || ''} disabled /></label>
              <label>Phone number<input name="phone" type="tel" value={form.phone} onChange={update} required /></label>
            </div>
          </section>
          <section className="checkout-card">
            <div className="checkout-section-heading"><span>02</span><div><h2>Delivery address</h2><p>Where should we deliver?</p></div></div>
            <div className="checkout-fields two-columns">
              <label className="field-full">Saved delivery address
                <select value={selectedAddressId} onChange={(event) => {
                  const selected = savedAddresses.find((address) => address.id === event.target.value);
                  setSelectedAddressId(event.target.value);
                  if (!selected) return;
                  const nameParts = (selected.recipient_name || '').trim().split(/\\s+/);
                  setForm((current) => ({
                    ...current,
                    firstName: nameParts.shift() || '',
                    lastName: nameParts.join(' '),
                    phone: selected.phone || '',
                    address: selected.address_line1 || '',
                    city: selected.city || '',
                    state: selected.state || '',
                    postalCode: selected.postal_code || '',
                    country: selected.country || 'Nigeria',
                  }));
                }}>
                  <option value="">Enter a new address</option>
                  {savedAddresses.map((address) => <option key={address.id} value={address.id}>{address.recipient_name} — {address.address_line1}, {address.city}</option>)}
                </select>
              </label>
              <label className="field-full">Street address<input name="address" value={form.address} onChange={update} required /></label>
              <label>City<input name="city" value={form.city} onChange={update} required /></label>
              <label>State<input name="state" value={form.state} onChange={update} required /></label>
              <label>Postal code<input name="postalCode" value={form.postalCode} onChange={update} /></label>
              <label>Country<input name="country" value={form.country} onChange={update} required /></label>
            </div>
          </section>
          {notice && <p className="checkout-security-note" role="alert">{notice}</p>}
          <p className="checkout-security-note">The server checks current prices and available stock. Payment is verified with Paystack.</p>
        </form>
        <aside className="checkout-order-card">
          <h2>Your order</h2>
          {items.map((item) => {
            const product = getProduct(item.id);
            return <div className="checkout-order-item" key={item.key}><img src={product.image} alt={product.name} /><div><strong>{product.name}</strong><small>{item.size} · Qty {item.quantity}</small></div><b>{money(product.price * item.quantity)}</b></div>;
          })}
          <div className="checkout-total-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
          <div className="checkout-total-row checkout-shipping-row"><span>Shipping</span><strong>{money(shipping)}</strong></div>
          <div className="checkout-total-row checkout-grand-total"><span>Total</span><strong>{money(total)}</strong></div>
          <p className="checkout-shipping-note">Delivery fee is included in your order total.</p>
          <button className="checkout-primary-button checkout-submit" type="submit" form="checkout-form" disabled={loading || !user}>
            {loading ? 'Preparing secure payment...' : 'Continue to secure payment →'}
          </button>
          <Link to="/cart">← Return to cart</Link>
        </aside>
      </div>
    </main>
  );
}
