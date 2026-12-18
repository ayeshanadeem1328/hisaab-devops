import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, `npm run dev` proxies /api to the backend running on :5000.
// In Docker/Kubernetes, nginx does the same job (see nginx/default.conf.template).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:5000' } },
});
