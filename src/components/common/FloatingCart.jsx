import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { readCart } from '../../data/products.js';

export default function FloatingCart() {
  const [cartCount, setCartCount] = useState(() =>
    readCart().reduce((total, item) => total + (Number(item.quantity) || 0), 0),
  );

  useEffect(() => {
    const updateCartCount = () => {
      setCartCount(
        readCart().reduce((total, item) => total + (Number(item.quantity) || 0), 0),
      );
    };

    window.addEventListener('shopco-cart-updated', updateCartCount);
    window.addEventListener('storage', updateCartCount);

    return () => {
      window.removeEventListener('shopco-cart-updated', updateCartCount);
      window.removeEventListener('storage', updateCartCount);
    };
  }, []);

  return (
    <Link
      className="floating-cart"
      to="/cart"
      aria-label={`Open shopping cart, ${cartCount} items`}
      title="View shopping cart"
    >
      <svg
        width="25"
        height="25"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M3 3H5L7.2 14.1C7.3 14.6 7.8 15 8.3 15H18.2C18.7 15 19.1 14.7 19.3 14.2L21 7H6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9" cy="19" r="1.5" fill="currentColor" />
        <circle cx="18" cy="19" r="1.5" fill="currentColor" />
      </svg>
      <span className="floating-cart-label">Cart</span>
      {cartCount > 0 && (
        <span className="floating-cart-count" aria-hidden="true">
          {cartCount > 99 ? '99+' : cartCount}
        </span>
      )}
    </Link>
  );
}
