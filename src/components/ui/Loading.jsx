import SkeletonLoader from './SkeletonLoader.jsx';

export default function Loading({ label = 'Loading', fullPage = false }) {
  return <div className={fullPage ? 'ui-loading-skeleton-page' : 'ui-loading-skeleton-inline'}><SkeletonLoader variant={fullPage ? 'page' : 'support'} label={label} count={3} /></div>;
}
