const ADMIN_KEY = "shopco-admin-session";

export async function getAdminSession() {
  try { return JSON.parse(sessionStorage.getItem(ADMIN_KEY) || "null"); }
  catch { return null; }
}

export async function signInAdmin({ email }) {
  if (!email) throw new Error("Enter an admin email address.");
  throw new Error("Admin authentication is not enabled. Configure Supabase Auth and server-side admin role checks before using the admin area.");
}

export async function signOutAdmin() {
  sessionStorage.removeItem(ADMIN_KEY);
  return true;
}

export async function getDashboardSummary() {
  const read = (key) => {
    try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  };
  const products = read("shopco-products");
  const orders = read("shopco-orders");
  const customers = read("shopco-customers");
  return {
    products: products.length,
    orders: orders.length,
    customers: customers.length,
    revenue: orders.filter((order) => order.status !== "Cancelled").reduce((sum, order) => sum + Number(order.total || 0), 0)
  };
}
