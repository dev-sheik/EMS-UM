import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Reachable from other machines on the local network during development.
    host: true,
    port: 5173,
    proxy: {
      // xfwd passes the browser's real address on, for the sign-in address restrictions.
      '/api': { target: 'http://localhost:4000', changeOrigin: true, xfwd: true },
    },
  },
});
