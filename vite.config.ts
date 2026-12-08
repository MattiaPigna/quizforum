import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SERVER = 'http://localhost:8080';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/client', emptyOutDir: true },
  server: {
    host: true,
    proxy: {
      '/api': SERVER,
      '/media': SERVER,
      '/ws': { target: SERVER, ws: true },
    },
  },
});
