import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <div className="announcement-bar">
        <p>Sign up and get 20% off your first order.</p>
        <Link to="/register">Sign Up Now</Link>
        <button className="announcement-close" aria-label="Dismiss announcement">×</button>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <button
            className="icon-button menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span></span><span></span><span></span>
          </button>

          <Link className="brand-logo" to="/" onClick={closeMenu}>SHOP.CO</Link>

          <nav className={`main-navigation ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            <NavLink to="/shop" onClick={closeMenu}>Shop</NavLink>
            <a href="/#new-arrivals" onClick={closeMenu}>New Arrivals</a>
            <a href="/#top-selling" onClick={closeMenu}>Top Selling</a>
            <a href="/#brands" onClick={closeMenu}>Brands</a>
          </nav>

          <form className={`header-search ${searchOpen ? 'search-open' : ''}`} onSubmit={(event) => { event.preventDefault(); window.location.href = `/shop?search=${encodeURIComponent(event.currentTarget.elements.search.value)}`; }}>
            <span className="search-symbol" aria-hidden="true">⌕</span>
            <input name="search" type="search" placeholder="Search for products..." aria-label="Search products" />
          </form>

          <div className="header-actions">
            <button className="icon-button mobile-search-toggle" type="button" aria-label="Toggle search" onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
            <Link className="icon-button cart-link" to="/cart" aria-label="Shopping cart">♧</Link>
            <Link className="icon-button account-link" to="/login" aria-label="Your account">♙</Link>
          </div>
        </div>
      </header>
    </>
  );
}
