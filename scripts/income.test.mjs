import { fileURLToPath } from 'node:url';
// The income switch (experiments/kit/income.js) stays off until the owner clears todo item lab-f83, and no served file
// loads a payment or ad script, on or off: there are no ads on this site, ever. A portal SDK belongs only in a portal
// copy under dist/ (scripts/portal-zip.mjs). See docs/income.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { experimentRoots } from './experiments.mjs';
import { INCOME, ITCH_PAGES, incomeOn, supportButton, supportUrl, tipsUrl } from '../experiments/kit/income.js';

const root = fileURLToPath(new URL('..', import.meta.url));
// Folders never walked; test and build folders are skipped only under games/ and workers/, where they are not served.
const ALWAYS = ['node_modules', '.git'], NOT_SERVED = [...ALWAYS, 'dist', 'test', 'tests'];
const files = (dir, skip = ALWAYS) => !existsSync(dir) ? [] : readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return skip.includes(name) ? [] : files(path, skip);
  return /\.(html|js|mjs|ts|tsx|css)$/.test(name) ? [path] : [];
});
// Everything the site serves or runs: every experiment root, the games, each Worker's static files and the site Worker.
const served = () => [
  ...experimentRoots.flatMap(r => files(join(root, r))),
  ...files(join(root, 'games'), NOT_SERVED),
  ...readdirSync(join(root, 'workers')).flatMap(w => files(join(root, 'workers', w, 'public'), NOT_SERVED)),
  ...files(join(root, 'src')),
];

// Hosts of payment, ad and portal-monetisation scripts. A plain link to an itch.io page (https://<name>.itch.io/<game>)
// is allowed: supportUrl makes it. So is a plain Ko-fi or Buy Me a Coffee page link (a possible channels.tips); their widget
// scripts and itch.io's embed and API scripts are not.
export const PAID = /\b(stripe\.com|paddle\.com|lemonsqueezy\.com|gumroad\.com\/js|itch\.io\/(embed|api)|static\.itch\.io|ko-fi\.com\/(widgets|cdn)|storage\.ko-fi\.com|cdnjs\.buymeacoffee\.com|buymeacoffee\.com\/widget|xsolla\.(com|net)|paypal(objects)?\.com|googlesyndication|doubleclick\.net|imasdk\.googleapis|googletagmanager|adsbygoogle|applixir|adinplay|crazygames|poki(-sdk|\.com)|gamemonetize|gamedistribution)/i;

test('the payment pattern catches real SDK addresses and lets plain links through', () => {
  const bad = [
    'https://js.stripe.com/v3/', 'https://cdn.paddle.com/paddle/v2/paddle.js', 'https://assets.lemonsqueezy.com/lemon.js',
    'https://gumroad.com/js/gumroad.js', 'https://itch.io/embed/123456', 'https://itch.io/api/1/x/my-games',
    'https://static.itch.io/api.js', 'https://storage.ko-fi.com/cdn/widget/Widget_2.js',
    'https://cdnjs.buymeacoffee.com/1.0.0/button.prod.min.js', 'https://cdn.xsolla.net/embed/paystation/1.2.7/widget.min.js',
    'https://www.paypal.com/sdk/js?client-id=x', 'https://www.paypalobjects.com/api/checkout.js',
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', 'https://securepubads.g.doubleclick.net/tag/js/gpt.js',
    'https://imasdk.googleapis.com/js/sdkloader/ima3.js', 'https://www.googletagmanager.com/gtag/js?id=G-X',
    'https://sdk.crazygames.com/crazygames-sdk-v3.js', 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
    'https://api.adinplay.com/libs/aiptag/pub/x/tag.min.js', 'https://cdn.applixir.com/applixir.sdk3.0m.js',
    'https://html5.api.gamemonetize.com/sdk.js', 'https://html5.api.gamedistribution.com/main.min.js',
  ];
  for (const url of bad) assert.match(url, PAID, url);
  for (const ok of ['https://someone.itch.io/lantern', 'https://itch.io/docs/creators/payments', 'https://play.adamwhite.work/about/', 'https://ko-fi.com/someone', 'https://buymeacoffee.com/someone', 'https://gumroad.com/someone', 'a pocket of sugar', 'pokie'])
    assert.doesNotMatch(ok, PAID, ok);
});

test('the switch is on only with the owner decision that allowed it, and its links are https', () => {
  if (!INCOME.on) return assert.equal(incomeOn(), false);
  assert.match(String(INCOME.cleared), /^\d{4}-\d{2}-\d{2} lab-f83 /, 'INCOME.cleared must name the date and the lab-f83 decision');
  for (const v of Object.values(INCOME.channels)) if (v !== null) assert.match(v, /^https:\/\//);
  assert.match(String(tipsUrl()), /^https:\/\//, 'on needs itch or channels.tips');
  for (const game of ['lantern', 'kitchen']) assert.match(String(supportUrl(game)), /^https:\/\/[a-z0-9-]+\.itch\.io\/[a-z0-9-]+$/);
});

test('while off, the helpers draw nothing and link nowhere', () => {
  if (INCOME.on) return;
  assert.equal(incomeOn('tips'), false);
  assert.equal(supportUrl('lantern'), null);
  assert.equal(tipsUrl(), null);
  assert.equal(supportButton({ append() { throw new Error('drew a button while off'); } }, { game: 'test' }), null);
});

test('one username gives every game its page, once on and cleared', () => {
  const on = { on: true, cleared: '2026-12-01 lab-f83 test', itch: 'someone', channels: { tips: null } };
  assert.equal(supportUrl('lantern', on), 'https://someone.itch.io/lantern');
  assert.equal(supportUrl('kitchen', on), `https://someone.itch.io/${ITCH_PAGES.kitchen}`, 'a slug that differs uses the override');
  assert.equal(supportUrl('kitchen', on, {}), 'https://someone.itch.io/kitchen');
  assert.equal(tipsUrl(on), 'https://someone.itch.io/');
  assert.equal(incomeOn('tips', on), true);
  assert.equal(tipsUrl({ ...on, channels: { tips: 'https://example.com/tip' } }), 'https://example.com/tip', 'an explicit tips link wins');
  assert.equal(supportUrl('lantern', { ...on, cleared: null }), null, 'not cleared');
  assert.equal(incomeOn('tips', { ...on, cleared: null }), false);
  assert.equal(supportUrl('lantern', { ...on, on: false }), null, 'switch off');
  for (const itch of [null, '', 'Some One', 'a.b', 'x/y', '-x', 'evil.com/']) assert.equal(supportUrl('lantern', { ...on, itch }), null, String(itch));
  assert.equal(incomeOn('tips', { ...on, itch: null }), false, 'on without a username or tips link has nowhere to go');
  assert.equal(tipsUrl({ ...on, itch: null, channels: { tips: 'http://example.com/' } }), null, 'only https');
  assert.equal(supportUrl('../x', on), null);
});

test('income.js itself loads no script', () => {
  const text = readFileSync(join(root, 'experiments', 'kit', 'income.js'), 'utf8');
  assert.doesNotMatch(text, /<script|import\s*\(|createElement\(\s*['"]script/);
});

test('no served file loads a payment or ad script, whether the switch is on or off', () => {
  const list = served();
  assert.ok(list.length > 100, 'the scan found the served files');
  const hits = list.filter(path => PAID.test(readFileSync(path, 'utf8'))).map(p => p.slice(root.length));
  assert.deepEqual(hits, []);
});
