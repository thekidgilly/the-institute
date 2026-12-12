import { build } from 'esbuild';
await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'dist/main.js',
  sourcemap: true,
  // Third-party packages stay external and load from node_modules; workspace packages are bundled.
  packages: 'external',
  plugins: [
    {
      name: 'bundle-workspace',
      setup(b) {
        b.onResolve({ filter: /^@institute\// }, () => undefined);
      },
    },
  ],
  alias: {
    '@institute/shared': '../../packages/shared/src/index.ts',
    '@institute/sim': '../../packages/sim/src/index.ts',
    '@institute/ai': '../../packages/ai/src/index.ts',
  },
  banner: { js: '// THE INSTITUTE server bundle' },
});
console.log('Server built to apps/server/dist/main.js');
