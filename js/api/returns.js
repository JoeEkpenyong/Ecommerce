const KEY = "shopco-returns";
const ACTIVE_STATUSES = ["Requested", "Under Review", "Approved", "Awaiting Item", "Item Received", "Inspection", "Awaiting Customer", "Refund Pending"];
export const RETURN_STATUSES = ["Requested", "Under Review", "Approved", "Rejected", "Awaiting Item", "Item Received", "Inspection", "Refund Pending", "Completed", "Cancelled"];

function read() {
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}
function save(records) { localStorage.setItem(KEY, JSON.stringify(records)); return records; }
function makeId() { return "RET-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); }

export async function getReturns() {
  return read().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createReturn(data) {
  if (!data?.orderId || !data?.reason) throw new Error("Select an order and provide a return reason.");
  const orders = JSON.parse(localStorage.getItem("shopco-orders") || "[]");
  const order = orders.find((item) => item.id === data.orderId || item.orderNumber === data.orderId);
  if (!order) throw new Error("The selected order could not be found.");
  if (!["Delivered", "Completed"].includes(order.status)) throw new Error("A return can only be requested after delivery.");
  const deliveredAt = order.deliveredAt || order.statusHistory?.findLast?.((entry) => entry.status === "Delivered")?.at || order.updatedAt || order.createdAt;
  const days = (Date.now() - new Date(deliveredAt).getTime()) / 86400000;
  const policyDays = Math.max(1, Number(data.policyDays || 30));
  if (!Number.isFinite(days) || days > policyDays) throw new Error("The return window has expired.");
  const records = read();
  const active = records.some((item) => item.orderId === order.id && (item.productId || "") === (data.productId || "") && ACTIVE_STATUSES.includes(item.status));
  if (active) throw new Error("An active return request already exists for this order item.");
  const now = new Date().toISOString();
  const record = {
    ...data, id: makeId(), orderId: order.id, orderNumber: order.orderNumber,
    productId: data.productId || null, status: "Requested",
    evidence: Array.isArray(data.evidence) ? data.evidence : [],
    messages: [{ sender: "customer", message: String(data.description || data.reason), at: now }],
    statusHistory: [{ status: "Requested", at: now, actor: "customer" }],
    createdAt: now, updatedAt: now
  };
  save([...records, record]);
  return record;
}

export async function updateReturn(id, changes = {}) {
  const records = read();
  const index = records.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Return request not found.");
  if (changes.status && !RETURN_STATUSES.includes(changes.status)) throw new Error("Choose a valid return status.");
  const now = new Date().toISOString();
  const previous = records[index];
  records[index] = {
    ...previous, ...changes, updatedAt: now,
    statusHistory: changes.status && changes.status !== previous.status
      ? [...(previous.statusHistory || []), { status: changes.status, at: now, actor: changes.actor || "admin", note: changes.note || "" }]
      : previous.statusHistory || []
  };
  save(records);
  return records[index];
}

export async function addReturnMessage(id, sender, message) {
  if (!String(message || "").trim()) throw new Error("Enter a message.");
  const records = read();
  const index = records.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Return request not found.");
  const now = new Date().toISOString();
  records[index].messages = [...(records[index].messages || []), { sender, message: String(message).trim(), at: now }];
  records[index].updatedAt = now;
  save(records);
  return records[index];
}
