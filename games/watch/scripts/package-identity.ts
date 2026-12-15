/** Give native commands the same installed framework identity as the browser build. */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { version: packageVersion } = require('@adam0white/human-framework/package.json') as {
  version: string;
};
const definitions = globalThis as typeof globalThis & { __HF_PACKAGE_VERSION__?: string };
if (definitions.__HF_PACKAGE_VERSION__ !== undefined && definitions.__HF_PACKAGE_VERSION__ !== packageVersion)
  throw new Error('The command and framework package identities differ.');
definitions.__HF_PACKAGE_VERSION__ = packageVersion;
