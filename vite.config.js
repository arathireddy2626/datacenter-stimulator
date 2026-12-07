import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    // The browser uses one API origin for authentication, application data, and email.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
});
