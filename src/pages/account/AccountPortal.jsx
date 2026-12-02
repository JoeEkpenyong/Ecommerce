import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getOrders, requestOrderCancellation } from "../../services/orderService.js";
import { createReturn, getReturns } from "../../services/returnService.js";
import { createDispute, getDisputes } from "../../services/disputeService.js";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "../../services/notificationService.js";

const sections = [
  ["dashboard", "Dashboard"], ["profile", "My Profile"], ["orders", "My Orders"],
  ["returns", "Returns"], ["disputes", "Disputes"], ["notifications", "Notifications"], ["wishlist", "Wishlist"]
];

export default function AccountPortal() {
  const location = useLocation();
  const parts = location.pathname.split("/").filter(Boolean);
  const page = parts[1] || "dashboard";
  const orderId = page === "order-details" ? parts[2] : null;
  const title = sections.find(([key]) => key === page)?.[1] || (orderId ? "Order details" : "Account");
  const [orders, setOrders] = useState([]);
  const [returns, setReturns] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [profile, setProfile] = useState({ name: "", email: "", phone: "" });
  const [returnForm, setReturnForm] = useState({ orderId: "", reason: "", description: "" });
  const [disputeForm, setDisputeForm] = useState({ orderId: "", reason: "", description: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const [orderRows, returnRows, disputeRows, noticeRows] = await Promise.all([
      getOrders(), getReturns(), getDisputes(), getNotifications()
    ]);
    setOrders(orderRows); setReturns(returnRows); setDisputes(disputeRows); setNotifications(noticeRows);
  }
  useEffect(() => {
    refresh().catch((error) => setMessage(error.message || "Unable to load account information."));
    try { setProfile(JSON.parse(localStorage.getItem("shopco-profile") || "{}")); } catch { setProfile({}); }
  }, []);

  const selectedOrder = useMemo(() => orders.find((order) => order.id === orderId || order.orderNumber === orderId), [orders, orderId]);
  const deliveredOrders = orders.filter((order) => ["Delivered", "Completed"].includes(order.status));
  function saveProfile(event) {
    event.preventDefault();
    localStorage.setItem("shopco-profile", JSON.stringify(profile));
    setMessage("Profile saved in this browser. Connect a customer profile endpoint to sync it across devices.");
  }
  async function submitReturn(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { await createReturn(returnForm); setReturnForm({ orderId: "", reason: "", description: "" }); await refresh(); setMessage("Your return request has been submitted."); }
    catch (error) { setMessage(error.message || "Unable to submit return."); }
    finally { setBusy(false); }
  }
  async function submitDispute(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { await createDispute(disputeForm); setDisputeForm({ orderId: "", reason: "", description: "" }); await refresh(); setMessage("Your dispute has been submitted."); }
    catch (error) { setMessage(error.message || "Unable to submit dispute."); }
    finally { setBusy(false); }
  }
  async function cancelOrder(order) {
    const reason = window.prompt("Why would you like to cancel this order?");
    if (reason === null) return;
    try { await requestOrderCancellation(order.id, reason); await refresh(); setMessage("Your cancellation request has been recorded."); }
    catch (error) { setMessage(error.message || "Unable to cancel this order."); }
  }
  async function markRead(id) { await markNotificationRead(id); await refresh(); }

  return <section className="account-page page-container">
    <nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><span>My Account</span><span>›</span><span>{title}</span></nav>
    <h1>MY ACCOUNT</h1>
    <div className="account-layout">
      <aside className="account-sidebar"><h2>My Account</h2><nav>{sections.map(([key, label]) => <Link key={key} className={page === key ? "is-active" : ""} to={"/account/" + key}>{label}</Link>)}</nav></aside>
      <div className="account-content"><h2>{title}</h2>
        {page === "dashboard" && <><p>Welcome to your SHOP.CO account. Manage your profile and track your purchases here.</p><div className="account-stats"><article><strong>{orders.length}</strong><span>Total orders</span></article><article><strong>{orders.filter(order => !["Completed", "Cancelled", "Failed"].includes(order.status)).length}</strong><span>Active orders</span></article><article><strong>{notifications.filter(item => !item.read).length}</strong><span>Unread notifications</span></article></div><Link className="button button-primary" to="/account/orders">View My Orders</Link></>}
        {page === "profile" && <form className="account-form" onSubmit={saveProfile}><label>Full name<input value={profile.name || profile.full_name || ""} onChange={e => setProfile({ ...profile, name: e.target.value })} /></label><label>Email address<input type="email" value={profile.email || ""} onChange={e => setProfile({ ...profile, email: e.target.value })} /></label><label>Phone number<input value={profile.phone || ""} onChange={e => setProfile({ ...profile, phone: e.target.value })} /></label><button className="button button-primary">Save Changes</button></form>}
        {page === "orders" && <div className="account-record-list">{orders.length ? orders.map(order => <article className="list-row" key={order.id}><div><strong>{order.orderNumber || order.id}</strong><p>{new Date(order.createdAt).toLocaleDateString()} · {order.items?.length || 0} items</p><p>Status: {order.status}</p></div><div><strong>{order.currency} {Number(order.total || 0).toFixed(2)}</strong><p><Link to={"/account/order-details/" + order.id}>View details</Link></p>{["Pending", "Awaiting Payment", "Confirmed", "Processing", "Packed"].includes(order.status) && <button type="button" onClick={() => cancelOrder(order)}>Request cancellation</button>}</div></article>) : <p>You have not placed an order yet.</p>}</div>}
        {page === "order-details" && (selectedOrder ? <div className="account-record-list"><p><strong>Order number:</strong> {selectedOrder.orderNumber || selectedOrder.id}</p><p><strong>Status:</strong> {selectedOrder.status}</p><p><strong>Placed:</strong> {new Date(selectedOrder.createdAt).toLocaleString()}</p><h3>Items</h3>{selectedOrder.items?.map((item, index) => <article className="list-row" key={item.id + "-" + index}><span>{item.name} × {item.quantity}</span><strong>{selectedOrder.currency} {Number(item.lineTotal || item.price * item.quantity).toFixed(2)}</strong></article>)}<p><strong>Total:</strong> {selectedOrder.currency} {Number(selectedOrder.total || 0).toFixed(2)}</p><h3>Delivery address</h3><p>{Object.values(selectedOrder.shipping?.address || {}).filter(Boolean).join(", ") || "No delivery address recorded."}</p><h3>Status history</h3>{(selectedOrder.statusHistory || []).map((entry, index) => <p key={index}>{entry.status} · {new Date(entry.at).toLocaleString()} {entry.note}</p>)}</div> : <p>Order not found. <Link to="/account/orders">Return to orders</Link>.</p>)}
        {page === "returns" && <><form className="account-form" onSubmit={submitReturn}><h3>Request a return</h3><label>Delivered order<select required value={returnForm.orderId} onChange={e => setReturnForm({ ...returnForm, orderId: e.target.value })}><option value="">Select an order</option>{deliveredOrders.map(order => <option key={order.id} value={order.id}>{order.orderNumber || order.id}</option>)}</select></label><label>Reason<select required value={returnForm.reason} onChange={e => setReturnForm({ ...returnForm, reason: e.target.value })}><option value="">Choose a reason</option><option>Damaged item</option><option>Wrong item received</option><option>Size or fit issue</option><option>Other</option></select></label><label>Details<textarea value={returnForm.description} onChange={e => setReturnForm({ ...returnForm, description: e.target.value })} rows="4" /></label><button className="button button-primary" disabled={busy || !deliveredOrders.length}>{busy ? "Submitting…" : "Submit return request"}</button></form><h3>Your return requests</h3>{returns.length ? returns.map(item => <article className="list-row" key={item.id}><div><strong>{item.id}</strong><p>{item.orderNumber} · {item.reason}</p></div><strong>{item.status}</strong></article>) : <p>No return requests yet.</p>}</>}
        {page === "disputes" && <><form className="account-form" onSubmit={submitDispute}><h3>Open a dispute</h3><label>Order<select required value={disputeForm.orderId} onChange={e => setDisputeForm({ ...disputeForm, orderId: e.target.value })}><option value="">Select an order</option>{orders.filter(order => !["Cancelled", "Failed"].includes(order.status)).map(order => <option key={order.id} value={order.id}>{order.orderNumber || order.id}</option>)}</select></label><label>Reason<input required value={disputeForm.reason} onChange={e => setDisputeForm({ ...disputeForm, reason: e.target.value })} /></label><label>Details<textarea rows="4" value={disputeForm.description} onChange={e => setDisputeForm({ ...disputeForm, description: e.target.value })} /></label><button className="button button-primary" disabled={busy || !orders.length}>{busy ? "Submitting…" : "Submit dispute"}</button></form><h3>Your disputes</h3>{disputes.length ? disputes.map(item => <article className="list-row" key={item.id}><div><strong>{item.id}</strong><p>{item.orderNumber} · {item.reason}</p></div><strong>{item.status}</strong></article>) : <p>No disputes have been opened.</p>}</>}
        {page === "notifications" && <><button type="button" onClick={async () => { await markAllNotificationsRead(); await refresh(); }}>Mark all as read</button>{notifications.length ? notifications.map(item => <article className="list-row" key={item.id}><div><strong>{item.title}</strong><p>{item.text}</p><small>{new Date(item.date).toLocaleString()}</small></div><div><strong>{item.read ? "Read" : "Unread"}</strong>{!item.read && <button type="button" onClick={() => markRead(item.id)}>Mark read</button>}</div></article>) : <p>You have no notifications.</p>}</>}
        {page === "wishlist" && <p>Manage saved products in your <Link to="/wishlist">wishlist</Link>.</p>}
        {message && <p role="status" aria-live="polite">{message}</p>}
      </div>
    </div>
  </section>;
}
