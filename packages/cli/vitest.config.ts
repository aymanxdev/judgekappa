import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Resolve workspace packages from source so tests need no prior build.
const src = (pkg: string) => fileURLToPath(new URL(`../${pkg}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@judgekappa/core': src('core'),
      '@judgekappa/report': src('report'),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
