import * as Sentry from '@sentry/react';
import { createBrowserRouter } from 'react-router';
import { Shell, type RouteHandle } from './app/Shell';
import { RouteError } from './app/RouteError';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { DossierPage } from './features/dossier/DossierPage';
import { DossiersPage } from './features/dossier/DossiersPage';
import { FeedPage } from './features/feed/FeedPage';
import { ReelsPage } from './features/reels/ReelsPage';
import { StreakPage } from './features/streak/StreakPage';

// Vite's BASE_URL is "/" locally and "/s3t-pulse-capstone/" on GitHub Pages
export const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

const handle = (title: string): RouteHandle => ({ title });

// A function, not a module-level constant: main.tsx calls it after Sentry.init(), so the
// Sentry wrapper can name page-load and navigation spans after the route patterns
export function createAppRouter() {
  const createRouter = Sentry.wrapCreateBrowserRouter(createBrowserRouter);
  return createRouter(
    [
      {
        path: '/',
        element: <Shell />,
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage />, handle: handle('Home') },
          { path: 'feed', element: <FeedPage />, handle: handle('Evidence feed') },
          { path: 'reels', element: <ReelsPage />, handle: handle('Reels') },
          { path: 'dossiers', element: <DossiersPage />, handle: handle('Evidence dossiers') },
          { path: 'dossier/:id', element: <DossierPage />, handle: handle('Dossier') },
          { path: 'streak', element: <StreakPage />, handle: handle('Man Dan FC tracker') },
          { path: '*', element: <NotFoundPage />, handle: handle('Page not found') },
        ],
      },
    ],
    { basename },
  );
}