import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/common/Header.jsx';
import Footer from '../components/common/Footer.jsx';
import FloatingCart from '../components/common/FloatingCart.jsx';

export default function StorefrontLayout() {
  const { pathname } = useLocation();
  const isCartPage = pathname === '/cart';
  const hideHeaderAndFooter = isCartPage || pathname === '/checkout';

  return (
    <>
      {!hideHeaderAndFooter && <Header />}
      <main><Outlet /></main>
      {!isCartPage && <FloatingCart />}
      {!hideHeaderAndFooter && <Footer />}
    </>
  );
}
