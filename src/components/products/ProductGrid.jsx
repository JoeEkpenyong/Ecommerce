import ProductCard from "./ProductCard.jsx";

function ProductGrid({ products = [], loading = false, emptyMessage = "No products found." }) {
  if (loading) return <p className="loading-state" role="status">Loading products…</p>;
  if (!products.length) return <p className="empty-state">{emptyMessage}</p>;
  return <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

export default ProductGrid;
