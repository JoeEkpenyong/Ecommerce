import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addToCart, readCart } from '../../data/products.js';
import { fetchProducts, normalizeStoreProduct } from '../../services/databaseService.js';
import { money } from '../../services/storeService.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { getWishlist, toggleWishlist } from '../../services/storeService.js';
import { getPublishedProductReviews, isCustomerWishlistProductSaved, toggleCustomerWishlistBySlug } from '../../services/customerAccountService.js';
import { loadCustomerCart, persistCustomerCart } from '../../services/cartService.js';
import { supabase } from '../../config/supabase.js';
import '../../styles/ProductDetails.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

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
  const [product, setProduct] = useState(null);
  const [catalogueProducts, setCatalogueProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((rows) => {
        const availableProducts = rows.map(normalizeStoreProduct);
        const selectedProduct = availableProducts.find((item) =>
          String(item.id) === String(productId) || item.slug === productId
        );
        if (!active) return;
        setCatalogueProducts(availableProducts);
        setProduct(selectedProduct || null);
        if (!selectedProduct) setLoadError('This product is not currently available in the shop.');
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'This product could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId]);

  if (loading) return <main className="product-detail-page"><SkeletonLoader variant="product-detail" label="Loading product details" /></main>;
  if (loadError || !product) return <main className="product-detail-page"><p role="alert">{loadError || 'This product is not available.'}</p><Link to="/shop">Back to shop</Link></main>;

  return <ProductDetailsContent product={product} catalogueProducts={catalogueProducts} />;
}

function ProductDetailsContent({ product, catalogueProducts }) {
  const productId = product.id;
  const { user } = useAuth();
  const navigate = useNavigate();
  const owner = user?.id || 'guest';
  const [saved, setSaved] = useState(() => getWishlist(owner).includes(String(productId)));
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const productSlug = product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const uploadedColorImages = {
    '#111111': [
      '/images/Black%20Pictures/Black%20Onelife%20Authenticity%20T-Shirt.png',
      '/images/Black%20Pictures/Black%20T-Shirt%20with%20White%20Dripping%20Graphic.png',
      '/images/Black%20Pictures/Young%20Man%20in%20Graphic%20T-Shirt.png',
    ],
    '#ffffff': [
      '/images/White%20Picture/OneLife%20Always%20Authentic%20T-Shirt.png',
      '/images/White%20Picture/Distressed%20READY%20FORall%20Graphic%20T-Shirt.png',
      '/images/White%20Picture/White%20ONeLife%20Tee%20Studio%20Portrait.png',
    ],
    '#e7c9a9': [
      '/images/Light%20Brown/Tan%20Onelife%20Always%20Graphic%20T-Shirt.png',
      '/images/Light%20Brown/Tan%20Orelle%20T-Shirt%20Portrait.png',
      '/images/Light%20Brown/Tan%20T-Shirt%20with%20White%20Distressed%20Back%20Graphic.png',
    ],
  };
  const baseProductImages = product.id === '1'
    ? uploadedColorImages['#111111']
    : Array.isArray(product.images) && product.images.length
      ? product.images
      : [product.image];
  const [size, setSize] = useState(null);
  const [selectedColor, setSelectedColor] = useState(null);
  const defaultColor = product.colors.find((itemColor) => ['#111111', '#000000', 'black'].includes(String(itemColor).toLowerCase())) || product.colors[0];
  const [imageColors, setImageColors] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [databaseColorImages, setDatabaseColorImages] = useState({});
  const [databaseImageUrl, setDatabaseImageUrl] = useState('');
  const [variantInventory, setVariantInventory] = useState({ variants: [], inventory: [] });
  const [inventoryLoading, setInventoryLoading] = useState(Boolean(supabase));
  const [productMetadata, setProductMetadata] = useState({});
  const [returnPolicyConfig, setReturnPolicyConfig] = useState(null);
  const color = imageColors[activeImage] ?? selectedColor ?? defaultColor;
  const setColor = (nextColor) => {
    setSelectedColor(nextColor);
    setImageColors((currentColors) => ({
      ...currentColors,
      [activeImage]: nextColor,
    }));
  };
  const productImages = baseProductImages.map((baseImage, imageIndex) => {
    const imageColor = imageColors[imageIndex] ?? defaultColor;
    const databaseColorKey = Object.keys(databaseColorImages).find(
      (key) => key.toLowerCase() === String(imageColor).toLowerCase()
    );
    const uploadedGallery = product.id === '1'
      ? uploadedColorImages[String(imageColor).toLowerCase()]
      : null;
    const configuredGallery = uploadedGallery
      ?? databaseColorImages[databaseColorKey]
      ?? product.color_images?.[imageColor]
      ?? product.colorImages?.[imageColor];
    const colorGallery = Array.isArray(configuredGallery)
      ? configuredGallery.filter(Boolean)
      : typeof configuredGallery === 'string' && configuredGallery
        ? [configuredGallery]
        : baseProductImages;
    return colorGallery[imageIndex] || baseImage;
  });
  const selectedImage = productImages[activeImage] || databaseImageUrl || product.image;
  const [activeTab, setActiveTab] = useState('details');
  const [message, setMessage] = useState('');
  const [visibleReviews, setVisibleReviews] = useState(6);
  const [reviewSort, setReviewSort] = useState('Latest');
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let cancelled = false;
    setDatabaseColorImages({});
    setDatabaseImageUrl('');
    if (!supabase || !productSlug) return undefined;

    const loadColourGallery = async () => {
      try {
        let { data, error } = await supabase
          .from('products')
          .select('color_images,image_url')
          .eq('slug', productSlug)
          .eq('active', true)
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          const fallback = await supabase
            .from('products')
            .select('color_images,image_url')
            .eq('name', product.name)
            .eq('active', true)
            .maybeSingle();
          if (fallback.error) throw fallback.error;
          data = fallback.data;
        }
        if (!cancelled && data) {
          setDatabaseColorImages(data.color_images && typeof data.color_images === 'object' ? data.color_images : {});
          setDatabaseImageUrl(data.image_url || '');
        }
      } catch (error) {
        console.error('Could not load product colour images:', error);
      }
    };

    loadColourGallery();
    return () => { cancelled = true; };
  }, [productSlug]);

  useEffect(() => {
    let cancelled = false;
    if (!supabase || !productSlug) {
      setInventoryLoading(false);
      return undefined;
    }
    setInventoryLoading(true);
    setVariantInventory({ variants: [], inventory: [] });
    setProductMetadata({});
    const loadProductInventory = async () => {
      try {
        const { data: dbProduct, error: productError } = await supabase
          .from('products')
          .select('id,specifications,delivery_information,return_policy')
          .eq('slug', productSlug)
          .eq('active', true)
          .maybeSingle();
        if (productError) throw productError;
        if (!dbProduct) throw new Error('Product is not available in the online catalogue.');
        const [variantsResult, inventoryResult, policyResult] = await Promise.all([
          supabase.from('product_variants').select('id,size,color,price,sku')
            .eq('product_id', dbProduct.id).eq('active', true),
          supabase.from('inventory').select('id,product_id,variant_id,quantity_on_hand,quantity_reserved')
            .eq('product_id', dbProduct.id),
          supabase.from('store_settings').select('setting_value')
            .eq('setting_key', 'return_policy').maybeSingle(),
        ]);
        if (variantsResult.error) throw variantsResult.error;
        if (inventoryResult.error) throw inventoryResult.error;
        if (policyResult.error) throw policyResult.error;
        if (!cancelled) {
          setReturnPolicyConfig(policyResult.data?.setting_value || {});
          setProductMetadata({
            specifications: dbProduct.specifications || {},
            delivery_information: dbProduct.delivery_information || '',
            return_policy: dbProduct.return_policy || '',
          });
          setVariantInventory({ variants: variantsResult.data || [], inventory: inventoryResult.data || [] });
        }
      } catch (error) {
        console.error('Could not load product stock and details:', error);
        if (!cancelled) {
          setVariantInventory({ variants: [], inventory: [] });
          setMessage(error.message || 'Product stock information could not be loaded.');
        }
      } finally {
        if (!cancelled) setInventoryLoading(false);
      }
    };
    loadProductInventory();
    return () => { cancelled = true; };
  }, [productSlug]);
  useEffect(() => {
    setQuantity(1);
  }, [size, selectedColor]);

  useEffect(() => {
    if (!message) return undefined;

    const timeoutId = window.setTimeout(() => setMessage(''), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [message]);

  useEffect(() => {
    setSize(null);
    setSelectedColor(null);
    setImageColors({});
    setQuantity(1);
    setActiveImage(0);
    setActiveTab('details');
    setMessage('');
    if (user) {
      isCustomerWishlistProductSaved(productSlug).then(setSaved).catch(() => setSaved(false));
    } else {
      setSaved(getWishlist(owner).includes(String(productId)));
    }
    setVisibleReviews(6);
    getPublishedProductReviews(productSlug).then(setReviews).catch(() => setReviews([]));
  }, [product.id, owner, productId, productSlug]);

  const relatedProducts = catalogueProducts
    .filter((item) => String(item.id) !== String(product.id) && item.category === product.category)
    .concat(catalogueProducts.filter((item) => String(item.id) !== String(product.id) && item.category !== product.category))
    .slice(0, 4);

  const selectedVariant = variantInventory.variants.find((variant) =>
    (variant.size || null) === (size || null)
    && (variant.color || null) === (selectedColor || null)
  );
  const displayedPrice = Number(selectedVariant?.price ?? product.price);
  const discount = product.oldPrice && Number(product.oldPrice) > displayedPrice
    ? Math.round((1 - displayedPrice / product.oldPrice) * 100)
    : null;
  const inventoryRow = variantInventory.variants.length
    ? variantInventory.inventory.find((row) => row.variant_id === selectedVariant?.id)
    : variantInventory.inventory.find((row) => row.variant_id == null);
  const availableStock = inventoryRow
    ? Math.max(0, Number(inventoryRow.quantity_on_hand || 0) - Number(inventoryRow.quantity_reserved || 0))
    : 0;
  const requiresSize = product.sizes.length > 0;
  const requiresColor = product.colors.length > 0;
  const variationsSelected = (!requiresSize || Boolean(size)) && (!requiresColor || Boolean(selectedColor));
  const specifications = productMetadata.specifications && typeof productMetadata.specifications === 'object'
    ? productMetadata.specifications
    : {
        Category: product.category,
        Style: product.style || 'Not specified',
        'Available sizes': product.sizes.join(', ') || 'Not applicable',
        'Available colours': product.colors.join(', ') || 'Not applicable',
      };
  const specificationEntries = Object.entries(specifications)
    .filter(([, value]) => value !== null && value !== undefined && value !== '');
  const deliveryInformation = productMetadata.delivery_information
    || 'Delivery options, fees and estimated delivery dates are confirmed at checkout after you enter your delivery address.';
  const returnPolicy = [
    returnPolicyConfig
      ? `Eligible items may be returned within ${returnPolicyConfig.return_window_days ?? 14} days of delivery. ${returnPolicyConfig.conditions || 'Items must be returned in their original condition.'} Opened or used items: ${returnPolicyConfig.opened_or_used_eligible ? 'may be eligible after review' : 'not eligible'}. Return delivery is paid by the ${returnPolicyConfig.return_shipping_paid_by === 'store' ? 'store' : 'customer'}. Refunds are normally processed within ${returnPolicyConfig.refund_processing_days ?? 7} days after approval and receipt.`
      : 'Return requests can be submitted from your account. Eligibility is reviewed under the store return policy.',
    returnPolicyConfig?.non_refundable_note || '',
    productMetadata.return_policy ? 'Product-specific policy: ' + productMetadata.return_policy : '',
  ].filter(Boolean).join(' ');
  const handleToggleWishlist = async () => {
    if (wishlistBusy) return;
    setWishlistBusy(true);
    try {
      if (user) {
        const nextSaved = await toggleCustomerWishlistBySlug(productSlug);
        setSaved(nextSaved);
      } else {
        setSaved(toggleWishlist(product.id, owner).includes(String(product.id)));
      }
    } catch (error) {
      setMessage(error.message || 'Your wishlist could not be updated.');
    } finally {
      setWishlistBusy(false);
    }
  };

  const sortedReviews = [...reviews].sort((a, b) => reviewSort === 'Highest Rating'
    ? b.rating - a.rating
    : reviewSort === 'Lowest Rating'
      ? a.rating - b.rating
      : new Date(b.created_at) - new Date(a.created_at));

  const handleAddToCart = async () => {
    if (cartBusy) return;
    if (!variationsSelected) {
      const missing = [
        requiresColor && !selectedColor ? 'a colour' : '',
        requiresSize && !size ? 'a size' : '',
      ].filter(Boolean).join(' and ');
      setMessage('Please select ' + missing + ' before adding this product.');
      return;
    }
    if (!inventoryRow || availableStock < 1) {
      setMessage('This variation is currently unavailable. Please choose another option or contact support.');
      return;
    }
    if (quantity > availableStock) {
      setMessage('Only ' + availableStock + ' item(s) available for this variation.');
      return;
    }
    setCartBusy(true);
    try {
      if (user) await loadCustomerCart();
      addToCart(product, size, selectedColor || color, quantity);
      if (user) await persistCustomerCart(readCart());
      setMessage(`${quantity} item${quantity > 1 ? 's' : ''} added to your cart.`);
    } catch (error) {
      setMessage(error.message || 'Your cart could not be updated.');
    } finally {
      setCartBusy(false);
    }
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
              onClick={() => {
                setActiveImage(imageIndex);
              }}
              aria-label={`Show product image ${imageIndex + 1}`}
              aria-pressed={activeImage === imageIndex}
            >
              <img src={image} alt="" />
            </button>
          ))}
        </div>

        <div className="pd-main-image">
          <img src={selectedImage} alt={product.name} />
        </div>

        <section className="pd-product-info">
          <h1>{product.name}</h1>
          <div className="pd-rating-line">
            <Stars rating={product.rating} />
            <small>{product.rating}/5 ({reviews.length} published reviews)</small>
          </div>

          <div className="pd-price-line">
            <strong>{money(displayedPrice)}</strong>
            {product.oldPrice && <del>{money(product.oldPrice)}</del>}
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
                  aria-pressed={selectedColor === itemColor}
                  style={{ backgroundColor: itemColor }}
                >
                  {selectedColor === itemColor && (
                    <span
                      aria-hidden="true"
                      style={{
                        backgroundColor: itemColor.toLowerCase() === '#ffffff' || itemColor.toLowerCase() === '#fff' ? '#111' : '#fff',
                        color: itemColor.toLowerCase() === '#ffffff' || itemColor.toLowerCase() === '#fff' ? '#fff' : '#111',
                      }}
                    >
                      ✓
                    </span>
                  )}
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

          <div className="pd-stock-panel" aria-live="polite">
            <strong>Availability:</strong>
            {inventoryLoading ? <SkeletonLoader variant="inline" label="Checking stock availability" />
              : !variationsSelected ? <span>Select your size and colour to check availability.</span>
                : !inventoryRow ? <span className="is-unavailable">Stock not configured for this variation.</span>
                  : availableStock > 0 ? <span className="is-available">In stock · {availableStock} available</span>
                    : <span className="is-unavailable">Out of stock</span>}
          </div>
          <button className={saved ? "pd-wishlist-button is-saved" : "pd-wishlist-button"} type="button" aria-pressed={saved} disabled={wishlistBusy} onClick={handleToggleWishlist}>{wishlistBusy ? "Saving..." : saved ? "♥ Saved to Wishlist" : <><svg
            width="21"
            height="21"
            viewBox="0 0 21 21"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M10.5 18.25L3.25 11.2C-0.65 7.3 5.05 0.9 10.5 6.1C15.95 0.9 21.65 7.3 17.75 11.2L10.5 18.25Z"
              stroke="black"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg> Add to Wishlist</>}</button>
          <div className="pd-purchase-row">
            <div className="pd-quantity" aria-label="Quantity">
              <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity">−</button>
              <span>{quantity}</span>
              <button type="button" onClick={() => setQuantity((value) => Math.min(availableStock || 50, value + 1))} disabled={!inventoryRow || quantity >= availableStock} aria-label="Increase quantity">+</button>
            </div>
            <button className="pd-add-cart" type="button" onClick={handleAddToCart} disabled={cartBusy || inventoryLoading || !inventoryRow || availableStock < 1}>{cartBusy ? "Adding..." : !inventoryLoading && (!inventoryRow || availableStock < 1) ? "Unavailable" : "Add to Cart"}</button>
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
              <h3>Product Specifications</h3>
              {specificationEntries.length ? (
                <dl className="pd-specification-list">
                  {specificationEntries.map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{Array.isArray(value) ? value.join(', ') : String(value)}</dd></div>
                  ))}
                </dl>
              ) : <p>Specifications have not been added for this product yet.</p>}
              <section className="pd-policy-section">
                <h3>Delivery Information</h3>
                <p>{deliveryInformation}</p>
              </section>
              <section className="pd-policy-section">
                <h3>Return Policy</h3>
                <p>{returnPolicy}</p>
              </section>
            </div>
          )}

          {activeTab === 'reviews' && (
            <>
              <div className="pd-reviews-heading">
                <h2>All Reviews <small>({reviews.length})</small></h2>
                <div className="pd-review-actions">
                  <select aria-label="Sort reviews" value={reviewSort} onChange={(event) => setReviewSort(event.target.value)}>
                    <option>Latest</option>
                    <option>Highest Rating</option>
                    <option>Lowest Rating</option>
                  </select>
                  <button type="button" onClick={() => navigate(user ? '/account/reviews' : '/login', user ? undefined : { state: { from: { pathname: '/account/reviews' } } })}>Write a Review</button>
                </div>
              </div>
              <div className="pd-review-grid">
                {sortedReviews.slice(0, visibleReviews).map((review) => (
                  <article className="pd-review-card" key={review.id}>
                    <Stars rating={review.rating} />
                    <h3>{review.title || 'Customer review'} {review.verified_purchase && <span className="pd-verified" aria-label="Verified purchase">✓</span>}</h3>
                    <p>{review.body}</p>
                    <time>{new Date(review.created_at).toLocaleDateString()} · Verified customer</time>
                  </article>
                ))}
                {!reviews.length && <p>No published reviews yet. Be the first to share your experience after purchasing this product.</p>}
              </div>
              {visibleReviews < sortedReviews.length && (
                <button className="pd-load-reviews" type="button" onClick={() => setVisibleReviews((count) => Math.min(count + 2, sortedReviews.length))}>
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
                  <span>{money(item.price)}</span>
                  {item.oldPrice && <del>{money(item.oldPrice)}</del>}
                </div>
              )}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
