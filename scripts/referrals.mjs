// Visits by campaign token, referring site, page, country and device, from the anonymous visit count (src/visit.mjs,
// Analytics Engine dataset play_visits).
//
//   node scripts/referrals.mjs                       the last 7 days
//   node scripts/referrals.mjs --days 1
//   node scripts/referrals.mjs --from 2026-12-01 --to 2026-12-03   (UTC days, both included)
//   node scripts/referrals.mjs --src hn              only visits whose link carried ?src=hn
//   node scripts/referrals.mjs --json
//
// Token: CLOUDFLARE_API_TOKEN (needs Account Analytics Read), else the Wrangler sign-in (`wrangler auth token`), which
// could read the SQL API on 2026-11-30. The token is never printed. Counts are SUM(_sample_interval), so they stay right
// if Analytics Engine samples. Data is kept 90 days.
import { execFileSync } from 'node:child_process';
import { visitsDataset } from '../worker-settings.mjs';

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID ?? 'a20259cba74e506296745f9c67c1f3bc';
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const day = /^\d{4}-\d{2}-\d{2}$/;
const days = Number(opt('days') ?? 7);
const from = opt('from'), to = opt('to'), src = opt('src');
if ((from && !day.test(from)) || (to && !day.test(to)) || !Number.isFinite(days) || days <= 0 || days > 90) throw new Error('use --days 1..90 or --from/--to YYYY-MM-DD');
if (src && !/^[a-z]{1,10}$/.test(src)) throw new Error('--src is a token such as hn');

let where = from
  ? `timestamp >= toDateTime('${from} 00:00:00') AND timestamp < toDateTime('${to ?? from} 00:00:00') + INTERVAL '1' DAY`
  : `timestamp > NOW() - INTERVAL '${days}' DAY`;
const windowSQL = where;
where += " AND index1 = 'visit'";
if (src) where += ` AND blob3 = '${src}'`;

function token() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  const out = execFileSync('npx', ['wrangler', 'auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return out.trim().split('\n').at(-1).trim();
}
const auth = token();
async function sql(query) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/analytics_engine/sql`, {
    method: 'POST', headers: { Authorization: `Bearer ${auth}` }, body: `${query} FORMAT JSON`,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SQL API ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text).data;
}

// blob1 page, blob2 referring host, blob3 src token, blob4 country, blob5 device (src/visit.mjs).
const columns = { src: 'blob3', referrer: 'blob2', page: 'blob1', country: 'blob4', device: 'blob5' };
const out = { window: from ? { from, to: to ?? from } : { days }, src: src ?? null, total: 0 };
const [total] = await sql(`SELECT SUM(_sample_interval) AS visits FROM ${visitsDataset} WHERE ${where}`);
out.total = Number(total?.visits ?? 0);
for (const [name, column] of Object.entries(columns)) {
  const rows = await sql(`SELECT ${column} AS key, SUM(_sample_interval) AS visits FROM ${visitsDataset} WHERE ${where} GROUP BY key ORDER BY visits DESC LIMIT 25`);
  out[name] = rows.map(r => [r.key, Number(r.visits)]);
}

// A click has no campaign or identity. Never infer a sign-in or a unique
// visitor from these counts, or attribute them to a particular campaign.
if (!src) {
  const links = await sql(`SELECT blob1 AS link, SUM(_sample_interval) AS clicks FROM ${visitsDataset} WHERE ${windowSQL} AND index1 = 'interest' GROUP BY link ORDER BY clicks DESC`);
  out.notesClicks = links.map(r => [r.link, Number(r.clicks)]);
}

if (args.includes('--json')) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`Visits ${from ? `${from} to ${to ?? from} (UTC)` : `in the last ${days} days`}${src ? `, src=${src}` : ''}: ${out.total}`);
  for (const name of [...Object.keys(columns), ...(src ? [] : ['notesClicks'])]) {
    console.log(name === 'notesClicks' ? '\nNotes clicks (separate from page visits)' : `\nby ${name}`);
    if (!out[name].length) console.log('  (none)');
    for (const [key, visits] of out[name]) console.log(`  ${String(visits).padStart(7)}  ${key}`);
  }
}
