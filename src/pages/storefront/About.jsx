import { Link } from "react-router-dom";

function About() {
  return <section className="info-page page-container"><nav className="store-breadcrumb"><Link to="/">Home</Link><span>›</span><span>About</span></nav><header className="info-page-heading"><p className="eyebrow">ABOUT SHOP.CO</p><h1>STYLE THAT FEELS LIKE YOU.</h1><p>We believe great style should feel comfortable, confident and personal. SHOP.CO brings together everyday essentials and standout pieces to help you express yourself.</p></header><div className="info-content"><h2>Our approach</h2><p>We focus on thoughtfully selected clothing, a straightforward shopping experience and helpful customer support from discovery to delivery.</p><h2>Shop with confidence</h2><p>Explore the collection, find the pieces that work for you and manage your shopping journey from one place.</p><Link className="button button-primary" to="/shop">Explore the collection</Link></div></section>;
}

export default About;
