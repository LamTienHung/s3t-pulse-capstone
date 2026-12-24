import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// GitHub Pages only knows real files. A deep link such as /dossier/42 would be a 404,
// so the built index.html is also published as 404.html and React Router takes over from there.
function spaFallback(): Plugin {
  let outDir = '';
  return {
    name: 'spa-fallback-404',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir); // honours --outDir (Lighthouse build)
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

// The deploy workflow sets BASE_PATH=/s3t-pulse-capstone/ for GitHub Pages; local dev uses '/'.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), spaFallback()],
  server: { port: 5173 },
  build: {
    rollupOptions: {
      output: {
        // Vendor chunks change less often than app code, so returning visitors reuse them from cache
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('node_modules/react-router')) return 'router';
          if (id.includes('node_modules/@firebase') || id.includes('node_modules/firebase')) return 'firebase';
          if (id.includes('node_modules/@sentry')) return 'sentry';
          if (id.includes('node_modules/zod')) return 'zod';
          return 'vendor';
        },
      },
    },
  },
});