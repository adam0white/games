import { ARENA_API } from './arena-config.mjs';
import { NONCE } from '../public/haul/carry-protocol.js';

const NAME = '__Secure-crumbwar-arena';
const YEAR = 365 * 24 * 60 * 60;
export const LEGACY_COOKIE_PATH = '/crumbwar/api/arena/';
const encoder = new TextEncoder();
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// Web Crypto checks the fixed-size MAC in constant time in both workerd and Node.
export async function validAdminKey(header, secret) {
  if (!secret || !header?.startsWith('Bearer ')) return false;
  const key = await signingKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(secret));
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(header.slice(7)));
}

function payload(id, expiry) {
  return encoder.encode(`crumbwar-arena-v1:${id}:${expiry}`);
}

const hexOf = signature => Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
const bytesOf = hex => Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));

// A carry is usable for a minute, in the tab that requested it. Its MAC and wire format differ from the cookie's.
const carryPayload = (id, expiry, nonce) => encoder.encode(`crumbwar-arena-carry-v1:${id}:${expiry}:${nonce}`);
export async function signCarry(secret, id, nonce, now = Date.now()) {
  const expiry = Math.floor(now / 1000) + 60;
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), carryPayload(id, expiry, nonce));
  return `${id}.${expiry}.${nonce}.${hexOf(signature)}`;
}

export async function readCarry(secret, token, nonce, now = Date.now()) {
  if (typeof token !== 'string' || typeof nonce !== 'string' || !NONCE.test(nonce)) return null;
  const parts = token.split('.');
  const [id, expiry, bound, hex] = parts;
  if (parts.length !== 4 || !UUID.test(id) || bound !== nonce || !/^\d{10}$/.test(expiry) || Number(expiry) <= now / 1000 ||
      !/^[0-9a-f]{64}$/.test(hex)) return null;
  return await crypto.subtle.verify('HMAC', await signingKey(secret), bytesOf(hex), carryPayload(id, expiry, nonce)) ? id : null;
}

// A guest's cookie is reissued for the same id once it is a day old, so it lasts a year after the last visit (F3).
export const RENEW_AFTER = 24 * 60 * 60;
export const needsRenewal = (guest, now = Date.now()) => Boolean(guest.id) && guest.expiry - Math.floor(now / 1000) < YEAR - RENEW_AFTER;

export async function newGuest(secret, now = Date.now(), id = crypto.randomUUID()) {
  const expiry = Math.floor(now / 1000) + YEAR;
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), payload(id, expiry));
  const hex = hexOf(signature);
  return { id, pair: `${NAME}=${id}.${expiry}.${hex}`, expiry };
}

export function guestCookie(guest, path = ARENA_API) {
  const age = guest ? Math.max(0, guest.expiry - Math.floor(Date.now() / 1000)) : 0;
  return `${guest?.pair ?? NAME + '='}; Path=${path}; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
}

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
  const valid = await crypto.subtle.verify('HMAC', await signingKey(secret), bytesOf(hex), payload(id, expiry));
  return valid ? { id, pair: cookies[0], expiry: Number(expiry) } : { invalid: true };
}
