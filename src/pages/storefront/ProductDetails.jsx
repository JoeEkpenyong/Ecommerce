import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getProductById } from "../../services/productService.js";
import { addToCart } from "../../services/cartService.js";
import { formatCurrency } from "../../utils/formatCurrency.js";

function ProductDetails() {
  const { productId } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProductById(productId).then((item) => { if (active) setProduct(item); })
      .catch(() => { if (active) setProduct(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId]);

  async function handleAddToCart() {
    try {
      await addToCart({ ...product, quantity });
      setMessage("Product added to your cart.");
    } catch (error) {
      setMessage(error.message || "Unable to add this product.");
    }
  }

  if (loading) return <section className="page-container store-page"><p role="status">Loading product…</p></section>;
  if (!product) return <section className="page-container store-page"><h1>Product not found</h1><Link to="/shop">Return to shop</Link></section>;

  const image = product.image ? (product.image.startsWith("/") ? product.image : `/${product.image}`) : "/images/image%201.png";
  return (
    <section className="product-page page-container">
      <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span>›</span><Link to="/shop">Shop</Link><span>›</span><span aria-current="page">{product.name}</span></nav>
      <div className="product-overview">
        <div className="product-main-image"><img src={image} alt={product.name} /></div>
        <div className="product-information">
          <h1>{product.name}</h1>
          <p className="product-rating">★ {Number(product.rating || 0).toFixed(1)}/5</p>
          <p className="product-price">{formatCurrency(product.price, product.currency || "USD")}</p>
          <p>{product.description || "A comfortable addition to your everyday wardrobe."}</p>
          <p>{Number(product.stock || 0) > 0 ? "In stock" : "Currently unavailable"}</p>
          <label>Quantity <input type="number" min="1" max={Math.max(1, Number(product.stock || 99))} value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))} /></label>
          <button className="button button-primary" type="button" disabled={Number(product.stock || 0) < 1} onClick={handleAddToCart}>Add to Cart</button>
          <p role="status" aria-live="polite">{message}</p>
        </div>
      </div>
    </section>
  );
}

export default ProductDetails;
