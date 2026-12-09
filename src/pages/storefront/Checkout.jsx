import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getProduct, readCart } from '../../data/products.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { readSession, writeSession } from '../../utils/storage.js';
import { validateFields, requiredRule, phoneRule } from '../../utils/validation.js';
import { createCheckoutOrder, beginPaystackPayment, getMyAddresses, previewCheckoutQuote, saveMyAddress } from '../../services/commerceService.js';
import { loadCustomerCart } from '../../services/cartService.js';
import { money } from '../../services/storeService.js';
import '../../styles/checkout.css';

const blank = { firstName: '', lastName: '', phone: '', address: '', addressLine2: '', city: '', state: '', postalCode: '', country: 'Nigeria', deliveryInstructions: '' };
const draftKey = 'shopco-checkout-draft';
const couponKey = 'shopco-checkout-coupon';

function quoteItems(items) {
  return items.map((item) => {
    const product = getProduct(item.id);
    if (!product) return null;
    return {
      productSlug: product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
      size: item.size || null,
      color: item.color || null,
      quantity: item.quantity,
    };
  }).filter(Boolean);
}

function sameQuote(left, right) {
  return Boolean(left && right) && JSON.stringify(left) === JSON.stringify(right);
}

export default function Checkout() {
  const [form, setForm] = useState(() => ({ ...blank, ...readSession(draftKey, {}) }));
  const [items, setItems] = useState(readCart);
  const [loading, setLoading] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [quote, setQuote] = useState(null);
  const [couponCode, setCouponCode] = useState(() => readSession(couponKey, ''));
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [saveAddressForLater, setSaveAddressForLater] = useState(false);
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    loadCustomerCart().then(setItems).catch((error) => setNotice(error.message || 'Your saved cart could not be loaded.'));
  }, [user?.id]);

  useEffect(() => {
    writeSession(draftKey, form);
  }, [form]);

  useEffect(() => {
    writeSession(couponKey, couponCode.trim().toUpperCase());
  }, [couponCode]);

  useEffect(() => {
    getMyAddresses().then((rows) => {
      setSavedAddresses(rows);
      const preferred = rows.find((address) => address.is_default);
      if (!preferred) return;
      setSelectedAddressId(preferred.id);
      const nameParts = (preferred.recipient_name || '').trim().split(/\s+/);
      setForm((current) => ({
        ...current,
        firstName: nameParts.shift() || '',
        lastName: nameParts.join(' '),
        phone: preferred.phone || '',
        address: preferred.address_line1 || '',
        addressLine2: preferred.address_line2 || '',
        deliveryInstructions: preferred.delivery_instructions || '',
        city: preferred.city || '',
        state: preferred.state || '',
        postalCode: preferred.postal_code || '',
        country: preferred.country || 'Nigeria',
      }));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || !items.length) {
      setQuote(null);
      return;
    }
    let active = true;
    setQuoteLoading(true);
    previewCheckoutQuote({ items: quoteItems(items), couponCode })
      .then((nextQuote) => { if (active) setQuote(nextQuote); })
      .catch((error) => { if (active) { setQuote(null); setNotice(error.message || 'Current prices and stock could not be checked.'); } })
      .finally(() => { if (active) setQuoteLoading(false); });
    return () => { active = false; };
  }, [user?.id, items, couponCode]);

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
      const latestQuote = await previewCheckoutQuote({ items: quoteItems(items), couponCode });
      if (!latestQuote.available) {
        setQuote(latestQuote);
        const message = 'One or more products no longer have enough stock. Update your cart before paying.';
        setNotice(message);
        notify(message, 'warning');
        setLoading(false);
        return;
      }
      if (!sameQuote(quote, latestQuote)) {
        setQuote(latestQuote);
        const message = 'Prices, discounts or availability have changed. Review the updated order summary, then press the payment button again to confirm.';
        setNotice(message);
        notify(message, 'warning');
        setLoading(false);
        return;
      }

      if (saveAddressForLater && !selectedAddressId) {
        await saveMyAddress({
          recipient_name: (form.firstName + ' ' + form.lastName).trim(),
          phone: form.phone,
          address_line1: form.address,
          address_line2: form.addressLine2,
          delivery_instructions: form.deliveryInstructions,
          city: form.city,
          state: form.state,
          postal_code: form.postalCode,
          country: form.country,
          is_default: savedAddresses.length === 0,
        });
      }

      const order = await createCheckoutOrder({
        items: quoteItems(items),
        address: {
          recipient_name: (form.firstName + ' ' + form.lastName).trim(),
          phone: form.phone,
          address_line1: form.address,
          address_line2: form.addressLine2,
          delivery_instructions: form.deliveryInstructions,
          city: form.city,
          state: form.state,
          postal_code: form.postalCode,
          country: form.country,
        },
        couponCode,
        expectedQuote: latestQuote,
      });
      await beginPaystackPayment(order.id);
    } catch (error) {
      const message = error.message || 'Checkout could not be completed.';
      setNotice(message);
      notify(message, 'error');
      if (message.includes('PRICE_OR_AVAILABILITY_CHANGED') || message.includes('STOCK_UNAVAILABLE')) {
        try {
          const refreshed = await previewCheckoutQuote({ items: quoteItems(items), couponCode });
          setQuote(refreshed);
          setNotice(refreshed.available
            ? 'The order changed while it was being prepared. Review the new total and confirm again.'
            : 'One or more products no longer have enough stock. Review the availability shown and update your cart.');
        } catch (refreshError) {
          setNotice(refreshError.message || message);
        }
      }
      setLoading(false);
    }
  };

  const lineByIndex = useMemo(() => quote?.lines || [], [quote]);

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
                  const nameParts = (selected.recipient_name || '').trim().split(/\s+/);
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
              <label className="field-full">Apartment / unit (optional)<input name="addressLine2" value={form.addressLine2} onChange={update} /></label>
              <label>City<input name="city" value={form.city} onChange={update} required /></label>
              <label>State<input name="state" value={form.state} onChange={update} required /></label>
              <label>Postal code<input name="postalCode" value={form.postalCode} onChange={update} /></label>
              <label>Country<input name="country" value={form.country} onChange={update} required /></label>
              <label className="field-full">Additional delivery instructions<textarea name="deliveryInstructions" rows="3" value={form.deliveryInstructions} onChange={update} placeholder="Landmark, gate code, directions or best time to deliver" /></label>
              {!selectedAddressId && <label className="field-full checkout-save-address"><input type="checkbox" checked={saveAddressForLater} onChange={(event) => setSaveAddressForLater(event.target.checked)} /> Save this address to my account for future orders</label>}
            </div>
          </section>
          <section className="checkout-card checkout-coupon-card">
            <div className="checkout-section-heading"><span>03</span><div><h2>Discount coupon</h2><p>Coupon eligibility and discount are verified by the store server.</p></div></div>
            <label className="checkout-coupon-field">Coupon code
              <input value={couponCode} onChange={(event) => setCouponCode(event.target.value)} placeholder="Enter coupon code" />
            </label>
          </section>
          {notice && <p className="checkout-notice" role="alert">{notice}</p>}
          <p className="checkout-security-note">Your final price and stock are rechecked on the server before an order is created. Paystack receives the amount stored on that order.</p>
        </form>
        <aside className="checkout-order-card">
          <h2>Your order</h2>
          {quoteLoading && <p className="checkout-quote-status">Checking current prices and availability…</p>}
          {(lineByIndex.length ? lineByIndex : items.map((item) => ({ ...item, product_name: getProduct(item.id)?.name || 'Product', available: false }))).map((line, index) => {
            const localProduct = items[index] ? getProduct(items[index].id) : null;
            return (
              <div className="checkout-order-item" key={line.product_id || line.key || index}>
                <img src={localProduct?.image || line.image_url || ''} alt={line.product_name} />
                <div>
                  <strong>{line.product_name}</strong>
                  <small>{line.size || 'No size'} · Qty {line.quantity}</small>
                  {quote && <small className={line.available ? 'checkout-stock-ok' : 'checkout-stock-warning'}>{line.available ? `In stock: ${line.available_quantity}` : `Only ${line.available_quantity || 0} available`}</small>}
                </div>
                <b>{quote ? money(line.line_subtotal) : '—'}</b>
              </div>
            );
          })}
          <div className="checkout-total-row"><span>Subtotal</span><strong>{quote ? money(quote.subtotal) : 'Checking…'}</strong></div>
          <div className="checkout-total-row"><span>Discount</span><strong>{quote ? `−${money(quote.discount)}` : '—'}</strong></div>
          <div className="checkout-total-row checkout-shipping-row"><span>Shipping</span><strong>{quote ? money(quote.shipping_fee) : 'Checking…'}</strong></div>
          <div className="checkout-total-row checkout-grand-total"><span>Total</span><strong>{quote ? money(quote.total) : 'Checking…'}</strong></div>
          {quote?.coupon_code && <p className="checkout-shipping-note">Coupon {quote.coupon_code} applied.</p>}
          {quote && !quote.available && <p className="checkout-notice" role="alert">Some items are unavailable in the requested quantity.</p>}
          <button className="checkout-primary-button checkout-submit" type="submit" form="checkout-form" disabled={loading || quoteLoading || !user || !quote || !quote.available}>
            {loading ? 'Preparing secure payment...' : 'Confirm order & continue to payment →'}
          </button>
          <Link to="/cart">← Return to cart</Link>
        </aside>
      </div>
    </main>
  );
}
