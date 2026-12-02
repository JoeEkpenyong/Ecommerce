import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getDashboardSummary, requireAdminSession, signOutAdmin } from "../../services/adminService.js";
import { createProduct, deleteProduct, getProducts, updateProduct } from "../../services/productService.js";
import { createCategory, deleteCategory, getCategories } from "../../services/categoryService.js";
import { getOrders, updateOrderStatus, updateOrderTracking, ORDER_STATUSES } from "../../services/orderService.js";
import { getReturns, updateReturn, RETURN_STATUSES } from "../../services/returnService.js";
import { getDisputes, updateDispute, DISPUTE_STATUSES } from "../../services/disputeService.js";

const sections = ["dashboard","products","categories","inventory","orders","customers","coupons","reviews","refunds","returns","disputes","content","settings"];
const labels = { dashboard:"Dashboard", products:"Products", categories:"Categories", inventory:"Inventory", orders:"Orders", customers:"Customers", coupons:"Coupons", reviews:"Reviews", refunds:"Refunds", returns:"Returns", disputes:"Disputes", content:"Store content", settings:"Settings" };
const readLocal = (key) => { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };

export default function AdminPortal() {
  const location = useLocation();
  const navigate = useNavigate();
  const page = location.pathname.split("/").filter(Boolean)[1] || "dashboard";
  const [summary, setSummary] = useState({ products:0, orders:0, customers:0, revenue:0 });
  const [access, setAccess] = useState("checking");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [returns, setReturns] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [productForm, setProductForm] = useState({ name:"", price:"", category:"", stock:"0", image:"", description:"" });
  const [categoryForm, setCategoryForm] = useState({ name:"", description:"" });
  const [couponForm, setCouponForm] = useState({ code:"", discount:"", type:"percentage" });

  async function refresh() {
    const [productRows, categoryRows, orderRows, returnRows, disputeRows, dashboard] = await Promise.all([
      getProducts(), getCategories(), getOrders(), getReturns(), getDisputes(), getDashboardSummary()
    ]);
    setProducts(productRows); setCategories(categoryRows); setOrders(orderRows); setReturns(returnRows); setDisputes(disputeRows); setSummary(dashboard);
    setCustomers(readLocal("shopco-customers")); setCoupons(readLocal("shopco-coupons")); setReviews(readLocal("shopco-reviews"));
  }
  useEffect(() => {
    let active = true;
    requireAdminSession().then(() => { if (active) { setAccess("allowed"); refresh().catch(err => setMessage(err.message)); } })
      .catch(err => { if (active) { setAccess("denied"); setError(err.message || "Administrator access is required."); } });
    return () => { active = false; };
  }, []);
  async function logout() { await signOutAdmin(); navigate("/login", { replace: true }); }
  async function run(action, success) {
    setBusy(true); setMessage("");
    try { await action(); await refresh(); setMessage(success); }
    catch (err) { setMessage(err.message || "The operation could not be completed."); }
    finally { setBusy(false); }
  }
  async function addProduct(event) {
    event.preventDefault();
    await run(async () => { await createProduct(productForm); setProductForm({ name:"", price:"", category:"", stock:"0", image:"", description:"" }); }, "Product created.");
  }
  async function addCategory(event) {
    event.preventDefault();
    await run(async () => { await createCategory(categoryForm); setCategoryForm({ name:"", description:"" }); }, "Category created.");
  }
  async function addCoupon(event) {
    event.preventDefault();
    const next = [...coupons, { ...couponForm, id: couponForm.code.trim().toUpperCase(), code: couponForm.code.trim().toUpperCase(), discount: Number(couponForm.discount), createdAt: new Date().toISOString() }];
    if (!couponForm.code.trim() || Number(couponForm.discount) <= 0) { setMessage("Enter a coupon code and a positive discount."); return; }
    localStorage.setItem("shopco-coupons", JSON.stringify(next)); setCoupons(next); setCouponForm({ code:"", discount:"", type:"percentage" }); setMessage("Coupon saved in this browser.");
  }
  function removeCoupon(id) { const next = coupons.filter(item => item.id !== id); localStorage.setItem("shopco-coupons", JSON.stringify(next)); setCoupons(next); }
  async function adjustStock(product, delta) {
    const next = Math.max(0, Number(product.stock || 0) + delta);
    await run(() => updateProduct(product.id, { stock: next }), "Inventory quantity updated.");
  }

  if (access === "checking") return <section className="page-container"><p role="status">Checking administrator access…</p></section>;
  if (access !== "allowed") return <section className="page-container migration-message"><h1>Administrator access required</h1><p role="alert">{error}</p><Link className="button button-primary" to="/login">Sign in</Link></section>;

  return <section className="admin-page page-container">
    <nav className="store-breadcrumb"><Link to="/">Storefront</Link><span>›</span><span>Administration</span></nav>
    <div className="admin-layout"><aside className="admin-sidebar"><h2>SHOP.CO Admin</h2><nav>{sections.map(key => <Link key={key} className={page === key ? "is-active" : ""} to={"/admin/" + key}>{labels[key]}</Link>)}</nav><button type="button" onClick={logout}>Sign out</button></aside>
      <main className="admin-content"><p className="eyebrow">STORE MANAGEMENT</p><h1>{labels[page] || "Administration"}</h1>
        {page === "dashboard" && <div className="admin-stats"><article><strong>{summary.products}</strong><span>Products</span></article><article><strong>{summary.orders}</strong><span>Orders</span></article><article><strong>{summary.customers}</strong><span>Customers</span></article><article><strong>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(summary.revenue)}</strong><span>Recorded revenue</span></article></div>}
        {page === "products" && <><form className="account-form" onSubmit={addProduct}><h2>Add product</h2><label>Product name<input required value={productForm.name} onChange={e => setProductForm({...productForm,name:e.target.value})} /></label><label>Price<input type="number" min="0" step="0.01" required value={productForm.price} onChange={e => setProductForm({...productForm,price:e.target.value})} /></label><label>Category<select value={productForm.category} onChange={e => setProductForm({...productForm,category:e.target.value})}><option value="">Choose category</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Initial stock<input type="number" min="0" value={productForm.stock} onChange={e => setProductForm({...productForm,stock:e.target.value})} /></label><label>Image path<input value={productForm.image} onChange={e => setProductForm({...productForm,image:e.target.value})} placeholder="images/product.png" /></label><label>Description<textarea value={productForm.description} onChange={e => setProductForm({...productForm,description:e.target.value})} /></label><button className="button button-primary" disabled={busy}>Create product</button></form><h2>Product catalogue ({products.length})</h2>{products.map(p => <article className="list-row" key={p.id}><div><strong>{p.name}</strong><p>{p.category} · {p.currency || "USD"} {p.price} · Stock: {p.stock}</p></div><button type="button" onClick={() => run(() => deleteProduct(p.id), "Product deleted.")}>Delete</button></article>)}</>}
        {page === "categories" && <><form className="account-form" onSubmit={addCategory}><h2>Add category</h2><label>Name<input required value={categoryForm.name} onChange={e => setCategoryForm({...categoryForm,name:e.target.value})} /></label><label>Description<input value={categoryForm.description} onChange={e => setCategoryForm({...categoryForm,description:e.target.value})} /></label><button className="button button-primary">Create category</button></form>{categories.map(c => <article className="list-row" key={c.id}><div><strong>{c.name}</strong><p>{c.description}</p></div><button type="button" onClick={() => run(() => deleteCategory(c.id), "Category deleted.")}>Delete</button></article>)}</>}
        {page === "inventory" && <>{products.map(p => <article className="list-row" key={p.id}><div><strong>{p.name}</strong><p>Current stock: {p.stock}</p></div><div><button type="button" onClick={() => adjustStock(p,-1)} disabled={Number(p.stock)<=0}>−</button> <button type="button" onClick={() => adjustStock(p,1)}>+</button></div></article>)}</>}
        {page === "orders" && <>{orders.length ? orders.map(order => <article className="list-row" key={order.id}><div><strong>{order.orderNumber || order.id}</strong><p>{order.customer?.name || order.customer?.email || "Customer"} · {order.currency} {order.total}</p></div><div><select aria-label={"Status for " + order.orderNumber} value={order.status} onChange={e => run(() => updateOrderStatus(order.id,e.target.value), "Order status updated.")}>{ORDER_STATUSES.map(status => <option key={status}>{status}</option>)}</select><p>{order.status}</p></div></article>) : <p>No orders recorded.</p>}</>}
        {page === "returns" && <>{returns.map(item => <article className="list-row" key={item.id}><div><strong>{item.id} · {item.orderNumber}</strong><p>{item.reason}</p></div><select value={item.status} aria-label={"Return status " + item.id} onChange={e => run(() => updateReturn(item.id,{status:e.target.value}),"Return status updated.")}>{RETURN_STATUSES.map(s => <option key={s}>{s}</option>)}</select></article>)}</>}
        {page === "disputes" && <>{disputes.map(item => <article className="list-row" key={item.id}><div><strong>{item.id} · {item.orderNumber}</strong><p>{item.reason}</p></div><select value={item.status} aria-label={"Dispute status " + item.id} onChange={e => run(() => updateDispute(item.id,{status:e.target.value}),"Dispute status updated.")}>{DISPUTE_STATUSES.map(s => <option key={s}>{s}</option>)}</select></article>)}</>}
        {page === "customers" && <>{customers.length ? customers.map((c,i) => <article className="list-row" key={c.id || i}><strong>{c.name || c.email || "Customer"}</strong><span>{c.email || ""}</span></article>) : <p>Customer records will appear here when customer records are saved by the application.</p>}</>}
        {page === "coupons" && <><form className="account-form" onSubmit={addCoupon}><label>Coupon code<input required value={couponForm.code} onChange={e => setCouponForm({...couponForm,code:e.target.value})} /></label><label>Discount<input type="number" min="1" required value={couponForm.discount} onChange={e => setCouponForm({...couponForm,discount:e.target.value})} /></label><label>Discount type<select value={couponForm.type} onChange={e => setCouponForm({...couponForm,type:e.target.value})}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label><button className="button button-primary">Save coupon</button></form>{coupons.map(c => <article className="list-row" key={c.id}><strong>{c.code}</strong><span>{c.discount}{c.type === "percentage" ? "%" : " fixed"}</span><button type="button" onClick={() => removeCoupon(c.id)}>Delete</button></article>)}</>}
        {page === "reviews" && <>{reviews.length ? reviews.map((r,i) => <article className="list-row" key={r.id || i}><div><strong>{r.productName || r.productId || "Product review"}</strong><p>{r.comment || r.text || ""}</p></div><span>{r.rating || "—"} / 5</span></article>) : <p>No customer reviews have been recorded yet.</p>}</>}
        {page === "refunds" && <p>Refund processing must be connected to a verified payment-provider refund endpoint before an administrator can safely issue refunds. No simulated refund action is provided here.</p>}
        {page === "content" && <p>Storefront content is currently maintained in the React page components. A content editor needs a persisted content-management table before it can safely edit live pages.</p>}
        {page === "settings" && <p>Store settings are not yet backed by a persisted settings service. Payment and Supabase credentials must remain in secure environment configuration, not browser storage.</p>}
        {message && <p role="status" aria-live="polite">{message}</p>}
      </main>
    </div>
  </section>;
}
