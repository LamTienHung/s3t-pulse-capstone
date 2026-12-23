import { NavLink } from 'react-router';
import { NAV_ITEMS } from './navItems';

interface NavDrawerProps {
  id: string;
  open: boolean;
  onNavigate: () => void;
  onEscape: () => void;
}

// Primary navigation. On a narrow layout it is a drawer toggled by the Menu button;
// on a wide layout (container query in shell.css) it is always visible as a sidebar.
export function NavDrawer({ id, open, onNavigate, onEscape }: NavDrawerProps) {
  return (
    <nav
      id={id}
      className="nav-drawer"
      aria-label="Primary"
      data-open={open}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onEscape();
      }}
    >
      <ul>
        {NAV_ITEMS.map((item) => (
          <li key={item.to}>
            {/* NavLink sets aria-current="page" on the active link */}
            <NavLink to={item.to} end={item.end} onClick={onNavigate}>
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}