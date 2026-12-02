// Cloudflare Access puts a signed JWT on every request it lets through (header Cf-Access-Jwt-Assertion).
// The Worker trusts only that token, checked here: RS256 signature from the team's published keys, this
// application's audience, the team's issuer, and the time window. Every other Access application on the
// account shares the issuer and some of the same people, so the audience check is what ties a token to /notes.

const SKEW = 60; // seconds of clock difference allowed on exp and nbf
const REFETCH_GAP = 60 * 1000; // an unknown key id refetches the key list at most once a minute
const FAIL_GAP = 5 * 1000; // after a failed fetch, wait this long before asking again
// A key list is trusted for KEYS_TTL, then fetched again even for a known key id, so a key Access has retired stops
// working (sweep 2026-12-02). While the endpoint fails, the old list is used until KEYS_MAX and then nobody is admitted.
const KEYS_TTL = 5 * 60 * 1000;
const KEYS_MAX = 60 * 60 * 1000;

let cache = { url: null, keys: new Map(), at: 0, failedAt: 0 };
let inflight = null; // requests that arrive while the keys load wait for the same fetch

const decoder = new TextDecoder();
function b64url(text) {
  const base = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base + '='.repeat((4 - (base.length % 4)) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
const part = text => JSON.parse(decoder.decode(b64url(text)));

// The routine load may come from the edge cache; a refetch for an unknown key id must not, or a key rotation
// would keep serving the old set for minutes and refuse everyone.
function loadKeys(url, fetcher, fresh = false, now = Date.now()) {
  inflight ??= (async () => {
    try {
      const response = await fetcher(url, fresh ? { cache: 'no-store' } : { cf: { cacheTtl: 300 } });
      if (!response.ok) throw new Error(`certs ${response.status}`);
      const { keys = [] } = await response.json();
      const map = new Map();
      for (const jwk of keys) {
        if (jwk.kty !== 'RSA' || !jwk.kid) continue;
        try {
          map.set(jwk.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
            { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
        } catch { /* one bad key must not hide the others */ }
      }
      cache = { url, keys: map, at: now, failedAt: 0 };
    } catch (error) {
      // A failing certs endpoint is asked at most once per FAIL_GAP, not once per request.
      cache = { ...cache, failedAt: now };
      throw error;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

async function keyFor(kid, url, fetcher, now) {
  const backingOff = now - cache.failedAt < FAIL_GAP;
  if (cache.url !== url) {
    if (backingOff && !inflight) return null;
    await loadKeys(url, fetcher, false, now);
  } else if (now - cache.at > KEYS_TTL && !backingOff) {
    try { await loadKeys(url, fetcher, false, now); } catch { /* the age check below decides */ }
  }
  if (now - cache.at > KEYS_MAX) return null;
  if (!cache.keys.has(kid) && now - cache.at > REFETCH_GAP && !backingOff) await loadKeys(url, fetcher, true, now);
  return cache.keys.get(kid) ?? null;
}

/** For tests: forget the cached keys. */
export function resetKeys() { cache = { url: null, keys: new Map(), at: 0, failedAt: 0 }; inflight = null; }

/**
 * Check an Access token. Returns { email } for a person, { service } for a service token, or null.
 * env.ACCESS_TEAM is the team domain (name.cloudflareaccess.com); env.ACCESS_AUD is this application's audience tag.
 */
export async function verifyAccess(token, env, { now = Date.now(), fetcher = fetch } = {}) {
  if (typeof token !== 'string' || !env.ACCESS_TEAM || !env.ACCESS_AUD) return null;
  const pieces = token.split('.');
  if (pieces.length !== 3) return null;
  let header, claims;
  try { header = part(pieces[0]); claims = part(pieces[1]); } catch { return null; }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const issuer = `https://${env.ACCESS_TEAM}`;
  let key;
  try { key = await keyFor(header.kid, `${issuer}/cdn-cgi/access/certs`, fetcher, now); } catch { return null; }
  if (!key) return null;
  let valid = false;
  try {
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(pieces[2]), new TextEncoder().encode(`${pieces[0]}.${pieces[1]}`));
  } catch { return null; }
  if (!valid) return null;
  const seconds = now / 1000;
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== issuer || !audiences.includes(env.ACCESS_AUD)) return null;
  if (typeof claims.exp !== 'number' || claims.exp + SKEW < seconds) return null;
  if (typeof claims.nbf === 'number' && claims.nbf - SKEW > seconds) return null;
  // Lowercase A-Z only; core.mjs refuses addresses that are not plain ASCII.
  if (typeof claims.email === 'string' && claims.email.includes('@')) return { email: claims.email.trim().replace(/[A-Z]/g, c => c.toLowerCase()) };
  if (typeof claims.common_name === 'string' && claims.common_name) return { service: claims.common_name };
  return null;
}
