import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProductGrid from "../../components/products/ProductGrid.jsx";
import { getProducts } from "../../services/productService.js";

function Home() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getProducts().then((items) => { if (active) setProducts(items.slice(0, 4)); })
      .catch(() => { if (active) setProducts([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <>
      <section className="hero-section">
        <div className="hero-inner page-container">
          <div className="hero-content">
            <h1>Find Clothes That Match Your Style</h1>
            <p>Browse our latest collection and discover pieces that fit your personality, your comfort and your everyday style.</p>
            <Link className="button button-primary" to="/shop">Shop Now</Link>
            <div className="hero-statistics">
              <div className="statistic"><strong>200+</strong><span>International Brands</span></div>
              <div className="statistic"><strong>2,000+</strong><span>High-Quality Products</span></div>
              <div className="statistic"><strong>30,000+</strong><span>Happy Customers</span></div>
            </div>
          </div>
          <div className="hero-image">
            <img src="/images/Rectangle%202.png" alt="SHOP.CO clothing collection" fetchPriority="high" />
            <span className="hero-star hero-star-large" aria-hidden="true">✦</span>
            <span className="hero-star hero-star-small" aria-hidden="true">✧</span>
          </div>
        </div>
      </section>
      <section className="brand-partners"><ul className="brand-list page-container"><li>VERSACE</li><li>ZARA</li><li>GUCCI</li><li>PRADA</li><li>Calvin Klein</li></ul></section>
      <section className="page-container section-block">
        <div className="section-heading"><h2>NEW ARRIVALS</h2><Link to="/shop?sort=newest">View all</Link></div>
        <ProductGrid products={products} loading={loading} />
        <div className="section-action"><Link className="button button-outline" to="/shop">View All Products</Link></div>
      </section>
    </>
  );
}

export default Home;
