import { Link } from 'react-router-dom';
import '../../styles/auth.css';

const AUTH_IMAGE = {
  image: '/images/image%207-1.png',
  alt: 'Fashion look from the SHOP.CO collection',
};

export default function AuthLayout({ children, eyebrow, title, description }) {
  return (
    <main className="auth-page">
      <section className="auth-brand-panel" aria-label="SHOP.CO fashion introduction">
        <div className="auth-slides">
          <div className="auth-slide is-active">
            <img src={AUTH_IMAGE.image} alt={AUTH_IMAGE.alt} />
          </div>
          <div className="auth-slide-shade" />
        </div>

        <Link className="auth-brand-logo" to="/">SHOP.CO</Link>

        <div className="auth-brand-message">
          <span className="auth-eyebrow">YOUR STYLE, YOUR WAY</span>
          <h2>Dress how you want to be remembered.</h2>
          <p>Discover pieces that make every day feel a little more like you.</p>
        </div>

        <span className="auth-brand-note">FIND CLOTHES THAT MATCH YOUR STYLE.</span>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <Link className="auth-mobile-logo" to="/">SHOP.CO</Link>
          <span className="auth-eyebrow auth-eyebrow-dark">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="auth-intro">{description}</p>
          {children}
        </div>
      </section>
    </main>
  );
}
