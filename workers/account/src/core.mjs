// Optional passkey accounts for pocketpicnic.party (games bead lab-72tc; owner, 2026-12-09: "Yes, accounts. Entirely
// optional and not pushed"). An account is a random id and the passkeys that open it: no email, no name, no password.
// It keeps one compressed body per game ("group") so a player gets the same saves on another device or after clearing
// the browser. A guest never reaches this Worker: the site's pages call it only once the player chose an account.
//
// Every state-changing request must be JSON and carry Origin exactly https://pocketpicnic.party, so a form or script
// on another site can do nothing even before SameSite=Strict on the cookie. Nothing here logs a body, a token, a
// credential id or an account id; an unexpected failure is reported with console.error(error) only.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { addressKey, addressTag, utcDay } from '../../lab-ai/src/core.mjs';

export const RP_ID = 'pocketpicnic.party';
export const ORIGIN = 'https://pocketpicnic.party';
export const RP_NAME = 'Pocket Picnic Party';
// The WebAuthn user name a passkey manager shows. Never anything the player typed: a fixed label and four letters of
// the account id, so two accounts on one phone can be told apart.
export const USER_LABEL = 'Pocket Picnic Party player';
export const COOKIE = '__Host-acct';
export const SESSION_DAYS = 90;
export const CHALLENGE_MS = 5 * 60_000;
// One group's body as sent: 'z' (gzip) or 'j' (plain) and base64url. D1 holds at most 2,000,000 bytes in one row
// (Cloudflare D1 limits page, read 2026-12-09), and a row holds the body and the body it replaced. The heaviest group
// measured (a synthetic long Lantern history) was 7,155 characters, so this is about fifty times that.
export const MAX_BODY = 400_000;
// Games, the site, and saves that name no game ('misc-' groups, experiments/kit/account-sync.js): move.js knows 54
// game names and the key walk in scripts/account-sync.test.mjs finds about 15 misc groups (2026-12-09).
export const MAX_GROUPS = 120;
// Every body and previous body of one account together. Measured 2026-12-09: every seeded save the checks use came to
// 3,305 characters in 14 groups, and a synthetic heavy Lantern history to 7,155; 2 MB is room for that many times over,
// and bounds what one stranger's account can hold.
export const MAX_TOTAL = 2_000_000;
// New accounts one address (an IPv6 /64 counts as one) may make in a UTC day. The count is kept as workers/lab-ai keeps
// its per-address club count: a keyed hash of the day and address, deleted the next day (migration, made_by).
export const MAX_NEW_PER_ADDRESS = 3;
// New accounts for the whole site in one hour: a backstop for many addresses at once. One address makes at most
// MAX_NEW_PER_ADDRESS a day, so it cannot hold this shut for everyone. A full hour refuses new accounts and nothing else.
export const MAX_NEW_PER_HOUR = 500;
// Every body and previous body on the site. Past it, new accounts and new groups are refused; writes to a group that
// exists and deletes always work, so no player loses what the account already keeps. D1 holds 10 GB a database.
export const SITE_MAX = 2_000_000_000;
// Adding or removing a passkey and deleting the account need this account's passkey this recently (a sign-in, the
// account's creation, or a confirm ceremony), not only the cookie.
export const CONFIRM_MS = 5 * 60_000;
// The transports WebAuthn names (AuthenticatorTransport, Level 3); anything else a browser sends is dropped.
export const TRANSPORTS = ['ble', 'cable', 'hybrid', 'internal', 'nfc', 'smart-card', 'usb'];
// A credential id is at most 1,023 bytes (WebAuthn Level 3): 1,364 base64url characters.
const MAX_CREDENTIAL_ID = 1364;
export const SLUG = /^[a-z0-9-]{1,40}$/;
// Deliberately outside SLUG. Only a manual copy can touch this row, even
// from an older browser that knows nothing about Exile's replay checks.
const HOUSEHOLD = '@exile';
const BODY = /^[zj][A-Za-z0-9_-]+$/;
const KINDS = ['register', 'signin', 'passkey', 'confirm'];
const API = '/account-api/';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...headers, ...extra } });
const b64url = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64url = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const random = n => crypto.getRandomValues(new Uint8Array(n));
const sha256hex = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
const cookie = (value, maxAge) => `${COOKIE}=${value}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Strict`;
const clearCookie = cookie('', 0);

// The page's origin and RP ID. A localhost origin is accepted only when DEV_ORIGIN names one (a local wrangler dev run
// or a test); the deployed config never sets it.
function devOrigin(env) { return /^http:\/\/localhost(:\d{1,5})?$/.test(env.DEV_ORIGIN ?? '') ? env.DEV_ORIGIN : null; }
const allowedOrigin = (env, origin) => origin === ORIGIN || (origin !== null && origin === devOrigin(env));
const rpFor = (env, origin) => (origin === devOrigin(env) ? 'localhost' : RP_ID);

class Refused extends Error { constructor(status, error) { super(error); this.status = status; } }

async function readJson(request) {
  const limit = MAX_BODY + 4096;
  if (Number(request.headers.get('Content-Length') ?? 0) > limit) throw new Refused(413, 'too large');
  const reader = request.body?.getReader();
  const chunks = []; let size = 0;
  if (reader) for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); throw new Refused(413, 'too large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let at = 0; for (const c of chunks) { bytes.set(c, at); at += c.length; }
  try { const value = JSON.parse(new TextDecoder().decode(bytes)); if (value && typeof value === 'object' && !Array.isArray(value)) return value; } catch { /* below */ }
  throw new Refused(400, 'bad request');
}

async function limited(env, binding, key) {
  try { return !(await env[binding].limit({ key })).success; } catch (error) { console.error(error); return true; }
}
// The short tag GET state names the account by; also the per-account rate-limit key, so the id itself goes nowhere.
const tagOf = async account => (await sha256hex(`tag:${account}`)).slice(0, 16);

// A session counts only while its account exists, so a session row a delete raced past opens nothing.
async function session(request, env, now) {
  const value = (request.headers.get('Cookie') ?? '').split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const hash = await sha256hex(value);
  const row = await env.DB.prepare('SELECT s.account_id, s.expires_at, s.confirmed_at, s.credential_id FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ?').bind(hash).first();
  if (!row) return null;
  if (row.expires_at <= now) { await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run(); return null; }
  return { account: row.account_id, hash, confirmedAt: row.confirmed_at, credential: row.credential_id };
}

// A new session, written only if the account exists; it counts as confirmed now (made by a passkey ceremony), and it
// records the passkey that opened it.
async function newSession(env, account, now, credentialId) {
  const token = b64url(random(32));
  return { token, statement: env.DB.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, confirmed_at, credential_id) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?)').bind(await sha256hex(token), account, now + SESSION_DAYS * 86400_000, now, credentialId, account) };
}

// Expired ceremonies and sessions go a few at a time, whenever a ceremony starts, so abandoned rows do not stay and no
// request does unbounded work. A past UTC day's per-address counts and the key they were made with go too.
const tidy = (env, now) => [
  env.DB.prepare('DELETE FROM challenges WHERE id IN (SELECT id FROM challenges WHERE expires_at <= ? LIMIT 50)').bind(now),
  env.DB.prepare('DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at <= ? LIMIT 50)').bind(now),
  env.DB.prepare('DELETE FROM made_by WHERE rowid IN (SELECT rowid FROM made_by WHERE day < ? LIMIT 50)').bind(utcDay(now)),
  env.DB.prepare('DELETE FROM day_keys WHERE day < ?').bind(utcDay(now)),
];

/** The daily run (wrangler.jsonc triggers, just after midnight UTC): the tidy step, so a past day's per-address counts
 * and key go even on a day with no ceremony. */
export async function sweep(env, now) {
  await env.DB.batch([...tidy(env, now), env.DB.prepare('DELETE FROM made_by WHERE day < ?').bind(utcDay(now))]);
}

// sessionHash: the session a confirm or add-passkey ceremony belongs to; only that session can finish it.
async function newChallenge(env, kind, options, account, now, sessionHash = null) {
  const id = b64url(random(16));
  await env.DB.batch([
    ...tidy(env, now),
    env.DB.prepare('INSERT INTO challenges (id, challenge, kind, account_id, expires_at, session_hash) VALUES (?, ?, ?, ?, ?, ?)').bind(id, options.challenge, kind, account, now + CHALLENGE_MS, sessionHash),
  ]);
  return json(200, { id, options });
}

// What this Worker stores for an address, as workers/lab-ai keyedTag does in a Durable Object: HMAC-SHA-256 of lab-ai's
// addressTag (SHA-256 of scope, UTC day and address key) under a random key of the day, cut to 32 hex characters. The
// day's key is made by the first request of the day. One upsert that returns the stored key makes two requests agree on
// one key; a separate SELECT could find nothing when another request's tidy step (the next UTC day) deleted the row in
// between, a 500 after the passkey had verified.
async function addressHash(env, request, now) {
  const day = utcDay(now);
  const { results } = await env.DB.prepare('INSERT INTO day_keys (day, k) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET k = k RETURNING k').bind(day, [...random(32)].map(b => b.toString(16).padStart(2, '0')).join('')).run();
  const { k } = results[0];
  const key = await crypto.subtle.importKey('raw', new Uint8Array(k.match(/../g).map(x => parseInt(x, 16))), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const tag = await addressTag('account', day, request);
  return { day, who: [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(tag))).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('') };
}
const siteBytes = 'SELECT bytes FROM stored WHERE id = 1';
const fresh = (me, now) => { if (!(me.confirmedAt > now - CONFIRM_MS)) throw new Refused(428, 'confirm'); };

// Single use: one conditional UPDATE marks it used and returns it, so two requests with the same id cannot both pass.
async function takeChallenge(env, id, kind, now) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(id) || !KINDS.includes(kind)) throw new Refused(400, 'bad challenge');
  const { results } = await env.DB.prepare('UPDATE challenges SET used = 1 WHERE id = ? AND kind = ? AND used = 0 AND expires_at > ? RETURNING challenge, account_id, session_hash').bind(id, kind, now).run();
  if (!results?.length) throw new Refused(400, 'bad challenge');
  return results[0];
}

const userFor = account => {
  const name = `${USER_LABEL} ${account.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).padEnd(4, 'x')}`;
  return { userID: unb64url(account), userName: name, userDisplayName: name };
};
const creationOptions = (env, origin, account, exclude = []) => generateRegistrationOptions({
  rpName: RP_NAME, rpID: rpFor(env, origin), ...userFor(account),
  attestationType: 'none',
  excludeCredentials: exclude,
  // Discoverable, so sign-in needs no name: the passkey manager offers this site's passkeys.
  authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
  supportedAlgorithmIDs: [-8, -7, -257],
});

async function verifyNewPasskey(env, origin, body, expectedChallenge) {
  let result;
  try {
    result = await verifyRegistrationResponse({ response: body.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpFor(env, origin), requireUserVerification: false });
  } catch { throw new Refused(400, 'passkey not accepted'); }
  if (!result.verified) throw new Refused(400, 'passkey not accepted');
  const { credential } = result.registrationInfo;
  if (typeof credential.id !== 'string' || credential.id.length > MAX_CREDENTIAL_ID) throw new Refused(400, 'passkey not accepted');
  if (await env.DB.prepare('SELECT 1 FROM credentials WHERE credential_id = ?').bind(credential.id).first()) throw new Refused(409, 'passkey already used');
  return credential;
}
// Only while the account exists (a delete may land between this request's session check and the insert).
const credentialRow = (env, credential, account, now) => {
  const transports = [...new Set((Array.isArray(credential.transports) ? credential.transports : []).filter(t => TRANSPORTS.includes(t)))].slice(0, 8);
  return env.DB.prepare('INSERT INTO credentials (credential_id, account_id, public_key, counter, transports, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?)')
    .bind(credential.id, account, b64url(credential.publicKey), credential.counter, transports.length ? JSON.stringify(transports) : null, now, account);
};

// Checks an assertion against a stored passkey (of `account`, when given) and moves its counter. Returns the row.
async function checkAssertion(env, origin, body, challenge, account = null) {
  const id = body.response?.id;
  const row = typeof id === 'string' && id.length <= MAX_CREDENTIAL_ID ? await env.DB.prepare('SELECT account_id, public_key, counter, transports FROM credentials WHERE credential_id = ?').bind(id).first() : null;
  if (!row || (account !== null && row.account_id !== account)) throw new Refused(401, 'unknown passkey');
  let result;
  try {
    // The library refuses a counter that did not go up (unless both are 0, as passkeys that sync always send).
    result = await verifyAuthenticationResponse({
      response: body.response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpFor(env, origin), requireUserVerification: false,
      credential: { id, publicKey: unb64url(row.public_key), counter: row.counter, transports: row.transports ? JSON.parse(row.transports) : undefined },
    });
  } catch { throw new Refused(401, 'passkey not accepted'); }
  if (!result.verified) throw new Refused(401, 'passkey not accepted');
  const { newCounter } = result.authenticationInfo;
  if (newCounter < row.counter) throw new Refused(401, 'passkey not accepted');
  // The counter moves only from the value this request read, so two requests with one assertion cannot both pass.
  const moved = await env.DB.prepare('UPDATE credentials SET counter = ? WHERE credential_id = ? AND counter = ?').bind(newCounter, id, row.counter).run();
  if (!moved.meta?.changes) throw new Refused(401, 'passkey not accepted');
  return row;
}
const refOf = async credentialId => (await sha256hex(`ref:${credentialId}`)).slice(0, 16);
const storedBytes = 'SELECT COALESCE(SUM(length(body) + COALESCE(length(prev_body), 0)), 0) FROM "groups" WHERE account_id = ?';

const routes = {
  async 'POST register/options'({ env, origin, now }) {
    const account = b64url(random(16));
    return newChallenge(env, 'register', await creationOptions(env, origin, account), account, now);
  },
  async 'POST register/verify'({ request, env, origin, now, body }) {
    const { challenge, account_id: account } = await takeChallenge(env, body.id, 'register', now);
    // The cheap refusals first: the site's hourly backstop and its byte ceiling.
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM accounts WHERE created_at > ?').bind(now - 3600_000).first();
    if (recent.n >= MAX_NEW_PER_HOUR) throw new Refused(429, 'busy');
    if ((await env.DB.prepare(siteBytes).first()).bytes >= SITE_MAX) throw new Refused(503, 'site full');
    const credential = await verifyNewPasskey(env, origin, body, challenge);
    // This address's slot for the day is taken only for a passkey that verified, in one statement, so two requests at
    // once cannot both take the last one.
    const { day, who } = await addressHash(env, request, now);
    const slot = await env.DB.prepare('INSERT INTO made_by (day, who, n) VALUES (?, ?, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n').bind(day, who, MAX_NEW_PER_ADDRESS).run();
    if (!slot.results?.length) throw new Refused(429, 'daily limit');
    const { token, statement } = await newSession(env, account, now, credential.id);
    // The account row is written only while both site-wide limits still hold; the passkey and session need the row.
    const [made] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO accounts (id, created_at) SELECT ?, ? WHERE (SELECT COUNT(*) FROM accounts WHERE created_at > ?) < ? AND (${siteBytes}) < ?`).bind(account, now, now - 3600_000, MAX_NEW_PER_HOUR, SITE_MAX),
      credentialRow(env, credential, account, now),
      statement,
    ]);
    if (!made.meta?.changes) {
      // The hour filled after this request's own check: the address's slot for the day is given back, as no account
      // was made with it.
      await env.DB.prepare('UPDATE made_by SET n = n - 1 WHERE day = ? AND who = ? AND n > 0').bind(day, who).run();
      throw new Refused(429, 'busy');
    }
    return json(200, { ok: true }, { 'Set-Cookie': cookie(token, SESSION_DAYS * 86400) });
  },
  async 'POST signin/options'({ env, origin, now }) {
    return newChallenge(env, 'signin', await generateAuthenticationOptions({ rpID: rpFor(env, origin), allowCredentials: [], userVerification: 'preferred' }), null, now);
  },
  async 'POST signin/verify'({ request, env, origin, now, body }) {
    const { challenge } = await takeChallenge(env, body.id, 'signin', now);
    const row = await checkAssertion(env, origin, body, challenge);
    // A new token on every sign-in; a session this browser already had ends.
    const old = await session(request, env, now);
    const { token, statement } = await newSession(env, row.account_id, now, body.response.id);
    await env.DB.batch([
      ...(old ? [env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(old.hash)] : []),
      env.DB.prepare('DELETE FROM sessions WHERE account_id = ? AND expires_at <= ?').bind(row.account_id, now),
      statement,
    ]);
    return json(200, { ok: true }, { 'Set-Cookie': cookie(token, SESSION_DAYS * 86400) });
  },
  async 'POST signout'({ env, me }) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(me.hash).run();
    return json(200, { ok: true }, { 'Set-Cookie': clearCookie });
  },
  // A passkey of this account, asked for again: the session is confirmed for CONFIRM_MS.
  async 'POST confirm/options'({ env, origin, now, me }) {
    const { results } = await env.DB.prepare('SELECT credential_id, transports FROM credentials WHERE account_id = ?').bind(me.account).all();
    const allow = results.map(r => ({ id: r.credential_id, transports: r.transports ? JSON.parse(r.transports) : undefined }));
    return newChallenge(env, 'confirm', await generateAuthenticationOptions({ rpID: rpFor(env, origin), allowCredentials: allow, userVerification: 'preferred' }), me.account, now, me.hash);
  },
  async 'POST confirm/verify'({ env, origin, now, body, me }) {
    const { challenge, account_id: account, session_hash: started } = await takeChallenge(env, body.id, 'confirm', now);
    if (account !== me.account || started !== me.hash) throw new Refused(400, 'bad challenge');
    await checkAssertion(env, origin, body, challenge, me.account);
    await env.DB.prepare('UPDATE sessions SET confirmed_at = ? WHERE token_hash = ?').bind(now, me.hash).run();
    return json(200, { ok: true });
  },
  async 'POST passkey/options'({ env, origin, now, me }) {
    fresh(me, now);
    const { results } = await env.DB.prepare('SELECT credential_id, transports FROM credentials WHERE account_id = ?').bind(me.account).all();
    const exclude = results.map(r => ({ id: r.credential_id, transports: r.transports ? JSON.parse(r.transports) : undefined }));
    return newChallenge(env, 'passkey', await creationOptions(env, origin, me.account, exclude), me.account, now, me.hash);
  },
  async 'POST passkey/verify'({ env, origin, now, body, me }) {
    fresh(me, now);
    const { challenge, account_id: account, session_hash: started } = await takeChallenge(env, body.id, 'passkey', now);
    if (account !== me.account || started !== me.hash) throw new Refused(400, 'bad challenge');
    const credential = await verifyNewPasskey(env, origin, body, challenge);
    if (!(await credentialRow(env, credential, account, now).run()).meta?.changes) throw new Refused(401, 'signed out');
    return json(200, { ok: true });
  },
  // One passkey, by the reference GET state lists, and every session it opened (a lost phone's passkey removed ends
  // that phone's session). The count is checked inside both DELETEs, which run in one transaction, so two removes at
  // once cannot leave the account with none, and a refused remove ends no session.
  async 'POST passkey/remove'({ env, now, body, me }) {
    fresh(me, now);
    if (typeof body.ref !== 'string' || !/^[a-f0-9]{16}$/.test(body.ref)) throw new Refused(400, 'bad request');
    const { results } = await env.DB.prepare('SELECT credential_id FROM credentials WHERE account_id = ?').bind(me.account).all();
    let id = null; for (const r of results) if (await refOf(r.credential_id) === body.ref) id = r.credential_id;
    if (!id) throw new Refused(404, 'not found');
    const more = '(SELECT COUNT(*) FROM credentials WHERE account_id = ?) > 1';
    const [, gone] = await env.DB.batch([
      env.DB.prepare(`DELETE FROM sessions WHERE account_id = ? AND credential_id = ? AND ${more}`).bind(me.account, id, me.account),
      env.DB.prepare(`DELETE FROM credentials WHERE credential_id = ? AND account_id = ? AND ${more}`).bind(id, me.account, me.account),
    ]);
    if (!gone.meta?.changes) throw new Refused(409, 'last passkey');
    // This browser's own session was opened by that passkey: it ended too.
    return me.credential === id ? json(200, { ok: true, signedOut: true }, { 'Set-Cookie': clearCookie }) : json(200, { ok: true });
  },
  async 'GET state'({ env, me }) {
    const [groups, keys] = await Promise.all([
      env.DB.prepare('SELECT slug, version, updated_at, length(body) AS size FROM "groups" WHERE account_id = ? ORDER BY slug').bind(me.account).all(),
      env.DB.prepare('SELECT credential_id, created_at FROM credentials WHERE account_id = ? ORDER BY created_at').bind(me.account).all(),
    ]);
    // account: a short tag of the account id (not the id), so a browser can tell a record kept for another account.
    // keys: each passkey's creation time and a reference to remove it by; never the credential id.
    return json(200, {
      account: await tagOf(me.account),
      groups: groups.results.filter(g => g.slug !== HOUSEHOLD).map(g => ({ slug: g.slug, version: g.version, updatedAt: g.updated_at, size: g.size })),
      householdVersion: groups.results.find(g => g.slug === HOUSEHOLD)?.version ?? 0,
      passkeys: keys.results.length,
      keys: await Promise.all(keys.results.map(async k => ({ ref: await refOf(k.credential_id), createdAt: k.created_at }))),
      maxBody: MAX_BODY, maxGroups: MAX_GROUPS, maxTotal: MAX_TOTAL,
    });
  },
  async 'GET group'({ env, me, slug }) {
    const row = await env.DB.prepare('SELECT version, updated_at, body FROM "groups" WHERE account_id = ? AND slug = ?').bind(me.account, slug).first();
    if (slug === HOUSEHOLD) return json(200, { version: row?.version ?? 0, updatedAt: row?.updated_at, body: row?.body || null });
    if (!row) return json(404, { error: 'none', version: 0 });
    return json(200, { slug, version: row.version, updatedAt: row.updated_at, body: row.body });
  },
  async 'PUT group'({ env, now, body, me, slug }) {
    const { base, body: text } = body;
    if (!Number.isInteger(base) || base < 0) throw new Refused(400, 'bad version');
    // ASCII only (BODY), so its length in characters is its size in bytes, and the body is bound once.
    if (typeof text !== 'string' || !BODY.test(text)) throw new Refused(400, 'bad body');
    if (text.length > MAX_BODY) throw new Refused(413, 'too large');
    let changed;
    if (base === 0) {
      // A new group, only while the account exists, is under its group cap and its byte cap, the site is under its
      // ceiling, and there is no group by that name.
      changed = await env.DB.prepare(`INSERT INTO "groups" (account_id, slug, version, updated_at, body, prev_body) SELECT ?, ?, 1, ?, ?, NULL WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?) AND (SELECT COUNT(*) FROM "groups" WHERE account_id = ?) < ? AND (${storedBytes}) + ? <= ? AND (${siteBytes}) + ? <= ? ON CONFLICT (account_id, slug) DO NOTHING`)
        .bind(me.account, slug, now, text, me.account, me.account, MAX_GROUPS, me.account, text.length, MAX_TOTAL, text.length, SITE_MAX).run();
    } else {
      // The body it replaces becomes prev_body and the old prev_body goes, so the total changes by new minus old prev.
      // Near the account's cap the previous copy is dropped instead (prev_body NULL), so an update that fits without it
      // still works: a player at the cap can always keep playing. The site ceiling never refuses an update.
      changed = await env.DB.prepare(`UPDATE "groups" SET prev_body = CASE WHEN (${storedBytes}) - COALESCE(length(prev_body), 0) + ? <= ? THEN body ELSE NULL END, body = ?, version = version + 1, updated_at = ? WHERE account_id = ? AND slug = ? AND version = ? AND (${storedBytes}) - COALESCE(length(prev_body), 0) - length(body) + ? <= ?`)
        .bind(me.account, text.length, MAX_TOTAL, text, now, me.account, slug, base, me.account, text.length, MAX_TOTAL).run();
    }
    if (changed.meta?.changes) return json(200, { ok: true, version: base + 1 });
    const current = await env.DB.prepare('SELECT version FROM "groups" WHERE account_id = ? AND slug = ?').bind(me.account, slug).first();
    if (current) return current.version === base ? json(413, { error: 'account full' }) : json(409, { error: 'conflict', version: current.version });
    if (base !== 0) return json(409, { error: 'conflict', version: 0 });
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM "groups" WHERE account_id = ?').bind(me.account).first();
    if (n.n >= MAX_GROUPS) return json(409, { error: 'too many groups', version: 0 });
    if (!(await env.DB.prepare('SELECT 1 FROM accounts WHERE id = ?').bind(me.account).first())) return json(401, { error: 'signed out' });
    if ((await env.DB.prepare(siteBytes).first()).bytes + text.length > SITE_MAX) return json(413, { error: 'site full' });
    return json(413, { error: 'account full' });
  },
  // A browser is about to clear these games. Each version moves on and the save stays, so an upload that browser built
  // before (its base is the old version) gets the ordinary 409. Another device's upload does too; its next pass reads
  // the save, finds it unchanged and sends again. updated_at stays: the save itself is no newer.
  async 'POST reset'({ env, body, me }) {
    const { slugs } = body;
    if (!Array.isArray(slugs) || !slugs.length || slugs.length > MAX_GROUPS || !slugs.every(s => typeof s === 'string' && SLUG.test(s))) throw new Refused(400, 'bad request');
    await env.DB.prepare('UPDATE "groups" SET version = version + 1 WHERE account_id = ? AND slug IN (SELECT value FROM json_each(?))').bind(me.account, JSON.stringify(slugs)).run();
    return json(200, { ok: true });
  },
  // A group the page no longer sends anything of (kit/account.js deletes it on its next pass). The row goes with its
  // previous copy. No row is no error: two tabs may both delete it.
  async 'DELETE group'({ env, me, slug, body }) {
    if (slug === HOUSEHOLD) {
      // Erase both copies, retaining only the version to stop a late write
      // (including a first upload from a tab that still sees version zero).
      if (!Number.isSafeInteger(body.base) || body.base <= 0) throw new Refused(400, 'bad version');
      const removed = await env.DB.prepare(`UPDATE "groups" SET body = '', prev_body = NULL, version = version + 1, updated_at = 0 WHERE account_id = ? AND slug = ? AND version = ? AND body <> ''`)
        .bind(me.account, slug, body.base).run();
      if (!removed.meta?.changes) throw new Refused(409, 'conflict');
      return json(200, { ok: true, version: body.base + 1 });
    }
    await env.DB.prepare('DELETE FROM "groups" WHERE account_id = ? AND slug = ?').bind(me.account, slug).run();
    return json(200, { ok: true });
  },
  async 'POST delete'({ env, now, me }) {
    fresh(me, now);
    await env.DB.batch(['"groups"', 'sessions', 'credentials', 'challenges'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE account_id = ?`).bind(me.account))
      .concat(env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(me.account)));
    return json(200, { ok: true }, { 'Set-Cookie': clearCookie });
  },
};
// Routes that work without a session (the ceremonies that make one).
const OPEN = new Set(['POST register/options', 'POST register/verify', 'POST signin/options', 'POST signin/verify']);
const LIMITS = {
  'POST register/options': ip => [['SIGNIN_LIMIT', `options:${ip}`]],
  'POST signin/options': ip => [['SIGNIN_LIMIT', `options:${ip}`]],
  'POST confirm/options': ip => [['SIGNIN_LIMIT', `options:${ip}`]],
  'POST register/verify': ip => [['CREATE_LIMIT', `create:${ip}`]],
  'POST signin/verify': ip => [['SIGNIN_LIMIT', `signin:${ip}`]],
  'POST confirm/verify': ip => [['SIGNIN_LIMIT', `signin:${ip}`]],
};

export async function handle(request, env, { now: clock = Date.now } = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(API)) return json(404, { error: 'not found' });
  const rest = url.pathname.slice(API.length);
  const method = request.method;
  const group = /^group\/([^/]*)$/.exec(rest);
  const household = rest === 'household';
  const name = `${method} ${group || household ? 'group' : rest}`;
  if (!Object.hasOwn(routes, name)) return json(method === 'GET' || method === 'POST' || method === 'PUT' ? 404 : 405, { error: 'not found' });
  const origin = request.headers.get('Origin');
  try {
    if (method !== 'GET') {
      const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
      if (!allowedOrigin(env, origin) || type !== 'application/json') return json(403, { error: 'forbidden' });
    }
    if (group && !SLUG.test(group[1])) return json(400, { error: 'bad slug' });
    const now = clock();
    const ip = addressKey(request.headers.get('CF-Connecting-IP') || 'unknown');
    const context = { request, env, origin, now, slug: household ? HOUSEHOLD : group?.[1] };
    // Limits come before the body is read. Options (both ceremonies, and confirm) count per address on SIGNIN_LIMIT,
    // which bounds the challenge rows a stranger can make; only a finished registration counts on CREATE_LIMIT, so a
    // cancelled passkey prompt does not use up account creation.
    for (const [binding, key] of LIMITS[name]?.(ip) ?? []) if (await limited(env, binding, key)) throw new Refused(429, 'busy');
    if (!OPEN.has(name)) {
      context.me = await session(request, env, now);
      if (!context.me) return json(401, { error: 'signed out' }, name === 'POST signout' ? { 'Set-Cookie': clearCookie } : {});
    }
    if (name === 'PUT group' || name === 'DELETE group' || name === 'POST reset') {
      // Per account and per address; both are asked, so neither count is skipped.
      const refused = await Promise.all([limited(env, 'WRITE_LIMIT', `write:acct:${await tagOf(context.me.account)}`), limited(env, 'WRITE_LIMIT', `write:ip:${ip}`)]);
      if (refused.some(Boolean)) throw new Refused(429, 'busy');
    }
    // The cookie can switch between opening the review and pressing Copy.
    // Match the account the player actually reviewed before reading a body.
    if (household && request.headers.get('X-Account') !== await tagOf(context.me.account)) throw new Refused(409, 'account changed');
    if (method !== 'GET') context.body = await readJson(request);
    return await routes[name](context);
  } catch (error) {
    if (error instanceof Refused) return json(error.status, { error: error.message });
    console.error(error);
    return json(500, { error: 'failed' });
  }
}
