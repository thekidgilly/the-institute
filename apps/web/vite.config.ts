import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const pkg = (p: string) => decodeURIComponent(new URL(`../../packages/${p}/src/index.ts`, import.meta.url).pathname);

// Two modes:
//  - default: the Director interface talks to the Node server over WebSocket (dev proxy below).
//  - standalone: the simulation runs inside the browser with local behaviour only (used for the preview).
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'standalone' ? './' : '/',
  define: { __STANDALONE__: JSON.stringify(mode === 'standalone'), __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? 'dev') },
  resolve: {
    alias: {
      '@institute/shared': pkg('shared'),
      '@institute/sim': pkg('sim'),
      '@institute/ai/local': decodeURIComponent(new URL('../../packages/ai/src/local/index.ts', import.meta.url).pathname),
      '@institute/ai': pkg('ai'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
  },
}));
