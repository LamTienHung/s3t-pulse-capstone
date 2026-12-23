import { createBrowserRouter } from 'react-router';
import { Shell, type RouteHandle } from './app/Shell';
import { RouteError } from './app/RouteError';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { FeedPage } from './features/feed/FeedPage';

// Vite's BASE_URL is "/" locally and "/s3t-pulse-capstone/" on GitHub Pages
export const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

const handle = (title: string): RouteHandle => ({ title });

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Shell />,
      errorElement: <RouteError />,
      children: [
        { index: true, element: <HomePage />, handle: handle('Home') },
        { path: 'feed', element: <FeedPage />, handle: handle('Evidence feed') },
        { path: '*', element: <NotFoundPage />, handle: handle('Page not found') },
      ],
    },
  ],
  { basename },
);