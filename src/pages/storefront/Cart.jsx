import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getProduct, readCart, saveCart } from '../../data/products.js';
import { money } from '../../services/storeService.js';
import { loadCustomerCart, persistCustomerCart } from '../../services/cartService.js';
import { fetchStoreShippingFee } from '../../services/databaseService.js';
import '../../styles/cart.css';

export default function Cart() {
  const [items, setItems] = useState(readCart);
  const [promo, setPromo] = useState('');
  const [discount, setDiscount] = useState(0);
  const [notice, setNotice] = useState('');
  const [shippingFee, setShippingFee] = useState(22500);
  const { user, loading } = useAuth();

  useEffect(() => {
    fetchStoreShippingFee().then(setShippingFee).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    loadCustomerCart().then(setItems).catch((error) => setNotice(error.message || 'Your saved cart could not be loaded.'));
  }, [user?.id]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + (getProduct(item.id)?.price || 0) * item.quantity, 0),
    [items],
  );
  const delivery = subtotal > 0 ? shippingFee : 0;
  const total = Math.max(0, subtotal + delivery - discount);

  const updateCart = (nextItems) => {
    setItems(nextItems);
    saveCart(nextItems);
    if (user) persistCustomerCart(nextItems).catch((error) => setNotice(error.message || 'Your saved cart could not be updated.'));
  };

  const changeQuantity = (key, amount) => {
    updateCart(items.map((item) => item.key === key
      ? { ...item, quantity: Math.max(1, item.quantity + amount) }
      : item));
  };

  const removeItem = (key) => {
    updateCart(items.filter((item) => item.key !== key));
    setDiscount(0);
    setNotice('Item removed from your cart.');
  };

  const applyPromo = (event) => {
    event.preventDefault();
    if (promo.trim().toUpperCase() === 'SHOP10' && subtotal > 0) {
      setDiscount(Math.round(subtotal * 0.1 * 100) / 100);
      setNotice('10% discount applied.');
    } else {
      setDiscount(0);
      setNotice('That promo code is not valid. Try SHOP10.');
    }
  };

  return (
    <main className="section-container cart-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><span>Cart</span></nav>
      <h1 className="page-title">YOUR CART</h1>

      {!items.length ? (
        <section className="empty-cart">
          <span className="cart-empty-icon" aria-hidden="true">🛍</span>
          <h2>Your cart is empty</h2>
          <p>Looks like you haven't added anything yet. Find something you love.</p>
          <Link className="primary-button" to="/shop">Continue Shopping</Link>
        </section>
      ) : (
        <div className="cart-layout">
          <section className="cart-items" aria-label="Items in your cart">
            {items.map((item) => {
              const product = getProduct(item.id);
              return (
                <article className="cart-item" key={item.key}>
                  <Link to={`/product/${product.id}`} className="cart-item-image"><img src={product.image} alt={product.name} /></Link>
                  <div className="cart-item-info">
                    <div className="cart-item-heading">
                      <div>
                        <Link to={`/product/${product.id}`}><h2>{product.name}</h2></Link>
                        <p>Size: <b>{item.size}</b></p>
                        <p>Color: <span className="inline-color" style={{ backgroundColor: item.color }} /></p>
                      </div>
                      <button className="remove-item" type="button" aria-label={`Remove ${product.name}`} onClick={() => removeItem(item.key)}>×</button>
                    </div>
                    <strong className="cart-item-price">{money(product.price)}</strong>
                    <div className="quantity-control" aria-label={`Quantity for ${product.name}`}>
                      <button type="button" aria-label="Decrease quantity" onClick={() => changeQuantity(item.key, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label="Increase quantity" onClick={() => changeQuantity(item.key, 1)}>+</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="order-summary">
            <h2>Order Summary</h2>
            <div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
            <div><span>Discount</span><strong className="discount-value">−{money(discount)}</strong></div>
            <div><span>Delivery Fee</span><strong>{money(delivery)}</strong></div>
            <hr />
            <div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div>
            <form className="promo-form" onSubmit={applyPromo}>
              <input value={promo} onChange={(event) => setPromo(event.target.value)} placeholder="Add promo code" aria-label="Promo code" />
              <button type="submit">Apply</button>
            </form>
            {notice && <p className="promo-notice" role="status">{notice}</p>}
            {!loading && !user && <p className="checkout-security-note checkout-signin-note">You must sign in to continue.</p>}
            {!loading && !user ? (
              <Link className="checkout-signin-link checkout-signin-button" to="/login" state={{ from: { pathname: '/checkout' }, notice: 'Please log in to continue to checkout.' }}>Sign in here <span aria-hidden="true">→</span></Link>
            ) : (
              <Link className="primary-button checkout-button" to="/checkout">Go to Checkout <span>→</span></Link>
            )}
            <Link className="cart-continue-link" to="/shop">Continue shopping</Link>
          </aside>
        </div>
      )}
    </main>
  );
}
