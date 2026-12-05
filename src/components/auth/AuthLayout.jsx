import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/auth.css';

// The slides use fashion images already stored in the project's public/images folder.
const AUTH_SLIDES = [
  {
    image: '/images/image%207-1.png',
    alt: 'Fashion look from the SHOP.CO collection',
    caption: 'Everyday looks. Unmistakably you.',
  },
  {
    image: '/images/image%208-1.png',
    alt: 'A second fashion look from the SHOP.CO collection',
    caption: 'Find the pieces that feel like you.',
  },
  {
    image: '/images/image%209-1.png',
    alt: 'A third fashion look from the SHOP.CO collection',
    caption: 'Make every outfit your own.',
  },
];

export default function AuthLayout({ children, eyebrow, title, description }) {
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const slideTimer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % AUTH_SLIDES.length);
    }, 5000);

    return () => window.clearInterval(slideTimer);
  }, []);

  const showPreviousSlide = () => {
    setActiveSlide((current) => (current - 1 + AUTH_SLIDES.length) % AUTH_SLIDES.length);
  };

  const showNextSlide = () => {
    setActiveSlide((current) => (current + 1) % AUTH_SLIDES.length);
  };

  return (
    <main className="auth-page">
      <section className="auth-brand-panel" aria-label="SHOP.CO fashion introduction">
        <div className="auth-slides" aria-roledescription="carousel" aria-label="SHOP.CO fashion highlights">
          {AUTH_SLIDES.map((slide, index) => (
            <div
              className={`auth-slide ${index === activeSlide ? 'is-active' : ''}`}
              key={slide.image}
              aria-hidden={index !== activeSlide}
            >
              <img src={slide.image} alt={slide.alt} />
            </div>
          ))}
          <div className="auth-slide-shade" />
        </div>

        <Link className="auth-brand-logo" to="/">SHOP.CO</Link>

        <div className="auth-brand-message">
          <span className="auth-eyebrow">YOUR STYLE, YOUR WAY</span>
          <h2>Dress how you want to be remembered.</h2>
          <p>Discover pieces that make every day feel a little more like you.</p>
          <span className="auth-slide-caption" key={activeSlide}>{AUTH_SLIDES[activeSlide].caption}</span>
        </div>

        <div className="auth-slide-controls" aria-label="Slideshow controls">
          <button type="button" className="auth-slide-arrow" onClick={showPreviousSlide} aria-label="Previous fashion image">
            <span aria-hidden="true">←</span>
          </button>
          <div className="auth-slide-dots">
            {AUTH_SLIDES.map((slide, index) => (
              <button
                type="button"
                key={slide.image}
                className={`auth-slide-dot ${index === activeSlide ? 'is-active' : ''}`}
                onClick={() => setActiveSlide(index)}
                aria-label={`Show fashion image ${index + 1}`}
                aria-current={index === activeSlide ? 'true' : undefined}
              />
            ))}
          </div>
          <button type="button" className="auth-slide-arrow" onClick={showNextSlide} aria-label="Next fashion image">
            <span aria-hidden="true">→</span>
          </button>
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
