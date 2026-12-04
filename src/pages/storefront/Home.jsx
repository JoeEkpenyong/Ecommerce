import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { products } from '../../data/products.js';

const newArrivals = [
  { ...products[0], displayName: 'T-shirt with Tape Details', displayPrice: 120, rating: '4.5/5' },
  { ...products[3], displayName: 'Skinny Fit Jeans', displayPrice: 240, rating: '3.5/5' },
  { ...products[4], displayName: 'Checkered Shirt', displayPrice: 180, rating: '4.5/5' },
  { ...products[2], displayName: 'Sleeve Striped T-shirt', displayPrice: 130, oldPrice: 160, rating: '4.5/5' },
];

const topProducts = [
  { ...products[6], displayName: 'Vertical Striped Shirt', displayPrice: 212, oldPrice: 232, rating: '5.0/5' },
  { ...products[7], displayName: 'Courage Graphic T-shirt', displayPrice: 145, rating: '4.0/5' },
  { ...products[8], displayName: 'Loose Fit Bermuda Shorts', displayPrice: 80, rating: '3.0/5' },
  { ...products[9], displayName: 'Faded Skinny Jeans', displayPrice: 210, rating: '4.5/5' },
];

const styles = [
  { name: 'Casual', image: '/images/image%2011.png', className: 'style-casual' },
  { name: 'Formal', image: '/images/image%2013.png', className: 'style-formal' },
  { name: 'Party', image: '/images/image%2012.png', className: 'style-party' },
  { name: 'Gym', image: '/images/image%2014.png', className: 'style-gym' },
];

const testimonials = [
  { name: 'Sarah M.', quote: "I'm blown away by the quality and style of the clothes I received from Shop.co. From casual wear to elegant dresses, every piece I've bought has exceeded my expectations." },
  { name: 'Alex K.', quote: 'Finding clothes that align with my personal style used to be a challenge until I discovered Shop.co. The range of options they offer is truly remarkable, catering to a variety of tastes and occasions.' },
  { name: 'James L.', quote: "As someone who's always on the lookout for unique fashion pieces, I'm thrilled to have stumbled upon Shop.co. The selection of clothes is not only diverse but also on-point with the latest trends." },
  { name: 'Moo T.', quote: 'Great quality, a smooth shopping experience, and styles that make it easy to find something for every occasion.' },
];

function ProductCard({ product }) {
  const oldPrice = product.oldPrice;
  const discount = oldPrice ? Math.round((1 - product.displayPrice / oldPrice) * 100) : null;

  return (
    <article className="product-card">
      <Link to={`/product/${product.id}`} className="product-image">
        <img src={product.image} alt={product.displayName} loading="lazy" />
      </Link>
      <div className="product-info">
        <Link to={`/product/${product.id}`} className="product-name">{product.displayName}</Link>
        <div className="product-rating">
          <span aria-label="5 stars">★★★★★</span>
          <small>{product.rating}</small>
        </div>
        <div className="product-price">
          <strong>${product.displayPrice}</strong>
          {oldPrice && <><del>${oldPrice}</del><span className="discount-text">-{discount}%</span></>}
        </div>
      </div>
    </article>
  );
}

function ProductSection({ id, title, items }) {
  return (
    <section className="product-section section-container" id={id}>
      <h2 className="section-title">{title}</h2>
      <div className="product-grid">
        {items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
      <Link className="outline-button view-all-button" to="/shop">View All</Link>
    </section>
  );
}

export default function Home() {
  const testimonialTrack = useRef(null);

  const moveTestimonials = (direction) => {
    if (!testimonialTrack.current) return;
    testimonialTrack.current.scrollBy({
      left: direction * (testimonialTrack.current.querySelector('.testimonial-card')?.getBoundingClientRect().width || 280) + direction * 16,
      behavior: 'smooth',
    });
  };

  return (
    <>
      <section className="hero-section">
        <div className="hero-content">
          <h1>FIND CLOTHES<br />THAT MATCHES<br />YOUR STYLE</h1>
          <p className="hero-description">Browse through our diverse range of meticulously crafted garments, designed to bring out your individuality and cater to your sense of style.</p>
          <Link className="primary-button" to="/shop">Shop Now</Link>
          <div className="hero-stats">
            <div><strong>200+</strong><span>International Brands</span></div>
            <div><strong>2,000+</strong><span>High-Quality Products</span></div>
            <div><strong>30,000+</strong><span>Happy Customers</span></div>
          </div>
        </div>
        <div className="hero-visual">
          <img src="/images/Rectangle%202.png" alt="Two models wearing the latest SHOP.CO collection" />
          <svg className="sparkle sparkle-one" width="104" height="104" viewBox="0 0 104 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M52 0C53.7654 27.955 76.0448 50.2347 104 52C76.0448 53.7654 53.7654 76.0448 52 104C50.2347 76.0448 27.955 53.7654 0 52C27.955 50.2347 50.2347 27.955 52 0Z" fill="black" />
          </svg>
          <svg className="sparkle sparkle-two" width="56" height="56" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M28 0C28.9506 15.0527 40.9472 27.0495 56 28C40.9472 28.9506 28.9506 40.9472 28 56C27.0495 40.9472 15.0527 28.9506 0 28C15.0527 27.0495 27.0495 15.0527 28 0Z" fill="black" />
          </svg>
        </div>
      </section>

      <section className="brand-strip" id="brands" aria-label="Featured brands">
        <div>VERSACE</div><div>ZARA</div><div>GUCCI</div><div>PRADA</div><div>Calvin Klein</div>
      </section>

      <ProductSection id="new-arrivals" title="NEW ARRIVALS" items={newArrivals} />
      <ProductSection id="top-selling" title="TOP SELLING" items={topProducts} />

      <section className="browse-section section-container">
        <div className="browse-panel">
          <h2 className="section-title">BROWSE BY DRESS STYLE</h2>
          <div className="style-grid">
            {styles.map((style) => (
              <Link to={`/shop?style=${style.name.toLowerCase()}`} className={`style-card ${style.className}`} key={style.name}>
                <img src={style.image} alt={`${style.name} fashion style`} loading="lazy" />
                <span>{style.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="testimonials-section section-container">
        <div className="testimonial-heading">
          <h2 className="section-title">OUR HAPPY CUSTOMERS</h2>
          <div className="testimonial-arrows">
            <button type="button" aria-label="Previous customer reviews" onClick={() => moveTestimonials(-1)}>←</button>
            <button type="button" aria-label="Next customer reviews" onClick={() => moveTestimonials(1)}>→</button>
          </div>
        </div>
        <div className="testimonial-grid" ref={testimonialTrack}>
          {testimonials.map((testimonial) => (
            <article className="testimonial-card" key={testimonial.name}>
              <div className="testimonial-stars" aria-label="5 out of 5 stars">★★★★★</div>
              <h3>{testimonial.name} <span aria-label="Verified customer">✓</span></h3>
              <p>“{testimonial.quote}”</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
