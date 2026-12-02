import { Link } from "react-router-dom";

function Footer() {
  return (
    <>
      <section className="newsletter-section page-container">
        <h2>Stay Up to Date About<br />Our Latest Offers</h2>
        <form className="newsletter-form" onSubmit={(event) => {
          event.preventDefault();
          const email = new FormData(event.currentTarget).get("email");
          const saved = JSON.parse(localStorage.getItem("shopco-newsletter-subscribers") || "[]");
          if (!saved.some((item) => item.email === email)) {
            saved.push({ email, createdAt: new Date().toISOString() });
            localStorage.setItem("shopco-newsletter-subscribers", JSON.stringify(saved));
          }
          event.currentTarget.reset();
          window.alert("Thanks for subscribing!");
        }}>
          <label className="visually-hidden" htmlFor="newsletter-email">Email address</label>
          <input id="newsletter-email" name="email" type="email" placeholder="Enter your email address" required />
          <button type="submit">Subscribe to Newsletter</button>
        </form>
      </section>
      <footer className="site-footer">
        <div className="footer-main page-container">
          <div className="footer-about">
            <Link to="/" className="site-logo">SHOP.CO</Link>
            <p>We have clothes that suit your style and which you're proud to wear. From women to men.</p>
          </div>
          <nav className="footer-navigation"><h2>Company</h2><ul><li><Link to="/about">About</Link></li><li><Link to="/contact">Contact</Link></li></ul></nav>
          <nav className="footer-navigation"><h2>Help</h2><ul><li><Link to="/contact">Customer Support</Link></li><li><Link to="/about">Privacy Policy</Link></li></ul></nav>
          <nav className="footer-navigation"><h2>FAQ</h2><ul><li><Link to="/login">Account</Link></li><li><Link to="/cart">Cart</Link></li></ul></nav>
          <nav className="footer-navigation"><h2>Resources</h2><ul><li><Link to="/shop">Shop</Link></li><li><Link to="/account/orders">Orders</Link></li></ul></nav>
        </div>
        <div className="footer-bottom page-container"><p>SHOP.CO © {new Date().getFullYear()}. All rights reserved.</p></div>
      </footer>
    </>
  );
}

export default Footer;
