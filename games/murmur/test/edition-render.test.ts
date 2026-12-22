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

// Transcript SHA-256 from e5953aab (node test/render-dilan.ts play SEED POLICY).
// Where the same play also has complete Saturday fingerprints from ade826b2, check both
// in one pass. The third state policy, 1019 first, has no transcript (edition.test.ts).
// The six plays are separate processes, so they run side by side.
it.concurrent.each([
  [
    1000,
    'against',
    'eaa1e5bb936ce3c03c5876a89b81a87151e25d84dabd60692a9c631193a805fa',
    [
      '38282041873955b34eb2172a0c41bc8c6442956c8ff33ebbe011c5cc996041f3',
      '9c60b13c5a7dd2a87a440220da913818e8807576b442b72fe4ca4a6ab230cf5a',
      'fcbb03cf19dc0eb74af7cda3d8f76210bbad6add78d274670b05dd56f5e82a60',
    ],
  ],
  [1000, 'quiet', 'f74e4f1a773d81d11c088694a6f15b6f447619bb49c06c4b977889d1f73173f5'],
  [1007, 'against', 'd2a76430b6f0d0ee5d6826ffb74aa1d26adba72109e70b887ed99730778a5b55'],
  [
    1007,
    'quiet',
    'c5b86f8c1491c776b8a122a4fc691038d0822e94ff189d7b6f3b0f04063ded57',
    [
      '6d01cbc3a06ec2fb24ff8b84b3632173136826d3263fe87374d6f4aec4352861',
      '8bc685ba53ef5168c9bbeb111983eda1f39de7c886b4654cafc87a3627b2d8de',
      '11884d32c95a52e48d20f5788199e5543fcad5875ec5121218e9a59431d6c1e2',
    ],
  ],
  [1019, 'against', '31ccec62e6251f8ae6a3cee0fbf6d72c691ec806f5b2b368db5096e4c9077047'],
  [1019, 'quiet', 'c049f00d4c641ca7e958d4aa3b40fc3dc733f9722ecd5c0c773e651036838648'],
] as const)(
  'renders the original 0.15.0 cards, journal, evenings and Saturday reviews for %i %s',
  async (seed, policy, hash, saturdays?: readonly string[]) => {
    const result = await render(saturdays ? 'pins' : 'play', String(seed), policy);
    expect(result.split(' ')).toEqual([String(seed), policy, hash, ...(saturdays ?? [])]);
  },
  310_000,
);
