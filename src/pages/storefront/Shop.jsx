import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ProductGrid from "../../components/products/ProductGrid.jsx";
import { getProducts } from "../../services/productService.js";

function Shop() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const category = searchParams.get("category") || "";
  const search = searchParams.get("q") || "";
  const sort = searchParams.get("sort") || "featured";

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProducts({ category, search, sort })
      .then((items) => { if (active) setProducts(items); })
      .catch(() => { if (active) setProducts([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [category, search, sort]);

  function updateSort(event) {
    const next = new URLSearchParams(searchParams);
    next.set("sort", event.target.value);
    setSearchParams(next);
  }

  return (
    <section className="store-page page-container">
      <nav className="store-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span>›</span><span aria-current="page">Shop</span></nav>
      <div className="store-heading">
        <div><h1>{category ? category.replaceAll("-", " ") : "All Products"}</h1><p>{loading ? "Loading products…" : `Showing ${products.length} products`}</p></div>
        <label className="sort-control">Sort by <select value={sort} onChange={updateSort}>
          <option value="featured">Most relevant</option><option value="newest">Newest</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option>
        </select></label>
      </div>
      <ProductGrid products={products} loading={loading} />
    </section>
  );
}

export default Shop;
