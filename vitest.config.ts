import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  define: { __STANDALONE__: 'true' },
  resolve: {
    alias: {
      '@institute/shared': r('./packages/shared/src/index.ts'),
      '@institute/sim': r('./packages/sim/src/index.ts'),
      phaser: r('./node_modules/phaser/dist/phaser.js'),
      '@institute/ai/local': r('./packages/ai/src/local/index.ts'),
      '@institute/ai': r('./packages/ai/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts', 'apps/*/test/**/*.test.tsx'],
    environment: 'node',
    testTimeout: 20000,
  },
});
