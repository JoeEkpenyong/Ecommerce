import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.2 4.2" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 7H6" />
      <circle cx="10" cy="20" r="1.2" />
      <circle cx="18" cy="20" r="1.2" />
    </svg>
  );
}

function AccountIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 12 8" aria-hidden="true">
      <path d="m1 1 5 5 5-5" />
    </svg>
  );
}

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const navigate = useNavigate();

  const closeMenu = () => {
    setMenuOpen(false);
    setShopOpen(false);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const query = event.currentTarget.elements.search.value.trim();
    if (query) {
      navigate(`/shop?search=${encodeURIComponent(query)}`);
      setSearchOpen(false);
    }
  };

  return (
    <>
      {announcementVisible && (
        <div className="announcement-bar">
          <p>Sign up and get 20% off to your first order.</p>
          <Link to="/register">Sign Up Now</Link>
          <button className="announcement-close" aria-label="Dismiss announcement" onClick={() => setAnnouncementVisible(false)}>×</button>
        </div>
      )}

      <header className="site-header">
        <div className="header-inner">
          <button className="icon-button menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <span></span><span></span><span></span>
          </button>

          <Link className="brand-logo" to="/" onClick={closeMenu}>SHOP.CO</Link>

          <nav className={`main-navigation ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            <div className={`shop-navigation-item ${shopOpen ? 'shop-open' : ''}`}>
              <button className="shop-dropdown-trigger" type="button" aria-expanded={shopOpen} onClick={() => setShopOpen(!shopOpen)}>
                Shop <ChevronDownIcon />
              </button>
              <div className="shop-dropdown-menu">
                <Link to="/shop" onClick={closeMenu}>All Products</Link>
                <Link to="/shop?category=casual" onClick={closeMenu}>Casual</Link>
                <Link to="/shop?category=formal" onClick={closeMenu}>Formal</Link>
                <Link to="/shop?category=party" onClick={closeMenu}>Party</Link>
                <Link to="/shop?category=gym" onClick={closeMenu}>Gym</Link>
              </div>
            </div>
            <NavLink to="/shop?sort=discount" onClick={closeMenu}>On Sale</NavLink>
            <a href="/#new-arrivals" onClick={closeMenu}>New Arrivals</a>
            <a href="/#brands" onClick={closeMenu}>Brands</a>
          </nav>

          <form className={`header-search ${searchOpen ? 'search-open' : ''}`} onSubmit={submitSearch}>
            <button className="search-submit-icon" type="submit" aria-label="Search products"><SearchIcon /></button>
            <input name="search" type="search" placeholder="Search for products..." aria-label="Search products" />
          </form>

          <div className="header-actions">
            <button className="icon-button mobile-search-toggle" type="button" aria-label="Toggle search" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
              <SearchIcon />
            </button>
            <Link className="icon-button cart-link" to="/cart" aria-label="Shopping cart">
              <CartIcon />
            </Link>
            <Link className="icon-button account-link" to="/login" aria-label="Your account">
              <AccountIcon />
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
