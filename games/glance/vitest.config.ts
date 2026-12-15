import { defineConfig } from 'vitest/config';

// GAME test-process concurrency only. Many tests play or replay part of a real night, which takes several seconds
// of processor time, so a busy machine needs more than the usual five seconds.
export default defineConfig({ test: { maxWorkers: 1, testTimeout: 60_000, hookTimeout: 120_000 } });
