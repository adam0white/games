import { createRequire } from 'node:module';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { firstTitlePage } from '../../shared/first-title-plugin.ts';

const require = createRequire(import.meta.url);
const { version: frameworkVersion } = require('@adam0white/human-framework/package.json') as {
  version: string;
};

export default defineConfig({
  base: '/watch/',
  plugins: [react(), firstTitlePage()],
  define: { __HF_PACKAGE_VERSION__: JSON.stringify(frameworkVersion) },
  build: { target: 'es2022' },
  worker: { format: 'es' },
});
