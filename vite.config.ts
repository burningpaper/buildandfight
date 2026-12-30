import { defineConfig } from 'vite';
import { SERVER_PORT } from './shared/config.ts';

// The client lives in client/, but it imports from shared/ and art/ one level up.
// Building into dist/ at the project root lets the Node server find it without
// knowing anything about Vite.
export default defineConfig({
  root: 'client',
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'safari16.4',
    // Pixi, Planck, the levels and the art make one bundle of about 1.1 MB, or 320 kB once
    // the server has gzipped it; fine on home Wi-Fi.
    chunkSizeWarningLimit: 1200,
    // Two pages: the game, and the release notes at /releases.
    rolldownOptions: { input: ['client/index.html', 'client/releases/index.html'] },
  },
  server: {
    host: true,
    fs: { allow: ['..'] },
    proxy: {
      '/ws': { target: `ws://localhost:${SERVER_PORT}`, ws: true },
      '/api': { target: `http://localhost:${SERVER_PORT}` },
    },
  },
});
