export default function Loading({ label = 'Loading', fullPage = false }) {
  return (
    <div className={`ui-loading${fullPage ? ' ui-loading--page' : ''}`} role="status" aria-live="polite">
      <span className="ui-loading__spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
