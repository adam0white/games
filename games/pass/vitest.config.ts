import { defineConfig } from 'vitest/config';

// Most of these tests play real kitchen nights. Five seconds is too short for that on a busy machine.
export default defineConfig({ test: { testTimeout: 120_000, hookTimeout: 120_000 } });
