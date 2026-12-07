import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/common/Header.jsx';
import Footer from '../components/common/Footer.jsx';
import FloatingCart from '../components/common/FloatingCart.jsx';

export default function StorefrontLayout() {
  const { pathname } = useLocation();
  const isCartPage = pathname === '/cart';

  return (
    <>
      {!isCartPage && <Header />}
      <main><Outlet /></main>
      {!isCartPage && <FloatingCart />}
      {!isCartPage && <Footer />}
    </>
  );
}
