import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// -- The SpaceCA API port comes from the repo's .env (PORT, see src/config.py), default 8080.
// -- Proxying /api avoids CORS in development.
export default defineConfig(({ mode }) => {
  const port = Number(loadEnv(mode, '..', '').PORT) || 8080;
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: { '/api': `http://localhost:${port}` },
    },
  };
});
