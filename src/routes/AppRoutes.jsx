import { Route, Routes } from "react-router-dom";
import StorefrontLayout from "../layouts/StorefrontLayout.jsx";
import Home from "../pages/storefront/Home.jsx";
import PlaceholderPage from "../pages/PlaceholderPage.jsx";

function AppRoutes() {
  return (
    <Routes>
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<PlaceholderPage title="Shop" />} />
        <Route path="/product/:productId" element={<PlaceholderPage title="Product details" />} />
        <Route path="/cart" element={<PlaceholderPage title="Shopping cart" />} />
        <Route path="/checkout" element={<PlaceholderPage title="Checkout" />} />
        <Route path="*" element={<PlaceholderPage title="Page not found" />} />
      </Route>
    </Routes>
  );
}

export default AppRoutes;
