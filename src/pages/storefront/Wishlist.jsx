import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { addToCart } from '../../data/products.js';
import { money } from '../../services/storeService.js';
import { loadCustomerCart, persistCustomerCart } from '../../services/cartService.js';
import { fetchWishlistItems, mergeGuestWishlistIntoAccount, removeWishlistItem } from '../../services/wishlistService.js';
import '../../styles/wishlist.css';

function WishlistProductCard({ item, user, onRemoved }) {
  const product = item.product;
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const hasOptions = (product.sizes?.length || 0) > 0 || (product.colors?.length || 0) > 0;
  const variant = (item.variants || []).find((row) => row.active !== false
    && (row.size || '') === size && (row.color || '') === color);
  const stock = (item.inventory || []).find((row) => variant
    ? row.variant_id === variant.id
    : row.variant_id == null);
  const selectedAvailable = stock
    ? Math.max(0, Number(stock.quantity_on_hand || 0) - Number(stock.quantity_reserved || 0))
    : hasOptions ? 0 : Number(item.availableQuantity || 0);

  const moveToCart = async () => {
    if (hasOptions && ((product.sizes?.length && !size) || (product.colors?.length && !color))) {
      setMessage('Select a size and colour first.');
      return;
    }
    if (hasOptions && !variant) {
      setMessage('This size and colour combination is not available.');
      return;
    }
    if (selectedAvailable < 1) {
      setMessage('This selection is currently out of stock.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      if (user) await loadCustomerCart();
      addToCart(product, size || null, color || null, 1);
      if (user) await persistCustomerCart();
      await removeWishlistItem(user, item);
      onRemoved(product.id, product.name);
    } catch (error) {
      setMessage(error.message || 'The product could not be moved to your cart.');
    } finally { setBusy(false); }
  };

  const slugOrId = product.slug || product.id;
  return (
    <article className="wishlist-card">
      <Link className="wishlist-image" to={'/product/' + slugOrId}>
        <img src={product.image_url || product.image || product.images?.[0] || '/images/placeholder.png'} alt={product.name} />
      </Link>
      <div className="wishlist-card-body">
        <Link className="wishlist-product-name" to={'/product/' + slugOrId}>{product.name}</Link>
        <strong className="wishlist-price">{money(product.price)}</strong>
        <span className={item.availability === 'In stock' ? 'wishlist-stock in-stock' : 'wishlist-stock out-of-stock'}>{item.availability}{item.availableQuantity > 0 ? ' · ' + item.availableQuantity + ' available' : ''}</span>
        {product.sizes?.length > 0 && <label className="wishlist-select-label">Size<select value={size} onChange={(event) => setSize(event.target.value)}><option value="">Choose size</option>{product.sizes.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>}
        {product.colors?.length > 0 && <label className="wishlist-select-label">Colour<select value={color} onChange={(event) => setColor(event.target.value)}><option value="">Choose colour</option>{product.colors.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>}
        {message && <p className="wishlist-item-message" role="status">{message}</p>}
        <div className="wishlist-actions">
          <button type="button" disabled={busy || item.availability !== 'In stock' || selectedAvailable < 1 || (product.sizes?.length && !size) || (product.colors?.length && !color)} onClick={moveToCart}>{busy ? 'Moving...' : 'Move to cart'}</button>
          <button type="button" disabled={busy} onClick={() => onRemove(item)}>{busy ? 'Please wait...' : 'Remove'}</button>
        </div>
      </div>
    </article>
  );

  async function onRemove(currentItem) {
    setBusy(true);
    try {
      await removeWishlistItem(user, currentItem);
      onRemoved(product.id, product.name, true);
    } catch (error) {
      setMessage(error.message || 'The product could not be removed.');
    } finally { setBusy(false); }
  }
}

export default function Wishlist() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      if (user) await mergeGuestWishlistIntoAccount();
      setItems(await fetchWishlistItems(user));
    } catch (error) {
      setNotice(error.message || 'Your wishlist could not be loaded.');
    } finally { setLoading(false); }
  }, [user]);

  useEffect(() => { if (!authLoading) refresh(); }, [authLoading, refresh]);

  const handleRemoved = (productId, productName, removed = false) => {
    setItems((current) => current.filter((entry) => String(entry.product.id) !== String(productId)));
    setNotice(removed ? 'Product removed from your wishlist.' : productName + ' was moved to your cart.');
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
          {items.map((item) => <WishlistProductCard key={String(item.product.id)} item={item} user={user} onRemoved={handleRemoved} />)}
        </section>
      ) : <section className="wishlist-empty"><div aria-hidden="true">♡</div><h2>Your wishlist is empty</h2><p>Save products you love and come back to them whenever you like.</p><Link to="/shop" className="wishlist-primary">Explore products</Link></section>}
      {!user && !loading && <p className="wishlist-guest-note">Your guest wishlist is saved on this device. <Link to="/login">Sign in</Link> to sync it with your customer account.</p>}
    </main>
  );
}
