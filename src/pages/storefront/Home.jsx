import { Link } from 'react-router-dom';
import { products } from '../../data/products.js';

const newArrivals = products.slice(0, 4);
const topProducts = products.slice(4, 8);

const styles = [
  { name: 'Casual', className: 'style-casual', image: '/images/image%2011.png' },
  { name: 'Formal', className: 'style-formal', image: '/images/image%2013.png' },
  { name: 'Party', className: 'style-party', image: '/images/image%2012.png' },
  { name: 'Gym', className: 'style-gym', image: '/images/image%2014.png' },
];

function ProductCard({ product }) {
  const discount = product.oldPrice ? Math.round((1 - product.price / product.oldPrice) * 100) : null;
  return (
    <article className="product-card">
      <Link to={`/product/${product.id}`} className="product-image">
        <img src={product.image} alt={product.name} loading="lazy" />
        {discount && <span className="sale-badge">-{discount}%</span>}
      </Link>
      <div className="product-info">
        <Link to={`/product/${product.id}`} className="product-name">{product.name}</Link>
        <div className="product-rating"><span aria-label={`${product.rating} out of 5 stars`}>★★★★★</span><small>{product.rating}/5</small></div>
        <div className="product-price">
          <strong>${product.price}</strong>
          {product.oldPrice && <><del>${product.oldPrice}</del><span className="discount-text">-{discount}%</span></>}
        </div>
      </div>
    </article>
  );
}

function ProductSection({ id, title, items }) {
  return (
    <section className="product-section section-container" id={id}>
      <h2 className="section-title">{title}</h2>
      <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      <Link className="outline-button view-all-button" to="/shop">View All</Link>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <section className="hero-section">
        <div className="hero-content">
          <p className="eyebrow">NEW COLLECTION 2026</p>
          <h1>FIND CLOTHES THAT MATCH YOUR <span>STYLE</span></h1>
          <p className="hero-description">Browse through our diverse range of meticulously crafted garments, designed to bring out your individuality and cater to your sense of style.</p>
          <Link className="primary-button" to="/shop">Shop Now</Link>
          <div className="hero-stats">
            <div><strong>200+</strong><span>International Brands</span></div>
            <div><strong>2,000+</strong><span>High-Quality Products</span></div>
            <div><strong>30,000+</strong><span>Happy Customers</span></div>
          </div>
        </div>
        <div className="hero-visual">
          <img src="/images/Rectangle%202.png" alt="SHOP.CO fashion campaign featuring two models" />
          <span className="sparkle sparkle-one">✳</span><span className="sparkle sparkle-two">✳</span>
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
          <div className="testimonial-arrows"><button type="button" aria-label="Previous testimonial">←</button><button type="button" aria-label="Next testimonial">→</button></div>
        </div>
        <div className="testimonial-grid">
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>Sarah M. <span>✓</span></h3><p>"I'm blown away by the quality and style of the clothes I received. From casual wear to elegant dresses, every piece I've bought has exceeded my expectations."</p></article>
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>Alex K. <span>✓</span></h3><p>"Finding clothes that align with my personal style used to be a challenge until I discovered SHOP.CO. The range of options is remarkable."</p></article>
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>James L. <span>✓</span></h3><p>"As someone who's always looking for unique fashion pieces, I'm thrilled to have found this store. The selection is fresh and the quality is outstanding."</p></article>
        </div>
      </section>
    </>
  );
}
