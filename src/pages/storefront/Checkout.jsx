import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCart, clearCart } from "../../services/cartService.js";
import { createOrder } from "../../services/orderService.js";
import { processPayment } from "../../services/paymentService.js";
import { formatCurrency } from "../../utils/formatCurrency.js";

function Checkout() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "", address: "", city: "", state: "", postcode: "", country: "Nigeria" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  useEffect(() => { getCart().then(setItems); }, []);
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [items]);
  const currency = items[0]?.currency || "USD";
  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    if (!items.length) { setMessage("Your cart is empty."); return; }
    setLoading(true);
    try {
      const order = await createOrder({
        items, subtotal, total: subtotal, currency,
        customer: { name: `${form.firstName} ${form.lastName}`.trim(), email: form.email, phone: form.phone },
        shipping: { method: "standard", cost: 0, address: { address: form.address, city: form.city, state: form.state, postcode: form.postcode, country: form.country } },
        payment: { method: "card" }
      });
      const result = await processPayment({ email: form.email, amount: order.total, orderId: order.id });
      if (result.order?.payment?.status === "Paid") {
        await clearCart();
        navigate("/account/orders");
      } else {
        setMessage("The payment has not been verified. Your order is saved as awaiting payment.");
      }
    } catch (error) {
      setMessage(error.message || "Checkout could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) return <section className="checkout-page page-container"><h1>CHECKOUT</h1><p>Your cart is empty.</p><Link to="/shop" className="button button-primary">Continue Shopping</Link></section>;
  return (
    <section className="checkout-page page-container"><nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><Link to="/cart">Cart</Link><span>›</span><span>Checkout</span></nav><h1>CHECKOUT</h1>
      <div className="checkout-layout"><form className="checkout-form" onSubmit={submit}><h2>Delivery Information</h2><div className="checkout-fields"><label className="checkout-field">First name<input name="firstName" value={form.firstName} onChange={update} required /></label><label className="checkout-field">Last name<input name="lastName" value={form.lastName} onChange={update} required /></label><label className="checkout-field">Email address<input type="email" name="email" value={form.email} onChange={update} required /></label><label className="checkout-field">Phone number<input type="tel" name="phone" value={form.phone} onChange={update} required /></label><label className="checkout-field">Street address<input name="address" value={form.address} onChange={update} required /></label><label className="checkout-field">City<input name="city" value={form.city} onChange={update} required /></label><label className="checkout-field">State<input name="state" value={form.state} onChange={update} required /></label><label className="checkout-field">Postcode<input name="postcode" value={form.postcode} onChange={update} /></label><label className="checkout-field">Country<select name="country" value={form.country} onChange={update}><option>Nigeria</option><option>Ghana</option></select></label></div><p role="status" aria-live="polite">{message}</p><button className="button button-primary" type="submit" disabled={loading}>{loading ? "Processing…" : "Place Order & Pay"}</button></form>
      <aside className="order-summary"><h2>Order Summary</h2>{items.map((item, index) => <div className="summary-line" key={`${item.id}-${index}`}><span>{item.name} × {item.quantity}</span><strong>{formatCurrency(Number(item.price) * Number(item.quantity), currency)}</strong></div>)}<div className="summary-total"><span>Total</span><strong>{formatCurrency(subtotal, currency)}</strong></div></aside></div>
    </section>
  );
}

export default Checkout;
