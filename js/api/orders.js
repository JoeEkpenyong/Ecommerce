const ORDER_KEY = "shopco-orders";

function readOrders() {
  try { const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]"); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}

export async function getOrders() { return readOrders().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); }

export async function getOrderById(id) { return readOrders().find((order) => order.id === id) || null; }

export async function createOrder(order) {
  if (!Array.isArray(order?.items) || !order.items.length) throw new Error("Your cart is empty.");
  const record = { ...order, id: order.id || "SC-" + Date.now(), status: "Pending", createdAt: new Date().toISOString(), total: Number(order.total || 0) };
  localStorage.setItem(ORDER_KEY, JSON.stringify([...readOrders(), record]));
  return record;
}

export async function updateOrderStatus(id, status) {
  const orders = readOrders();
  const updated = orders.map((order) => order.id === id ? { ...order, status, updatedAt: new Date().toISOString() } : order);
  localStorage.setItem(ORDER_KEY, JSON.stringify(updated));
  return updated.find((order) => order.id === id) || null;
}

export async function cancelOrder(id) { return updateOrderStatus(id, "Cancelled"); }
