import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../lib/auth.jsx';

// Signed-in staff member, with sign out.
export default function AccountMenu({ light = false }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);

  if (!user) return null;
  const label = user.name || user.email;
  const initials = user.name
    ? user.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('')
    : user.email.slice(0, 1).toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${label}`}
        onClick={() => setOpen(o => !o)}
        className={`grid size-10 cursor-pointer place-items-center rounded-full border-0 font-display text-sm font-bold transition ${
          light ? 'bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25' : 'bg-accent-soft text-accent hover:brightness-95'
        }`}
      >
        {initials}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-64 animate-rise rounded-2xl bg-surface p-2 text-ink shadow-xl ring-1 ring-line">
          <div className="px-3 py-2">
            {user.name && <strong className="block truncate">{user.name}</strong>}
            <span className={`block truncate ${user.name ? 'text-sm text-muted' : 'font-semibold'}`}>{user.email}</span>
          </div>
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" to="/team" onClick={() => setOpen(false)} className="block w-full rounded-lg px-3 py-2 text-left text-ink no-underline hover:bg-bg">
            Team
          </Link>
          <button role="menuitem" type="button" onClick={logout} className="block w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 py-2 text-left text-ink hover:bg-bg">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
