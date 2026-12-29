import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { headersPlugin } from './vite.headers';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), tailwindcss(), headersPlugin(env.VITE_API_URL, env.VITE_CONTACT_EMAIL)],
    server: {
      port: 5173,
      // In development, /api calls go to the API server, so no cross-site setup is needed
      proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: true } },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      css: false,
    },
  };
});