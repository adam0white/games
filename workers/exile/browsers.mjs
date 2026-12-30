// The Lab lockfile pins Playwright and its browser builds. Resolve it
// relative to this checkout even when the check starts in a subdirectory.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const manifest = process.env.PLAYWRIGHT
  ? resolve(process.env.PLAYWRIGHT, 'package.json')
  : new URL('../../lab/package.json', import.meta.url);
const browsers = createRequire(manifest)('playwright');

export default browsers;
export const { chromium } = browsers;
