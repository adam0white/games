const NAME = '__Secure-crumbwar-arena';
const YEAR = 365 * 24 * 60 * 60;
const ATTRIBUTES = 'Path=/crumbwar/api/arena/; HttpOnly; Secure; SameSite=Strict';
const encoder = new TextEncoder();
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function payload(id, expiry) {
  return encoder.encode(`crumbwar-arena-v1:${id}:${expiry}`);
}

export async function newGuest(secret, now = Date.now()) {
  const id = crypto.randomUUID(), expiry = Math.floor(now / 1000) + YEAR;
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), payload(id, expiry));
  const hex = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
  return { id, cookie: `${NAME}=${id}.${expiry}.${hex}; ${ATTRIBUTES}; Max-Age=${YEAR}` };
}

export const clearGuest = `${NAME}=; ${ATTRIBUTES}; Max-Age=0`;

// Distinguish an absent cookie from one that failed authentication. A failed
// request never takes a seat or creates a replacement profile.
export async function readGuest(header, secret, now = Date.now()) {
  const cookies = (header || '').split(';').map(s => s.trim()).filter(s => s.startsWith(NAME + '='));
  if (!cookies.length) return { id: null };
  if (cookies.length !== 1) return { invalid: true };
  const parts = cookies[0].slice(NAME.length + 1).split('.');
  const [id, expiry, hex] = parts;
  if (parts.length !== 3 || !UUID.test(id) || !/^\d{10}$/.test(expiry) || Number(expiry) <= now / 1000 ||
      !/^[0-9a-f]{64}$/.test(hex)) return { invalid: true };
  const bytes = Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
  const valid = await crypto.subtle.verify('HMAC', await signingKey(secret), bytes, payload(id, expiry));
  return valid ? { id } : { invalid: true };
}
