import { useEffect, useRef, useState } from 'react';

export default function Dropdown({ label, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    const closeOutside = (event) => {
      if (root.current && !root.current.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  return (
    <div className="ui-dropdown" ref={root}>
      <button type="button" className="ui-dropdown__trigger" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {label}<span aria-hidden="true">⌄</span>
      </button>
      {open && <div className={`ui-dropdown__menu ui-dropdown__menu--${align}`} role="menu"
        onClick={(event) => {
          if (event.target.closest('a, button, [role="menuitem"]')) setOpen(false);
        }}>
        {children}
      </div>}
    </div>
  );
}
