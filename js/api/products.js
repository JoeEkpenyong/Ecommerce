import { apiRequest } from "../config/supabase.js";

const PRODUCT_KEY = "shopco-products";

const starterProducts = [
  { id: "tape-tee", name: "T-shirt with Tape Details", price: 120, currency: "USD", category: "t-shirts", image: "images/image%207.png", stock: 24, rating: 4.5, status: "active" },
  { id: "skinny-jeans", name: "Skinny Fit Jeans", price: 240, currency: "USD", category: "jeans", image: "images/image%208.png", stock: 12, rating: 3.5, status: "active" },
  { id: "checkered-shirt", name: "Checkered Shirt", price: 180, currency: "USD", category: "shirts", image: "images/image%209.png", stock: 18, rating: 4.5, status: "active" },
  { id: "striped-tee", name: "Sleeve Striped T-shirt", price: 130, currency: "USD", category: "t-shirts", image: "images/image%2010.png", stock: 30, rating: 4.5, status: "active" },
  { id: "vertical-shirt", name: "Vertical Striped Shirt", price: 212, currency: "USD", category: "shirts", image: "images/image%207-1.png", stock: 9, rating: 5, status: "active" },
  { id: "courage-tee", name: "Courage Graphic T-shirt", price: 145, currency: "USD", category: "t-shirts", image: "images/image%208-1.png", stock: 16, rating: 4, status: "active" },
  { id: "bermuda-shorts", name: "Loose Fit Bermuda Shorts", price: 80, currency: "USD", category: "shorts", image: "images/image%209-1.png", stock: 21, rating: 3, status: "active" },
  { id: "faded-jeans", name: "Faded Skinny Jeans", price: 210, currency: "USD", category: "jeans", image: "images/image%2010-1.png", stock: 7, rating: 4.5, status: "active" }
];

function readProducts() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRODUCT_KEY) || "null");
    return Array.isArray(saved) ? saved : starterProducts;
  } catch {
    return starterProducts;
  }
}

function saveProducts(products) {
  localStorage.setItem(PRODUCT_KEY, JSON.stringify(products));
  return products;
}

export async function getProducts(filters = {}) {
  if (window.SHOPCO_API_BASE_URL) {
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && value !== ""),
    );
    const remoteProducts = await apiRequest("products" + (query.size ? "?" + query.toString() : ""));
    return Array.isArray(remoteProducts) ? remoteProducts : remoteProducts.data || [];
  }

  let products = readProducts().filter((product) => product.status !== "archived");
  if (filters.category) products = products.filter((product) => product.category === filters.category);
  if (filters.search) {
    const query = String(filters.search).trim().toLowerCase();
    products = products.filter((product) =>
      [product.name, product.description, product.sku, product.id, product.category]
        .some((value) => String(value || "").toLowerCase().includes(query))
    );
  }
  if (filters.inStock) products = products.filter((product) => Number(product.stock) > 0);
  if (filters.minPrice !== undefined && filters.minPrice !== "") {
    products = products.filter((product) => Number(product.price) >= Number(filters.minPrice));
  }
  if (filters.maxPrice !== undefined && filters.maxPrice !== "") {
    products = products.filter((product) => Number(product.price) <= Number(filters.maxPrice));
  }
  if (filters.sort === "price-low") products.sort((a, b) => a.price - b.price);
  if (filters.sort === "price-high") products.sort((a, b) => b.price - a.price);
  if (filters.sort === "newest") products.reverse();
  return products;
}

export async function getProductById(id) {
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("products/" + encodeURIComponent(id));
    return result?.data || result || null;
  }
  return readProducts().find((product) => product.id === id) || null;
}

export async function createProduct(product) {
  if (!product?.name || !Number.isFinite(Number(product.price)) || Number(product.price) < 0) throw new Error("A product name and valid price are required.");
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("products", { method: "POST", body: product });
    return result?.data || result;
  }
  const products = readProducts();
  const record = { ...product, id: product.id || crypto.randomUUID(), price: Number(product.price), stock: Number(product.stock || 0), status: product.status || "active" };
  saveProducts([...products, record]);
  return record;
}

export async function updateProduct(id, changes) {
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("products/" + encodeURIComponent(id), { method: "PUT", body: changes });
    return result?.data || result;
  }
  const products = readProducts();
  const index = products.findIndex((product) => product.id === id);
  if (index < 0) throw new Error("Product not found.");
  products[index] = { ...products[index], ...changes, price: Number(changes.price ?? products[index].price), stock: Number(changes.stock ?? products[index].stock) };
  saveProducts(products);
  return products[index];
}

export async function deleteProduct(id) {
  if (window.SHOPCO_API_BASE_URL) {
    await apiRequest("products/" + encodeURIComponent(id), { method: "DELETE" });
    return true;
  }
  saveProducts(readProducts().filter((product) => product.id !== id));
  return true;
}
