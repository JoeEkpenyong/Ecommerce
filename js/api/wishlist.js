const WISHLIST_KEY = "shopco-wishlist";

function readWishlist() {
  try { const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]"); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}

function saveWishlist(items) {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("wishlist:updated"));
  return items;
}

export async function getWishlist() { return readWishlist(); }

export async function addToWishlist(product) {
  if (!product?.id) throw new Error("A valid product is required.");
  const items = readWishlist();
  if (!items.some((item) => item.id === product.id)) items.push(product);
  return saveWishlist(items);
}

export async function removeFromWishlist(id) { return saveWishlist(readWishlist().filter((item) => item.id !== id)); }

export async function toggleWishlist(product) {
  const exists = readWishlist().some((item) => item.id === product.id);
  return exists ? removeFromWishlist(product.id) : addToWishlist(product);
}

export async function clearWishlist() { return saveWishlist([]); }
