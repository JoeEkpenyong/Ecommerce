import { Link, Outlet } from "react-router-dom";

function StorefrontLayout() {
  return (
    <>
      <div className="announcement-bar">
        <p>Sign up and get 20% off your first order. <Link to="/register">Sign Up Now</Link></p>
      </div>
      <header className="site-header">
        <div className="header-inner">
          <Link className="site-logo" to="/" aria-label="SHOP.CO home">SHOP.CO</Link>
          <nav className="main-navigation" aria-label="Main navigation">
            <Link to="/shop">Shop</Link>
            <Link to="/shop?filter=sale">On Sale</Link>
            <Link to="/shop?sort=newest">New Arrivals</Link>
            <Link to="/shop?view=brands">Brands</Link>
          </nav>
          <form className="header-search" role="search" onSubmit={(event) => {
            event.preventDefault();
            const query = new FormData(event.currentTarget).get("q");
            window.location.href = query ? `/shop?q=${encodeURIComponent(query)}` : "/shop";
          }}>
            <label className="visually-hidden" htmlFor="site-search">Search products</label>
            <input id="site-search" name="q" type="search" placeholder="Search for products..." />
          </form>
          <div className="header-actions">
            <Link to="/cart" aria-label="Shopping cart" className="icon-link">Cart</Link>
            <Link to="/login" aria-label="Account" className="icon-link">Account</Link>
          </div>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer"><p>SHOP.CO — Find clothes that match your style.</p></footer>
    </>
  );
}

export default StorefrontLayout;
