import { useEffect } from 'react';

export default function Modal({ open, onClose, title, children, actions, size = 'medium' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="ui-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}>
      <section className={`ui-modal ui-modal--${size}`} role="dialog" aria-modal="true" aria-labelledby="ui-modal-title">
        <header className="ui-modal__header">
          <h2 id="ui-modal-title">{title}</h2>
          <button type="button" className="ui-modal__close" onClick={onClose} aria-label="Close dialog">×</button>
        </header>
        <div className="ui-modal__body">{children}</div>
        {actions && <footer className="ui-modal__actions">{actions}</footer>}
      </section>
    </div>
  );
}
