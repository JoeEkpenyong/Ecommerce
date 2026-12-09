import React from 'react';
import '../../styles/skeleton.css';

function Block({ className = '' }) {
  return <span className={`skeleton-block ${className}`} aria-hidden="true" />;
}

function ProductCards({ count = 4 }) {
  return <div className="skeleton-products">{Array.from({ length: count }, (_, index) => (
    <article className="skeleton-product" key={index}>
      <Block className="skeleton-product__image" />
      <Block className="skeleton-line skeleton-line--wide" />
      <Block className="skeleton-line skeleton-line--short" />
      <Block className="skeleton-line skeleton-line--price" />
    </article>
  ))}</div>;
}

function Rows({ count = 5 }) {
  return <div className="skeleton-rows">{Array.from({ length: count }, (_, index) => (
    <div className="skeleton-row" key={index}>
      <Block className="skeleton-row__thumb" />
      <div className="skeleton-row__copy">
        <Block className="skeleton-line skeleton-line--wide" />
        <Block className="skeleton-line skeleton-line--short" />
      </div>
      <Block className="skeleton-line skeleton-line--price" />
    </div>
  ))}</div>;
}

function Stats({ count = 4 }) {
  return <div className="skeleton-stats">{Array.from({ length: count }, (_, index) => (
    <div className="skeleton-stat" key={index}>
      <Block className="skeleton-line skeleton-line--short" />
      <Block className="skeleton-line skeleton-line--stat" />
    </div>
  ))}</div>;
}

export default function SkeletonLoader({ variant = 'page', count, label = 'Loading content' }) {
  let content;

  switch (variant) {
    case 'inline':
      content = <Block className="skeleton-inline-line" />;
      break;
    case 'products':
      content = <ProductCards count={count || 8} />;
      break;
    case 'product-detail':
      content = <div className="skeleton-product-detail"><Block className="skeleton-detail-image" /><div className="skeleton-detail-copy"><Block className="skeleton-line skeleton-line--wide" /><Block className="skeleton-line skeleton-line--medium" /><Block className="skeleton-line skeleton-line--price" /><Block className="skeleton-line skeleton-line--wide" /><Block className="skeleton-line skeleton-line--wide" /><Block className="skeleton-detail-action" /></div></div>;
      break;
    case 'account':
      content = <div className="skeleton-account"><Block className="skeleton-account__nav" /><div className="skeleton-account__main"><Block className="skeleton-line skeleton-line--title" /><Stats count={3} /><Rows count={3} /></div></div>;
      break;
    case 'order':
      content = <><Block className="skeleton-line skeleton-line--title" /><Block className="skeleton-order-card" /><Rows count={3} /></>;
      break;
    case 'admin':
      content = <><Stats count={4} /><Stats count={4} /><Block className="skeleton-line skeleton-line--title" /><Rows count={count || 6} /></>;
      break;
    case 'support':
      content = <><Block className="skeleton-line skeleton-line--title" /><Rows count={count || 5} /></>;
      break;
    case 'cart':
    case 'checkout':
      content = <div className="skeleton-cart-layout"><Rows count={3} /><Block className="skeleton-cart-summary" /></div>;
      break;
    case 'home':
      content = <><Block className="skeleton-home-hero" /><Block className="skeleton-line skeleton-line--title" /><ProductCards count={4} /><Block className="skeleton-line skeleton-line--title" /><ProductCards count={4} /></>;
      break;
    default:
      content = <><Block className="skeleton-line skeleton-line--title" /><Block className="skeleton-panel" /><Stats count={3} /><Rows count={4} /></>;
  }

  return <section className={`skeleton-loader skeleton-loader--${variant}`} role="status" aria-live="polite" aria-busy="true" aria-label={label}>
    <span className="sr-only">{label}</span>
    {content}
  </section>;
}
