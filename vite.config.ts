import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist/client', emptyOutDir: true, target: 'es2022', cssTarget: ['chrome123', 'safari17.5', 'firefox120'] },
  server: { proxy: { '/api': { target: 'http://localhost:8791', ws: true, headers: { origin: 'http://localhost:8791' } } } },
});
