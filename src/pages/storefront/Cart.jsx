import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getProduct, readCart, saveCart } from '../../data/products.js';
import { money } from '../../services/storeService.js';
import { loadCustomerCart, persistCustomerCart } from '../../services/cartService.js';
import { previewCheckoutQuote } from '../../services/commerceService.js';
import { fetchStoreShippingFee } from '../../services/databaseService.js';
import { readSession, writeSession } from '../../utils/storage.js';
import '../../styles/cart.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

function checkoutItems(items) {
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

export default function Cart() {
  const [items, setItems] = useState(readCart);
  const [promo, setPromo] = useState(() => readSession('shopco-checkout-coupon', ''));
  const [quote, setQuote] = useState(null);
  const [notice, setNotice] = useState('');
  const [shippingFee, setShippingFee] = useState(22500);
  const [couponLoading, setCouponLoading] = useState(false);
  const [cartLoading, setCartLoading] = useState(true);
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    fetchStoreShippingFee().then(setShippingFee).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) { setCartLoading(false); return () => { active = false; }; }
    setCartLoading(true);
    loadCustomerCart().then((rows) => { if (active) setItems(rows); })
      .catch((error) => { if (active) setNotice(error.message || 'Your saved cart could not be loaded.'); })
      .finally(() => { if (active) setCartLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + (getProduct(item.id)?.price || 0) * item.quantity, 0),
    [items],
  );
  const discount = quote?.discount || 0;
  const delivery = quote?.shipping_fee ?? (subtotal > 0 ? shippingFee : 0);
  const total = quote?.total ?? Math.max(0, subtotal + delivery - discount);

  const updateCart = (nextItems) => {
    setItems(nextItems);
    setQuote(null);
    saveCart(nextItems);
    if (user) persistCustomerCart(nextItems).catch((error) => setNotice(error.message || 'Your saved cart could not be updated.'));
  };

  const changeQuantity = (key, amount) => {
    updateCart(items.map((item) => item.key === key
      ? { ...item, quantity: Math.min(50, Math.max(1, item.quantity + amount)) }
      : item));
  };

  const removeItem = (key) => {
    updateCart(items.filter((item) => item.key !== key));
    setNotice('Item removed from your cart.');
  };

  const applyPromo = async (event) => {
    event.preventDefault();
    if (!user) {
      setNotice('Please sign in before validating a discount coupon.');
      return;
    }
    if (!promo.trim() || !items.length) {
      setNotice('Enter a coupon code first.');
      return;
    }
    setCouponLoading(true);
    setNotice('');
    try {
      const nextQuote = await previewCheckoutQuote({ items: checkoutItems(items), couponCode: promo });
      setQuote(nextQuote);
      writeSession('shopco-checkout-coupon', promo.trim().toUpperCase());
      if (!nextQuote.available) {
        setNotice('Some items do not have enough stock. Review the affected products before checkout.');
      } else {
        setNotice('Coupon validated against the store database.');
      }
    } catch (error) {
      setQuote(null);
      writeSession('shopco-checkout-coupon', '');
      setNotice(error.message || 'This coupon could not be applied.');
    } finally {
      setCouponLoading(false);
    }
  };

  if (authLoading || cartLoading) {
    return <main className="section-container cart-page"><SkeletonLoader variant="cart" label="Loading your shopping cart" /></main>;
  }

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
              if (!product) return null;
              const unitPrice = Number(product.price) || 0;
              return (
                <article className="cart-item" key={item.key}>
                  <Link to={`/product/${product.id}`} className="cart-item-image"><img src={product.image} alt={product.name} /></Link>
                  <div className="cart-item-info">
                    <div className="cart-item-heading">
                      <div>
                        <Link to={`/product/${product.id}`}><h2>{product.name}</h2></Link>
                        <p>Size: <b>{item.size || 'Not selected'}</b></p>
                        <p>Color: <span className="inline-color" style={{ backgroundColor: item.color || '#111111' }} /></p>
                      </div>
                      <button className="remove-item" type="button" aria-label={`Remove ${product.name}`} onClick={() => removeItem(item.key)}>×</button>
                    </div>
                    <strong className="cart-item-price">{money(unitPrice)}</strong>
                    <p className="cart-line-subtotal">Item subtotal: <strong>{money(unitPrice * item.quantity)}</strong></p>
                    <div className="quantity-control" aria-label={`Quantity for ${product.name}`}>
                      <button type="button" aria-label="Decrease quantity" disabled={item.quantity <= 1} onClick={() => changeQuantity(item.key, -1)}>−</button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label="Increase quantity" disabled={item.quantity >= 50} onClick={() => changeQuantity(item.key, 1)}>+</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="order-summary">
            <h2>Order Summary</h2>
            <div><span>Subtotal</span><strong>{money(quote?.subtotal ?? subtotal)}</strong></div>
            <div><span>Discount</span><strong className="discount-value">−{money(discount)}</strong></div>
            <div><span>Delivery Fee</span><strong>{money(delivery)}</strong></div>
            <hr />
            <div className="summary-total"><span>Total</span><strong>{money(total)}</strong></div>
            <form className="promo-form" onSubmit={applyPromo}>
              <input value={promo} onChange={(event) => { setPromo(event.target.value); setQuote(null); }} placeholder="Add promo code" aria-label="Promo code" />
              <button type="submit" disabled={couponLoading}>{couponLoading ? 'Checking…' : 'Apply'}</button>
            </form>
            {notice && <p className="promo-notice" role="status">{notice}</p>}
            {!authLoading && !user && <p className="checkout-security-note checkout-signin-note">Sign in to validate coupons and continue to checkout.</p>}
            {!authLoading && !user ? (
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
