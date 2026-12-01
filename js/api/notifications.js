const NOTIFICATION_KEY = "shopco-notifications";

function readNotifications() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTIFICATION_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function writeNotifications(records) {
  try {
    localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(records));
    window.dispatchEvent(new CustomEvent("notifications:updated", {
      detail: { unreadCount: records.filter((item) => !item.read).length }
    }));
    return records;
  } catch {
    throw new Error("Notifications could not be saved in this browser. Check available storage.");
  }
}

export async function getNotifications() {
  return readNotifications().sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

export async function createNotification({ id, title, text, type = "info", sourceId = null, date = new Date().toISOString() } = {}) {
  if (!title || !text) throw new Error("A notification title and message are required.");
  const records = readNotifications();
  const record = { id: id || "notice-" + Date.now().toString(36), title: String(title), text: String(text), type, sourceId, date, read: false };
  const index = records.findIndex((item) => item.id === record.id);
  if (index >= 0) records[index] = { ...records[index], ...record };
  else records.push(record);
  writeNotifications(records);
  return record;
}

export async function syncOrderNotifications(orders = []) {
  const records = readNotifications();
  const known = new Set(records.map((item) => item.id));
  const additions = (Array.isArray(orders) ? orders : []).map((order) => {
    const status = order.status || "Pending";
    return {
      id: "order-" + order.id + "-" + String(status).replace(/\\s+/g, "-"),
      title: "Order " + (order.orderNumber || order.id),
      text: "Your order status is now " + status + ".",
      type: "order",
      date: order.updatedAt || order.createdAt || new Date().toISOString(),
      read: false,
      sourceId: order.id
    };
  }).filter((item) => !known.has(item.id));
  if (additions.length) writeNotifications([...records, ...additions]);
  return getNotifications();
}

export async function markNotificationRead(id, read = true) {
  const records = readNotifications().map((item) => item.id === id
    ? { ...item, read: Boolean(read), readAt: read ? new Date().toISOString() : null }
    : item);
  writeNotifications(records);
  return records.find((item) => item.id === id) || null;
}

export async function markAllNotificationsRead(read = true) {
  return writeNotifications(readNotifications().map((item) => ({
    ...item,
    read: Boolean(read),
    readAt: read ? new Date().toISOString() : null
  })));
}

export async function getUnreadNotificationCount() {
  return readNotifications().filter((item) => !item.read).length;
}
