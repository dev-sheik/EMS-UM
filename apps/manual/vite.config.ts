import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// `npm run dev` also starts the Worker API (with a local D1) on 8787; Vite proxies /api to it.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': r('./src'), '@shared': r('./shared') } },
  server: { host: true, port: 5180, proxy: { '/api': 'http://localhost:8787' } },
  build: { sourcemap: false, chunkSizeWarningLimit: 600 },
});
