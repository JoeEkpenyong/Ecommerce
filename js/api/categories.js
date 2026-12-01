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

export async function getCategories() { return read(); }

export async function createCategory(category) {
  if (!category?.name?.trim()) throw new Error("Category name is required.");
  const categories = read();
  const record = { id: category.id || category.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"), name: category.name.trim(), description: category.description || "" };
  if (categories.some((item) => item.id === record.id)) throw new Error("That category already exists.");
  localStorage.setItem(CATEGORY_KEY, JSON.stringify([...categories, record]));
  return record;
}

export async function updateCategory(id, changes) {
  const categories = read();
  const updated = categories.map((item) => item.id === id ? { ...item, ...changes } : item);
  localStorage.setItem(CATEGORY_KEY, JSON.stringify(updated));
  return updated.find((item) => item.id === id) || null;
}

export async function deleteCategory(id) {
  localStorage.setItem(CATEGORY_KEY, JSON.stringify(read().filter((item) => item.id !== id)));
  return true;
}
