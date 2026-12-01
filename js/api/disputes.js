const KEY = "shopco-disputes";
const ACTIVE_STATUSES = ["Open", "Under Review", "Waiting for Customer", "Evidence Submitted", "Investigating", "Escalated"];
export const DISPUTE_STATUSES = ["Open", "Under Review", "Waiting for Customer", "Evidence Submitted", "Investigating", "Escalated", "Resolved", "Rejected", "Closed"];

function read() {
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}
function save(records) { localStorage.setItem(KEY, JSON.stringify(records)); return records; }
function makeId() { return "DSP-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); }

export async function getDisputes() {
  return read().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createDispute(data) {
  if (!data?.orderId || !data?.reason) throw new Error("Select an order and provide a reason.");
  const orders = JSON.parse(localStorage.getItem("shopco-orders") || "[]");
  const order = orders.find((item) => item.id === data.orderId || item.orderNumber === data.orderId);
  if (!order) throw new Error("The selected order could not be found.");
  if (["Cancelled", "Failed"].includes(order.status)) throw new Error("A dispute cannot be opened for a cancelled or failed order.");
  const records = read();
  if (records.some((item) => item.orderId === order.id && ACTIVE_STATUSES.includes(item.status))) {
    throw new Error("An active dispute already exists for this order.");
  }
  const now = new Date().toISOString();
  const record = {
    ...data, id: makeId(), orderId: order.id, orderNumber: order.orderNumber,
    status: "Open", evidence: Array.isArray(data.evidence) ? data.evidence : [],
    messages: [{ sender: "customer", message: String(data.description || data.reason), at: now }],
    statusHistory: [{ status: "Open", at: now, actor: "customer" }],
    investigationNotes: [], resolution: null, createdAt: now, updatedAt: now
  };
  save([...records, record]);
  return record;
}

export async function updateDispute(id, changes = {}) {
  const records = read();
  const index = records.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Dispute not found.");
  if (changes.status && !DISPUTE_STATUSES.includes(changes.status)) throw new Error("Choose a valid dispute status.");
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

export async function addDisputeMessage(id, sender, message) {
  if (!String(message || "").trim()) throw new Error("Enter a message.");
  const records = read();
  const index = records.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Dispute not found.");
  const now = new Date().toISOString();
  records[index].messages = [...(records[index].messages || []), { sender, message: String(message).trim(), at: now }];
  records[index].updatedAt = now;
  save(records);
  return records[index];
}

export async function addDisputeEvidence(id, evidence, sender = "customer") {
  if (!evidence?.name) throw new Error("Evidence needs a file name.");
  const records = read();
  const index = records.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Dispute not found.");
  const now = new Date().toISOString();
  records[index].evidence = [...(records[index].evidence || []), { name: String(evidence.name), type: evidence.type || "unknown", size: Number(evidence.size || 0), sender, addedAt: now }];
  records[index].updatedAt = now;
  save(records);
  return records[index];
}
