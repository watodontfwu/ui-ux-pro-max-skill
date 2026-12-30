import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    // Accounts and coupons live in the small API beside the app.
    proxy: { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:4000' } },
  },
});
