import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { addToCart } from '../../data/products.js';
import { money } from '../../services/storeService.js';
import { loadCustomerCart, persistCustomerCart } from '../../services/cartService.js';
import { fetchWishlistItems, mergeGuestWishlistIntoAccount, removeWishlistItem } from '../../services/wishlistService.js';
import '../../styles/wishlist.css';

export default function Wishlist() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      if (user) await mergeGuestWishlistIntoAccount();
      setItems(await fetchWishlistItems(user));
    } catch (error) {
      setNotice(error.message || 'Your wishlist could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { if (!authLoading) refresh(); }, [authLoading, refresh]);

  const removeItem = async (item) => {
    setBusyId(String(item.product.id));
    try {
      await removeWishlistItem(user, item);
      setItems((current) => current.filter((entry) => String(entry.product.id) !== String(item.product.id)));
      setNotice('Product removed from your wishlist.');
    } catch (error) {
      setNotice(error.message || 'The product could not be removed.');
    } finally { setBusyId(''); }
  };

  const moveToCart = async (item) => {
    const product = item.product;
    if ((product.sizes?.length || 0) || (product.colors?.length || 0)) {
      setNotice('This product has size or colour options. Open its product page to choose your preferred options before adding it to your cart.');
      return;
    }
    if (item.availability !== 'In stock') {
      setNotice('This product is currently unavailable and cannot be moved to your cart.');
      return;
    }
    setBusyId(String(product.id));
    try {
      if (user) await loadCustomerCart();
      addToCart(product, null, null, 1);
      if (user) await persistCustomerCart();
      await removeWishlistItem(user, item);
      setItems((current) => current.filter((entry) => String(entry.product.id) !== String(product.id)));
      setNotice(product.name + ' was moved to your cart.');
    } catch (error) {
      setNotice(error.message || 'The product could not be moved to your cart.');
    } finally { setBusyId(''); }
  };

  return (
    <main className="wishlist-page">
      <nav className="wishlist-breadcrumb"><Link to="/">Home</Link><span>/</span><span>Wishlist</span></nav>
      <header className="wishlist-heading">
        <div><span>YOUR SAVED ITEMS</span><h1>My Wishlist</h1><p>Keep the products you love in one place.</p></div>
        <strong>{items.length} {items.length === 1 ? 'item' : 'items'}</strong>
      </header>
      {notice && <p className="wishlist-notice" role="status">{notice}</p>}
      {loading ? <p>Loading your saved products...</p> : items.length ? (
        <section className="wishlist-grid" aria-label="Saved products">
          {items.map((item) => {
            const product = item.product;
            const slugOrId = product.slug || product.id;
            const hasOptions = (product.sizes?.length || 0) > 0 || (product.colors?.length || 0) > 0;
            return <article className="wishlist-card" key={String(product.id)}>
              <Link className="wishlist-image" to={'/product/' + slugOrId}>
                <img src={product.image_url || product.image || product.images?.[0] || '/images/placeholder.png'} alt={product.name} />
              </Link>
              <div className="wishlist-card-body">
                <Link className="wishlist-product-name" to={'/product/' + slugOrId}>{product.name}</Link>
                <strong className="wishlist-price">{money(product.price)}</strong>
                <span className={item.availability === 'In stock' ? 'wishlist-stock in-stock' : 'wishlist-stock out-of-stock'}>{item.availability}{item.availableQuantity > 0 ? ' · ' + item.availableQuantity + ' available' : ''}</span>
                {hasOptions && <p className="wishlist-options-note">Choose size and colour on the product page.</p>}
                <div className="wishlist-actions">
                  {hasOptions ? <Link to={'/product/' + slugOrId} className="wishlist-primary">Choose options / Add to cart</Link> : <button type="button" disabled={busyId === String(product.id) || item.availability !== 'In stock'} onClick={() => moveToCart(item)}>Move to cart</button>}
                  <button type="button" disabled={busyId === String(product.id)} onClick={() => removeItem(item)}>{busyId === String(product.id) ? 'Removing...' : 'Remove'}</button>
                </div>
              </div>
            </article>;
          })}
        </section>
      ) : <section className="wishlist-empty"><div aria-hidden="true">♡</div><h2>Your wishlist is empty</h2><p>Save products you love and come back to them whenever you like.</p><Link to="/shop" className="wishlist-primary">Explore products</Link></section>}
      {!user && !loading && <p className="wishlist-guest-note">Your guest wishlist is saved on this device. <Link to="/login">Sign in</Link> to sync it with your customer account.</p>}
    </main>
  );
}
