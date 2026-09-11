import { defineConfig } from 'tsup';

// The workspace packages are bundled in so the published package has a single
// runtime dependency (yaml). Everything else is the Node standard library.
export default defineConfig({
  entry: { cli: 'src/cli.ts', index: 'src/index.ts' },
  format: ['esm'],
  dts: { entry: { index: 'src/index.ts' } },
  sourcemap: true,
  clean: true,
  target: 'node20',
  noExternal: ['@judgekappa/core', '@judgekappa/report'],
  banner: ({ format }) => (format === 'esm' ? { js: '' } : {}),
});
