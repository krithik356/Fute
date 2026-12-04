import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, forward /api to Express so the browser sees ONE origin (cookies + CSRF work unchanged).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
});
