import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const repoRoot = new URL('../../', import.meta.url).pathname;

export default defineConfig(({ mode }) => {
  // Only the proxy target is read here; nothing from .env is exposed to the browser bundle.
  const env = loadEnv(mode, repoRoot, '');
  const target = env.API_PROXY_TARGET || 'http://127.0.0.1:3001';
  return {
    plugins: [react()],
    envDir: repoRoot,
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') },
      },
    },
  };
});
