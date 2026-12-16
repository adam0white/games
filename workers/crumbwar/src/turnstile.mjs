// A human check (Cloudflare Turnstile) before the Arena makes a new guest. See DECISIONS.md, "Turnstile at guest
// creation, 2026-12-01". Existing guests never reach this: only a request without a valid guest cookie does.
export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TOKEN_HEADER = 'X-Turnstile-Token';
export const ACTION = 'haul-guest';
import { NEW_ORIGIN, OLD_ORIGIN } from '../public/haul/carry-protocol.js';

const SITE_HOSTS = new Set([new URL(OLD_ORIGIN).hostname, new URL(NEW_ORIGIN).hostname]);
// Cloudflare's test secrets answer for any hostname ("example.com") with no action. Accept that only on a local host.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_TOKEN = 2048;
// Below the lobby's 8 s request timeout, so the page sees the 503 rather than its own timeout.
const VERIFY_TIMEOUT_MS = 4000;

// Counts only: no token, no address, no guest id.
const log = (outcome, extra) => console.log({ turnstile: outcome, ...extra });
const refuse = (status, code, error, env, headers) => Response.json(
  { error, code, ...(status === 403 && env.TURNSTILE_SITEKEY && { sitekey: env.TURNSTILE_SITEKEY }) },
  { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });

// Returns null when a new guest may be made, or the Response that refuses it.
export async function checkNewGuest(request, env, fetcher = fetch) {
  if (!env.TURNSTILE_SECRET) { log('unconfigured'); return null; }
  const token = request.headers.get(TOKEN_HEADER);
  if (!token || token.length > MAX_TOKEN) {
    log('missing');
    return refuse(403, 'turnstile-required', 'Complete the human check to get a guest alias.', env);
  }
  const url = new URL(request.url);
  let result;
  try {
    const reply = await fetcher(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token,
        ...(request.headers.get('CF-Connecting-IP') && { remoteip: request.headers.get('CF-Connecting-IP') }) }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!reply.ok) throw new Error('siteverify ' + reply.status);
    result = await reply.json();
    if (!result || typeof result !== 'object') throw new Error('siteverify reply');
  } catch {
    log('unavailable');
    return refuse(503, 'turnstile-unavailable', 'The human check is not responding. Try again in a few seconds.', env,
      { 'Retry-After': '5' });
  }
  const testing = result.metadata?.result_with_testing_key === true && LOCAL_HOSTS.has(url.hostname);
  const hostOk = testing || SITE_HOSTS.has(result.hostname);
  const actionOk = testing || result.action === ACTION;
  if (result.success !== true || !hostOk || !actionOk) {
    const codes = Array.isArray(result['error-codes']) ? result['error-codes'].slice(0, 4).map(String) : [];
    log('failed', { codes, host: hostOk, action: actionOk });
    return refuse(403, 'turnstile-failed', 'The human check did not pass. Try again.', env);
  }
  log(testing ? 'passed-test-key' : 'passed');
  return null;
}
