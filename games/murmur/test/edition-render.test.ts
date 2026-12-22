import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';

const runner = fileURLToPath(new URL('./render-dilan.ts', import.meta.url));
async function render(...args: string[]) {
  const { stdout } = await promisify(execFile)(process.execPath, [runner, ...args], { timeout: 300_000 });
  return stdout.trim();
}

it('reads the saved edition on the title Info page before Resume', async () => {
  await render('info');
}, 30_000);

it('reports insistence and the quiet choice at late-2 without inferring cause', async () => {
  await render('play', '1000', 'insist');
}, 60_000);

// SHA-256 of the transcript text. Export games/murmur from origin/main e5953aab,
// copy test/render-dilan.ts and scripts/measure/transcript-dom.ts into that export,
// link Murmur and Glance dependencies, then run node test/render-dilan.ts play SEED POLICY.
it.each([
  [1000, 'against', 'eaa1e5bb936ce3c03c5876a89b81a87151e25d84dabd60692a9c631193a805fa'],
  [1000, 'quiet', 'f74e4f1a773d81d11c088694a6f15b6f447619bb49c06c4b977889d1f73173f5'],
  [1007, 'against', 'd2a76430b6f0d0ee5d6826ffb74aa1d26adba72109e70b887ed99730778a5b55'],
  [1007, 'quiet', 'c5b86f8c1491c776b8a122a4fc691038d0822e94ff189d7b6f3b0f04063ded57'],
  [1019, 'against', '31ccec62e6251f8ae6a3cee0fbf6d72c691ec806f5b2b368db5096e4c9077047'],
  [1019, 'quiet', 'c049f00d4c641ca7e958d4aa3b40fc3dc733f9722ecd5c0c773e651036838648'],
] as const)(
  'renders the original 0.15.0 cards, journal, evenings and Saturday reviews for %i %s',
  async (seed, policy, hash) => {
    expect(await render('play', String(seed), policy)).toBe(`${seed} ${policy} ${hash}`);
  },
  310_000,
);
