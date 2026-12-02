import { createNotification } from "./notificationService.js";

const ORDER_KEY = "shopco-orders";

export const ORDER_STATUSES = [
  "Pending", "Awaiting Payment", "Confirmed", "Processing", "Packed",
  "Shipped", "Out for Delivery", "Delivered", "Completed",
  "Cancellation Requested", "Cancelled", "Failed"
];

const STATUS_TRANSITIONS = {
  Pending: ["Awaiting Payment", "Confirmed", "Cancelled", "Failed"],
  "Awaiting Payment": ["Confirmed", "Cancelled", "Failed"],
  Confirmed: ["Processing", "Cancellation Requested", "Cancelled"],
  Processing: ["Packed", "Cancellation Requested"],
  Packed: ["Shipped", "Cancellation Requested"],
  Shipped: ["Out for Delivery"],
  "Out for Delivery": ["Delivered"],
  Delivered: ["Completed"],
  "Cancellation Requested": ["Cancelled", "Processing", "Packed"],
  Cancelled: [],
  Completed: [],
  Failed: ["Awaiting Payment"]
};

function readOrders() {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  localStorage.setItem(ORDER_KEY, JSON.stringify(orders));
  return orders;
}

function makeId(prefix) {
  return prefix + "-" + Date.now().toString(36).toUpperCase() + "-" +
    Math.random().toString(36).slice(2, 7).toUpperCase();
}

function notifyOrderStatus(order, status, message = "") {
  const slug = String(status || "Pending").replace(/\s+/g, "-");
  return createNotification({
    id: "order-" + order.id + "-" + slug,
    title: "Order " + (order.orderNumber || order.id),
    text: "Your order status is now " + status + (message ? " " + message : ""),
    type: "order",
    sourceId: order.id,
    date: order.updatedAt || new Date().toISOString()
  }).catch(() => null);
}

export async function getOrders() {
  return readOrders().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getOrderById(id) {
  return readOrders().find((order) => order.id === id || order.orderNumber === id) || null;
}

export async function createOrder(order) {
  if (!Array.isArray(order?.items) || !order.items.length) {
    throw new Error("Your cart is empty.");
  }

  const items = order.items.map((item) => {
    const quantity = Math.floor(Number(item.quantity || 1));
    const price = Number(item.price);
    if (!item.id || !Number.isFinite(price) || price < 0 || quantity < 1) {
      throw new Error("An item in your order has invalid product, price or quantity details.");
    }
    return {
      id: item.id,
      productId: item.id,
      name: String(item.name || "Product"),
      image: String(item.image || ""),
      sku: String(item.sku || ""),
      size: item.size || null,
      color: item.color || null,
      variantId: item.variantId || null,
      variation: { size: item.size || null, color: item.color || null, variantId: item.variantId || null },
      price,
      unitPrice: price,
      currency: item.currency || order.currency || "NGN",
      quantity,
      lineTotal: price * quantity
    };
  });

  const now = new Date().toISOString();
  const id = makeId("ORD");
  const record = {
    id,
    orderNumber: "SHOPCO-" + now.slice(0, 10).replaceAll("-", "") + "-" + id.slice(-5),
    customerId: order.customerId || null,
    customer: { ...(order.customer || {}) },
    items,
    subtotal: Number(order.subtotal || 0),
    discount: Number(order.discount || 0),
    couponCode: order.couponCode || null,
    shipping: {
      method: order.shipping?.method || order.delivery || "standard",
      cost: Number(order.shipping?.cost ?? order.deliveryFee ?? 0),
      address: { ...(order.shipping?.address || order.address || {}) },
      instructions: order.shipping?.instructions || order.instructions || ""
    },
    currency: order.currency || items[0].currency,
    total: Number(order.total || 0),
    payment: {
      method: order.payment?.method || order.paymentMethod || "card",
      status: "Pending",
      reference: null,
      provider: null,
      paidAt: null
    },
    status: "Awaiting Payment",
    statusHistory: [{ status: "Awaiting Payment", note: "Order created; payment has not been confirmed.", at: now, actor: "customer" }],
    tracking: { carrier: null, trackingNumber: null, url: null, events: [] },
    cancellation: { requested: false, reason: null, requestedAt: null },
    createdAt: now,
    updatedAt: now
  };

  if (!Number.isFinite(record.total) || record.total <= 0) {
    throw new Error("The order total must be greater than zero.");
  }

  saveOrders([...readOrders(), record]);
  await notifyOrderStatus(record, record.status, "We have received your order.");
  return record;
}

export async function updateOrderStatus(id, status, options = {}) {
  if (!ORDER_STATUSES.includes(status)) throw new Error("Choose a valid order status.");
  const orders = readOrders();
  const index = orders.findIndex((order) => order.id === id || order.orderNumber === id);
  if (index < 0) throw new Error("Order not found.");

  const order = orders[index];
  const allowed = STATUS_TRANSITIONS[order.status] || [];
  if (status !== order.status && !allowed.includes(status) && !options.force) {
    throw new Error("This order cannot move from " + order.status + " to " + status + ".");
  }

  const now = new Date().toISOString();
  orders[index] = {
    ...order,
    status,
    ...(status === "Delivered" ? { deliveredAt: now } : {}),
    updatedAt: now,
    statusHistory: [...(order.statusHistory || []), {
      status,
      note: String(options.note || ""),
      at: now,
      actor: options.actor || "admin"
    }]
  };
  saveOrders(orders);
  await notifyOrderStatus(orders[index], status);
  return orders[index];
}

export async function requestOrderCancellation(id, reason = "") {
  const order = await getOrderById(id);
  if (!order) throw new Error("Order not found.");
  if (!["Pending", "Awaiting Payment", "Confirmed", "Processing", "Packed"].includes(order.status)) {
    throw new Error("This order can no longer be cancelled online. Contact customer support for help.");
  }
  if (order.status === "Pending" || order.status === "Awaiting Payment") {
    return updateOrderStatus(id, "Cancelled", { actor: "customer", note: reason || "Customer cancelled before fulfilment." });
  }
  const orders = readOrders();
  const index = orders.findIndex((item) => item.id === order.id);
  const now = new Date().toISOString();
  orders[index] = {
    ...order,
    status: "Cancellation Requested",
    cancellation: { requested: true, reason: String(reason), requestedAt: now },
    updatedAt: now,
    statusHistory: [...(order.statusHistory || []), {
      status: "Cancellation Requested", note: String(reason), at: now, actor: "customer"
    }]
  };
  saveOrders(orders);
  await notifyOrderStatus(orders[index], "Cancellation Requested", "Your cancellation request has been received.");
  return orders[index];
}

export async function updateOrderTracking(id, tracking) {
  const orders = readOrders();
  const index = orders.findIndex((order) => order.id === id || order.orderNumber === id);
  if (index < 0) throw new Error("Order not found.");
  const now = new Date().toISOString();
  orders[index] = {
    ...orders[index],
    tracking: {
      ...(orders[index].tracking || {}),
      ...tracking,
      events: [...(orders[index].tracking?.events || []), {
        status: String(tracking.status || "Tracking updated"),
        location: String(tracking.location || ""),
        note: String(tracking.note || ""),
        at: now
      }]
    },
    updatedAt: now
  };
  saveOrders(orders);
  await notifyOrderStatus(orders[index], orders[index].status, "Tracking information has been updated.");
  return orders[index];
}

export async function recordPaymentConfirmation(id, payment = {}) {
  if (payment.verified !== true) {
    throw new Error("Payment must be verified by a trusted payment server before inventory can be deducted. Client-side confirmation is not sufficient.");
  }
  const orders = readOrders();
  const index = orders.findIndex((order) => order.id === id || order.orderNumber === id);
  if (index < 0) throw new Error("Order not found.");
  const order = orders[index];
  if (order.payment?.status === "Paid") throw new Error("This order is already marked as paid.");

  const products = JSON.parse(localStorage.getItem("shopco-products") || "[]");
  const updatedProducts = products.map((product) => ({ ...product, variants: Array.isArray(product.variants) ? product.variants.map((variant) => ({ ...variant })) : [] }));
  const movements = JSON.parse(localStorage.getItem("shopco-inventory-movements") || "[]");
  const now = new Date().toISOString();

  for (const item of order.items) {
    const product = updatedProducts.find((entry) => entry.id === (item.productId || item.id));
    if (!product) continue;
    const quantity = Number(item.quantity || 1);
    if (item.variantId && product.variants.length) {
      const variant = product.variants.find((entry) => entry.id === item.variantId);
      if (!variant || Number(variant.stock || 0) < quantity) {
        throw new Error("Insufficient stock for " + item.name + " (" + (item.size || item.color || "selected variation") + ").");
      }
      const before = Number(variant.stock || 0);
      variant.stock = before - quantity;
      movements.push({ id: makeId("MOV"), productId: product.id, productName: product.name, variantId: variant.id, type: "Sale", quantity, before, after: variant.stock, orderId: order.id, createdAt: now });
    } else {
      if (Number(product.stock || 0) < quantity) throw new Error("Insufficient stock for " + item.name + ".");
      const before = Number(product.stock || 0);
      product.stock = before - quantity;
      movements.push({ id: makeId("MOV"), productId: product.id, productName: product.name, type: "Sale", quantity, before, after: product.stock, orderId: order.id, createdAt: now });
    }
  }

  localStorage.setItem("shopco-products", JSON.stringify(updatedProducts));
  localStorage.setItem("shopco-inventory-movements", JSON.stringify(movements));
  orders[index] = {
    ...order,
    payment: { ...order.payment, ...payment, verified: true, status: "Paid", paidAt: now },
    status: "Confirmed",
    updatedAt: now,
    statusHistory: [...(order.statusHistory || []), {
      status: "Confirmed", note: "Payment verification recorded; inventory deducted.", at: now, actor: "system"
    }]
  };
  saveOrders(orders);
  await notifyOrderStatus(orders[index], "Confirmed", "Your payment has been verified.");
  return orders[index];
}
