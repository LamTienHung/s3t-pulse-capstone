import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useMatches } from 'react-router';
import { useAuthActions, useAuthState } from '../context/AuthContext';
import { useTheme, useThemeActions } from '../context/ThemeContext';
import { ConsentDialog } from '../agent/ConsentDialog';
import { useWebMcpTools } from '../agent/useWebMcpTools';
import { DebugTools } from './DebugTools';
import { NavDrawer } from './NavDrawer';

export interface RouteHandle {
  title: string;
}

function isRouteHandle(handle: unknown): handle is RouteHandle {
  return typeof handle === 'object' && handle !== null && 'title' in handle && typeof handle.title === 'string';
}

const NAV_ID = 'primary-nav';

// Page frame shared by every route: skip link, header, primary navigation, <main>, footer
export function Shell() {
  const { user, loading } = useAuthState();
  const { openAuth, signOut } = useAuthActions();
  const theme = useTheme();
  const { toggleTheme } = useThemeActions();

  const [navOpen, setNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useWebMcpTools(); // WebMCP: expose the app's tools to the browser's AI agent

  // Document title comes from the deepest route that declares one
  const title = useMatches()
    .map((m) => m.handle)
    .filter(isRouteHandle)
    .at(-1)?.title;
  useEffect(() => {
    document.title = title ? `${title} · S3T Pulse` : 'S3T Pulse';
  }, [title]);

  // After a client-side navigation, move focus to <main> so keyboard and screen-reader users
  // start reading the new page. Comparing with the last path (not a "first render" flag) keeps
  // the initial load untouched even when StrictMode runs this effect twice.
  const lastPathname = useRef(pathname);
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    mainRef.current?.focus();
  }, [pathname]);

  return (
    <div className="app-layout">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="app-header">
        <button
          ref={menuButtonRef}
          type="button"
          className="menu-button"
          aria-expanded={navOpen}
          aria-controls={NAV_ID}
          onClick={() => setNavOpen((open) => !open)}
        >
          Menu
        </button>

        <Link to="/" className="brand">
          S3T Pulse
        </Link>

        <div className="header-actions">
          <button type="button" aria-pressed={theme === 'dark'} onClick={toggleTheme}>
            Dark theme
          </button>
          {loading ? (
            <span className="header-user">Checking sign-in…</span>
          ) : user ? (
            <>
              <span className="header-user">Hi, {user.displayName ?? user.email}</span>
              <button type="button" onClick={() => void signOut()}>
                Log out
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => openAuth('signin')}>
                Sign in
              </button>
              <button type="button" onClick={() => openAuth('signup')}>
                Sign up
              </button>
            </>
          )}
        </div>
      </header>

      <div className="app-body">
        <NavDrawer
          id={NAV_ID}
          open={navOpen}
          onNavigate={() => setNavOpen(false)}
          onEscape={() => {
            setNavOpen(false);
            menuButtonRef.current?.focus();
          }}
        />
        <main id="main" ref={mainRef} tabIndex={-1} className="app-main">
          <Outlet />
          <DebugTools />
        </main>
      </div>

      <ConsentDialog />

      <footer className="app-footer">
        S3T Pulse · UIT S3T Lab 6 capstone. Clubs, fans and incidents shown here are fictional.
      </footer>
    </div>
  );
}