import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="newsletter-panel">
        <h2>STAY UP TO DATE ABOUT<br />OUR LATEST OFFERS</h2>
        <form onSubmit={(event) => event.preventDefault()} className="newsletter-form">
          <label className="sr-only" htmlFor="newsletter-email">Your email address</label>
          <div className="newsletter-email-field">
            <svg className="newsletter-email-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M21 4.125H3C2.70163 4.125 2.41548 4.24353 2.2045 4.4545C1.99353 4.66548 1.875 4.95163 1.875 5.25V18C1.875 18.4973 2.07254 18.9742 2.42417 19.3258C2.77581 19.6775 3.25272 19.875 3.75 19.875H20.25C20.7473 19.875 21.2242 19.6775 21.5758 19.3258C21.9275 18.9742 22.125 18.4973 22.125 18V5.25C22.125 4.95163 22.0065 4.66548 21.7955 4.4545C21.5845 4.24353 21.2984 4.125 21 4.125ZM12 11.9738L5.89219 6.375H18.1078L12 11.9738ZM8.69906 12L4.125 16.1925V7.8075L8.69906 12ZM10.3641 13.5262L11.2397 14.3297C11.4472 14.52 11.7185 14.6255 12 14.6255C12.2815 14.6255 12.5528 14.52 12.7603 14.3297L13.6359 13.5262L18.1078 17.625H5.89219L10.3641 13.5262ZM15.3009 12L19.875 7.8075V16.1925L15.3009 12Z" fill="black" fill-opacity="0.4"/>
            </svg>
            <input id="newsletter-email" type="email" placeholder="Enter your email address" required />
          </div>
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
