import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { MENUS, type ModuleDef } from '@ems/shared';
import { useAccess } from '../../lib/access';
import { isBuilt } from '../modules/screens';

/**
 * Menus and modules come from the shared catalog. A module shows when the user has Read or
 * Full on it, and a menu shows when at least one of its modules does.
 */
export function MenuBar() {
  const { level } = useAccess();
  const location = useLocation();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const barRef = useRef<HTMLElement>(null);

  // Close the dropdown after navigating, on Escape, and on a click outside the bar.
  useEffect(() => setOpenKey(null), [location.pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenKey(null);
    const onClick = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpenKey(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  const visible = MENUS.map((menu) => ({
    menu,
    modules: (menu.modules as readonly ModuleDef[]).filter(
      (m) => m.showInNav !== false && level(m.key as never) !== 'DENY',
    ),
  })).filter((entry) => entry.modules.length > 0);

  return (
    <nav
      ref={barRef}
      aria-label="Main menu"
      className="relative flex flex-wrap gap-0.5 bg-brand-2 px-2.5 text-brand-fg"
    >
      <Link
        to="/"
        className={`border-b-[3px] px-3.5 py-2.5 text-[13.5px] hover:bg-white/10 ${
          location.pathname === '/' ? 'border-accent bg-white/10' : 'border-transparent'
        }`}
      >
        Home
      </Link>
      {visible.map(({ menu, modules }) => {
        const open = openKey === menu.key;
        const current = location.pathname.startsWith(`/${menu.key}/`);
        return (
          <div key={menu.key} className="relative">
            <button
              type="button"
              aria-expanded={open}
              aria-haspopup="true"
              onClick={() => setOpenKey(open ? null : menu.key)}
              className={`border-b-[3px] px-3.5 py-2.5 text-[13.5px] hover:bg-white/10 ${
                open || current ? 'border-accent bg-white/10' : 'border-transparent'
              }`}
            >
              {menu.name}
            </button>
            {open && (
              <div
                role="menu"
                className="absolute left-0 top-full z-20 max-h-[60vh] min-w-72 overflow-auto rounded-b border border-line bg-surface py-1 text-fg shadow-xl"
              >
                {modules.map((m) => (
                  <NavLink
                    key={m.key}
                    role="menuitem"
                    to={`/${menu.key}/${m.key}`}
                    className={({ isActive }) =>
                      `flex items-baseline gap-2.5 px-3.5 py-1.5 hover:bg-sel ${isActive ? 'bg-tint font-semibold' : ''}`
                    }
                  >
                    <span className="flex-1">{m.name}</span>
                    {!isBuilt(m.key as never) && <span className="text-[11px] text-muted">soon</span>}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
