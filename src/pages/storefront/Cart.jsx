import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCart, updateCartItem, removeFromCart } from "../../services/cartService.js";
import { formatCurrency } from "../../utils/formatCurrency.js";

function Cart() {
  const [items, setItems] = useState([]);
  const [message, setMessage] = useState("");
  const navigate = useNavigate();

  async function refreshCart() { setItems(await getCart()); }
  useEffect(() => { refreshCart(); }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0), [items]);
  const currency = items[0]?.currency || "USD";

  async function changeQuantity(item, quantity) {
    await updateCartItem(item.id, { quantity: Math.max(1, Number(quantity) || 1) });
    await refreshCart();
  }

  async function removeItem(item) {
    await removeFromCart(item.id, item.size, item.colour);
    await refreshCart();
  }

  return (
    <section className="cart-page page-container">
      <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span>›</span><span aria-current="page">Cart</span></nav>
      <h1>YOUR CART</h1>
      {!items.length ? <div className="cart-empty"><div className="empty-cart-icon">🛍</div><h2>Your cart is empty</h2><p>Looks like you haven't added anything to your cart yet.</p><Link className="button button-primary" to="/shop">Continue Shopping</Link></div> : (
        <div className="cart-layout">
          <section className="cart-items-panel" aria-label="Cart items">
            {items.map((item, index) => <article className="cart-item" key={`${item.id}-${item.size || ""}-${item.colour || ""}-${index}`}>
              <img src={item.image ? (item.image.startsWith("/") ? item.image : `/${item.image}`) : "/images/image%201.png"} alt={item.name} />
              <div className="cart-item-details"><h2>{item.name}</h2>{item.size && <p>Size: {item.size}</p>}{item.colour && <p>Colour: {item.colour}</p>}<strong>{formatCurrency(item.price, item.currency || currency)}</strong></div>
              <div className="cart-item-actions"><label>Qty <input type="number" min="1" value={item.quantity || 1} onChange={(event) => changeQuantity(item, event.target.value)} /></label><button type="button" onClick={() => removeItem(item)} aria-label={`Remove ${item.name}`}>Remove</button></div>
            </article>)}
          </section>
          <aside className="order-summary"><h2>Order Summary</h2><div className="summary-line"><span>Subtotal</span><strong>{formatCurrency(subtotal, currency)}</strong></div><div className="summary-line"><span>Delivery Fee</span><strong>Calculated at checkout</strong></div><div className="summary-total"><span>Total</span><strong>{formatCurrency(subtotal, currency)}</strong></div><button className="button button-primary checkout-button" type="button" onClick={() => navigate("/checkout")}>Go to Checkout →</button><p role="status">{message}</p></aside>
        </div>
      )}
    </section>
  );
}

export default Cart;
