import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

function Header() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  function handleSearch(event) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/shop?q=${encodeURIComponent(value)}` : "/shop");
  }

  return (
    <>
      <div className="announcement-bar">
        <p>Sign up and get 20% off to your first order. <Link to="/register">Sign Up Now</Link></p>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <Link className="site-logo" to="/" aria-label="SHOP.CO home">SHOP.CO</Link>
          <nav className="main-navigation" aria-label="Main navigation">
            <ul>
              <li><details className="navigation-dropdown"><summary>Shop</summary><ul>
                <li><Link to="/shop">All Products</Link></li>
                <li><Link to="/shop?category=t-shirts">T-shirts</Link></li>
                <li><Link to="/shop?category=jeans">Jeans</Link></li>
              </ul></details></li>
              <li><Link to="/shop?filter=sale">On Sale</Link></li>
              <li><Link to="/shop?sort=newest">New Arrivals</Link></li>
              <li><Link to="/shop?view=brands">Brands</Link></li>
            </ul>
          </nav>
          <form className="header-search" role="search" onSubmit={handleSearch}>
            <label className="visually-hidden" htmlFor="site-search">Search products</label>
            <span className="search-symbol" aria-hidden="true">⌕</span>
            <input id="site-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for products..." />
          </form>
          <div className="header-actions">
            <Link to="/cart" aria-label="Shopping cart" className="icon-link">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
            </Link>
            <Link to="/login" aria-label="Account" className="icon-link">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="9" r="3" /><path d="M6.8 18.2a5.8 5.8 0 0 1 10.4 0" /></svg>
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}

export default Header;
