import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Port 3000 matches the backend's default CORS origin (FRONTEND_URL in main.ts).
export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
});
