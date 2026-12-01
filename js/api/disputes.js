const KEY = "shopco-disputes";

function read() {
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}

export async function getDisputes() { return read().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); }

export async function createDispute(data) {
  if (!data?.orderId || !data?.reason) throw new Error("Select an order and provide a reason.");
  const record = { ...data, id: "DSP-" + Date.now(), status: "Open", createdAt: new Date().toISOString() };
  localStorage.setItem(KEY, JSON.stringify([...read(), record]));
  return record;
}

export async function updateDispute(id, changes) {
  const updated = read().map((item) => item.id === id ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item);
  localStorage.setItem(KEY, JSON.stringify(updated));
  return updated.find((item) => item.id === id) || null;
}
