import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProductGrid from "../../components/products/ProductGrid.jsx";
import { getWishlist, removeFromWishlist } from "../../services/wishlistService.js";

function Wishlist() {
  const [items, setItems] = useState([]);
  async function refresh() { setItems(await getWishlist()); }
  useEffect(() => { refresh(); }, []);
  async function remove(id) { await removeFromWishlist(id); await refresh(); }
  return <section className="store-page page-container"><nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><span>Wishlist</span></nav><h1>YOUR WISHLIST</h1>{items.length ? <><ProductGrid products={items} /><div className="wishlist-actions">{items.map((item) => <button key={item.id} type="button" onClick={() => remove(item.id)}>Remove {item.name}</button>)}</div></> : <div className="cart-empty"><h2>Your wishlist is empty</h2><p>Save products you would like to come back to.</p><Link className="button button-primary" to="/shop">Explore Products</Link></div>}</section>;
}

export default Wishlist;
