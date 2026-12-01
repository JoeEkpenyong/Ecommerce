// Shared storefront behaviour and local-demo account/admin page interactions.
const CART_STORAGE_KEY = "shopco-cart";

function readStorage(key, fallback = []) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function getCartItemCount() {
  const cart = readStorage(CART_STORAGE_KEY, []);
  if (!Array.isArray(cart)) return 0;
  return cart.reduce((total, item) => total + Math.max(1, Number(item.quantity || 1)), 0);
}

function updateCartCount() {
  const count = getCartItemCount();
  document.querySelectorAll("[data-cart-count]").forEach((badge) => {
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count === 0;
    badge.setAttribute("aria-label", count + (count === 1 ? " item in cart" : " items in cart"));
  });
}

function formatCurrency(amount, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount || 0));
  } catch {
    return String(amount || 0);
  }
}

function createTextElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text == null || text === "" ? "—" : String(text);
  if (className) element.className = className;
  return element;
}

function createStatus(status) {
  const badge = createTextElement("span", status || "Pending", "status-pill");
  badge.dataset.status = String(status || "pending").toLowerCase();
  return badge;
}

function createRecordRow(title, subtitle, meta, actions = []) {
  const row = document.createElement("article");
  row.className = "list-row";
  const details = document.createElement("div");
  details.append(createTextElement("strong", title));
  if (subtitle) details.append(createTextElement("p", subtitle));
  if (meta) details.append(createTextElement("small", meta));
  row.append(details);
  const tools = document.createElement("div");
  tools.style.display = "flex";
  tools.style.alignItems = "center";
  tools.style.flexWrap = "wrap";
  tools.style.gap = "8px";
  actions.forEach((action) => {
    if (action.type === "status") tools.append(createStatus(action.value));
    else {
      const button = createTextElement("button", action.label, "action-button");
      button.type = "button";
      button.addEventListener("click", action.onClick);
      tools.append(button);
    }
  });
  if (tools.childElementCount) row.append(tools);
  return row;
}

function renderList(container, records, emptyMessage, renderItem) {
  if (!container) return;
  container.replaceChildren();
  if (!records.length) {
    container.append(createTextElement("p", emptyMessage, "empty-state"));
    return;
  }
  records.forEach((record) => container.append(renderItem(record)));
}

function showPageMessage(message, isError = false) {
  const target = document.querySelector("#page-message");
  if (target) {
    target.textContent = message;
    target.style.color = isError ? "#a52d28" : "#236b38";
    target.setAttribute("role", isError ? "alert" : "status");
    target.setAttribute("aria-live", isError ? "assertive" : "polite");
  }
  if (message && typeof showToast === "function") {
    showToast(message, isError ? "error" : "success");
  }
}

function notifyLocal({ id, title, text, type = "info", sourceId = null }) {
  import("./api/notifications.js")
    .then(({ createNotification }) => createNotification({ id, title, text, type, sourceId }))
    .catch((error) => console.warn("Notification could not be created:", error));
}

async function loadSupabaseBrowserClient() {
  const config = await import("./config/supabase.js");
  if (!config.isSupabaseConfigured) return false;
  await config.getSupabaseClient();
  return true;
}

function seedDemoProducts() {
  if (localStorage.getItem("shopco-products")) return;
  writeStorage("shopco-products", [
    { id: "tape-tee", name: "T-shirt with Tape Details", price: 120, currency: "USD", category: "t-shirts", image: "../images/image%207.png", stock: 24, status: "active" },
    { id: "skinny-jeans", name: "Skinny Fit Jeans", price: 240, currency: "USD", category: "jeans", image: "../images/image%208.png", stock: 12, status: "active" },
    { id: "checkered-shirt", name: "Checkered Shirt", price: 180, currency: "USD", category: "shirts", image: "../images/image%209.png", stock: 18, status: "active" },
    { id: "striped-tee", name: "Sleeve Striped T-shirt", price: 130, currency: "USD", category: "t-shirts", image: "../images/image%2010.png", stock: 30, status: "active" }
  ]);
}

async function initAccountPage(root) {
  try {
    if (await loadSupabaseBrowserClient()) {
      const { getSession } = await import("./api/auth.js");
      const session = await getSession();
      if (!session) {
        const page = window.location.pathname.split("/").pop() || "dashboard.html";
        window.location.replace("../login.html?redirect=" + encodeURIComponent("account/" + page));
        return;
      }
    }
  } catch (error) {
    showPageMessage(error.message || "Your session could not be verified. Please sign in again.", true);
    return;
  }
  const page = root.dataset.page;
  const orders = readStorage("shopco-orders", []);
  const returns = readStorage("shopco-returns", []);
  const disputes = readStorage("shopco-disputes", []);
  const wishlist = readStorage("shopco-wishlist", []);

  if (page === "dashboard") {
    const stats = { orders: orders.length, returns: returns.filter((item) => !["Completed", "Rejected"].includes(item.status)).length, disputes: disputes.filter((item) => !["Resolved", "Closed"].includes(item.status)).length, wishlist: wishlist.length };
    Object.entries(stats).forEach(([key, value]) => {
      const target = root.querySelector('[data-stat="' + key + '"]');
      if (target) target.textContent = value;
    });
    renderList(root.querySelector("#record-list"), orders.slice().reverse().slice(0, 5), "You have not placed an order in this browser yet.", (order) => createRecordRow(order.id, order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "", formatCurrency(order.total, order.currency), [{ type: "status", value: order.status }]));
  }

  if (page === "profile") {
    let profile = readStorage("shopco-profile", {});
    const profileForm = root.querySelector("#account-form");
    try {
      if (await loadSupabaseBrowserClient()) {
        const { getProfile } = await import("./api/auth.js");
        profile = await getProfile() || profile;
      }
    } catch (error) {
      showPageMessage(error.message || "Your profile could not be loaded from your account.", true);
    }

    ["name", "email", "phone", "city"].forEach((field) => {
      const input = profileForm?.querySelector('[name="' + field + '"]');
      if (input && profile[field]) input.value = profile[field];
    });

    profileForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        if (await loadSupabaseBrowserClient()) {
          const { updateProfile } = await import("./api/auth.js");
          const updated = await updateProfile({ name: values.name, phone: values.phone, city: values.city });
          writeStorage("shopco-profile", updated);
          showPageMessage("Your account profile has been updated.");
        } else {
          const currentProfile = readStorage("shopco-profile", {});
          writeStorage("shopco-profile", { ...currentProfile, ...values, updatedAt: new Date().toISOString() });
          showPageMessage("Your contact details have been saved in this browser demo.");
        }
      } catch (error) {
        showPageMessage(error.message || "Your profile could not be saved. Please try again.", true);
      }
    });

    const ADDRESS_KEY = "shopco-addresses";
    const addressList = root.querySelector("#address-list");
    const addressForm = root.querySelector("#address-form");
    const addressMessage = root.querySelector("#address-message");

    const showAddressMessage = (message, isError = false) => {
      if (!addressMessage) return;
      addressMessage.textContent = message;
      addressMessage.style.color = isError ? "#a52d28" : "#236b38";
    };

    const drawAddresses = () => {
      const addresses = readStorage(ADDRESS_KEY, []);
      if (!addressList) return;
      addressList.replaceChildren();

      if (!addresses.length) {
        addressList.append(createTextElement("p", "You have not saved a delivery address yet.", "empty-state"));
        return;
      }

      addresses.forEach((address) => {
        const card = document.createElement("article");
        card.className = "address-card";
        const details = document.createElement("div");
        details.className = "address-card__details";
        const heading = document.createElement("div");
        heading.className = "address-card__heading";
        heading.append(createTextElement("strong", address.recipient));
        if (address.isDefault) heading.append(createTextElement("span", "Default address", "address-default-badge"));
        details.append(heading);
        details.append(createTextElement("p", address.phone));
        details.append(createTextElement("p", [address.line1, address.line2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(", ")));

        const actions = document.createElement("div");
        actions.className = "address-card__actions";
        if (!address.isDefault) {
          const makeDefault = createTextElement("button", "Make default", "action-button");
          makeDefault.type = "button";
          makeDefault.addEventListener("click", () => {
            const updated = readStorage(ADDRESS_KEY, []).map((item) => ({ ...item, isDefault: item.id === address.id }));
            writeStorage(ADDRESS_KEY, updated);
            showAddressMessage("Default delivery address updated.");
            drawAddresses();
          });
          actions.append(makeDefault);
        }
        const edit = createTextElement("button", "Edit", "action-button");
        edit.type = "button";
        edit.addEventListener("click", () => {
          const changes = {};
          for (const [field, label] of [["recipient", "Recipient name"], ["phone", "Phone number"], ["line1", "Street address"], ["line2", "Apartment / landmark"], ["city", "City"], ["state", "State / region"], ["postalCode", "Postal code"], ["country", "Country"]]) {
            const value = window.prompt(label + ":", address[field] || "");
            if (value === null) return;
            changes[field] = value.trim();
          }
          if (!changes.recipient || !changes.phone || !changes.line1 || !changes.city || !changes.state || !changes.country) {
            showAddressMessage("Please complete all required address fields.", true);
            return;
          }
          const updated = readStorage(ADDRESS_KEY, []).map((item) => item.id === address.id ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item);
          writeStorage(ADDRESS_KEY, updated);
          showAddressMessage("Delivery address updated.");
          drawAddresses();
        });
        actions.append(edit);
        const remove = createTextElement("button", "Remove", "action-button address-remove");
        remove.type = "button";
        remove.addEventListener("click", () => {
          const remaining = readStorage(ADDRESS_KEY, []).filter((item) => item.id !== address.id);
          if (address.isDefault && remaining.length) remaining[0].isDefault = true;
          writeStorage(ADDRESS_KEY, remaining);
          showAddressMessage("Delivery address removed.");
          drawAddresses();
        });
        actions.append(remove);
        card.append(details, actions);
        addressList.append(card);
      });
    };

    addressForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const addresses = readStorage(ADDRESS_KEY, []);
      const shouldBeDefault = values.isDefault === "on" || addresses.length === 0;
      const nextAddress = {
        id: "ADDR-" + Date.now(),
        recipient: values.recipient.trim(),
        phone: values.phone.trim(),
        line1: values.line1.trim(),
        line2: values.line2.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        postalCode: values.postalCode.trim(),
        country: values.country.trim(),
        isDefault: shouldBeDefault,
        createdAt: new Date().toISOString()
      };
      const updatedAddresses = [...addresses, nextAddress].map((item) => ({
        ...item,
        isDefault: shouldBeDefault ? item.id === nextAddress.id : Boolean(item.isDefault)
      }));
      writeStorage(ADDRESS_KEY, updatedAddresses);
      event.currentTarget.reset();
      showAddressMessage("Delivery address saved in this browser.");
      drawAddresses();
    });

    drawAddresses();
  }

  if (page === "orders") {
    renderList(root.querySelector("#record-list"), orders.slice().reverse(), "No orders have been recorded in this browser yet.", (order) => createRecordRow(order.id, (order.items || []).map((item) => item.name + " × " + item.quantity).join(", "), formatCurrency(order.total, order.currency), [{ type: "status", value: order.status }, { label: "View details", onClick: () => { window.location.href = "order-details.html?id=" + encodeURIComponent(order.id); } }]));
  }

  if (page === "wishlist") {
    renderList(root.querySelector("#record-list"), wishlist, "Your wishlist is empty. Save a product from its product page to see it here.", (item) => createRecordRow(item.name, [item.colour, item.size].filter(Boolean).join(" · "), formatCurrency(item.price, item.currency), [{ label: "Remove", onClick: () => {
      writeStorage("shopco-wishlist", wishlist.filter((saved) => saved.id !== item.id));
      window.location.reload();
    } }]));
  }

  if (page === "returns" || page === "disputes") {
    const key = page === "returns" ? "shopco-returns" : "shopco-disputes";
    const drawRequests = () => {
      const items = readStorage(key, []);
      renderList(root.querySelector("#record-list"), items.slice().reverse(), "No " + page + " have been submitted yet.", (item) => {
        const actions = [{ type: "status", value: item.status }];
        if (page === "disputes" && (item.evidenceRequests || []).some((request) => request.status === "Awaiting customer")) {
          actions.push({ label: "Submit requested evidence", onClick: () => {
            const response = window.prompt("Enter the evidence or explanation requested by support:");
            if (response === null || !response.trim()) return;
            const evidenceResponses = [...(item.evidenceResponses || []), { message: response.trim(), submittedAt: new Date().toISOString() }];
            const updated = items.map((record) => record.id === item.id ? { ...record, evidenceResponses, status: "Evidence submitted", updatedAt: new Date().toISOString() } : record);
            writeStorage(key, updated);
            drawRequests();
          } });
        }
        const evidenceText = page === "disputes" ? (item.evidenceRequests || []).map((request) => "Support requested: " + request.message).join(" · ") : "";
        return createRecordRow(item.id, "Order " + item.orderId + " · " + item.reason, [item.details, evidenceText].filter(Boolean).join(" · "), actions);
      });
    };
    drawRequests();
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const record = { ...values, id: (page === "returns" ? "RET-" : "DSP-") + Date.now(), status: page === "returns" ? "Requested" : "Open", evidenceRequests: [], evidenceResponses: [], createdAt: new Date().toISOString() };
      writeStorage(key, [...readStorage(key, []), record]);
      notifyLocal({
        id: page + "-submitted-" + record.id,
        title: page === "returns" ? "Return request received" : "Dispute submitted",
        text: "We have recorded your " + (page === "returns" ? "return request" : "dispute") + " for order " + (record.orderId || "—") + ".",
        type: page,
        sourceId: record.id
      });
      showPageMessage("Your " + (page === "returns" ? "return request" : "dispute") + " has been saved in this browser.");
      event.currentTarget.reset();
      drawRequests();
    });
  }

  if (page === "notifications") {
    const list = root.querySelector("#record-list");
    const heading = root.querySelector(".account-content h2");
    const renderNotifications = (notices, markNotificationRead) => {
      const unreadCount = notices.filter((notice) => !notice.read).length;
      if (heading) heading.textContent = "Recent activity (" + unreadCount + " unread)";
      renderList(list, notices, "No notifications yet. Order updates will appear here when available.", (notice) =>
        createRecordRow(
          notice.title,
          notice.text,
          (notice.date ? new Date(notice.date).toLocaleString() : "") + (notice.read ? " · Read" : " · Unread"),
          [{
            label: notice.read ? "Mark unread" : "Mark as read",
            onClick: async () => {
              try {
                await markNotificationRead(notice.id, !notice.read);
                const module = await import("./api/notifications.js");
                renderNotifications(await module.getNotifications(), module.markNotificationRead);
              } catch (error) {
                showPageMessage(error.message || "Unable to update notification.", true);
              }
            }
          }]
        )
      );
    };
    import("./api/notifications.js")
      .then(async (module) => {
        const notices = await module.syncOrderNotifications(orders);
        renderNotifications(notices, module.markNotificationRead);
      })
      .catch((error) => {
        renderList(list, [], "Notifications could not be loaded. Please refresh the page.");
        showPageMessage(error.message || "Unable to load notifications.", true);
      });
  }

  if (page === "order-details") {
    const showOrder = (id) => {
      const order = readStorage("shopco-orders", []).find((item) => item.id === id);
      const target = root.querySelector("#record-list");
      if (!order) return renderList(target, [], "No matching order was found.");
      renderList(target, [order], "", (record) => {
        const card = document.createElement("article");
        card.className = "panel";
        card.append(createTextElement("h3", record.id), createStatus(record.status));
        card.append(createTextElement("p", "Placed: " + new Date(record.createdAt).toLocaleString()));
        (record.items || []).forEach((item) => card.append(createTextElement("p", item.name + " · " + item.quantity + " × " + formatCurrency(item.price, item.currency))));
        card.append(createTextElement("strong", "Total: " + formatCurrency(record.total, record.currency)));
        if (record.shipping) card.append(createTextElement("p", "Shipping: " + [record.shipping.carrier, record.shipping.trackingNumber, record.shipping.address].filter(Boolean).join(" · ")));
        return card;
      });
    };
    root.querySelector("#lookup-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      showOrder(String(new FormData(event.currentTarget).get("orderId") || "").trim());
    });
    const requestedId = new URLSearchParams(window.location.search).get("id");
    if (requestedId) showOrder(requestedId);
  }

  root.querySelector("#account-signout")?.addEventListener("click", async () => {
    try {
      await loadSupabaseBrowserClient();
      const { signOut } = await import("./api/auth.js");
      await signOut();
      window.location.href = "../login.html";
    } catch (error) {
      showPageMessage(error.message || "Unable to sign out.", true);
    }
  });
}

async function initAdminPage(root) {
  try {
    if (await loadSupabaseBrowserClient()) {
      const { requireAdminSession } = await import("./api/admin.js");
      await requireAdminSession();
    }
  } catch (error) {
    const isPermissionError = /administrator permission/i.test(error.message || "");
    if (isPermissionError) {
      window.location.replace("../index.html?access=denied");
    } else {
      const page = window.location.pathname.split("/").pop() || "dashboard.html";
      window.location.replace("../login.html?redirect=" + encodeURIComponent("admin/" + page));
    }
    return;
  }
  seedDemoProducts();
  const page = root.dataset.page;
  const get = (key, fallback = []) => readStorage(key, fallback);
  const set = (key, value) => writeStorage(key, value);
  const container = root.querySelector("#record-list");
  const makeId = (prefix) => prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
  const promptValue = (label, current = "") => window.prompt(label, current == null ? "" : String(current));
  const updateRecord = (key, id, changes) => set(key, get(key).map((record) => record.id === id ? { ...record, ...changes, updatedAt: new Date().toISOString() } : record));

  if (page === "dashboard") {
    const products = get("shopco-products");
    const orders = get("shopco-orders");
    const customers = get("shopco-customers");
    const payments = get("shopco-payments");
    const paidOrders = orders.filter((order) => order.payment?.status === "Paid" && !["Cancelled", "Refunded"].includes(order.status));
    const returns = get("shopco-returns");
    const disputes = get("shopco-disputes");
    const refunds = get("shopco-refunds");
    const reviews = get("shopco-reviews");
    const values = {
      products: products.length,
      orders: orders.length,
      customers: customers.length,
      revenue: formatCurrency(paidOrders.reduce((sum, item) => sum + Number(item.total || 0), 0))
    };
    Object.entries(values).forEach(([key, value]) => {
      const target = root.querySelector('[data-stat="' + key + '"]');
      if (target) target.textContent = value;
    });
    const extraStats = root.querySelector("#admin-extra-stats");
    if (extraStats) {
      extraStats.replaceChildren(
        createRecordRow("Payment records", String(payments.length), "Recorded locally"),
        createRecordRow("Orders awaiting fulfilment", String(orders.filter((item) => ["Pending", "Processing"].includes(item.status)).length), "Based on saved order statuses"),
        createRecordRow("Low-stock products", String(products.filter((item) => Number(item.stock || 0) <= 5).length), "Five units or fewer"),
        createRecordRow("Pending returns", String(returns.filter((item) => !["Completed", "Rejected"].includes(item.status)).length), "Requires review"),
        createRecordRow("Open disputes", String(disputes.filter((item) => !["Resolved", "Closed"].includes(item.status)).length), "Requires attention"),
        createRecordRow("Pending refunds", String(refunds.filter((item) => !["Processed", "Rejected"].includes(item.status)).length), "Not a payment transfer"),
        createRecordRow("Reviews awaiting moderation", String(reviews.filter((item) => item.status === "Pending").length), "Customer feedback"),
        createRecordRow("Delivered / completed orders", String(orders.filter((item) => ["Delivered", "Completed"].includes(item.status)).length), "Fulfilment performance"),
        createRecordRow("Cancelled / failed orders", String(orders.filter((item) => ["Cancelled", "Failed"].includes(item.status)).length), "Order exceptions"),
        createRecordRow("Average paid order value", formatCurrency(paidOrders.length ? paidOrders.reduce((sum, item) => sum + Number(item.total || 0), 0) / paidOrders.length : 0), "Based on locally recorded paid orders")
      );

      const bestSellers = new Map();
      orders.forEach((order) => (order.items || []).forEach((item) => {
        const current = bestSellers.get(item.productId || item.id) || { name: item.name, quantity: 0 };
        current.quantity += Number(item.quantity || 1);
        bestSellers.set(item.productId || item.id, current);
      }));
      const topProducts = [...bestSellers.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
      if (topProducts.length) {
        extraStats.append(createTextElement("h3", "Best-selling products"));
        topProducts.forEach((item, index) => extraStats.append(createRecordRow((index + 1) + ". " + item.name, item.quantity + " units ordered", "Based on recorded local orders")));
      }
    }
    renderList(container, orders.slice().reverse().slice(0, 6), "No orders have been placed in this browser demo.", (order) => createRecordRow(order.id, order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "", formatCurrency(order.total, order.currency), [{ type: "status", value: order.status || "Pending" }]));

    const enquiryList = root.querySelector("#support-enquiry-list");
    const drawEnquiries = () => {
      const enquiries = get("shopco-enquiries").slice().reverse();
      renderList(enquiryList, enquiries, "No customer enquiries have been submitted yet.", (enquiry) => {
        const actions = [
          { type: "status", value: enquiry.status || "New" },
          { label: "Reply / add note", onClick: () => {
            const reply = promptValue("Write a support reply or internal note:", "");
            if (reply === null || !reply.trim()) return;
            const replies = [...(enquiry.replies || []), { message: reply.trim(), createdAt: new Date().toISOString(), staff: "Support staff" }];
            updateRecord("shopco-enquiries", enquiry.id, { replies, status: "In progress" });
            drawEnquiries();
          } },
          { label: "Update status", onClick: () => {
            const status = promptValue("Status (New, In progress, Waiting for customer, Resolved, Closed):", enquiry.status || "New");
            if (status) { updateRecord("shopco-enquiries", enquiry.id, { status: status.trim() }); drawEnquiries(); }
          } }
        ];
        const latestReply = (enquiry.replies || []).slice(-1)[0];
        return createRecordRow(enquiry.name + " · " + enquiry.subject, enquiry.message, enquiry.email + " · " + (enquiry.createdAt ? new Date(enquiry.createdAt).toLocaleString() : "") + (latestReply ? " · Latest note: " + latestReply.message : ""), actions);
      });
    };
    drawEnquiries();
  }

  if (["products", "inventory"].includes(page)) {
    const draw = () => {
      const query = (root.querySelector("#record-search")?.value || "").toLowerCase();
      const products = get("shopco-products").filter((item) => JSON.stringify(item).toLowerCase().includes(query));
      renderList(container, products, "No products found.", (product) => createRecordRow(
        product.name,
        product.category + " · " + formatCurrency(product.price, product.currency),
        "Stock: " + Number(product.stock || 0) + " · " + (product.status || "active"),
        [
          { label: "− Stock", onClick: () => {
            const current = Number(product.stock || 0);
            if (current < 1) { window.alert("Stock cannot be reduced below zero."); return; }
            const quantity = Math.max(1, Math.floor(Number(promptValue("Quantity to remove:", "1")) || 0));
            if (!quantity || quantity > current) { window.alert("Enter a quantity between 1 and the available stock."); return; }
            const nextStock = current - quantity;
            updateRecord("shopco-products", product.id, { stock: nextStock });
            set("shopco-inventory-movements", [...get("shopco-inventory-movements"), { id: makeId("MOV"), productId: product.id, productName: product.name, type: "Adjustment out", quantity, before: current, after: nextStock, note: "Manual admin adjustment", createdAt: new Date().toISOString() }]);
            draw();
          } },
          { label: "+ Stock", onClick: () => {
            const current = Number(product.stock || 0);
            const quantity = Math.max(1, Math.floor(Number(promptValue("Quantity to add:", "1")) || 0));
            if (!quantity) return;
            const nextStock = current + quantity;
            updateRecord("shopco-products", product.id, { stock: nextStock });
            set("shopco-inventory-movements", [...get("shopco-inventory-movements"), { id: makeId("MOV"), productId: product.id, productName: product.name, type: "Adjustment in", quantity, before: current, after: nextStock, note: "Manual admin adjustment", createdAt: new Date().toISOString() }]);
            draw();
          } },
          { label: "Edit", onClick: () => {
            const name = promptValue("Product name:", product.name);
            if (name === null || !name.trim()) return;
            const price = promptValue("Price:", product.price);
            if (price === null || !Number.isFinite(Number(price)) || Number(price) < 0) return;
            const category = promptValue("Category:", product.category);
            if (category === null) return;
            updateRecord("shopco-products", product.id, { name: name.trim(), price: Number(price), category: category.trim() });
            draw();
          } },
          { label: product.status === "archived" ? "Restore" : "Archive", onClick: () => { updateRecord("shopco-products", product.id, { status: product.status === "archived" ? "active" : "archived" }); draw(); } },
          { label: "Delete", onClick: () => { if (window.confirm("Permanently remove " + product.name + " from this browser demo?")) { set("shopco-products", get("shopco-products").filter((item) => item.id !== product.id)); draw(); } } }
        ]
      ));
      if (page === "inventory") {
        const movementTarget = root.querySelector("#inventory-movement-list");
        const movements = get("shopco-inventory-movements").slice().reverse();
        if (movementTarget) renderList(movementTarget, movements, "No stock movements have been recorded yet.", (movement) =>
          createRecordRow(movement.productName || movement.productId, movement.type + " · " + movement.quantity + " unit(s)", "Stock " + movement.before + " → " + movement.after + " · " + new Date(movement.createdAt).toLocaleString())
        );
      }
    };
    draw();
    root.querySelector("#record-search")?.addEventListener("input", draw);
  }

  if (page === "product-form") {
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const products = get("shopco-products");
      const product = { ...values, id: makeId("product"), price: Number(values.price), stock: Number(values.stock || 0), currency: "USD", status: "active", createdAt: new Date().toISOString() };
      set("shopco-products", [...products, product]);
      showPageMessage("Product saved in this browser demo.");
      event.currentTarget.reset();
    });
  }

  if (page === "categories" || page === "coupons") {
    const key = page === "categories" ? "shopco-categories" : "shopco-coupons";
    const defaults = page === "categories" ? [{ id: "t-shirts", name: "T-shirts" }, { id: "shirts", name: "Shirts" }, { id: "jeans", name: "Jeans" }, { id: "shorts", name: "Shorts" }] : [];
    if (!localStorage.getItem(key)) set(key, defaults);
    const draw = () => renderList(container, get(key), "No " + page + " have been created.", (item) => createRecordRow(
      item.name,
      page === "coupons"
        ? (item.type === "fixed" ? formatCurrency(item.discount, item.currency || "NGN") : Number(item.discount || 0) + "%") +
          " off · Min " + formatCurrency(item.minimumOrder || 0, item.currency || "NGN") +
          " · Uses " + Number(item.usageCount || 0) + "/" + (Number(item.usageLimit || 0) || "∞")
        : (item.description || "Product category"),
      (item.active === false ? "Inactive" : "Active") + " · " + item.id +
        (item.expiresAt ? " · Expires " + item.expiresAt : ""),
      [
        ...(page === "categories" ? [{ label: "Edit", onClick: () => {
          const name = promptValue("Category name:", item.name);
          if (name === null || !name.trim()) return;
          const description = promptValue("Category description:", item.description || "");
          if (description === null) return;
          updateRecord(key, item.id, { name: name.trim(), description });
          draw();
        } }] : page === "coupons" ? [{ label: "Edit discount", onClick: () => {
          const discount = promptValue("Discount value:", item.discount);
          if (discount === null || !Number.isFinite(Number(discount)) || Number(discount) <= 0 || (item.type === "percentage" && Number(discount) > 100)) return;
          const minimumOrder = promptValue("Minimum order value:", item.minimumOrder || 0);
          if (minimumOrder === null || !Number.isFinite(Number(minimumOrder)) || Number(minimumOrder) < 0) return;
          updateRecord(key, item.id, { discount: Number(discount), minimumOrder: Number(minimumOrder) });
          draw();
        } }] : []),
        { label: item.active === false ? "Activate" : "Deactivate", onClick: () => { updateRecord(key, item.id, { active: item.active === false }); draw(); } },
        { label: "Delete", onClick: () => { if (window.confirm("Delete " + item.name + "?")) { set(key, get(key).filter((saved) => saved.id !== item.id)); draw(); } } }
      ]
    ));
    draw();
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      if (page === "coupons") {
        const discountValue = Number(values.discount);
        const minimumOrder = Number(values.minimumOrder || 0);
        const usageLimit = Number(values.usageLimit || 0);
        if (!values.name.trim() || !Number.isFinite(discountValue) || discountValue <= 0 ||
            (values.type === "percentage" && discountValue > 100) ||
            !Number.isFinite(minimumOrder) || minimumOrder < 0 ||
            !Number.isInteger(usageLimit) || usageLimit < 0) {
          showPageMessage("Enter a valid code, discount, minimum order and usage limit.", true);
          return;
        }
        if (values.startsAt && values.expiresAt && values.expiresAt < values.startsAt) {
          showPageMessage("The expiry date must be on or after the start date.", true);
          return;
        }
        if (get(key).some((coupon) => coupon.name.toUpperCase() === values.name.trim().toUpperCase())) {
          showPageMessage("That coupon code already exists.", true);
          return;
        }
      }
      const item = { ...values, name: page === "coupons" ? values.name.trim().toUpperCase() : values.name.trim(), id: makeId(page === "coupons" ? "coupon" : "category"), active: true, usageCount: 0, createdAt: new Date().toISOString() };
      if (page === "coupons") {
        item.discount = Number(values.discount);
        item.minimumOrder = Number(values.minimumOrder || 0);
        item.maximumDiscount = values.maximumDiscount === "" ? null : Number(values.maximumDiscount);
        item.usageLimit = Number(values.usageLimit || 0);
      }
      set(key, [...get(key), item]);
      showPageMessage((page === "coupons" ? "Coupon" : "Category") + " saved in this browser demo.");
      event.currentTarget.reset();
      draw();
    });
  }

  if (["orders", "customers", "reviews", "refunds", "returns", "disputes"].includes(page)) {
    const keyMap = { orders: "shopco-orders", customers: "shopco-customers", reviews: "shopco-reviews", refunds: "shopco-refunds", returns: "shopco-returns", disputes: "shopco-disputes" };
    const key = keyMap[page];
    const draw = () => {
      const query = (root.querySelector("#record-search")?.value || "").toLowerCase();
      const status = root.querySelector("#status-filter")?.value || "";
      const records = get(key).filter((item) => JSON.stringify(item).toLowerCase().includes(query) && (!status || item.status === status));
      renderList(container, records.slice().reverse(), "No " + page + " records are available in this browser.", (item) => {
        const id = item.id || item.email || item.name || "Record";
        const title = page === "orders" ? id : (item.name || item.email || id);
        const subtitle = page === "orders"
          ? (item.items || []).map((entry) => entry.name + " × " + Number(entry.quantity || 1)).join(", ")
          : page === "reviews"
            ? (item.productName || "Product") + " · " + Number(item.rating || 0) + "/5 · " + (item.verifiedPurchase ? "Verified purchase" : "Unverified") + " · " + (item.comment || "")
            : (item.orderId ? "Order " + item.orderId + " · " : "") + (item.reason || item.email || item.description || item.comment || "");
        const actions = [];
        if (item.status) actions.push({ type: "status", value: item.status });
        if (page === "orders") {
          actions.push({ label: "Update status", onClick: () => {
            const statuses = ["Pending", "Awaiting Payment", "Confirmed", "Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Completed", "Cancellation Requested", "Cancelled", "Failed"];
            const next = promptValue("Choose a status:\\n" + statuses.join(", "), item.status || "Awaiting Payment");
            if (!next || !statuses.includes(next.trim())) { if (next) window.alert("That is not a valid order status."); return; }
            const now = new Date().toISOString();
            const history = [...(item.statusHistory || []), { status: next.trim(), note: "Status updated by administrator.", at: now, actor: "admin" }];
            updateRecord(key, item.id, { status: next.trim(), statusHistory: history, updatedAt: now });
            notifyLocal({
              id: "admin-order-" + item.id + "-" + next.trim().toLowerCase().replace(/\s+/g, "-"),
              title: "Order status updated",
              text: "Order " + (item.orderNumber || item.id) + " is now " + next.trim() + ".",
              type: "order",
              sourceId: item.id
            });
            draw();
          } });
          actions.push({ label: "Shipping details", onClick: () => {
            const carrier = promptValue("Delivery carrier:", item.shipping?.carrier || "");
            if (carrier === null) return;
            const tracking = promptValue("Tracking number:", item.shipping?.trackingNumber || "");
            if (tracking === null) return;
            const address = promptValue("Delivery address:", item.shipping?.address || item.address || "");
            if (address === null) return;
            const now = new Date().toISOString();
            const trackingEvent = {
              status: tracking ? "Tracking information added" : "Shipping details updated",
              location: "",
              note: [carrier, tracking ? "Tracking number: " + tracking : "", address].filter(Boolean).join(" · "),
              at: now
            };
            updateRecord(key, item.id, {
              shipping: { ...(item.shipping || {}), carrier, trackingNumber: tracking, address, updatedAt: now },
              tracking: { ...(item.tracking || {}), carrier, trackingNumber: tracking, events: [...(item.tracking?.events || []), trackingEvent] }
            });
            draw();
          } });
        } else if (page === "refunds") {
          actions.push({ label: "Process eligible refund", onClick: () => {
            const order = get("shopco-orders").find((entry) => entry.id === item.orderId);
            const alreadyRefunded = item.status === "Refunded" || item.status === "Processed";
            if (alreadyRefunded) { window.alert("This refund is already marked as processed."); return; }
            if (!order || ["Cancelled", "Refunded"].includes(order.status)) { window.alert("This request is not eligible based on the local order record."); return; }
            if (!window.confirm("Mark this refund as processed in the demo? No money will be transferred.")) return;
            updateRecord(key, item.id, { status: "Processed", processedAt: new Date().toISOString(), demoOnly: true });
            notifyLocal({ id: "refund-processed-" + item.id, title: "Refund request updated", text: "Your refund request for order " + item.orderId + " has been marked as processed in the demo.", type: "refund", sourceId: item.id });
            draw();
          } });
        } else if (page === "reviews") {
          actions.push({ label: "Approve", onClick: () => { updateRecord(key, item.id, { status: "Approved", visible: true }); draw(); } });
          actions.push({ label: "Reject", onClick: () => { updateRecord(key, item.id, { status: "Rejected", visible: false }); draw(); } });
        } else if (["returns", "disputes"].includes(page)) {
          actions.push({ label: "Update status", onClick: () => {
            const next = promptValue("New status:", item.status || "Pending");
            if (next) {
              updateRecord(key, item.id, { status: next.trim(), updatedAt: new Date().toISOString() });
              notifyLocal({ id: page + "-status-" + item.id + "-" + next.trim().toLowerCase().replace(/\s+/g, "-"), title: page === "returns" ? "Return request updated" : "Dispute updated", text: "Your " + (page === "returns" ? "return request" : "dispute") + " is now " + next.trim() + ".", type: page, sourceId: item.id });
              draw();
            }
          } });
          if (page === "disputes") actions.push({ label: "Request evidence", onClick: () => {
            const request = promptValue("Describe the additional evidence needed from the customer:", "");
            if (request === null || !request.trim()) return;
            const evidenceRequests = [...(item.evidenceRequests || []), { message: request.trim(), requestedAt: new Date().toISOString(), status: "Awaiting customer" }];
            updateRecord(key, item.id, { evidenceRequests, status: "Waiting for customer", updatedAt: new Date().toISOString() });
            notifyLocal({ id: "dispute-evidence-" + item.id + "-" + evidenceRequests.length, title: "Additional evidence requested", text: "Support has requested more information for dispute " + item.id + ".", type: "dispute", sourceId: item.id });
            draw();
          } });
          if (page === "disputes" && (item.evidenceResponses || []).length) actions.push({ label: "Review customer evidence", onClick: () => {
            const responses = item.evidenceResponses.map((response, index) => (index + 1) + ". " + response.message + " (" + new Date(response.submittedAt).toLocaleString() + ")").join("\n\n");
            window.alert(responses || "No customer evidence has been submitted.");
          } });
          if (page === "disputes") actions.push({ label: "Add resolution note", onClick: () => {
            const note = promptValue("Resolution / review note:", item.resolutionNote || "");
            if (note !== null) { updateRecord(key, item.id, { resolutionNote: note }); draw(); }
          } });
        } else if (page === "customers") {
          actions.push({ label: "Add admin note", onClick: () => {
            const note = promptValue("Customer note:", item.adminNote || "");
            if (note !== null) { updateRecord(key, item.id, { adminNote: note }); draw(); }
          } });
          actions.push({ label: item.active === false ? "Reactivate" : "Deactivate", onClick: () => { updateRecord(key, item.id, { active: item.active === false }); draw(); } });
        }
        const meta = page === "orders"
          ? formatCurrency(item.total, item.currency) + (item.shipping?.trackingNumber ? " · Tracking: " + item.shipping.trackingNumber : "")
          : (item.createdAt ? new Date(item.createdAt).toLocaleString() : "");
        return createRecordRow(title, subtitle, meta, actions);
      });
    };
    draw();
    root.querySelector("#record-search")?.addEventListener("input", draw);
    root.querySelector("#status-filter")?.addEventListener("change", draw);
  }

  if (page === "order-details" || page === "dispute-details") {
    root.querySelector("#lookup-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const id = String(new FormData(event.currentTarget).get("recordId") || "").trim();
      const records = get(page === "order-details" ? "shopco-orders" : "shopco-disputes");
      const record = records.find((item) => item.id === id);
      renderList(container, record ? [record] : [], "No matching record found.", (item) => {
        const detail = document.createElement("pre");
        detail.className = "record-detail";
        detail.textContent = JSON.stringify(item, null, 2);
        const wrapper = document.createElement("article");
        wrapper.className = "list-row";
        wrapper.append(detail);
        return wrapper;
      });
    });
  }

  if (page === "content" || page === "settings") {
    const key = page === "content" ? "shopco-content" : "shopco-settings";
    const saved = readStorage(key, {});
    const title = root.querySelector('[name="title"]');
    const value = root.querySelector('[name="value"]');
    Object.entries(saved).forEach(([field, fieldValue]) => {
      const input = root.querySelector('[name="' + field + '"]');
      if (input && fieldValue != null) input.value = fieldValue;
    });
    const draw = () => renderList(container, saved.title || saved.value ? [saved] : [], "No saved settings yet.", (item) => createRecordRow(item.title, item.value, [item.image, item.link, item.currency, item.timezone].filter(Boolean).join(" · ") || item.updatedAt || ""));
    draw();
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const record = { ...values, updatedAt: new Date().toISOString() };
      writeStorage(key, record);
      showPageMessage("Changes saved in this browser demo.");
      renderList(container, [record], "", (item) => createRecordRow(item.title, item.value, item.updatedAt));
    });
  }

  if (page === "settings") {
    const adminForm = root.querySelector("#admin-account-form");
    const adminList = root.querySelector("#admin-account-list");
    const drawAdmins = () => renderList(adminList, get("shopco-admin-accounts"), "No administrator profiles have been added.", (admin) => createRecordRow(admin.name, admin.email, "Demo role: " + admin.role + " · Permissions: " + (admin.permissions || "Not specified"), [
      { label: admin.active === false ? "Enable" : "Disable", onClick: () => { updateRecord("shopco-admin-accounts", admin.id, { active: admin.active === false }); drawAdmins(); } },
      { label: "Change role", onClick: () => {
        const role = promptValue("Role (Owner, Manager, Support, Content):", admin.role);
        if (role) { updateRecord("shopco-admin-accounts", admin.id, { role: role.trim() }); drawAdmins(); }
      } },
      { label: "Edit permissions", onClick: () => {
        const permissions = promptValue("Permission list:", admin.permissions || "");
        if (permissions !== null) { updateRecord("shopco-admin-accounts", admin.id, { permissions }); drawAdmins(); }
      } },
      { label: "Remove", onClick: () => { if (window.confirm("Remove this demo administrator?")) { set("shopco-admin-accounts", get("shopco-admin-accounts").filter((entry) => entry.id !== admin.id)); drawAdmins(); } } }
    ]));
    drawAdmins();
    adminForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const admins = get("shopco-admin-accounts");
      if (admins.some((admin) => admin.email.toLowerCase() === values.email.toLowerCase())) {
        showPageMessage("That administrator email already exists.", true);
        return;
      }
      set("shopco-admin-accounts", [...admins, { ...values, id: makeId("admin"), active: true, createdAt: new Date().toISOString() }]);
      adminForm.reset();
      drawAdmins();
      showPageMessage("Administrator profile saved locally. This does not grant secure access.");
    });
  }

  if (page === "refunds") {
    const paymentList = root.querySelector("#payment-record-list");
    const payments = get("shopco-payments");
    const orders = get("shopco-orders");
    const derivedPayments = payments.length ? payments : orders.filter((order) => order.payment).map((order) => ({ id: order.payment.id || "PAY-" + order.id, orderId: order.id, method: order.payment.method || "Not recorded", amount: order.total, status: order.payment.status || "Unverified", createdAt: order.createdAt }));
    renderList(paymentList, derivedPayments.slice().reverse(), "No payment records are available in this browser demo.", (payment) => createRecordRow(payment.id, "Order " + (payment.orderId || "—") + " · " + (payment.method || "Payment method not recorded"), formatCurrency(payment.amount, payment.currency), [{ type: "status", value: payment.status || "Unverified" }]));
  }

  root.querySelector("#admin-signout")?.addEventListener("click", async () => {
    try {
      await loadSupabaseBrowserClient();
      const { signOutAdmin } = await import("./api/admin.js");
      await signOutAdmin();
      window.location.href = "../index.html";
    } catch (error) {
      showPageMessage(error.message || "Unable to sign out.", true);
    }
  });
}

updateCartCount();
window.addEventListener("storage", updateCartCount);
window.addEventListener("cart:updated", updateCartCount);
window.addEventListener("pageshow", updateCartCount);

document.addEventListener("DOMContentLoaded", () => {
  const accountRoot = document.querySelector('[data-area="account"]');
  const adminRoot = document.querySelector('[data-area="admin"]');
  if (accountRoot) initAccountPage(accountRoot).catch((error) => {
    showPageMessage(error.message || "The account page could not be initialized.", true);
  });
  if (adminRoot) initAdminPage(adminRoot).catch((error) => {
    showPageMessage(error.message || "The administration page could not be initialized.", true);
  });
});


// Reusable interface utilities shared by storefront, account and admin pages.
function showToast(message, type = "info", duration = 3500) {
  let region = document.querySelector("#shopco-toast-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "shopco-toast-region";
    region.className = "shopco-toast-region";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  const toast = document.createElement("div");
  toast.className = "shopco-toast shopco-toast--" + type;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  toast.textContent = String(message);
  region.append(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 220);
  }, duration);
  return toast;
}

function setLoading(element, isLoading, label = "Please wait...") {
  if (!element) return;
  if (isLoading) {
    if (!element.dataset.originalLabel) {
      element.dataset.originalLabel = element.textContent.trim();
    }
    element.disabled = true;
    element.setAttribute("aria-busy", "true");
    element.textContent = label;
  } else {
    element.disabled = false;
    element.removeAttribute("aria-busy");
    if (element.dataset.originalLabel) {
      element.textContent = element.dataset.originalLabel;
      delete element.dataset.originalLabel;
    }
  }
}

function openModal(content, options = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "shopco-modal";
  dialog.setAttribute("aria-labelledby", "shopco-modal-title");
  const heading = document.createElement("h2");
  heading.id = "shopco-modal-title";
  heading.textContent = options.title || "SHOP.CO";
  const body = document.createElement("div");
  body.className = "shopco-modal__body";
  if (content instanceof Node) body.append(content);
  else body.textContent = String(content ?? "");
  const close = document.createElement("button");
  close.type = "button";
  close.className = "shopco-modal__close";
  close.textContent = "Close";
  close.addEventListener("click", () => dialog.close());
  dialog.append(heading, body, close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  return dialog;
}

function validateForm(form) {
  if (!(form instanceof HTMLFormElement)) return false;
  const password = form.querySelector('[name="password"]');
  const confirmation = form.querySelector('[name="confirmPassword"]');
  if (password && confirmation && password.value !== confirmation.value) {
    confirmation.setCustomValidity("Passwords do not match.");
  } else if (confirmation) {
    confirmation.setCustomValidity("");
  }
  const valid = form.reportValidity();
  if (!valid) {
    const firstInvalid = form.querySelector(":invalid");
    firstInvalid?.focus();
  }
  return valid;
}

function initStorefrontNavigation() {
  const root = document.querySelector('[data-area="account"], [data-area="admin"]');
  if (root) return;
  const header = document.querySelector(".site-header .header-inner");
  if (!header) return;

  let navigation = header.querySelector(".main-navigation");
  if (!navigation) {
    navigation = header.querySelector('nav[aria-label="Main navigation"]');
    if (navigation) navigation.classList.add("main-navigation");
  }
  if (!navigation) {
    navigation = document.createElement("nav");
    navigation.className = "main-navigation";
    navigation.setAttribute("aria-label", "Main navigation");
    const logo = header.querySelector(".site-logo");
    if (logo?.nextSibling) header.insertBefore(navigation, logo.nextSibling);
    else header.append(navigation);
  }

  let list = navigation.querySelector("ul");
  if (!list) {
    list = document.createElement("ul");
    [...navigation.children].forEach((child) => {
      if (child.tagName === "A") {
        const item = document.createElement("li");
        item.append(child);
        list.append(item);
      }
    });
    navigation.append(list);
  }

  const links = [
    ["Shop", "shop.html"],
    ["On Sale", "shop.html?filter=sale"],
    ["New Arrivals", "shop.html?sort=newest"],
    ["About", "about.html"],
    ["Contact", "contact.html"],
  ];
  links.forEach(([label, href]) => {
    if ([...list.querySelectorAll("a")].some((link) => link.getAttribute("href") === href)) return;
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    item.append(link);
    list.append(item);
  });

  let actions = header.querySelector(".header-actions");
  if (!actions) {
    actions = document.createElement("div");
    actions.className = "header-actions";
    header.append(actions);
  }
  const actionLinks = [
    ["Wishlist", "wishlist.html"],
    ["Cart", "cart.html"],
    ["Account", "login.html"],
  ];
  actionLinks.forEach(([label, href]) => {
    if ([...actions.querySelectorAll("a")].some((link) => link.getAttribute("href") === href)) return;
    const link = document.createElement("a");
    link.className = "icon-link";
    link.href = href;
    link.textContent = label;
    if (label === "Cart") {
      const count = document.createElement("span");
      count.className = "cart-count";
      count.dataset.cartCount = "";
      count.hidden = true;
      count.textContent = "0";
      link.append(count);
    }
    actions.append(link);
  });
}

function initReusableInterface() {
  document.querySelectorAll("form").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (!validateForm(form)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  });

  document.querySelectorAll("details.navigation-dropdown").forEach((dropdown) => {
    dropdown.addEventListener("toggle", () => {
      if (!dropdown.open) return;
      document.querySelectorAll("details.navigation-dropdown[open]").forEach((other) => {
        if (other !== dropdown) other.open = false;
      });
    });
  });

  document.querySelectorAll("[data-loading]").forEach((button) => {
    button.addEventListener("click", () => setLoading(button, true));
  });
}

window.ShopCoUI = Object.freeze({
  showToast,
  setLoading,
  openModal,
  validateForm,
  updateCartCount,
  formatCurrency,
});

document.addEventListener("DOMContentLoaded", initReusableInterface);
document.addEventListener("DOMContentLoaded", initStorefrontNavigation);
document.addEventListener("DOMContentLoaded", () => {
  if (new URLSearchParams(window.location.search).get("access") === "denied") {
    showToast("Your account does not have administrator permission.", "error");
  }
});
