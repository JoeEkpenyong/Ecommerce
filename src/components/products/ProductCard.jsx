import { Link } from "react-router-dom";
import { formatCurrency } from "../../utils/formatCurrency.js";

function ProductCard({ product }) {
  const image = product.image ? (product.image.startsWith("/") ? product.image : `/${product.image}`) : "/images/image%201.png";
  return (
    <article className="product-card">
      <Link className="product-image" to={`/product/${encodeURIComponent(product.id)}`}>
        <img src={image} alt={product.name} loading="lazy" />
      </Link>
      <h3><Link to={`/product/${encodeURIComponent(product.id)}`}>{product.name}</Link></h3>
      <p className="product-rating" aria-label={`Rated ${product.rating || 0} out of 5`}>★ {Number(product.rating || 0).toFixed(1)}/5</p>
      <p className="product-price">{formatCurrency(product.price, product.currency || "USD")}</p>
    </article>
  );
}

export default ProductCard;
