import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { getDashboardSummary, requireAdminSession, signOutAdmin } from "../../services/adminService.js";

const sections = ["dashboard","products","categories","inventory","orders","customers","coupons","reviews","refunds","returns","disputes","content","settings"];
const labels = { dashboard:"Dashboard", products:"Products", categories:"Categories", inventory:"Inventory", orders:"Orders", customers:"Customers", coupons:"Coupons", reviews:"Reviews", refunds:"Refunds", returns:"Returns", disputes:"Disputes", content:"Store content", settings:"Settings" };

export default function AdminPortal() {
  const location = useLocation();
  const navigate = useNavigate();
  const page = location.pathname.split("/").filter(Boolean)[1] || "dashboard";
  const [summary, setSummary] = useState({ products:0, orders:0, customers:0, revenue:0 });
  const [access, setAccess] = useState("checking");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    requireAdminSession().then(() => { if (active) setAccess("allowed"); })
      .catch(err => { if (active) { setAccess("denied"); setError(err.message || "Administrator access is required."); } });
    getDashboardSummary().then(value => { if (active) setSummary(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  async function logout() {
    await signOutAdmin();
    navigate("/login", { replace: true });
  }
  if (access === "checking") return <section className="page-container"><p role="status">Checking administrator access…</p></section>;
  if (access !== "allowed") return <section className="page-container migration-message"><h1>Administrator access required</h1><p role="alert">{error}</p><Link className="button button-primary" to="/login">Sign in</Link></section>;
  return <section className="admin-page page-container">
    <nav className="store-breadcrumb"><Link to="/">Storefront</Link><span>›</span><span>Administration</span></nav>
    <div className="admin-layout"><aside className="admin-sidebar"><h2>SHOP.CO Admin</h2><nav>{sections.map(key => <Link key={key} className={page === key ? "is-active" : ""} to={"/admin/" + key}>{labels[key]}</Link>)}</nav><button type="button" onClick={logout}>Sign out</button></aside>
      <main className="admin-content"><p className="eyebrow">STORE MANAGEMENT</p><h1>{labels[page] || "Administration"}</h1>
        {page === "dashboard" ? <div className="admin-stats"><article><strong>{summary.products}</strong><span>Products</span></article><article><strong>{summary.orders}</strong><span>Orders</span></article><article><strong>{summary.customers}</strong><span>Customers</span></article><article><strong>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(summary.revenue)}</strong><span>Recorded revenue</span></article></div> : <p>The {labels[page] || "selected"} management screen is being connected to its React controls and existing service operations.</p>}
      </main>
    </div>
  </section>;
}