import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Web unit and component tests: jsdom, no API or database needed.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
  },
});
