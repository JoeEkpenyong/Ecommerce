import { readStorage, writeStorage } from '../utils/storage.js';

export const products = [
  { id: "1", name: "Gradient Graphic T-shirt", category: "T-shirts", style: "Casual", price: 217500, oldPrice: 270000, rating: 4.5, reviews: 120, image: "/images/Products/image%201.png", images: ["/images/Products/image%201.png", "/images/52ce3b469d8d7ff6e33f95a574450e07218fc909.png", "/images/51c45a78b417beff6f8fa6310534f3755fd23c5a.png"], colors: ["#111111", "#ffffff", "#e7c9a9"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A comfortable everyday T-shirt with a modern graphic finish." },
  { id: "2", name: "Relaxed White Pocket T-shirt", category: "T-shirts", style: "Casual", price: 270000, rating: 4.0, reviews: 85, image: "/images/image%2011.png", colors: ["#1c315e", "#ffffff", "#222222"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A relaxed white cotton T-shirt with a practical chest pocket." },
  { id: "3", name: "Orange Vertical Stripe T-shirt", category: "T-shirts", style: "Casual", price: 180000, oldPrice: 225000, rating: 5, reviews: 210, image: "/images/image%2010.png", colors: ["#111111", "#d8d8d8"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A bold striped T-shirt with a sporty colour combination." },
  { id: "4", name: "Skinny Fit Jeans", category: "Jeans", style: "Casual", price: 360000, oldPrice: 390000, rating: 3.5, reviews: 95, image: "/images/image%208.png", colors: ["#243b63", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A slim, comfortable fit made for everyday styling." },
  { id: "5", name: "Checkered Shirt", category: "Shirts", style: "Formal", price: 270000, rating: 4.5, reviews: 140, image: "/images/image%209.png", colors: ["#9b2929", "#263b30"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A classic check shirt that works from weekdays to weekends." },
  { id: "6", name: "Off-Shoulder Knit Sweater", category: "Shirts", style: "Party", price: 195000, oldPrice: 240000, rating: 4.5, reviews: 75, image: "/images/image%2012.png", colors: ["#ffffff", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A soft knit sweater with an elegant off-shoulder neckline." },
  { id: "7", name: "Vertical Striped Shirt", category: "Shirts", style: "Formal", price: 318000, oldPrice: 348000, rating: 5, reviews: 180, image: "/images/image%207-1.png", colors: ["#ffffff", "#9fb4c8"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A crisp vertical stripe shirt for a polished outfit." },
  { id: "8", name: "Courage Graphic T-shirt", category: "T-shirts", style: "Casual", price: 217500, rating: 4, reviews: 65, image: "/images/image%208-1.png", colors: ["#111111", "#e5e5e5"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A bold graphic tee for casual days." },
  { id: "9", name: "Loose Fit Bermuda Shorts", category: "Shorts", style: "Casual", price: 120000, rating: 3, reviews: 42, image: "/images/image%209-1.png", colors: ["#111111", "#b6a58f"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "Easy-wearing shorts with a relaxed silhouette." },
  { id: "10", name: "Faded Skinny Jeans", category: "Jeans", style: "Casual", price: 315000, rating: 4.5, reviews: 110, image: "/images/image%2010-1.png", colors: ["#52657c", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A faded denim finish with a modern slim fit." },
  { id: "11", name: "Classic Fit Blazer", category: "Jackets", style: "Formal", price: 435000, rating: 4.5, reviews: 55, image: "/images/image%2013.png", colors: ["#111111", "#263b50"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A tailored blazer for smart occasions." },
  { id: "12", name: "Training Performance Tee", category: "T-shirts", style: "Gym", price: 142500, rating: 4, reviews: 38, image: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=900&q=85", colors: ["#111111", "#555555"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "Lightweight comfort for workouts and active days." }
];

export const getProducts = () => {
  const saved = readStorage('shopco-admin-products', null);
  if (!Array.isArray(saved)) return products;

  // One-time conversion for older browser-local admin products saved in USD.
  const migrationKey = 'shopco-currency-migrated-ngn-v1';
  if (typeof window !== 'undefined' && !window.localStorage.getItem(migrationKey)) {
    const converted = saved.map((product) => ({
      ...product,
      price: Math.round(Number(product.price || 0) * 1500),
      oldPrice: product.oldPrice ? Math.round(Number(product.oldPrice) * 1500) : null,
    }));
    writeStorage('shopco-admin-products', converted);
    window.localStorage.setItem(migrationKey, 'true');
    return converted;
  }
  return saved;
};

export const getProduct = (id) => getProducts().find((product) => {
  const slug = product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return String(product.id) === String(id) || slug === String(id);
}) || products[0];

export const readCart = () => readStorage('shopco-cart', []);

export const readWishlist = () => readStorage('shopco-wishlist-guest', readStorage('shopco-wishlist', []));

export const isProductWishlisted = (productId) =>
  readWishlist().some((id) => String(id) === String(productId));

export const toggleWishlist = (productId) => {
  const wishlist = readWishlist();
  const exists = wishlist.some((id) => String(id) === String(productId));
  const updated = exists
    ? wishlist.filter((id) => String(id) !== String(productId))
    : [...wishlist, productId];
  writeStorage('shopco-wishlist-guest', updated);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('shopco-wishlist-updated'));
  }
  return !exists;
};

export const getProductAvailability = (product) => {
  if (product?.in_stock === false || product?.available === false) return 'Out of stock';

  const inventoryRows = Array.isArray(product?.inventory)
    ? product.inventory
    : product?.inventory
      ? [product.inventory]
      : [];
  const hasInventory = inventoryRows.length > 0;
  const directStock = product?.stock_quantity ?? product?.quantity_on_hand ?? product?.stock;

  if (hasInventory) {
    const available = inventoryRows.reduce(
      (total, row) => total + Math.max(0, Number(row.quantity_on_hand || 0) - Number(row.quantity_reserved || 0)),
      0
    );
    return available > 0 ? 'In stock' : 'Out of stock';
  }
  if (directStock !== undefined && directStock !== null && directStock !== '') {
    return Number(directStock) > 0 ? 'In stock' : 'Out of stock';
  }
  return 'Availability not listed';
};

export const saveCart = (cart) => {
  writeStorage('shopco-cart', cart);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('shopco-cart-updated'));
  }
};

export const addToCart = (product, size = "Large", color = "#111111", quantity = 1) => {
  const cart = readCart();
  const key = product.id + "-" + size + "-" + color;
  const found = cart.find((item) => item.key === key);
  if (found) {
    found.quantity += quantity;
  } else {
    cart.push({ key, id: product.id, size, color, quantity });
  }
  saveCart(cart);
};
