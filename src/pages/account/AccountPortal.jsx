import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getOrders } from "../../services/orderService.js";

const sections = [
  ["dashboard", "Dashboard"], ["profile", "My Profile"], ["orders", "My Orders"],
  ["returns", "Returns"], ["disputes", "Disputes"], ["notifications", "Notifications"], ["wishlist", "Wishlist"]
];

export default function AccountPortal() {
  const location = useLocation();
  const page = location.pathname.split("/").filter(Boolean)[1] || "dashboard";
  const title = sections.find(([key]) => key === page)?.[1] || "Account";
  const [orders, setOrders] = useState([]);
  const [profile, setProfile] = useState({ name: "", email: "", phone: "" });
  const [message, setMessage] = useState("");
  useEffect(() => {
    getOrders().then(setOrders).catch(() => setOrders([]));
    try { setProfile(JSON.parse(localStorage.getItem("shopco-profile") || "{}")); } catch { setProfile({}); }
  }, []);
  function saveProfile(event) {
    event.preventDefault();
    localStorage.setItem("shopco-profile", JSON.stringify(profile));
    setMessage("Your profile has been saved in this browser.");
  }
  return <section className="account-page page-container">
    <nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><span>My Account</span><span>›</span><span>{title}</span></nav>
    <h1>MY ACCOUNT</h1>
    <div className="account-layout">
      <aside className="account-sidebar"><h2>My Account</h2><nav>{sections.map(([key, label]) => <Link key={key} className={page === key ? "is-active" : ""} to={"/account/" + key}>{label}</Link>)}</nav></aside>
      <div className="account-content"><h2>{title}</h2>
        {page === "dashboard" && <><p>Welcome to your SHOP.CO account. Manage your profile and track your purchases here.</p><div className="account-stats"><article><strong>{orders.length}</strong><span>Total orders</span></article><article><strong>{orders.filter(order => order.status !== "Completed" && order.status !== "Cancelled").length}</strong><span>Active orders</span></article></div><Link className="button button-primary" to="/account/orders">View My Orders</Link></>}
        {page === "profile" && <form className="account-form" onSubmit={saveProfile}><label>Full name<input value={profile.name || profile.full_name || ""} onChange={e => setProfile({ ...profile, name: e.target.value })} /></label><label>Email address<input type="email" value={profile.email || ""} onChange={e => setProfile({ ...profile, email: e.target.value })} /></label><label>Phone number<input value={profile.phone || ""} onChange={e => setProfile({ ...profile, phone: e.target.value })} /></label><p role="status">{message}</p><button className="button button-primary">Save Changes</button></form>}
        {page === "orders" && <div className="account-record-list">{orders.length ? orders.map(order => <article className="list-row" key={order.id}><div><strong>{order.orderNumber || order.id}</strong><p>{new Date(order.createdAt).toLocaleDateString()} · {order.items?.length || 0} items</p></div><div><strong>{order.currency} {Number(order.total || 0).toFixed(2)}</strong><p>{order.status}</p><Link to={"/account/order-details/" + order.id}>View details</Link></div></article>) : <p>You have not placed an order yet.</p>}</div>}
        {page === "order-details" && <p>Choose an order from <Link to="/account/orders">My Orders</Link> to view its details.</p>}
        {["returns", "disputes", "notifications", "wishlist"].includes(page) && <p>Use the dedicated {title.toLowerCase()} area to review your store activity. <Link to={page === "wishlist" ? "/wishlist" : "/account/orders"}>Continue</Link>.</p>}
      </div>
    </div>
  </section>;
}