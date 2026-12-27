/** Synthetic, loopback-only audit of the CLI, browser geometry and touch activation. */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import type { PhoneFinding } from '../packages/lab-kit/src/audit-phone.ts';

it.skipIf(!process.env.PLAYWRIGHT_MODULE)(
  'audits a clipped control, active tab and hidden sentinel after real phone taps',
  async () => {
    const html = await readFile(new URL('./fixtures/phone-audit.html', import.meta.url));
    const site = createServer((_, response) => {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(html);
    });
    const out = await mkdtemp(join(tmpdir(), 'lab-phone-fixture-'));
    try {
      await new Promise<void>((done) => site.listen(0, '127.0.0.1', done));
      const address = site.address();
      if (!address || typeof address === 'string') throw new Error('No loopback server');
      const steps = join(out, 'steps.json');
      await writeFile(steps, JSON.stringify([{ click: 'Hide clipped example' }, { selector: '#next' }]));
      const code = await promisify(execFile)(
        process.execPath,
        [
          join(import.meta.dirname, 'lab-phone.ts'),
          `http://127.0.0.1:${address.port}/`,
          '--steps',
          steps,
          '--out',
          out,
        ],
        { timeout: 45_000 },
      ).then(
        () => 0,
        (error: { code: unknown }) => error.code,
      );
      expect(code).toBe(1); // The deliberate audit findings make this a failing page.
      const summary = JSON.parse(await readFile(join(out, 'summary.json'), 'utf8')) as {
        results: { findings: PhoneFinding[] }[];
      };
      expect(summary.results).toHaveLength(3);
      const findings = summary.results.map((r) => r.findings);
      expect(findings[0]).toContainEqual(expect.objectContaining({ kind: 'clipped', selector: '#cut' }));
      expect(findings[0]).toContainEqual(
        expect.objectContaining({ kind: 'small-target', selector: '#first' }),
      );
      expect(findings[1]?.some((f) => f.selector === '#clipped')).toBe(false);
      expect(findings[2]).toContainEqual(
        expect.objectContaining({ kind: 'small-target', selector: '#next' }),
      );
      expect(findings[2]?.some((f) => f.selector === '#first')).toBe(false);
      expect(JSON.stringify(findings)).not.toMatch(/#good|#mouse|#hidden|HIDDEN_SENTINEL/);
    } finally {
      site.closeAllConnections();
      await new Promise<void>((done) => site.close(() => done()));
      await rm(out, { recursive: true, force: true });
    }
  },
  60_000,
);
