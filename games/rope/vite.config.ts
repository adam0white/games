import { defineConfig } from 'vite';
import { firstTitlePage } from '../../shared/first-title-plugin.ts';

export default defineConfig({
  base: '/rope/',
  plugins: [firstTitlePage()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { main: 'index.html', file: 'file/index.html' } },
  },
  worker: { format: 'es' },
});
