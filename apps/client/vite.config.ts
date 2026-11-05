import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The browser tests start their own server on another port and point the client at it.
const apiTarget = process.env.EMS_API_URL ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Reachable from other machines on the local network during development.
    host: true,
    port: 5173,
    proxy: {
      // xfwd passes the browser's real address on, for the sign-in address restrictions.
      '/api': { target: apiTarget, changeOrigin: true, xfwd: true },
    },
  },
});
