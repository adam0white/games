import { defineConfig } from 'vitest/config';
import { firstTitlePage } from '../../shared/first-title-plugin.ts';

export default defineConfig({
  base: '/stairwell/',
  plugins: [firstTitlePage()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { input: { main: 'index.html', file: 'file/index.html' } },
  },
  worker: { format: 'es' },
  test: { include: ['test/**/*.test.ts'], testTimeout: 120_000, maxWorkers: 1 },
});
