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
            <a href="https://x.com" aria-label="X">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="14" cy="14" r="14" fill="white"/>
                <circle cx="14" cy="14" r="13.5" stroke="black" strokeOpacity="0.2"/>
                <path d="M20.2071 10.9831C19.7881 11.1693 19.3458 11.2857 18.8802 11.3556C19.3458 11.0762 19.7183 10.6339 19.8812 10.0985C19.4389 10.3546 18.9501 10.5408 18.4146 10.6572C17.9956 10.2149 17.3904 9.93555 16.7386 9.93555C15.4815 9.93555 14.4572 10.9598 14.4572 12.2169C14.4572 12.4031 14.4805 12.5661 14.5271 12.729C12.6415 12.6359 10.9421 11.728 9.80141 10.3313C9.61518 10.6805 9.49878 11.0529 9.49878 11.472C9.49878 12.2634 9.89453 12.9618 10.5231 13.3808C10.1506 13.3576 9.80141 13.2644 9.4755 13.1015V13.1248C9.4755 14.2422 10.267 15.1733 11.3145 15.3828C11.1283 15.4294 10.9188 15.4527 10.7093 15.4527C10.5696 15.4527 10.4067 15.4294 10.267 15.4061C10.5696 16.314 11.4077 16.9891 12.4087 16.9891C11.6172 17.5943 10.6395 17.9668 9.56862 17.9668C9.38239 17.9668 9.19616 17.9668 9.0332 17.9435C10.0575 18.5953 11.2447 18.9678 12.5483 18.9678C16.7618 18.9678 19.0665 15.476 19.0665 12.4497C19.0665 12.3566 19.0665 12.2402 19.0665 12.1471C19.5088 11.8444 19.9045 11.4487 20.2071 10.9831Z" fill="black"/>
              </svg>
            </a><a href="https://www.facebook.com" aria-label="Facebook">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="14" cy="14" r="14" fill="black"/>
                <path d="M12.7087 20.3038V14.7503H10.8398V12.5859H12.7087V10.9898C12.7087 9.13752 13.84 8.12891 15.4924 8.12891C16.2839 8.12891 16.9642 8.18784 17.1624 8.21417V10.1499L16.0164 10.1505C15.1178 10.1505 14.9438 10.5775 14.9438 11.2041V12.5859H17.087L16.8079 14.7503H14.9438V20.3038H12.7087Z" fill="white"/>
              </svg>
            </a><a href="https://www.instagram.com" aria-label="Instagram">◎</a><a href="https://www.tiktok.com" aria-label="TikTok">♪</a>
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
