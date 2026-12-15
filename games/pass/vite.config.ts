import { defineConfig } from 'vite';
import { firstTitlePage } from '../../shared/first-title-plugin.ts';

export default defineConfig({
  base: '/pass/',
  plugins: [firstTitlePage()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  worker: { format: 'es' },
});
