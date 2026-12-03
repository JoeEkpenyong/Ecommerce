import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="newsletter-panel">
        <h2>STAY UP TO DATE ABOUT<br />OUR LATEST OFFERS</h2>
        <form onSubmit={(event) => event.preventDefault()} className="newsletter-form">
          <label className="sr-only" htmlFor="newsletter-email">Your email address</label>
          <input id="newsletter-email" type="email" placeholder="✉  Enter your email address" required />
          <button type="submit">Subscribe to Newsletter</button>
        </form>
      </div>
      <div className="footer-main">
        <div className="footer-about">
          <Link className="brand-logo" to="/">SHOP.CO</Link>
          <p>We have clothes that suit your style and which you're proud to wear. From women to men.</p>
          <div className="social-links" aria-label="Social media">
            <a href="https://x.com" aria-label="X">𝕏</a><a href="https://www.facebook.com" aria-label="Facebook">f</a><a href="https://www.instagram.com" aria-label="Instagram">◎</a><a href="https://www.tiktok.com" aria-label="TikTok">♪</a>
          </div>
        </div>
        <div className="footer-column"><h3>COMPANY</h3><Link to="/about">About</Link><Link to="/shop">Features</Link><Link to="/shop">Works</Link><Link to="/contact">Career</Link></div>
        <div className="footer-column"><h3>HELP</h3><Link to="/contact">Customer Support</Link><Link to="/contact">Delivery Details</Link><Link to="/contact">Terms &amp; Conditions</Link><Link to="/contact">Privacy Policy</Link></div>
        <div className="footer-column"><h3>FAQ</h3><Link to="/contact">Account</Link><Link to="/contact">Manage Deliveries</Link><Link to="/contact">Orders</Link><Link to="/contact">Payments</Link></div>
        <div className="footer-column"><h3>RESOURCES</h3><Link to="/shop">Free eBooks</Link><Link to="/shop">Development Tutorial</Link><Link to="/about">How to - Blog</Link><Link to="/contact">Youtube Playlist</Link></div>
      </div>
      <div className="footer-bottom">
        <p>Shop.co © 2000-2025, All Rights Reserved</p>
        <div className="payment-methods" aria-label="Accepted payment methods"><span>VISA</span><span>●●</span><span>PayPal</span><span> Pay</span><span>G Pay</span></div>
      </div>
    </footer>
  );
}
