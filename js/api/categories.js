import { apiRequest } from "../config/supabase.js";

const CATEGORY_KEY = "shopco-categories";
const defaults = [
  { id: "t-shirts", name: "T-shirts", description: "Everyday T-shirts" },
  { id: "shirts", name: "Shirts", description: "Casual and formal shirts" },
  { id: "jeans", name: "Jeans", description: "Denim essentials" },
  { id: "shorts", name: "Shorts", description: "Comfortable shorts" }
];

function read() {
  try { const saved = JSON.parse(localStorage.getItem(CATEGORY_KEY) || "null"); return Array.isArray(saved) ? saved : defaults; }
  catch { return defaults; }
}

export async function getCategories() {
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("categories");
    return Array.isArray(result) ? result : result?.data || [];
  }
  return read();
}

export async function createCategory(category) {
  if (!category?.name?.trim()) throw new Error("Category name is required.");
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("categories", { method: "POST", body: category });
    return result?.data || result;
  }
  const categories = read();
  const record = { id: category.id || category.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"), name: category.name.trim(), description: category.description || "" };
  if (categories.some((item) => item.id === record.id)) throw new Error("That category already exists.");
  localStorage.setItem(CATEGORY_KEY, JSON.stringify([...categories, record]));
  return record;
}

export async function updateCategory(id, changes) {
  if (window.SHOPCO_API_BASE_URL) {
    const result = await apiRequest("categories/" + encodeURIComponent(id), { method: "PUT", body: changes });
    return result?.data || result;
  }
  const categories = read();
  const updated = categories.map((item) => item.id === id ? { ...item, ...changes } : item);
  localStorage.setItem(CATEGORY_KEY, JSON.stringify(updated));
  return updated.find((item) => item.id === id) || null;
}

export async function deleteCategory(id) {
  if (window.SHOPCO_API_BASE_URL) {
    await apiRequest("categories/" + encodeURIComponent(id), { method: "DELETE" });
    return true;
  }
  localStorage.setItem(CATEGORY_KEY, JSON.stringify(read().filter((item) => item.id !== id)));
  return true;
}
