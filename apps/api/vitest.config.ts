import { defineConfig } from 'vitest/config';

// Unit tests only: no database needed. Integration tests (*.int.test.ts) use vitest.int.config.ts.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/**/*.int.test.ts', '**/node_modules/**'],
  },
});
