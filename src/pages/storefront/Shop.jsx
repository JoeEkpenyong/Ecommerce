import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { isCustomerWishlistProductSaved, toggleCustomerWishlistBySlug } from '../../services/customerAccountService.js';
import { addToCart, readCart, isProductWishlisted, toggleWishlist, getProductAvailability } from '../../data/products.js';
import { fetchProducts, normalizeStoreProduct, subscribeToCatalogueChanges } from '../../services/databaseService.js';
import { money } from '../../services/storeService.js';
import '../../styles/Shop.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const sizes = ['XX-Small', 'X-Small', 'Small', 'Medium', 'Large', 'X-Large', 'XX-Large', '3X-Large', '4X-Large'];
const colors = [
  { name: 'Green', value: '#00c12b' },
  { name: 'Red', value: '#f50606' },
  { name: 'Yellow', value: '#f5dd06' },
  { name: 'Orange', value: '#f57906' },
  { name: 'Cyan', value: '#06caf5' },
  { name: 'Blue', value: '#063af5' },
  { name: 'Purple', value: '#7d06f5' },
  { name: 'Pink', value: '#f506a4' },
  { name: 'White', value: '#ffffff' },
  { name: 'Black', value: '#111111' },
];
const dressStyles = ['Casual', 'Formal', 'Party', 'Gym'];
const pageSize = 9;

function ProductCard({ product }) {
  const { user } = useAuth();
  const [added, setAdded] = useState(false);
  const [wishlisted, setWishlisted] = useState(() => isProductWishlisted(product.id));
  const [cartQuantity, setCartQuantity] = useState(() => readCart().filter((item) => String(item.id) === String(product.id)).reduce((total, item) => total + (Number(item.quantity) || 0), 0));

  useEffect(() => {
    const updateCartQuantity = () => {
      const quantity = readCart()
        .filter((item) => String(item.id) === String(product.id))
        .reduce((total, item) => total + (Number(item.quantity) || 0), 0);
      setCartQuantity(quantity);
    };

    window.addEventListener('shopco-cart-updated', updateCartQuantity);
    window.addEventListener('storage', updateCartQuantity);
    return () => {
      window.removeEventListener('shopco-cart-updated', updateCartQuantity);
      window.removeEventListener('storage', updateCartQuantity);
    };
  }, [product.id]);

  const productSlug = product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  useEffect(() => {
    let active = true;
    const updateWishlist = () => {
      if (user) isCustomerWishlistProductSaved(productSlug).then((saved) => { if (active) setWishlisted(saved); }).catch(() => {});
      else setWishlisted(isProductWishlisted(product.id));
    };
    updateWishlist();
    window.addEventListener('shopco-wishlist-updated', updateWishlist);
    window.addEventListener('storage', updateWishlist);
    return () => {
      active = false;
      window.removeEventListener('shopco-wishlist-updated', updateWishlist);
      window.removeEventListener('storage', updateWishlist);
    };
  }, [product.id, productSlug, user]);

  const handleWishlistToggle = async () => {
    try {
      if (user) setWishlisted(await toggleCustomerWishlistBySlug(productSlug));
      else setWishlisted(toggleWishlist(product.id));
    } catch (error) {
      console.error('Could not update wishlist:', error);
    }
  };

  useEffect(() => {
    if (!added) return undefined;
    const timeoutId = window.setTimeout(() => setAdded(false), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [added]);

  const discount = product.oldPrice
    ? Math.round((1 - product.price / product.oldPrice) * 100)
    : 0;

  const handleQuickAdd = () => {
    addToCart(product, product.sizes?.[0] || 'Large', product.colors?.[0] || '#111111');
    setAdded(true);
  };

  return (
    <article className="catalog-product-card">
      <div className="catalog-product-media">
        {cartQuantity > 0 && <span className="product-cart-quantity" aria-label={`${cartQuantity} in cart`}>{cartQuantity}</span> }
        <Link to={`/product/${product.id}`} className="catalog-product-image">
          <img src={product.image} alt={product.name} loading="lazy" />
        </Link>
        <button
          type="button"
          className={wishlisted ? 'catalog-wishlist-button is-wishlisted' : 'catalog-wishlist-button'}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          aria-pressed={wishlisted}
          onClick={handleWishlistToggle}
        >
          {wishlisted ? '♥' : <svg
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
          </svg>}
        </button>
        <button
          className="catalog-quick-add"
          type="button"
          onClick={handleQuickAdd}
        >
          {added ? 'Added to Cart' : 'Add to Cart'}
        </button>
      </div>
      <div className="catalog-product-info">
        <span className={getProductAvailability(product) === 'In stock' ? 'product-availability in-stock' : getProductAvailability(product) === 'Out of stock' ? 'product-availability out-of-stock' : 'product-availability'}>
          {getProductAvailability(product)}
        </span>
        <Link to={`/product/${product.id}`} className="catalog-product-name">{product.name}</Link>
        <div className="catalog-product-rating">
          <span aria-label={`${product.rating} out of 5 stars`}>
            {'★'.repeat(Math.floor(product.rating))}{product.rating % 1 ? '◐' : ''}
          </span>
          <small>{product.rating.toFixed(1)}/5</small>
        </div>
        <div className="catalog-product-price">
          <strong>{money(product.price)}</strong>
          {product.oldPrice && (
            <>
              <del>{money(product.oldPrice)}</del>
              <span className="catalog-discount">-{discount}%</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Shop() {
  const [params] = useSearchParams();
  const requestedCategory = params.get('category') || '';
  const [products, setProducts] = useState([]);
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))].sort();
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');

  useEffect(() => {
    let active = true;
    const loadProducts = () => fetchProducts()
      .then((rows) => {
        if (active) {
          setProducts(rows.map(normalizeStoreProduct));
          setProductsError('');
        }
      })
      .catch((error) => {
        if (active) setProductsError(error.message || 'Products could not be loaded. Please try again later.');
      })
      .finally(() => { if (active) setProductsLoading(false); });
    loadProducts();
    const unsubscribe = subscribeToCatalogueChanges(loadProducts);
    return () => { active = false; unsubscribe(); };
  }, []);
  const [category, setCategory] = useState(categories.find((item) => item.toLowerCase() === requestedCategory.toLowerCase()) || '');
  const [style, setStyle] = useState(params.get('style') || dressStyles.find((item) => item.toLowerCase() === requestedCategory.toLowerCase()) || '');
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const maximumCataloguePrice = Math.max(450000, ...products.map((product) => Number(product.price) || 0));
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(450000);

  useEffect(() => { setMaxPrice(maximumCataloguePrice); }, [maximumCataloguePrice]);
  const [availability, setAvailability] = useState('');
  const [minimumRating, setMinimumRating] = useState('');
  const [sort, setSort] = useState(params.get('sort') === 'discount' ? 'discount' : 'popular');
  const [page, setPage] = useState(1);

  const filteredProducts = useMemo(() => {
    const search = (params.get('search') || '').toLowerCase();
    const allProducts = products;
    const result = allProducts.filter((product) => (
      (!category || product.category === category)
      && (!style || String(product.style || '').toLowerCase() === style.toLowerCase())
      && (!size || (product.sizes || []).includes(size))
      && (!color || (product.colors || []).includes(color))
      && product.price >= minPrice
      && product.price <= maxPrice
      && (!availability || getProductAvailability(product) === availability)
      && (!minimumRating || Number(product.rating || 0) >= Number(minimumRating))
      && String(product.name || '').toLowerCase().includes(search)
    ));

    if (sort === 'newest') {
      const createdTime = (product) => {
        const value = product.created_at || product.createdAt || product.dateAdded || product.addedAt;
        const timestamp = value ? new Date(value).getTime() : NaN;
        return Number.isFinite(timestamp) ? timestamp : null;
      };
      result.sort((a, b) => {
        const aTime = createdTime(a);
        const bTime = createdTime(b);
        if (aTime !== null && bTime !== null) return bTime - aTime;
        if (aTime !== null) return -1;
        if (bTime !== null) return 1;
        return allProducts.indexOf(b) - allProducts.indexOf(a);
      });
    }
    if (sort === 'low') result.sort((a, b) => a.price - b.price);
    if (sort === 'high') result.sort((a, b) => b.price - a.price);
    if (sort === 'rating') result.sort((a, b) => b.rating - a.rating);
    if (sort === 'popular') result.sort((a, b) => b.reviews - a.reviews);
    if (sort === 'discount') result.sort((a, b) => ((b.oldPrice ? (b.oldPrice - b.price) / b.oldPrice : 0) - (a.oldPrice ? (a.oldPrice - a.price) / a.oldPrice : 0)));
    return result;
  }, [products, category, style, size, color, minPrice, maxPrice, availability, minimumRating, sort, params]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const hasFilters = category || style || size || color || availability || minimumRating || minPrice > 0 || maxPrice < maximumCataloguePrice;

  const resetFilters = () => {
    setCategory('');
    setStyle('');
    setSize('');
    setColor('');
    setMinPrice(0);
    setMaxPrice(maximumCataloguePrice);
    setAvailability('');
    setMinimumRating('');
    setPage(1);
  };

  const choose = (setter, value, current) => {
    setter(current === value ? '' : value);
    setPage(1);
  };

  if (productsLoading) return <main className="shop-category-page"><SkeletonLoader variant="products" label="Loading products" count={8} /></main>;
  if (productsError) return <main className="shop-category-page"><p role="alert">{productsError}</p></main>;

  return (
    <main className="shop-category-page">
      <nav className="shop-category-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span>›</span>
        <span>{style || category || 'Casual'}</span>
      </nav>

      <div className="shop-category-layout">
        <aside className="shop-filter-panel" aria-label="Product filters">
          <div className="shop-filter-heading">
            <h2>Filters</h2>
            <button type="button" onClick={resetFilters} aria-label="Reset all filters" title="Reset filters">☷</button>
          </div>

          <section className="shop-filter-group">
            <h3>Categories</h3>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                className={category === item ? 'shop-filter-choice selected' : 'shop-filter-choice'}
                onClick={() => choose(setCategory, item, category)}
              >
                {item}<span>›</span>
              </button>
            ))}
          </section>

          <section className="shop-filter-group">
            <h3>Price</h3>
            <div className="shop-price-ranges">
              <label>
                <span>Minimum</span>
                <input aria-label="Minimum price" type="range" min="0" max={maximumCataloguePrice} step={Math.max(1000, Math.round(maximumCataloguePrice / 100))} value={minPrice} onChange={(event) => { setMinPrice(Math.min(Number(event.target.value), maxPrice)); setPage(1); }} />
                <strong>{money(minPrice)}</strong>
              </label>
              <label>
                <span>Maximum</span>
                <input aria-label="Maximum price" type="range" min="0" max={maximumCataloguePrice} step={Math.max(1000, Math.round(maximumCataloguePrice / 100))} value={maxPrice} onChange={(event) => { setMaxPrice(Math.max(Number(event.target.value), minPrice)); setPage(1); }} />
                <strong>{money(maxPrice)}</strong>
              </label>
            </div>
          </section>

          <section className="shop-filter-group">
            <h3>Availability</h3>
            {['In stock', 'Out of stock', 'Availability not listed'].map((item) => (
              <button
                key={item}
                type="button"
                className={availability === item ? 'shop-filter-choice selected' : 'shop-filter-choice'}
                aria-pressed={availability === item}
                onClick={() => choose(setAvailability, item, availability)}
              >
                {item}<span>›</span>
              </button>
            ))}
          </section>

          <section className="shop-filter-group">
            <h3>Customer Rating</h3>
            {[
              { label: '4 stars & up', value: '4' },
              { label: '3 stars & up', value: '3' },
              { label: '2 stars & up', value: '2' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                className={minimumRating === item.value ? 'shop-filter-choice selected' : 'shop-filter-choice'}
                aria-pressed={minimumRating === item.value}
                onClick={() => choose(setMinimumRating, item.value, minimumRating)}
              >
                {item.label}<span>›</span>
              </button>
            ))}
          </section>

          <section className="shop-filter-group">
            <h3>Colors</h3>
            <div className="shop-color-options">
              {colors.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  aria-label={item.name}
                  aria-pressed={color === item.value}
                  title={item.name}
                  className={color === item.value ? 'shop-color-dot chosen' : 'shop-color-dot'}
                  style={{ backgroundColor: item.value }}
                  onClick={() => choose(setColor, item.value, color)}
                >
                  {color === item.value && (
                    <span
                      aria-hidden="true"
                      style={{
                        backgroundColor: item.value.toLowerCase() === '#ffffff' || item.value.toLowerCase() === '#fff' ? '#111' : '#fff',
                        color: item.value.toLowerCase() === '#ffffff' || item.value.toLowerCase() === '#fff' ? '#fff' : '#111',
                      }}
                    >
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <section className="shop-filter-group">
            <h3>Size</h3>
            <div className="shop-size-options">
              {sizes.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={size === item ? 'shop-size-chip selected' : 'shop-size-chip'}
                  aria-pressed={size === item}
                  onClick={() => choose(setSize, item, size)}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="shop-filter-group shop-dress-style-group">
            <h3>Dress Style</h3>
            {dressStyles.map((item) => (
              <button
                key={item}
                type="button"
                className={style === item ? 'shop-filter-choice selected' : 'shop-filter-choice'}
                onClick={() => choose(setStyle, item, style)}
              >
                {item}<span>›</span>
              </button>
            ))}
          </section>

          <button className="shop-apply-filter" type="button" onClick={() => setPage(1)}>Apply Filter</button>
          {hasFilters && <button className="shop-clear-filters" type="button" onClick={resetFilters}>Clear all filters</button>}
        </aside>

        <section className="shop-category-results">
          <div className="shop-category-titlebar">
            <h1>{style || category || 'Casual'}</h1>
            <div className="shop-category-sort">
              <span>Showing {filteredProducts.length ? (currentPage - 1) * pageSize + 1 : 0}-{Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length} Products</span>
              <label>Sort by:
                <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
                  <option value="newest">Newest</option>
                  <option value="popular">Most Popular</option>
                  <option value="low">Price: Low to High</option>
                  <option value="high">Price: High to Low</option>
                  <option value="rating">Top Rated</option>
                  <option value="discount">Biggest Discount</option>
                </select>
              </label>
            </div>
          </div>

          {visibleProducts.length ? (
            <div className="shop-category-product-grid">
              {visibleProducts.map((product) => <ProductCard product={product} key={product.id} />)}
            </div>
          ) : (
            <div className="shop-category-empty">
              <h2>No products found</h2>
              <p>Try changing your filters to see more products.</p>
              <button type="button" onClick={resetFilters}>Clear filters</button>
            </div>
          )}

          <nav className="shop-category-pagination" aria-label="Product pages">
            <button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => value - 1)}>← <span>Previous</span></button>
            <div className="shop-page-numbers">
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                <button
                  type="button"
                  key={number}
                  className={currentPage === number ? 'active' : ''}
                  aria-current={currentPage === number ? 'page' : undefined}
                  onClick={() => setPage(number)}
                >
                  {number}
                </button>
              ))}
            </div>
            <button type="button" disabled={currentPage === totalPages} onClick={() => setPage((value) => value + 1)}><span>Next</span> →</button>
          </nav>
        </section>
      </div>
    </main>
  );
}
