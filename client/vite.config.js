import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The browser only ever talks to one origin, so cookies work and CORS isn't needed.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
