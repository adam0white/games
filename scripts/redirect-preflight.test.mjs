import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyRedirects, repositoryEvidence } from './redirect-preflight.mjs';
import { manifest } from './lib.mjs';

const OLD = 'https://rope.adamwhite.work';
const PLAY = 'https://play.adamwhite.work';
// The site's two custom domains (worker-settings.mjs siteHosts), then the legacy zone route.
const SITE = [{ pattern: 'play.adamwhite.work', custom_domain: true }, { pattern: 'pocketpicnic.party', custom_domain: true }];
const routes = [...SITE, { pattern: 'rope.adamwhite.work/*', zone_name: 'adamwhite.work' }];
const ROPE = routes.length - 1;
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'redirect-preflight-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Fixture');
  const game = { slug: 'rope', source: { repository: 'https://github.com/adam0white/rope', commit: 'a'.repeat(40) }, saveSchema: 'rope/1', legacyOrigin: OLD, redirectEnabled: false };
  const registry = { hfVersion: '4.17.0', games: [game] };
  mkdirSync(join(cwd, 'games/rope/vendor'), { recursive: true });
  mkdirSync(join(cwd, 'package'));
  writeFileSync(join(cwd, 'package/package.json'), JSON.stringify({ name: '@adam0white/lab-client', version: '0.5.16' }));
  execFileSync('tar', ['-czf', 'games/rope/vendor/client.tgz', 'package/package.json'], { cwd });
  rmSync(join(cwd, 'package'), { recursive: true });
  writeFileSync(join(cwd, 'games/rope/package.json'), JSON.stringify({ name: 'rope', version: '1.0.0', dependencies: { '@adam0white/human-framework': '4.17.0', '@adam0white/lab-client': 'file:vendor/client.tgz' } }));
  writeFileSync(join(cwd, 'games/rope/main.js'), 'initial');
  function commit() {
    writeFileSync(join(cwd, 'games.json'), JSON.stringify(registry)); git('add', '.');
    let parent = ''; try { parent = `parent ${git('rev-parse', 'HEAD')}\n`; } catch {}
    // Synthetic commit objects avoid requiring signing keys in CI. Production signing is untouched.
    const object = `tree ${git('write-tree')}\n${parent}author Fixture <test@example.invalid> 1700000000 +0000\ncommitter Fixture <test@example.invalid> 1700000000 +0000\n\nfixture\n`;
    const sha = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin'], { cwd, input: object, encoding: 'utf8' }).trim();
    git('update-ref', 'HEAD', sha); return sha;
  }
  const liveCommit = commit();
  game.redirectEnabled = true; game.verifiedRelease = liveCommit;
  let head = commit();
  const live = manifest(registry, game, liveCommit, false, '0.5.16', '1.0.0');
  const fetches = [];
  const args = () => ({ registry, routes, head, evidence: repositoryEvidence(cwd), expected: () => manifest(registry, game, head, false, '0.5.16', JSON.parse(execFileSync('git', ['show', `${head}:games/rope/package.json`], { cwd, encoding: 'utf8' })).version), fetch: async (url, options) => { fetches.push({ url, options }); return { ok: true, status: 200, url, redirected: false, json: async () => structuredClone(live) }; } });
  return { cwd, git, registry, game, live, liveCommit, args, fetches, commit, setHead: value => { head = value; } };
}
test('initial activation requires direct verified live release and exact configured host', async t => {
  const f = fixture(t);
  await verifyRedirects(f.args());
  assert.equal(f.fetches.length, 1);
  assert.equal(f.fetches[0].url, `${PLAY}/rope/release.json`);
  assert.equal(f.fetches[0].options.redirect, 'manual');
  await verifyRedirects({ ...f.args(), routes: [...SITE, { ...routes[ROPE], custom_domain: false }] });
  for (const invalid of [
    { pattern: 'rope.adamwhite.work', custom_domain: true },
    { ...routes[ROPE], custom_domain: true },
    { ...routes[ROPE], zone_name: 'other.work' },
    { pattern: 'rope.adamwhite.work/*' },
    { ...routes[ROPE], pattern: '*.adamwhite.work/*' },
    { ...routes[ROPE], pattern: 'rope.adamwhite.work/only/*' },
  ]) {
    await assert.rejects(verifyRedirects({ ...f.args(), routes: [...SITE, invalid] }), /route/i);
  }
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [{ pattern: 'play.adamwhite.work/*', zone_name: 'adamwhite.work' }, SITE[1], routes[ROPE]] }), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: SITE }), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, { pattern: '*.adamwhite.work', custom_domain: true }] }), /route/i);
  // Both site hosts are required, each as a plain custom domain; a lookalike or a zone route for one is refused.
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [SITE[0], routes[ROPE]] }), /route/i);
  for (const second of [{ pattern: 'pocketpicnic.party/*', zone_name: 'pocketpicnic.party' }, { pattern: 'evil-pocketpicnic.party', custom_domain: true }, { pattern: 'pocketpicnic.party', custom_domain: true, zone_name: 'pocketpicnic.party' }]) {
    await assert.rejects(verifyRedirects({ ...f.args(), routes: [SITE[0], second, routes[ROPE]] }), /route/i, JSON.stringify(second));
  }
});
test('inactive aliases never fetch and cannot have live routes', async t => {
  const f = fixture(t); f.game.redirectEnabled = false;
  await verifyRedirects({ ...f.args(), routes: SITE });
  assert.equal(f.fetches.length, 0);
  await assert.rejects(verifyRedirects(f.args()), /route/i);
});
test('activation rejects redirects, wrong game, hash, dirty, source and version', async t => {
  const f = fixture(t);
  for (const patch of [{ game: 'other' }, { commit: 'invalid' }, { dirty: true }, { source: { ...f.game.source, commit: 'b'.repeat(40) } }, { hfVersion: '4.16.0' }, { app: '2.0.0' }, { labVersion: '0.1.0' }]) {
    await assert.rejects(verifyRedirects({ ...f.args(), fetch: async url => ({ ok: true, status: 200, url, redirected: false, json: async () => ({ ...f.live, ...patch }) }) }));
  }
  for (const response of [{ ok: false, status: 302 }, { ok: true, status: 200, redirected: true }, { ok: true, status: 200, url: 'https://other.invalid' }]) {
    await assert.rejects(verifyRedirects({ ...f.args(), fetch: async url => ({ url, ...response, json: async () => f.live }) }), /release|redirect/i);
  }
});
test('unknown or nonancestor verification and live commits fail closed', async t => {
  const f = fixture(t);
  f.game.verifiedRelease = 'b'.repeat(40);
  await assert.rejects(verifyRedirects(f.args()), /ancestor|commit/i);
  f.game.verifiedRelease = f.liveCommit;
  f.live.commit = 'c'.repeat(40);
  await assert.rejects(verifyRedirects(f.args()), /ancestor|commit/i);
  f.git('checkout', '-qb', 'unrelated', f.liveCommit);
  writeFileSync(join(f.cwd, 'other'), 'other');
  const other = f.commit();
  f.git('checkout', 'main');
  f.live.commit = other;
  await assert.rejects(verifyRedirects(f.args()), /ancestor|commit/i);
  f.live.commit = f.liveCommit; f.game.verifiedRelease = other;
  await assert.rejects(verifyRedirects(f.args()), /ancestor|commit/i);
});
test('first activation rejects game changes after the live release', async t => {
  const f = fixture(t);
  writeFileSync(join(f.cwd, 'games/rope/main.js'), 'changed'); f.setHead(f.commit());
  await assert.rejects(verifyRedirects(f.args()), /changed|unchanged/i);
});
test('already active aliases retain verification and allow later game upgrades', async t => {
  const f = fixture(t);
  const activeCommit = f.git('rev-parse', 'HEAD');
  f.live.commit = activeCommit;
  writeFileSync(join(f.cwd, 'games/rope/main.js'), 'upgraded');
  f.registry.hfVersion = '4.18.0';
  writeFileSync(join(f.cwd, 'games/rope/package.json'), JSON.stringify({ name: 'rope', version: '2.0.0', dependencies: { '@adam0white/human-framework': '4.18.0', '@adam0white/lab-client': 'file:vendor/client.tgz' } }));
  f.setHead(f.commit());
  await verifyRedirects(f.args());
  f.game.verifiedRelease = activeCommit;
  await assert.rejects(verifyRedirects(f.args()), /verification|record/i);
});

test('first activation rejects a new shared engine version even with unchanged game files', async t => {
  const f = fixture(t);
  f.registry.hfVersion = '4.18.0'; f.setHead(f.commit());
  await assert.rejects(verifyRedirects(f.args()), /full current release metadata/i);
});

test('historical release reads exact public SDK pins and rejects ambiguous URLs', t => {
  const f = fixture(t);
  const url = 'https://github.com/adam0white/human-framework/releases/download/lab-client-v0.5.16/adam0white-lab-client-0.5.16.tgz';
  const release = value => {
    writeFileSync(join(f.cwd, 'games/rope/package.json'), JSON.stringify({ version: '1.0.0', dependencies: { '@adam0white/human-framework': '4.17.0', '@adam0white/lab-client': value } }));
    const sha = f.commit();
    return repositoryEvidence(f.cwd).release(sha, f.registry, f.game);
  };
  const historical = release(url);
  assert.equal(historical.labVersion, '0.5.16');
  assert.equal('hf' in historical, false, 'existing manifests retain their exact shape');
  for (const invalid of [url.replace('github.com', 'example.com'), url.replace('/lab-client-v0.5.16/', '/lab-client-v0.5.15/'), `${url}?download=1`, url.replace('https:', 'http:')]) assert.throws(() => release(invalid), /artifact/i);
});

test('zone redirects require live evidence and only an exact worker retirement route', async t => {
  const f = fixture(t);
  f.game.redirectMode = 'zone'; f.setHead(f.commit());
  const retirement = [...SITE, { ...routes[ROPE], pattern: 'rope.adamwhite.work/sw.js' }];
  await verifyRedirects({ ...f.args(), routes: retirement });
  assert.equal(f.fetches.length, 1);
  await assert.rejects(verifyRedirects(f.args()), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: SITE }), /route/i);
  f.live.dirty = true;
  await assert.rejects(verifyRedirects({ ...f.args(), routes: retirement }), /clean/i);
});

test('historical recorded-viewer releases truthfully have no Lab artifact', t => {
  const f = fixture(t); f.game.kind = 'recorded-viewer';
  writeFileSync(join(f.cwd, 'games/rope/package.json'), JSON.stringify({ version: '0.1.0', dependencies: { '@adam0white/human-framework': '4.17.0' } }));
  const sha = f.commit();
  assert.equal(repositoryEvidence(f.cwd).release(sha, f.registry, f.game).labVersion, null);
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    writeFileSync(join(f.cwd, 'games/rope/package.json'), JSON.stringify({ version: '0.1.0', dependencies: { '@adam0white/human-framework': '4.17.0' }, [section]: { ...(section === 'dependencies' ? { '@adam0white/human-framework': '4.17.0' } : {}), alias: 'npm:@adam0white/lab-client@0.5.17' } }));
    const aliasSha = f.commit();
    assert.throws(() => repositoryEvidence(f.cwd).release(aliasSha, f.registry, f.game), /Lab client/i);
  }
});

test('historical optional runtime metadata round-trips from the exact commit and rejects extra identity fields', t => {
  const f = fixture(t);
  const path = join(f.cwd, 'games/rope');
  const url = 'https://github.com/adam0white/human-framework/releases/download/lab-client-v0.5.16/adam0white-lab-client-0.5.16.tgz';
  const metadata = { app: 'town@1', concordiaUpstream: 'b'.repeat(40), pythonBundle: 'c'.repeat(64), runtime: 'Browser-local Python', pyodide: '314.0.7' };
  writeFileSync(join(path, 'package.json'), JSON.stringify({ version: '1.0.0', releaseMetadata: 'release-metadata.json', dependencies: { '@adam0white/human-framework': '4.17.0', '@adam0white/lab-client': url } }));
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify(metadata));
  const first = f.commit();
  const evidence = repositoryEvidence(f.cwd);
  assert.deepEqual(evidence.release(first, f.registry, f.game), manifest(f.registry, f.game, first, false, '0.5.16', '1.0.0', metadata));
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify({ ...metadata, pythonBundle: 'd'.repeat(64) }));
  f.commit();
  assert.equal(evidence.release(first, f.registry, f.game).pythonBundle, metadata.pythonBundle);
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify({ ...metadata, commit: 'e'.repeat(40) }));
  const tampered = f.commit();
  assert.throws(() => evidence.release(tampered, f.registry, f.game), /invalid release metadata/i);
  assert.throws(() => manifest(f.registry, f.game, first, false, '0.5.16', '1.0.0', { ...metadata, hf: '2.0.0' }), /invalid release metadata/i);
  f.game.kind = 'recorded-viewer';
  writeFileSync(join(path, 'package.json'), JSON.stringify({ version: '1.0.0', releaseMetadata: 'release-metadata.json', dependencies: { '@adam0white/human-framework': '4.17.0' } }));
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify(metadata));
  const viewer = f.commit();
  assert.deepEqual(evidence.release(viewer, f.registry, f.game), manifest(f.registry, f.game, viewer, false, null, '1.0.0', metadata));
  delete f.game.kind;
  const godot = { app: 'lefthand', engine: '4.17.0', godot: '4.7.2' };
  writeFileSync(join(path, 'package.json'), JSON.stringify({ version: '0.1.0', releaseMetadata: 'release-metadata.json', dependencies: { '@adam0white/human-framework': '4.17.0', '@adam0white/lab-client': url } }));
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify(godot));
  const godotCommit = f.commit();
  assert.deepEqual(evidence.release(godotCommit, f.registry, f.game), manifest(f.registry, f.game, godotCommit, false, '0.5.16', '0.1.0', godot));
  writeFileSync(join(path, 'release-metadata.json'), JSON.stringify({ ...godot, engine: '4.16.3' }));
  const wrongEngine = f.commit();
  assert.throws(() => evidence.release(wrongEngine, f.registry, f.game), /engine/i);
  assert.equal(evidence.release(godotCommit, f.registry, f.game).engine, f.registry.hfVersion);
});


test('Small Works archive protection rejects initial and already-active catch-all aliases', async t => {
  const f = fixture(t);
  f.game.legacyOrigin = 'https://repair.adamwhite.work';
  const catchAll = [routes[0], { pattern: 'repair.adamwhite.work/*', zone_name: 'adamwhite.work' }];
  await assert.rejects(verifyRedirects({ ...f.args(), routes: catchAll }), /experiments archive/);
  f.game.redirectMode = 'zone';
  const active = f.commit(); f.setHead(active); f.live.commit = active;
  delete f.game.redirectMode;
  await assert.rejects(verifyRedirects({ ...f.args(), routes: catchAll }), /experiments archive/);
});

test('archived hosts add exactly their own catch-all routes and fetch nothing', async t => {
  const f = fixture(t);
  const archived = ['hearsay.adamwhite.work', 'island.adamwhite.work'];
  const extra = archived.map(host => ({ pattern: `${host}/*`, zone_name: 'adamwhite.work' }));
  await verifyRedirects({ ...f.args(), routes: [...routes, ...extra], archived });
  assert.equal(f.fetches.length, 1, 'only the enabled game release is fetched');
  // A route for an archived host the list does not name, a missing route, a narrower route or a duplicate fails.
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, ...extra] }), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, extra[0]], archived }), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, extra[0], { ...extra[1], pattern: 'island.adamwhite.work/sw.js' }], archived }), /route/i);
  await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, ...extra, extra[0]], archived }), /route/i);
  // An archived host cannot be an enabled alias, a duplicate or a host outside the zone.
  for (const bad of [['rope.adamwhite.work'], ['hearsay.adamwhite.work', 'hearsay.adamwhite.work'], ['play.adamwhite.work'], ['hearsay.example.com']]) {
    await assert.rejects(verifyRedirects({ ...f.args(), routes: [...routes, ...bad.map(host => ({ pattern: `${host}/*`, zone_name: 'adamwhite.work' }))], archived: bad }), /archived/i);
  }
});
test('a live release from before an archive still reads, though its games.json lists an archived host', async t => {
  const f = fixture(t);
  f.game.legacyOrigin = 'https://hearsay.adamwhite.work';
  const old = f.commit();
  assert.equal(repositoryEvidence(f.cwd).registry(old).games[0].legacyOrigin, 'https://hearsay.adamwhite.work');
});
test('a release manifest is built from a live registry that lists a host archivedHosts now holds', () => {
  const live = JSON.parse(readFileSync(new URL('../games.json', import.meta.url), 'utf8'));
  const game = { ...live.games[0], legacyOrigin: 'https://smoke.adamwhite.work', redirectEnabled: false };
  live.games = [game];
  const release = manifest(live, game, 'a'.repeat(40), false, '0.5.21', '1.0.0');
  assert.equal(release.game, game.slug);
});

test('engine-free records omit HF claims and earlier builds retain their own direct pin',t=>{
  const f=fixture(t),read=repositoryEvidence(f.cwd);
  f.game.hf=false;
  writeFileSync(join(f.cwd,'games/rope/package.json'),JSON.stringify({version:'1.1.0',dependencies:{'@adam0white/lab-client':'file:vendor/client.tgz'}}));
  const commit=f.commit();
  const release=read.release(commit,f.registry,f.game);
  for(const key of ['hfVersion','framework','frameworkLibrary','hf'])assert(!Object.hasOwn(release,key));
  assert.equal(release.labVersion,'0.5.16');
  const prior=read.registry(f.liveCommit);
  assert.deepEqual(read.release(f.liveCommit,prior,prior.games[0]),f.live);
  assert.throws(()=>read.release(f.liveCommit,f.registry,f.game),/conflicts/);
  assert.throws(()=>manifest(f.registry,{...f.game,hf:true},commit,false,'0.5.16','1.1.0'),/flag/);
  f.game.hf='false';
  assert.throws(()=>manifest(f.registry,f.game,commit,false,'0.5.16','1.1.0'),/flag/);
});
