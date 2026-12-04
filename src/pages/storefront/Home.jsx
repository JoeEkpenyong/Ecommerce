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
        <div className="brand-logo-versace" aria-label="Versace">
          <svg width="167" height="34" viewBox="0 0 167 34" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
            <path d="M150.179 0.655656H166.482V3.25336C166.008 3.09436 165.512 3.0124 165.013 3.01061H155.642V15.1491H164.758C165.413 15.1491 165.996 15.0772 166.481 14.9548V17.5411C166.068 17.4443 165.499 17.3952 164.794 17.3952H155.642V29.9466H164.733C165.232 29.9466 165.826 29.874 166.481 29.7159V32.508H150.203C150.333 32.017 150.399 31.511 150.398 31.003V2.19691C150.398 1.56617 150.325 1.04435 150.179 0.655656ZM146.405 8.92219L141.695 8.88659C141.464 6.23976 139.947 3.67765 136.609 3.20567C129.459 2.56211 127.444 10.415 127.626 16.1572C127.809 21.6922 128.694 30.2015 136.075 30.2015C139.171 30.2015 142.144 27.0207 142.047 24.3383L146.405 24.3027C146.089 29.8377 139.741 33.0419 136.718 33.1516C126.389 33.5039 122.066 26.6206 121.848 16.7993C121.654 7.90346 125.296 0 135.504 0C144.244 0.121734 145.931 5.29294 146.405 8.92219ZM72.9408 28.8901L76.0611 26.2803C77.687 28.9635 79.0225 30.1886 82.2517 30.1886C85.5286 30.1886 88.285 28.1982 88.285 24.6786C88.285 22.9423 87.5802 21.522 86.1849 20.4542C85.5528 19.9559 83.951 19.0945 81.4259 17.8928C77.6507 16.0846 73.9731 13.7289 73.9731 8.99551C73.9731 3.02271 79.0467 0.388695 84.3995 0.193636C87.5681 0.0726133 91.5014 1.82174 93.091 3.78728L89.9231 6.22695C89.3581 5.17255 88.5181 4.29083 87.4923 3.6754C86.4665 3.05998 85.2932 2.73381 84.0969 2.73154C80.0541 2.73154 76.8498 7.41724 80.2 10.6464C81.0493 11.4715 82.7863 12.4909 85.4324 13.7047C89.6561 15.6838 93.2612 18.0501 93.2612 23.2825C93.2612 25.0908 92.7878 26.7779 91.853 28.3199C89.9722 31.4273 86.8278 32.9814 82.4339 32.9814C77.3838 32.9814 76.3892 31.8281 72.9408 28.8901ZM28.4893 0.655656H44.7782V3.25336C44.3051 3.09442 43.8094 3.01246 43.3103 3.01061H33.9396V15.1491H43.0554C43.7111 15.1491 44.2941 15.0772 44.7789 14.9548V17.5411C44.366 17.4443 43.7958 17.3952 43.1046 17.3952H33.9396V29.9466H43.0312C43.5289 29.9466 44.124 29.874 44.7789 29.7159V32.508H28.5143C28.6332 32.0151 28.6941 31.5101 28.6958 31.003V2.19691C28.6958 1.56617 28.6225 1.04435 28.4893 0.655656ZM0 0.655656H5.92368V0.947533C5.92368 1.21449 6.0084 1.56617 6.15434 2.01538L14.5049 27.1545L23.0754 1.90574C23.2085 1.48145 23.2818 1.06856 23.2818 0.655656H26.1586C25.8674 1.16537 25.6489 1.61529 25.515 2.01538L15.7308 31.2095C15.6339 31.4886 15.5492 31.9257 15.4766 32.5087H10.6208C10.5474 32.0674 10.4379 31.6329 10.2933 31.2095L0.704065 2.24603C0.482555 1.71187 0.251627 1.18166 0.0113903 0.655656H0ZM62.9145 17.262C66.7986 16.4968 69.7729 13.5232 69.7729 9.27457C69.7729 3.70186 65.1114 0.654944 59.8918 0.654944H50.3509C50.4841 1.14117 50.5574 1.65089 50.5574 2.18481V30.9774C50.5574 31.5968 50.4841 32.1186 50.3509 32.5073H56.0319C55.8929 32.0093 55.8235 31.4944 55.8254 30.9774V17.7476L57.6457 17.9419L67.1631 32.5073H72.8803L62.9145 17.262ZM61.9314 14.8345C60.8998 15.562 59.6611 15.9258 58.2409 15.9258H55.8133V2.97572H57.986C59.8441 2.97572 61.2878 3.43632 62.32 4.35822C63.7282 5.63394 64.4443 7.35744 64.4443 9.51804C64.4443 11.8488 63.6064 13.6214 61.9314 14.8352M120.901 31.1853L110.293 1.71211C110.175 1.37134 110.105 1.01572 110.086 0.655656H105.497C105.497 1.03225 105.436 1.43233 105.29 1.83313L95.0096 31.1853C94.875 31.6089 94.6572 32.0467 94.366 32.508H97.3275C97.3161 32.0225 97.3766 31.5733 97.5105 31.1853L100.556 22.5294H112.27L115.281 31.186C115.439 31.658 115.511 32.0951 115.511 32.508H121.654C121.301 32.0104 121.047 31.5612 120.901 31.1853ZM101.358 20.1865L106.31 5.80266L111.397 20.1865H101.358Z" fill="white"/>
          </svg>
        </div>
        <div className="brand-logo-zara" aria-label="Zara">
          <svg width="91" height="38" viewBox="0 0 91 38" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
            <g clipPath="url(#clip0_22_363)">
              <path d="M86.3324 36.8682L72.8501 0.0322557L72.841 0.00787354H72.5749L69.7985 7.57753L64.7441 21.3583L64.7323 21.3474C62.9806 19.8135 60.5091 18.8546 57.3965 18.4976L56.4472 18.4003L57.389 18.2805C62.5219 17.3652 65.9723 14.1482 65.9723 10.2723C65.9723 4.95736 60.9348 1.24757 53.7189 1.24757H38.7052V1.51668H43.0678V28.98L32.4727 0.0321654L32.4632 0.00787354H32.1971L29.4207 7.57753L18.7123 36.7734L18.6464 36.781C18.4634 36.8034 18.2824 36.8212 18.1034 36.8346C17.834 36.8556 17.5662 36.8681 17.2976 36.8681H6.47765L27.0448 1.51659L27.1977 1.25091H2.04322V12.1867H2.31013C2.35745 6.86007 5.48348 1.51659 12.3902 1.51659H20.7226L0 37.133H27.9173V26.6557H27.6504C27.614 31.2985 24.9619 35.7082 19.1947 36.7039L19.0114 36.7349L23.4036 24.7547H35.7075L40.141 36.8682H35.7675V37.1331H52.9333V36.8682H48.5411V18.5956H53.6091C58.7665 18.5956 61.7245 20.8821 61.7245 24.8669V28.1082C61.7245 28.4653 61.749 28.9875 61.776 29.4242V29.4401L59.052 36.8665H55.4934V37.1314H62.8596V36.8665H59.3393L61.8199 30.104C61.825 30.1694 61.8276 30.2088 61.8276 30.2088L61.896 30.8181L61.9619 31.2212C62.3758 33.7149 63.3369 35.548 64.8177 36.6695L65.0305 36.8229C66.1555 37.5991 67.5535 37.9922 69.1879 37.9922C71.3527 37.9922 72.7962 37.4566 73.988 36.196L73.8318 36.0501C72.7337 37.0559 71.8122 37.4633 70.6576 37.4633C68.6903 37.4633 67.6608 35.0954 67.6608 32.7602V28.2188C67.6712 27.092 67.4934 25.9712 67.1345 24.9021L67.0856 24.7613V24.7563H76.0851L80.5186 36.8699H76.1452V37.1347H91V36.8699L86.3324 36.8682ZM23.5015 24.4898L29.5627 7.96485L35.6104 24.4898H23.5015ZM48.5438 18.3299V1.51659H52.4122C57.5798 1.51659 60.308 4.56507 60.308 10.3294C60.308 16.4599 58.742 18.3299 53.6091 18.3299H48.5438ZM66.9807 24.4898L66.9545 24.4244C66.5546 23.4578 65.9723 22.5759 65.239 21.826L64.9856 21.5745L64.9586 21.5494L69.937 7.96485L75.9846 24.4898H66.9807Z" fill="white"/>
            </g>
            <defs>
              <clipPath id="clip0_22_363">
                <rect width="91" height="38" fill="white"/>
              </clipPath>
            </defs>
          </svg>
        </div><div>GUCCI</div><div>PRADA</div><div>Calvin Klein</div>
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
