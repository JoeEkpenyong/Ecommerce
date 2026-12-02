import { Link } from 'react-router-dom';

const products = [
  { id: '1', name: 'T-shirt with Tape Details', category: 'Casual', price: 120, rating: '4.5', image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=85' },
  { id: '2', name: 'Skinny Fit Jeans', category: 'Denim', price: 240, oldPrice: 260, rating: '3.5', image: 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=700&q=85' },
  { id: '3', name: 'Checked Shirt', category: 'Shirts', price: 180, rating: '4.5', image: 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=700&q=85' },
  { id: '4', name: 'Sleeve Striped T-shirt', category: 'Casual', price: 130, oldPrice: 160, rating: '4.5', image: 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=700&q=85' },
];

const topProducts = [
  { id: '5', name: 'Vertical Striped Shirt', category: 'Shirts', price: 212, oldPrice: 232, rating: '5.0', image: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=700&q=85' },
  { id: '6', name: 'Courage Graphic T-shirt', category: 'T-shirts', price: 145, rating: '4.0', image: 'https://images.unsplash.com/photo-1503341504253-dff4815485f1?auto=format&fit=crop&w=700&q=85' },
  { id: '7', name: 'Loose Fit Bermuda Shorts', category: 'Shorts', price: 80, rating: '3.0', image: 'https://images.unsplash.com/photo-1591195853828-11db59a44f6b?auto=format&fit=crop&w=700&q=85' },
  { id: '8', name: 'Faded Skinny Jeans', category: 'Denim', price: 210, rating: '4.5', image: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=700&q=85' },
];

const styles = [
  { name: 'Casual', className: 'style-casual', image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85' },
  { name: 'Formal', className: 'style-formal', image: 'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=85' },
  { name: 'Party', className: 'style-party', image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=900&q=85' },
  { name: 'Gym', className: 'style-gym', image: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=900&q=85' },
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
        <div className="product-price"><strong>${product.price}</strong>{product.oldPrice && <><del>${product.oldPrice}</del><span className="discount-text">-{discount}%</span></>}</div>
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
          <img src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1100&q=90" alt="Model wearing a contemporary fashion outfit" />
          <span className="sparkle sparkle-one">✳</span><span className="sparkle sparkle-two">✳</span>
        </div>
      </section>

      <section className="brand-strip" id="brands" aria-label="Featured brands">
        <div>VERSACE</div><div>ZARA</div><div>GUCCI</div><div>PRADA</div><div>Calvin Klein</div>
      </section>

      <ProductSection id="new-arrivals" title="NEW ARRIVALS" items={products} />
      <ProductSection id="top-selling" title="TOP SELLING" items={topProducts} />

      <section className="browse-section section-container">
        <div className="browse-panel">
          <h2 className="section-title">BROWSE BY DRESS STYLE</h2>
          <div className="style-grid">
            <Link to="/shop?style=casual" className="style-card style-casual"><img src={styles[0].image} alt="" /><span>Casual</span></Link>
            <Link to="/shop?style=formal" className="style-card style-formal"><img src="https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=85" alt="" /><span>Formal</span></Link>
            <Link to="/shop?style=party" className="style-card style-party"><img src={styles[2].image} alt="" /><span>Party</span></Link>
            <Link to="/shop?style=gym" className="style-card style-gym"><img src={styles[3].image} alt="" /><span>Gym</span></Link>
          </div>
        </div>
      </section>

      <section className="testimonials-section section-container">
        <div className="testimonial-heading"><h2 className="section-title">OUR HAPPY CUSTOMERS</h2><div className="testimonial-arrows"><button type="button" aria-label="Previous testimonial">←</button><button type="button" aria-label="Next testimonial">→</button></div></div>
        <div className="testimonial-grid">
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>Sarah M. <span>✓</span></h3><p>"I'm blown away by the quality and style of the clothes I received. From casual wear to elegant dresses, every piece I've bought has exceeded my expectations."</p></article>
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>Alex K. <span>✓</span></h3><p>"Finding clothes that align with my personal style used to be a challenge until I discovered SHOP.CO. The range of options is remarkable."</p></article>
          <article className="testimonial-card"><div className="testimonial-stars">★★★★★</div><h3>James L. <span>✓</span></h3><p>"As someone who's always looking for unique fashion pieces, I'm thrilled to have found this store. The selection is fresh and the quality is outstanding."</p></article>
        </div>
      </section>
    </>
  );
}
