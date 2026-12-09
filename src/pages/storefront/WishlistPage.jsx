import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { getProducts, readWishlist, toggleWishlist, getProductAvailability, addToCart, readCart, saveCart } from '../../data/products.js';
import { money } from '../../services/storeService.js';
import { persistCustomerCart } from '../../services/cartService.js';
import { getCustomerAccount, syncGuestWishlist } from '../../services/customerAccountService.js';
import '../../styles/account.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

export default function WishlistPage() {
  const { user, loading: authLoading } = useAuth();
  const [guestIds, setGuestIds] = useState(readWishlist);
  const [rows, setRows] = useState([]);
  const [wishlistLoading, setWishlistLoading] = useState(Boolean(user));
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const refreshGuest = () => setGuestIds(readWishlist());

  useEffect(() => {
    let active = true;
    if (user) {
      setWishlistLoading(true);
      syncGuestWishlist().then(getCustomerAccount).then((account) => { if (active) setRows(account.wishlist || []); })
        .catch((error) => { if (active) setNotice(error.message || 'Your wishlist could not be loaded.'); })
        .finally(() => { if (active) setWishlistLoading(false); });
    } else {
      setWishlistLoading(false);
    }
    const update = () => refreshGuest();
    window.addEventListener('shopco-wishlist-updated', update);
    return () => { active = false; window.removeEventListener('shopco-wishlist-updated', update); };
  }, [user?.id]);

  const guestProducts = getProducts().filter((product) => guestIds.some((id) => String(id) === String(product.id)));
  const removeGuest = (id) => { toggleWishlist(id); refreshGuest(); };
  const moveGuest = async (product) => {
    setBusyId(String(product.id));
    try {
      addToCart(product, product.sizes?.[0] || 'Large', product.colors?.[0] || '#111111');
      await persistCustomerCart(readCart());
      removeGuest(product.id);
      setNotice('Product moved to your cart.');
    } catch (error) { setNotice(error.message || 'Could not move this product to your cart.'); }
    finally { setBusyId(''); }
  };
  const removeAccount = async (productId) => {
    setBusyId(productId);
    try {
      const { removeCustomerWishlistItem, getCustomerAccount } = await import('../../services/customerAccountService.js');
      await removeCustomerWishlistItem(productId);
      const account = await getCustomerAccount();
      setRows(account.wishlist || []);
      setNotice('Product removed from your wishlist.');
    } catch (error) { setNotice(error.message || 'Could not remove this product.'); }
    finally { setBusyId(''); }
  };
  const moveAccount = async (row) => {
    setBusyId(row.product_id);
    try {
      const saved = row.products || {};
      const product = getProducts().find((item) => (item.slug || item.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')) === saved.slug);
      if (!product) throw new Error('This product is not available in the current storefront catalogue.');
      if (getProductAvailability({ ...saved, inventory: saved.inventory || [] }) === 'Out of stock') throw new Error('This product is currently out of stock.');
      addToCart(product, product.sizes?.[0] || 'Large', product.colors?.[0] || '#111111');
      await persistCustomerCart(readCart());
      await removeAccount(row.product_id);
      setNotice('Product moved to your cart.');
    } catch (error) { setNotice(error.message || 'Could not move this product.'); }
    finally { setBusyId(''); }
  };

  if (authLoading || wishlistLoading) return <main className="account-page"><SkeletonLoader variant="products" label="Loading your wishlist" count={4} /></main>;

  return <main className="account-page">
    <nav className="breadcrumbs"><Link to="/">Home</Link><span> / </span><span>Wishlist</span></nav>
    <header className="account-heading"><div><span>SHOP.CO</span><h1>MY WISHLIST</h1><p>Products you have saved for later.</p></div>{!user && <Link className="account-primary" to="/login?redirect=/wishlist">Sign in to sync your wishlist</Link>}</header>
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {user ? (rows.length ? <div className="account-products">{rows.map((row) => {
      const product = row.products || {};
      const stock = getProductAvailability({ ...product, inventory: product.inventory || [] });
      return <article key={row.id}>
        <Link to={'/product/' + product.slug}><img src={product.image_url || product.images?.[0] || '/images/placeholder.png'} alt={product.name || 'Saved product'} /><b>{product.name}</b></Link>
        <strong>{money(product.price)}</strong><small>{stock}</small>
        <button disabled={Boolean(busyId)} onClick={() => moveAccount(row)}>Move to Cart</button>
        <button disabled={Boolean(busyId)} onClick={() => removeAccount(row.product_id)}>Remove</button>
      </article>;
    })}</div> : <p className="account-empty">Your wishlist is empty. <Link to="/shop">Browse products</Link></p>)
    : (guestProducts.length ? <div className="account-products">{guestProducts.map((product) => <article key={product.id}>
      <Link to={'/product/' + product.id}><img src={product.image} alt={product.name} /><b>{product.name}</b></Link>
      <strong>{money(product.price)}</strong><small>{getProductAvailability(product)}</small>
      <button disabled={Boolean(busyId)} onClick={() => moveGuest(product)}>Move to Cart</button>
      <button disabled={Boolean(busyId)} onClick={() => removeGuest(product.id)}>Remove</button>
    </article>)}</div> : <p className="account-empty">Your wishlist is empty. <Link to="/shop">Browse products</Link></p>)}
  </main>;
}
