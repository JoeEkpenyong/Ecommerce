import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  const [newsletterMessage, setNewsletterMessage] = useState('');
  const subscribe = (event) => {
    event.preventDefault();
    const email = event.currentTarget.elements.email.value.trim().toLowerCase();
    const subscribers = JSON.parse(localStorage.getItem('shopco-newsletter') || '[]');
    if (!subscribers.includes(email)) subscribers.push(email);
    localStorage.setItem('shopco-newsletter', JSON.stringify(subscribers));
    setNewsletterMessage('You are on the local demo subscriber list.');
    event.currentTarget.reset();
  };
  return (
    <footer className="site-footer">
      <div className="newsletter-panel">
        <h2>STAY UP TO DATE ABOUT<br />OUR LATEST OFFERS</h2>
        <form onSubmit={subscribe} className="newsletter-form">
          <label className="sr-only" htmlFor="newsletter-email">Your email address</label>
          <div className="newsletter-email-field">
            <svg className="newsletter-email-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M21 4.125H3C2.70163 4.125 2.41548 4.24353 2.2045 4.4545C1.99353 4.66548 1.875 4.95163 1.875 5.25V18C1.875 18.4973 2.07254 18.9742 2.42417 19.3258C2.77581 19.6775 3.25272 19.875 3.75 19.875H20.25C20.7473 19.875 21.2242 19.6775 21.5758 19.3258C21.9275 18.9742 22.125 18.4973 22.125 18V5.25C22.125 4.95163 22.0065 4.66548 21.7955 4.4545C21.5845 4.24353 21.2984 4.125 21 4.125ZM12 11.9738L5.89219 6.375H18.1078L12 11.9738ZM8.69906 12L4.125 16.1925V7.8075L8.69906 12ZM10.3641 13.5262L11.2397 14.3297C11.4472 14.52 11.7185 14.6255 12 14.6255C12.2815 14.6255 12.5528 14.52 12.7603 14.3297L13.6359 13.5262L18.1078 17.625H5.89219L10.3641 13.5262ZM15.3009 12L19.875 7.8075V16.1925L15.3009 12Z" fill="black" fillOpacity="0.4"/>
            </svg>
            <input id="newsletter-email" name="email" type="email" placeholder="Enter your email address" required />
          </div>
          <button type="submit">Subscribe to Newsletter</button>
        </form>
        {newsletterMessage && <p className="newsletter-feedback" role="status">{newsletterMessage}</p>}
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
            </a><a href="https://www.instagram.com" aria-label="Instagram">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="14" cy="14" r="14" fill="white"/>
                <circle cx="14" cy="14" r="13.5" stroke="black" strokeOpacity="0.2"/>
                <path d="M14.0008 8.44721C15.8095 8.44721 16.0237 8.45398 16.7382 8.48656C17.1678 8.49182 17.5933 8.5707 17.9962 8.71979C18.2884 8.83248 18.5538 9.00511 18.7753 9.22656C18.9967 9.44802 19.1694 9.71339 19.282 10.0056C19.4311 10.4085 19.51 10.8341 19.5153 11.2637C19.5475 11.9782 19.5546 12.1924 19.5546 14.0011C19.5546 15.8098 19.5479 16.024 19.5153 16.7385C19.51 17.1681 19.4311 17.5936 19.282 17.9966C19.1694 18.2888 18.9967 18.5541 18.7753 18.7756C18.5538 18.997 18.2884 19.1697 17.9962 19.2824C17.5933 19.4315 17.1678 19.5103 16.7382 19.5156C16.024 19.5479 15.8098 19.5549 14.0008 19.5549C12.1917 19.5549 11.9775 19.5482 11.2633 19.5156C10.8337 19.5103 10.4082 19.4315 10.0053 19.2824C9.71307 19.1697 9.44769 18.997 9.22624 18.7756C9.00479 18.5541 8.83216 18.2888 8.71947 17.9966C8.57038 17.5936 8.4915 17.1681 8.48624 16.7385C8.45398 16.024 8.44689 15.8098 8.44689 14.0011C8.44689 12.1924 8.45366 11.9782 8.48624 11.2637C8.4915 10.8341 8.57038 10.4085 8.71947 10.0056C8.83216 9.71339 9.00479 9.44802 9.22624 9.22656C9.44769 9.00511 9.71307 8.83248 10.0053 8.71979C10.4082 8.5707 10.8337 8.49182 11.2633 8.48656C11.9779 8.4543 12.192 8.44721 14.0008 8.44721V8.44721ZM14.0008 7.22656C12.162 7.22656 11.9304 7.2343 11.2079 7.26721C10.6456 7.27839 10.0893 7.38485 9.56269 7.58205C9.11092 7.75226 8.70172 8.019 8.36366 8.36366C8.01869 8.70184 7.75172 9.11127 7.5814 9.56334C7.3842 10.09 7.27775 10.6463 7.26656 11.2085C7.2343 11.9304 7.22656 12.162 7.22656 14.0008C7.22656 15.8395 7.2343 16.0711 7.26721 16.7937C7.27839 17.3559 7.38485 17.9122 7.58205 18.4388C7.75218 18.8908 8.01892 19.3002 8.36366 19.6385C8.70191 19.9832 9.11133 20.25 9.56334 20.4201C10.09 20.6173 10.6463 20.7238 11.2085 20.7349C11.9311 20.7672 12.1617 20.7756 14.0014 20.7756C15.8411 20.7756 16.0717 20.7679 16.7943 20.7349C17.3565 20.7238 17.9128 20.6173 18.4395 20.4201C18.8893 20.2457 19.2978 19.9794 19.6389 19.6381C19.98 19.2968 20.246 18.8882 20.4201 18.4382C20.6173 17.9115 20.7238 17.3553 20.735 16.793C20.7672 16.0711 20.775 15.8395 20.775 14.0008C20.775 12.162 20.7672 11.9304 20.7343 11.2079C20.7231 10.6456 20.6167 10.0893 20.4195 9.56269C20.2493 9.11068 19.9826 8.70126 19.6379 8.36301C19.2996 8.01828 18.8902 7.75153 18.4382 7.5814C17.9115 7.3842 17.3553 7.27775 16.793 7.26656C16.0711 7.2343 15.8395 7.22656 14.0008 7.22656Z" fill="black"/>
                <path d="M14.0021 10.5234C13.3141 10.5234 12.6416 10.7275 12.0695 11.1097C11.4974 11.492 11.0515 12.0353 10.7882 12.6709C10.5249 13.3066 10.4561 14.006 10.5903 14.6808C10.7245 15.3556 11.0558 15.9755 11.5423 16.462C12.0288 16.9485 12.6487 17.2798 13.3235 17.414C13.9983 17.5482 14.6977 17.4794 15.3334 17.2161C15.969 16.9528 16.5123 16.5069 16.8946 15.9348C17.2768 15.3627 17.4809 14.6902 17.4809 14.0021C17.4809 13.0795 17.1144 12.1947 16.462 11.5423C15.8096 10.8899 14.9248 10.5234 14.0021 10.5234ZM14.0021 16.2602C13.5555 16.2602 13.119 16.1278 12.7476 15.8797C12.3763 15.6315 12.0869 15.2789 11.916 14.8663C11.7451 14.4537 11.7003 13.9996 11.7875 13.5616C11.8746 13.1236 12.0897 12.7213 12.4055 12.4055C12.7213 12.0897 13.1236 11.8746 13.5616 11.7875C13.9996 11.7003 14.4537 11.7451 14.8663 11.916C15.2789 12.0869 15.6315 12.3763 15.8797 12.7476C16.1278 13.119 16.2602 13.5555 16.2602 14.0021C16.2602 14.601 16.0223 15.1754 15.5988 15.5988C15.1754 16.0223 14.601 16.2602 14.0021 16.2602V16.2602Z" fill="black"/>
                <path d="M17.6176 11.1981C18.0665 11.1981 18.4305 10.8341 18.4305 10.3852C18.4305 9.93621 18.0665 9.57227 17.6176 9.57227C17.1686 9.57227 16.8047 9.93621 16.8047 10.3852C16.8047 10.8341 17.1686 11.1981 17.6176 11.1981Z" fill="black"/>
              </svg>
            </a><a href="https://github.com/JoeEkpenyong" aria-label="GitHub" target="_blank" rel="noreferrer">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <circle cx="14" cy="14" r="14" fill="white"/>
                <circle cx="14" cy="14" r="13.5" stroke="black" strokeOpacity="0.2"/>
                <svg x="7.5" y="7.5" width="13" height="13" viewBox="0 0 13 13" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M6.4799 0C2.88895 0 0 2.88895 0 6.4799C0 9.34185 1.86297 11.7718 4.42793 12.6358C4.75192 12.6898 4.85992 12.5008 4.85992 12.3118C4.85992 12.1498 4.85992 11.7448 4.85992 11.2048C3.05095 11.6098 2.67296 10.3408 2.67296 10.3408C2.37596 9.58485 1.94397 9.39585 1.94397 9.39585C1.34998 8.99086 1.99797 8.99086 1.99797 8.99086C2.64596 9.04486 2.99695 9.66585 2.99695 9.66585C3.56394 10.6648 4.50893 10.3678 4.88692 10.2058C4.94092 9.77384 5.10292 9.50385 5.29191 9.34185C3.86094 9.17985 2.34896 8.61286 2.34896 6.1289C2.34896 5.42691 2.59196 4.83292 3.02395 4.40093C2.96995 4.23893 2.72696 3.59094 3.07795 2.67296C3.07795 2.67296 3.61794 2.51096 4.85992 3.34795C5.37291 3.21295 5.9399 3.13195 6.4799 3.13195C7.01989 3.13195 7.58688 3.21295 8.09987 3.34795C9.34185 2.51096 9.88184 2.67296 9.88184 2.67296C10.2328 3.56394 10.0168 4.21193 9.93584 4.40093C10.3408 4.85992 10.6108 5.42691 10.6108 6.1289C10.6108 8.61286 9.09885 9.15285 7.64088 9.31485C7.88387 9.50385 8.07287 9.90884 8.07287 10.5028C8.07287 11.3668 8.07287 12.0688 8.07287 12.2848C8.07287 12.4468 8.18087 12.6628 8.53186 12.6088C11.0968 11.7718 12.9598 9.34185 12.9598 6.4799C12.9598 2.88895 10.0708 0 6.4799 0Z" fill="black" fillRule="evenodd" clipRule="evenodd"/>
                </svg>
              </svg>
            </a><a href="https://www.tiktok.com" aria-label="TikTok">♪</a>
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
