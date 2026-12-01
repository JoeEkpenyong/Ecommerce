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
  if (!target) return;
  target.textContent = message;
  target.style.color = isError ? "#a52d28" : "#236b38";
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

function initAccountPage(root) {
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
    const profile = readStorage("shopco-profile", {});
    const profileForm = root.querySelector("#account-form");

    ["name", "email", "phone", "city"].forEach((field) => {
      const input = profileForm?.querySelector('[name="' + field + '"]');
      if (input && profile[field]) input.value = profile[field];
    });

    profileForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const currentProfile = readStorage("shopco-profile", {});
      writeStorage("shopco-profile", { ...currentProfile, ...values, updatedAt: new Date().toISOString() });
      showPageMessage("Your contact details have been saved in this browser.");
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
    renderList(root.querySelector("#record-list"), orders.slice().reverse(), "No orders have been recorded in this browser yet.", (order) => createRecordRow(order.id, (order.items || []).map((item) => item.name + " × " + item.quantity).join(", "), formatCurrency(order.total, order.currency), [{ type: "status", value: order.status }]));
  }

  if (page === "wishlist") {
    renderList(root.querySelector("#record-list"), wishlist, "Your wishlist is empty. Save a product from its product page to see it here.", (item) => createRecordRow(item.name, [item.colour, item.size].filter(Boolean).join(" · "), formatCurrency(item.price, item.currency), [{ label: "Remove", onClick: () => {
      writeStorage("shopco-wishlist", wishlist.filter((saved) => saved.id !== item.id));
      window.location.reload();
    } }]));
  }

  if (page === "returns" || page === "disputes") {
    const key = page === "returns" ? "shopco-returns" : "shopco-disputes";
    const items = readStorage(key, []);
    renderList(root.querySelector("#record-list"), items.slice().reverse(), "No " + page + " have been submitted yet.", (item) => createRecordRow(item.id, "Order " + item.orderId + " · " + item.reason, item.details, [{ type: "status", value: item.status }]));
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const record = { ...values, id: (page === "returns" ? "RET-" : "DSP-") + Date.now(), status: page === "returns" ? "Requested" : "Open", createdAt: new Date().toISOString() };
      writeStorage(key, [...items, record]);
      showPageMessage("Your " + (page === "returns" ? "return request" : "dispute") + " has been saved in this browser.");
      event.currentTarget.reset();
      window.setTimeout(() => window.location.reload(), 500);
    });
  }

  if (page === "notifications") {
    const notices = orders.map((order) => ({ title: "Order " + order.id, text: "Current status: " + (order.status || "Pending"), date: order.createdAt }));
    renderList(root.querySelector("#record-list"), notices.reverse(), "No notifications yet. Order updates will appear here when available.", (notice) => createRecordRow(notice.title, notice.text, notice.date ? new Date(notice.date).toLocaleString() : ""));
  }

  if (page === "order-details") {
    root.querySelector("#lookup-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const id = new FormData(event.currentTarget).get("orderId");
      const order = orders.find((item) => item.id === id);
      const container = root.querySelector("#record-list");
      if (!order) return renderList(container, [], "No matching order was found.");
      renderList(container, [order], "", (record) => {
        const card = document.createElement("article");
        card.className = "panel";
        card.append(createTextElement("h3", record.id), createStatus(record.status));
        card.append(createTextElement("p", "Placed: " + new Date(record.createdAt).toLocaleString()));
        (record.items || []).forEach((item) => card.append(createTextElement("p", item.name + " · " + item.quantity + " × " + formatCurrency(item.price, item.currency))));
        card.append(createTextElement("strong", "Total: " + formatCurrency(record.total, record.currency)));
        return card;
      });
    });
  }

  root.querySelector("#account-signout")?.addEventListener("click", () => {
    localStorage.removeItem("shopco-session");
    localStorage.removeItem("shopco-profile");
    window.location.href = "../login.html";
  });
}

function initAdminPage(root) {
  seedDemoProducts();
  const page = root.dataset.page;
  const get = (key) => readStorage(key, []);
  const set = (key, value) => writeStorage(key, value);
  const container = root.querySelector("#record-list");

  if (page === "dashboard") {
    const products = get("shopco-products");
    const orders = get("shopco-orders");
    const customers = get("shopco-customers");
    const values = { products: products.length, orders: orders.length, customers: customers.length, revenue: formatCurrency(orders.filter((item) => item.status !== "Cancelled").reduce((sum, item) => sum + Number(item.total || 0), 0)) };
    Object.entries(values).forEach(([key, value]) => {
      const target = root.querySelector('[data-stat="' + key + '"]');
      if (target) target.textContent = value;
    });
    renderList(container, orders.slice().reverse().slice(0, 6), "No orders have been placed in this browser demo.", (order) => createRecordRow(order.id, order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "", formatCurrency(order.total, order.currency), [{ type: "status", value: order.status }]));
  }

  if (["products", "inventory"].includes(page)) {
    const draw = () => {
      const query = (root.querySelector("#record-search")?.value || "").toLowerCase();
      const products = get("shopco-products").filter((item) => item.name.toLowerCase().includes(query));
      renderList(container, products, "No products found.", (product) => createRecordRow(product.name, product.category + " · " + formatCurrency(product.price, product.currency), "Stock: " + Number(product.stock || 0), [
        { label: "− Stock", onClick: () => { set("shopco-products", get("shopco-products").map((item) => item.id === product.id ? { ...item, stock: Math.max(0, Number(item.stock || 0) - 1) } : item)); draw(); } },
        { label: "+ Stock", onClick: () => { set("shopco-products", get("shopco-products").map((item) => item.id === product.id ? { ...item, stock: Number(item.stock || 0) + 1 } : item)); draw(); } },
        { label: "Delete", onClick: () => { if (window.confirm("Delete " + product.name + "?")) { set("shopco-products", get("shopco-products").filter((item) => item.id !== product.id)); draw(); } } }
      ]));
    };
    draw();
    root.querySelector("#record-search")?.addEventListener("input", draw);
  }

  if (page === "product-form") {
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const products = get("shopco-products");
      const product = { ...values, id: "product-" + Date.now(), price: Number(values.price), stock: Number(values.stock || 0), currency: "USD", status: "active" };
      set("shopco-products", [...products, product]);
      showPageMessage("Product saved in this browser. It is not yet published to a shared database.");
      event.currentTarget.reset();
    });
  }

  if (page === "categories" || page === "coupons") {
    const key = page === "categories" ? "shopco-categories" : "shopco-coupons";
    const defaults = page === "categories" ? [{ id: "t-shirts", name: "T-shirts" }, { id: "shirts", name: "Shirts" }, { id: "jeans", name: "Jeans" }, { id: "shorts", name: "Shorts" }] : [];
    if (!localStorage.getItem(key)) set(key, defaults);
    const draw = () => renderList(container, get(key), "No " + page + " have been created.", (item) => createRecordRow(item.name, item.description || (item.discount ? item.discount + "% discount" : ""), item.id, [{ label: "Delete", onClick: () => { set(key, get(key).filter((saved) => saved.id !== item.id)); draw(); } }]));
    draw();
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const item = { ...values, id: values.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now() };
      set(key, [...get(key), item]);
      showPageMessage("Saved in this browser.");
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
        const subtitle = page === "orders" ? (item.items || []).map((entry) => entry.name).join(", ") : (item.orderId ? "Order " + item.orderId + " · " : "") + (item.reason || item.email || item.description || "");
        const actions = [];
        if (item.status) {
          actions.push({ type: "status", value: item.status });
          if (["orders", "returns", "disputes", "refunds"].includes(page)) actions.push({ label: "Update status", onClick: () => {
            const next = window.prompt("Enter the new status:", item.status);
            if (!next) return;
            set(key, get(key).map((record) => record.id === item.id ? { ...record, status: next } : record));
            draw();
          } });
        }
        return createRecordRow(title, subtitle, page === "orders" ? formatCurrency(item.total, item.currency) : item.createdAt || "", actions);
      });
    };
    draw();
    root.querySelector("#record-search")?.addEventListener("input", draw);
    root.querySelector("#status-filter")?.addEventListener("change", draw);
  }

  if (page === "order-details" || page === "dispute-details") {
    root.querySelector("#lookup-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const id = new FormData(event.currentTarget).get("recordId");
      const records = get(page === "order-details" ? "shopco-orders" : "shopco-disputes");
      const record = records.find((item) => item.id === id);
      renderList(container, record ? [record] : [], "No matching record found.", (item) => createRecordRow(item.id, JSON.stringify(item), item.status || ""));
    });
  }

  if (page === "content" || page === "settings") {
    const key = page === "content" ? "shopco-content" : "shopco-settings";
    const saved = readStorage(key, {});
    const title = root.querySelector('[name="title"]');
    const value = root.querySelector('[name="value"]');
    if (title && saved.title) title.value = saved.title;
    if (value && saved.value) value.value = saved.value;
    const draw = () => renderList(container, saved.title || saved.value ? [saved] : [], "No saved settings yet.", (item) => createRecordRow(item.title, item.value, item.updatedAt || ""));
    draw();
    root.querySelector("#record-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const record = { ...values, updatedAt: new Date().toISOString() };
      writeStorage(key, record);
      showPageMessage("Changes saved in this browser only.");
      renderList(container, [record], "", (item) => createRecordRow(item.title, item.value, item.updatedAt));
    });
  }

  root.querySelector("#admin-signout")?.addEventListener("click", () => {
    sessionStorage.removeItem("shopco-admin-session");
    window.location.href = "../index.html";
  });
}

updateCartCount();
window.addEventListener("storage", updateCartCount);
window.addEventListener("cart:updated", updateCartCount);
window.addEventListener("pageshow", updateCartCount);

document.addEventListener("DOMContentLoaded", () => {
  const accountRoot = document.querySelector('[data-area="account"]');
  const adminRoot = document.querySelector('[data-area="admin"]');
  if (accountRoot) initAccountPage(accountRoot);
  if (adminRoot) initAdminPage(adminRoot);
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
