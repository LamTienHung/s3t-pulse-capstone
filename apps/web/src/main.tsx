import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { applyTheme, initialTheme } from './context/theme';
import { router } from './router';
import './styles/tokens.css';
import './styles/app.css';
import './styles/shell.css';

// Apply the theme before the first paint so the page never flashes the wrong colors
applyTheme(initialTheme());

// React 19 root API (legacy ReactDOM.render was removed in React 19)
const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);