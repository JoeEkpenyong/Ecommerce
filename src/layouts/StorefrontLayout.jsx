import { Outlet } from 'react-router-dom';

export default function StorefrontLayout() {
  return (
    <>
      <header className="site-header">SHOP.CO</header>
      <main><Outlet /></main>
      <footer className="site-footer">© SHOP.CO</footer>
    </>
  );
}
