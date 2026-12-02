import { Navigate, Route, Routes } from 'react-router-dom';
import StorefrontLayout from '../layouts/StorefrontLayout.jsx';
import Home from '../pages/storefront/Home.jsx';
import Shop from '../pages/storefront/Shop.jsx';
import ProductDetails from '../pages/storefront/ProductDetails.jsx';
import Cart from '../pages/storefront/Cart.jsx';
import Checkout from '../pages/storefront/Checkout.jsx';
import About from '../pages/storefront/About.jsx';
import Contact from '../pages/storefront/Contact.jsx';
import Login from '../pages/auth/Login.jsx';
import Register from '../pages/auth/Register.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/product/:productId" element={<ProductDetails />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
