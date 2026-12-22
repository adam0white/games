/** Combine paired policy shards into one machine-readable dataset and tables. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Counts, emptyCounts } from './dilan-counts.ts';
import type { PolicyResult } from './dilan-sample.ts';

interface Shard {
  edition: string;
  variant: string;
  strengths: Record<string, number | number[]>;
  results: PolicyResult[];
}

const [source, destination, minimum = '20'] = process.argv.slice(2);
if (!source || !destination) throw Error('Pass the shard directory and output directory.');

const groups = new Map<string, Shard>();
let edition: string | undefined;
for (const filename of readdirSync(source)) {
  if (
    !/^dilan-(?:baseline|pull-full|pull-weekly|tired-pull)-(?:first|against|random|quiet|naive|contrarian|thoughtful)(?:-\d+-of-\d+)?\.json$/u.test(
      filename,
    )
  )
    continue;
  const shard: Shard = JSON.parse(readFileSync(join(source, filename), 'utf8'));
  edition ??= shard.edition;
  if (shard.edition !== edition) throw Error('Use a separate directory for each edition.');
  if (!Array.isArray(shard.results)) throw Error(`Missing policy results in ${filename}`);
  const policy = shard.results[0]?.policy;
  if (!policy) continue;
  const key = `${shard.variant}/${policy}`;
  const existing = groups.get(key);
  if (existing && JSON.stringify(existing.strengths) !== JSON.stringify(shard.strengths))
    throw Error(`Conflicting strengths in ${key}`);
  if (existing) existing.results.push(...shard.results);
  else groups.set(key, shard);
}
if (!groups.size) throw Error('No policy shards found.');
if (Number(minimum) >= 20) {
  for (const policy of ['first', 'against', 'random', 'quiet', 'naive', 'contrarian', 'thoughtful'])
    if (!groups.has(`baseline/${policy}`)) throw Error(`Missing required policy ${policy}`);
}

const allocation = (num: number, denom: number) =>
  denom === 0 ? '—' : `${((100 * num) / denom).toFixed(1)}%`;
const voicePair = (pair: { you: number; pull: number }) => `${pair.you.toFixed(3)}/${pair.pull.toFixed(3)}`;
const countsBy = (values: readonly (string | null)[]) => {
  const counts: Record<string, number> = {};
  for (const value of values) {
    const key = value ?? 'none';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
};
const tally = (values: Record<string, number>, labels: Record<string, string> = {}) =>
  Object.entries(values)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, n]) => `${labels[name] ?? name} ${n}`)
    .join(', ');

const summary = [...groups].map(([key, group]) => {
  const runs = group.results.sort((a, b) => a.seed - b.seed);
  const seeds = runs.map((run) => run.seed);
  if (new Set(seeds).size !== runs.length || runs.length < Number(minimum))
    throw Error(`Invalid seed count in ${key} (${runs.length})`);
  const weeks = [1, 2, 3].map((week) => {
    const r = runs.map((run) => {
      const result = run.weeks[week - 1];
      if (result?.week !== week) throw Error(`Missing week ${week} in ${key}, seed ${run.seed}`);
      return result;
    });
    const counts = emptyCounts();
    for (const result of r) {
      for (const name of Object.keys(counts) as (keyof Counts)[]) counts[name] += result.counts[name];
      const n = result.counts;
      if (n.cards !== n.you + n.pull + n.both + n.own + n.borrowed)
        throw Error(`Outcome counts disagree in ${key}, week ${week}: ${JSON.stringify(n)}`);
    }
    const average = (get: (run: PolicyResult) => { you: number; pull: number }) => ({
      you: runs.reduce((sum, run) => sum + get(run).you, 0) / runs.length,
      pull: runs.reduce((sum, run) => sum + get(run).pull, 0) / runs.length,
    });
    return {
      week,
      counts,
      promises: {
        kept: r.reduce((sum, result) => sum + result.promises.kept, 0),
        missed: r.reduce((sum, result) => sum + result.promises.missed, 0),
      },
      endings: countsBy(r.map((result) => result.ending)),
      finalChoice: countsBy(r.map((result) => (week === 2 ? result.eceOffered : result.disposition))),
      evenings: Array.from({ length: 5 }, (_, index) => (week - 1) * 7 + index + 1).map((day) =>
        average((run) => {
          const hands = run.evenings[day];
          if (!hands) throw Error(`Missing day ${day} in ${key}, seed ${run.seed}`);
          return hands;
        }),
      ),
      saturday: average((run) => {
        const result = run.weeks[week - 1];
        if (!result) throw Error('Missing Saturday trust');
        return result.trust.end;
      }),
    };
  });
  return { key, edition, seeds, strengths: group.strengths, weeks, runs };
});
const policyLabels: Record<string, string> = {
  first: 'First option',
  against: 'Against the other voice',
  random: 'Random (including holds and quiet)',
  quiet: 'Always quiet',
  naive: 'Naive newcomer',
  contrarian: 'Contrarian (least willing)',
  thoughtful: 'Thoughtful (reads willingness)',
};
const variantLabels: Record<string, string> = {
  'pull-full': 'Full pull strength',
  'pull-weekly': 'Full pull in weeks one and three',
  'tired-pull': 'Stronger pull when tired',
};
const ordered = summary.sort((a, b) => a.key.localeCompare(b.key));
if (Number(minimum) >= 20) {
  const seedSets = new Set(
    ordered.filter(({ key }) => key.startsWith('baseline/')).map(({ seeds }) => seeds.join()),
  );
  if (seedSets.size !== 1) throw Error('Baseline policies must use the same seeds.');
}
const labels = (key: string) => {
  const [variant = '', policy = ''] = key.split('/');
  return [variantLabels[variant], policyLabels[policy] ?? policy].filter(Boolean).join(' · ');
};
const finalLabels = {
  answer: 'write to Ece',
  call: 'call Mum',
  delete: 'delete note',
  down: 'leave phone down',
  keep: 'keep note',
  offer: 'offer Ece practice',
  revise: 'revise and send note',
  send: 'send note',
};
const rows = ordered.flatMap(({ key, seeds, weeks }) =>
  weeks.map(
    ({ week, counts: n, promises, endings, finalChoice }) =>
      `| ${labels(key)} | ${week} | ${seeds.length}/${n.cards} | ${allocation(n.pull, n.cards)} | ${allocation(n.you + n.both, n.cards)} | ${allocation(n.opposedLost, n.opposed)} | ${promises.kept}/${promises.missed} | ${tally(endings)} | ${tally(finalChoice, finalLabels)} |`,
  ),
);
const curves = ordered.flatMap(({ key, weeks }) =>
  weeks.map(
    ({ week, evenings, saturday }) =>
      `| ${labels(key)} | ${week} | ${[...evenings, saturday].map(voicePair).join(' | ')} |`,
  ),
);
const table = [
  `# Dilan policy measurements for ${edition}`,
  '',
  'Card shares use all shown cards. Opposed losses use only direct disagreements with the unborrowed other voice. Player advice counts when the option chosen matches it, including agreement. Ending counts are per seed. Promises pool all seeds in each row.',
  '',
  '| Policy | Week | Seeds/cards | Other voice | Advice landed | Opposed losses | Kept/missed | Week standing | Saturday choice |',
  '|---|---:|---:|---:|---:|---:|---:|---|---|',
  ...rows,
  '',
  'Mean trust is shown as player/other. Monday–Friday are evening measurements.',
  '',
  '| Policy | Week | Monday | Tuesday | Wednesday | Thursday | Friday | Saturday |',
  '|---|---:|---:|---:|---:|---:|---:|---:|',
  ...curves,
  '',
];
writeFileSync(join(destination, 'dilan-policy-measure.json'), `${JSON.stringify(ordered)}\n`);
writeFileSync(join(destination, 'dilan-policy-tables.md'), table.join('\n'));
