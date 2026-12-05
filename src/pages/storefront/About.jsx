import { Link } from 'react-router-dom';
import '../../styles/checkout.css';

const values = [
  { number: '01', title: 'Personal expression', text: 'Style is personal. We make it easier to explore pieces that feel true to you.' },
  { number: '02', title: 'Everyday confidence', text: 'From relaxed essentials to standout looks, find clothing that helps you feel confident.' },
  { number: '03', title: 'A simpler experience', text: 'We aim to make discovering, choosing and shopping for your next favourite look straightforward.' },
];

export default function About() {
  return (
    <main className="about-page">
      <section className="about-hero">
        <div className="about-hero-inner">
          <span className="about-eyebrow">ABOUT SHOP.CO</span>
          <h1>Fashion should feel like <span>you.</span></h1>
          <p>We believe getting dressed is more than choosing an outfit. It is a way to express who you are, wherever the day takes you.</p>
          <Link className="about-cta" to="/shop">Explore the collection <span>→</span></Link>
        </div>
        <div className="about-hero-image">
          <img src="/images/Rectangle%202.png" alt="Fashion models showcasing contemporary outfits" />
        </div>
      </section>

      <section className="about-story section-container">
        <div className="about-story-heading"><span className="about-eyebrow about-dark-eyebrow">OUR POINT OF VIEW</span><h2>Find clothes that match your style.</h2></div>
        <div className="about-story-copy">
          <p>SHOP.CO is built around a simple idea: your wardrobe should work for your life and reflect your personality.</p>
          <p>Explore a considered mix of everyday essentials and pieces for moments when you want to make a statement. Make your own combinations, trust your taste and wear what feels right.</p>
        </div>
      </section>

      <section className="about-values">
        <div className="section-container">
          <span className="about-eyebrow about-dark-eyebrow">WHAT MATTERS TO US</span>
          <h2>More than getting dressed.</h2>
          <div className="about-value-grid">
            {values.map((value) => <article className="about-value-card" key={value.number}><span>{value.number}</span><h3>{value.title}</h3><p>{value.text}</p></article>)}
          </div>
        </div>
      </section>

      <section className="about-bottom-cta section-container">
        <div><span className="about-eyebrow about-dark-eyebrow">MAKE IT YOURS</span><h2>Your next favourite look is waiting.</h2></div>
        <Link className="about-cta" to="/shop">Shop the collection <span>→</span></Link>
      </section>
    </main>
  );
}
