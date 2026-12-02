const CART_KEY = "shopco-cart";

function readCart() {
  try { const value = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}

function writeCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event("cart:updated"));
  return items;
}

export async function getCart() { return readCart(); }

export async function addToCart(item) {
  if (!item?.id || !item.name) throw new Error("A valid product is required.");
  const quantity = Math.floor(Number(item.quantity || 1));
  if (!Number.isFinite(quantity) || quantity < 1) throw new Error("Quantity must be a whole number greater than zero.");
  const cart = readCart();
  const existing = cart.find((entry) => entry.id === item.id && entry.size === item.size && entry.colour === item.colour);
  if (existing) existing.quantity = Math.floor(Number(existing.quantity || 1)) + quantity;
  else cart.push({ ...item, quantity });
  return writeCart(cart);
}

export async function updateCartItem(id, changes = {}) {
  const cart = readCart().map((item) => item.id === id ? { ...item, ...changes, quantity: Math.max(1, Math.floor(Number(changes.quantity ?? item.quantity ?? 1))) } : item);
  return writeCart(cart);
}

export async function removeFromCart(id, size, colour) {
  return writeCart(readCart().filter((item) => !(item.id === id && (size === undefined || item.size === size) && (colour === undefined || item.colour === colour))));
}

export async function clearCart() { return writeCart([]); }

export async function getCartTotal() {
  return readCart().reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
}


export async function setCart(items) {
  if (!Array.isArray(items)) throw new Error("Cart items must be provided as a list.");
  const normalized = items.map((item) => ({
    ...item,
    quantity: Math.floor(Number(item.quantity || 1))
  }));
  for (const item of normalized) {
    if (!item?.id || !item.name || !Number.isFinite(Number(item.price)) || Number(item.price) < 0) {
      throw new Error("A cart item has invalid product or price details.");
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error("Cart quantities must be whole numbers greater than zero.");
    }
  }
  return writeCart(normalized);
}
