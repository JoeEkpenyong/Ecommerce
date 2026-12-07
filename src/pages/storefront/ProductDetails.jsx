import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { addToCart, getProduct, getProducts } from '../../data/products.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { getWishlist, toggleWishlist } from '../../services/storeService.js';
import '../../styles/ProductDetails.css';

const reviewPreviews = [
  { name: 'Samantha D.', date: 'August 14, 2023', text: 'The fabric feels comfortable and the fit is just right. The details look great in person.' },
  { name: 'Alex M.', date: 'August 15, 2023', text: 'A great addition to my everyday wardrobe. The quality and finish are exactly what I wanted.' },
  { name: 'Ethan R.', date: 'August 16, 2023', text: 'Comfortable, easy to style and a really nice fit. I would happily recommend it.' },
  { name: 'Olivia P.', date: 'August 17, 2023', text: 'The colour and overall design look lovely. It feels good and works with different outfits.' },
  { name: 'Liam K.', date: 'August 18, 2023', text: 'A good balance of comfort and style. The product looks like the pictures and feels well made.' },
  { name: 'Ava H.', date: 'August 19, 2023', text: 'I like the simple design and thoughtful details. It has quickly become one of my favourites.' },
  { name: 'Noah T.', date: 'August 20, 2023', text: 'Good everyday piece with a comfortable feel. The sizing worked well for me.' },
  { name: 'Mia W.', date: 'August 21, 2023', text: 'Easy to wear and easy to pair with other pieces. Very happy with the overall look.' },
];

// Apply a consistent colour preview to every product until real variant photos are added.
const getProductColorFilter = (selectedColor) => {
  const hex = String(selectedColor || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return 'none';

  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  const brightness = (red * 299 + green * 587 + blue * 114) / 1000;

  if (brightness < 28) return 'grayscale(1) brightness(0.28) contrast(1.2)';
  if (brightness > 242) return 'grayscale(1) brightness(1.65) contrast(0.65)';

  const max = Math.max(red, green, blue) / 255;
  const min = Math.min(red, green, blue) / 255;
  const delta = max - min;
  let hue = 0;

  if (delta !== 0) {
    if (max === red / 255) hue = 60 * (((green - blue) / 255 / delta) % 6);
    else if (max === green / 255) hue = 60 * ((blue - red) / 255 / delta + 2);
    else hue = 60 * ((red - green) / 255 / delta + 4);
  }
  if (hue < 0) hue += 360;

  return `grayscale(1) sepia(1) saturate(4) hue-rotate(${Math.round(hue - 35)}deg) brightness(${brightness > 180 ? 1.12 : 0.92})`;
};

function Stars({ rating = 5 }) {
  const fullStars = Math.floor(rating);
  return (
    <span className="pd-stars" aria-label={`${rating} out of 5 stars`}>
      {'★'.repeat(fullStars)}{'☆'.repeat(5 - fullStars)}
    </span>
  );
}

export default function ProductDetails() {
  const { productId } = useParams();
  const { user } = useAuth();
  const owner = user?.id || 'guest';
  const product = getProduct(productId);
  const [saved, setSaved] = useState(() => getWishlist(owner).includes(String(productId)));
  const uploadedProductGallery = [
    '/images/Products/image%201.png',
    '/images/52ce3b469d8d7ff6e33f95a574450e07218fc909.png',
    '/images/51c45a78b417beff6f8fa6310534f3755fd23c5a.png',
  ];
  const productImages = product.id === '1'
    ? uploadedProductGallery
    : Array.isArray(product.images) && product.images.length
      ? product.images
      : [product.image];
  const [size, setSize] = useState(product.sizes.includes('Large') ? 'Large' : product.sizes[0]);
  const [color, setColor] = useState(product.colors[0]);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const selectedImage = productImages[Math.min(activeImage, productImages.length - 1)];
  const selectedColorFilter = getProductColorFilter(color);
  const [activeTab, setActiveTab] = useState('reviews');
  const [message, setMessage] = useState('');
  const [visibleReviews, setVisibleReviews] = useState(6);
  const [reviewSort, setReviewSort] = useState('Latest');

  useEffect(() => {
    if (!message) return undefined;

    const timeoutId = window.setTimeout(() => setMessage(''), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [message]);

  useEffect(() => {
    setSize(product.sizes.includes('Large') ? 'Large' : product.sizes[0]);
    setColor(product.colors[0]);
    setQuantity(1);
    setActiveImage(0);
    setMessage('');
    setSaved(getWishlist(owner).includes(String(productId)));
    setVisibleReviews(6);
  }, [product.id, owner, productId]);

  const uploadedRelatedProducts = [
    { id: 'related-blue-polo', name: 'Blue Contrast Collar Polo', image: '/images/Products/image%207.png' },
    { id: 'related-rainbow-tee', name: 'Rainbow Graphic T-shirt', image: '/images/Products/image%208.png' },
    { id: 'related-pink-polo', name: 'Rose Pink Polo Shirt', image: '/images/Products/image%209.png' },
    { id: 'related-stripe-tee', name: 'Vertical Stripe T-shirt', image: '/images/Products/image%2010.png' },
  ];
  const relatedProducts = product.id === '1'
    ? uploadedRelatedProducts
    : [
        ...getProducts().filter((item) => item.id !== product.id && item.category === product.category),
        ...getProducts().filter((item) => item.id !== product.id && item.category !== product.category),
      ].slice(0, 4);

  const discount = product.oldPrice
    ? Math.round((1 - product.price / product.oldPrice) * 100)
    : null;

  const handleAddToCart = () => {
    addToCart(product, size, color, quantity);
    setMessage(`${quantity} item${quantity > 1 ? 's' : ''} added to your cart.`);
  };

  return (
    <div className="product-detail-page">
      <nav className="pd-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span>/</span>
        <Link to="/shop">Shop</Link><span>/</span>
        <span>{product.category}</span><span>/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <section className="pd-product-layout" aria-label="Product information">
        <div className="pd-thumbnails" aria-label="Product image thumbnails">
          {productImages.map((image, imageIndex) => (
            <button
              className={`pd-thumbnail ${activeImage === imageIndex ? 'is-active' : ''}`}
              type="button"
              key={image}
              onClick={() => setActiveImage(imageIndex)}
              aria-label={`Show product image ${imageIndex + 1}`}
              aria-pressed={activeImage === imageIndex}
            >
              <img src={image} alt="" style={{ filter: selectedColorFilter }} />
            </button>
          ))}
        </div>

        <div className="pd-main-image">
          <img src={selectedImage} alt={product.name} style={{ filter: selectedColorFilter }} />
        </div>

        <section className="pd-product-info">
          <h1>{product.name}</h1>
          <div className="pd-rating-line">
            <Stars rating={product.rating} />
            <small>{product.rating}/5 ({product.reviews} reviews)</small>
          </div>

          <div className="pd-price-line">
            <strong>${product.price}</strong>
            {product.oldPrice && <del>${product.oldPrice}</del>}
            {discount && <span className="pd-discount">-{discount}%</span>}
          </div>

          <p className="pd-description">{product.description}</p>

          <div className="pd-option-group">
            <h2>Select Colors</h2>
            <div className="pd-color-list">
              {product.colors.map((itemColor) => (
                <button
                  className="pd-color-button"
                  key={itemColor}
                  type="button"
                  onClick={() => setColor(itemColor)}
                  aria-label={`Select colour ${itemColor}`}
                  aria-pressed={color === itemColor}
                  style={{ backgroundColor: itemColor }}
                >
                  <span>{color === itemColor ? '✓' : ''}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pd-option-group">
            <h2>Choose Size</h2>
            <div className="pd-size-list">
              {product.sizes.map((itemSize) => (
                <button
                  className={`pd-size-button ${size === itemSize ? 'is-selected' : ''}`}
                  key={itemSize}
                  type="button"
                  onClick={() => setSize(itemSize)}
                  aria-pressed={size === itemSize}
                >
                  {itemSize}
                </button>
              ))}
            </div>
          </div>

          <button className={saved ? "pd-wishlist-button is-saved" : "pd-wishlist-button"} type="button" aria-pressed={saved} onClick={() => setSaved(toggleWishlist(product.id, owner).includes(String(product.id)))}>{saved ? "♥ Saved to Wishlist" : "♡ Add to Wishlist"}</button>
          <div className="pd-purchase-row">
            <div className="pd-quantity" aria-label="Quantity">
              <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity">−</button>
              <span>{quantity}</span>
              <button type="button" onClick={() => setQuantity((value) => value + 1)} aria-label="Increase quantity">+</button>
            </div>
            <button className="pd-add-cart" type="button" onClick={handleAddToCart}>Add to Cart</button>
          </div>
          {message && (
            <p className="pd-cart-feedback" role="status">
              {message} <Link to="/cart">View cart</Link>
            </p>
          )}
        </section>
      </section>

      <section className="pd-tabs" aria-label="Product information tabs">
        <div className="pd-tab-list" role="tablist" aria-label="Product details sections">
          {[
            ['details', 'Product Details'],
            ['reviews', 'Rating & Reviews'],
            ['faqs', 'FAQs'],
          ].map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={activeTab === tabId}
              className={activeTab === tabId ? 'is-active' : ''}
              onClick={() => setActiveTab(tabId)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="pd-tab-content">
          {activeTab === 'details' && (
            <div>
              <p>{product.description}</p>
              <p>Choose your preferred colour and size above. The selected options and quantity will be added to your shopping cart.</p>
            </div>
          )}

          {activeTab === 'reviews' && (
            <>
              <div className="pd-reviews-heading">
                <h2>All Reviews <small>({product.reviews})</small></h2>
                <div className="pd-review-actions">
                  <select aria-label="Sort reviews" value={reviewSort} onChange={(event) => setReviewSort(event.target.value)}>
                    <option>Latest</option>
                    <option>Highest Rating</option>
                    <option>Lowest Rating</option>
                  </select>
                  <button type="button" onClick={() => setMessage('Review submission will be available with customer accounts.')}>Write a Review</button>
                </div>
              </div>
              <div className="pd-review-grid">
                {reviewPreviews.slice(0, visibleReviews).map((review) => (
                  <article className="pd-review-card" key={review.name}>
                    <Stars rating={5} />
                    <h3>{review.name} <span className="pd-verified" aria-label="Verified buyer">✓</span></h3>
                    <p>{review.text}</p>
                    <time>{review.date} · Sample review</time>
                  </article>
                ))}
              </div>
              {visibleReviews < reviewPreviews.length && (
                <button className="pd-load-reviews" type="button" onClick={() => setVisibleReviews((count) => Math.min(count + 2, reviewPreviews.length))}>
                  Load More Reviews
                </button>
              )}
            </>
          )}

          {activeTab === 'faqs' && (
            <div className="pd-faq-list">
              <details>
                <summary>How do I choose the right size?</summary>
                <p>Choose from the available size options shown in the product panel. If you are between sizes, check the product measurements when provided.</p>
              </details>
              <details>
                <summary>Can I change my selected colour or size?</summary>
                <p>Yes. Select a different colour or size before adding the product to your cart.</p>
              </details>
              <details>
                <summary>How do I add this item to my cart?</summary>
                <p>Choose your colour, size and quantity, then select Add to Cart.</p>
              </details>
            </div>
          )}
        </div>
      </section>

      <section className="pd-related" aria-labelledby="pd-related-title">
        <h2 id="pd-related-title">YOU MIGHT ALSO LIKE</h2>
        <div className="pd-related-grid">
          {relatedProducts.map((item) => (
            <Link className="pd-related-card" to={item.id.startsWith('related-') ? '/shop' : `/product/${item.id}`} key={item.id}>
              <div className="pd-related-image">
                <img src={item.image} alt={item.name} loading="lazy" />
              </div>
              <h3>{item.name}</h3>
              {item.rating != null && (
                <div className="pd-related-rating">
                  {'★'.repeat(Math.floor(item.rating))}{'☆'.repeat(5 - Math.floor(item.rating))}
                  <small>{item.rating}/5</small>
                </div>
              )}
              {item.price != null && (
                <div className="pd-related-price">
                  <span>${item.price}</span>
                  {item.oldPrice && <del>${item.oldPrice}</del>}
                </div>
              )}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
