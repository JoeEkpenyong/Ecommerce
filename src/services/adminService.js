import { isSupabaseConfigured, getSupabaseClient } from "../config/supabase.js";

export async function getAdminSession() {
  if (!isSupabaseConfigured) return null;
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session || null;
  } catch (error) {
    throw new Error(error.message || "Unable to check administrator session.");
  }
}

export async function requireAdminSession() {
  const session = await getAdminSession();
  if (!session?.user) throw new Error("Please sign in before accessing the administration area.");
  const metadata = session.user.app_metadata || {};
  const isAdmin = metadata.role === "admin" || (Array.isArray(metadata.roles) && metadata.roles.includes("admin"));
  if (!isAdmin) throw new Error("This account does not have administrator permission.");
  return session;
}

export async function signInAdmin({ email, password } = {}) {
  if (!email || !password) throw new Error("Enter your administrator email and password.");
  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password
    });
    if (error) throw error;
    const metadata = data.user?.app_metadata || {};
    const isAdmin = metadata.role === "admin" || (Array.isArray(metadata.roles) && metadata.roles.includes("admin"));
    if (!isAdmin) {
      await client.auth.signOut();
      throw new Error("This account does not have administrator permission.");
    }
    return data;
  } catch (error) {
    throw new Error(error.message || "Unable to sign in as administrator.");
  }
}

export async function signOutAdmin() {
  if (!isSupabaseConfigured) return true;
  const client = await getSupabaseClient();
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message || "Unable to sign out.");
  return true;
}

export async function getDashboardSummary() {
  const read = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  const products = read("shopco-products");
  const orders = read("shopco-orders");
  const customers = read("shopco-customers");
  const paidOrders = orders.filter((order) => order.payment?.status === "Paid");
  return {
    products: products.length,
    orders: orders.length,
    customers: customers.length,
    revenue: paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)
  };
}
