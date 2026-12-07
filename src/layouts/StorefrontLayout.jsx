import { Outlet } from 'react-router-dom';
import Header from '../components/common/Header.jsx';
import Footer from '../components/common/Footer.jsx';
import FloatingCart from '../components/common/FloatingCart.jsx';

export default function StorefrontLayout() {
  return (
    <>
      <Header />
      <main><Outlet /></main>
      <FloatingCart />
      <Footer />
    </>
  );
}
