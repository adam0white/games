// Pass the Flame: the flame lives in the link. Pure: no window, no document, so flame-bots.mjs runs it in Node.
//
// Three link formats are read. One is written.
//   #f=3~checksum~count~flame~total~seed~row[~row…]     written since 2026-11-29 (/lantern/?mode=flame#f=3~…)
//   #f=2~checksum~count~flame~total~seed~row[~row…]     the lab page flame-a
//   #f=1~count~flame~total~seed~row[~row…]              flame-a before its checksum
//   ?flame=1.chain.flame.total.seed36.name*metres*…~sum  the lab page flame-b
// The two old readers below are the lab pages' own code, unchanged (archive/lab/flame-a/sim.js, archive/lab/flame-b/link.js;
// flame-bots.mjs compares them with those files link by link). An old link is read by its own reader and then held as a
// chain: { count, flame, total, seed, carriers: [{ name, distance, difficulty? }] }. The next link is always format 3.
//
// Everything read from a link is checked whole and strictly, and a link that is not exactly well formed is refused whole.
// A name is at most 16 letters, digits, spaces, _ . - (any script). Link text only ever reaches the page through
// textContent and canvas fillText. The checksums only deter casual editing: the keys ship in this file.

const UINT32_MAX = 0xffffffff;
export const KEEP = 8, NAME_MAX = 16, TOP_LEG = 9999;
const DIFFICULTIES = ['gentle', 'steady', 'fierce'];
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

// ------------------------------------------------------------ format 3 (the union of what the two lab pages could make)
// count 1 to 2^32-1; flame 1 to 100; seed 0 to 2^32-1; 1 to 8 rows, never more than count; each row 0 to 9,999 m;
// total at least the rows' sum and at most 9,999 m a carrier.
export function validName(name) {
  return typeof name === 'string' && Array.from(name).length <= NAME_MAX && !/[^\p{L}\p{N} _.\-]/u.test(name) && name === name.trim();
}
export const cleanName = raw => Array.from(String(raw ?? '').normalize('NFC').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trimStart()).slice(0, NAME_MAX).join('');
export function validChain(chain) {
  if (!chain || typeof chain !== 'object') return false;
  const { count, flame, total, seed, carriers } = chain;
  if (!integer(count, 1, UINT32_MAX) || !integer(flame, 1, 100) || !integer(seed, 0, UINT32_MAX)) return false;
  if (!Array.isArray(carriers) || carriers.length < 1 || carriers.length > KEEP || carriers.length > count) return false;
  let visible = 0;
  for (const carrier of carriers) {
    if (!carrier || !validName(carrier.name) || !integer(carrier.distance, 0, TOP_LEG)) return false;
    if (carrier.difficulty !== undefined && !DIFFICULTIES.includes(carrier.difficulty)) return false;
    visible += carrier.distance;
  }
  return integer(total, visible, count * TOP_LEG);
}
function fnv(prefix, payload) {
  let hash = 0x811c9dc5;
  for (const character of prefix + payload) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
const sum3 = payload => fnv('river.coals.v3/', payload);
export function encodeLink(chain) {
  if (!validChain(chain)) throw new RangeError('Invalid flame receipt');
  const { count, flame, total, seed, carriers } = chain;
  const rows = carriers.map(({ name, distance, difficulty }) => distance + (difficulty ? '-' + difficulty : '') + ':' + encodeURIComponent(name));
  const payload = [count, flame, total, seed, ...rows].join('~');
  return '#f=3~' + sum3(payload) + '~' + payload;
}
function decode3(hash) {
  const fields = hash.slice(5).split('~');
  const signature = fields.shift();
  if (fields.length < 5 || fields.length > 4 + KEEP) return null;
  // Chat clients sometimes trim the final colon from an anonymous carrier.
  if (/^[0-9]+(?:-[a-z]+)?$/.test(fields.at(-1))) fields[fields.length - 1] += ':';
  if (sum3(fields.join('~')) !== signature) return null;
  const [count, flame, total, seed, ...rows] = fields;
  if ([count, flame, total, seed].some(value => !/^[0-9]{1,16}$/.test(value) || String(Number(value)) !== value)) return null;
  try {
    const carriers = rows.map(row => {
      const match = /^([0-9]{1,4})(?:-([a-z]{1,8}))?:(.*)$/u.exec(row);
      if (!match) throw new Error('Invalid carrier row');
      const [, metres, difficulty, encodedName] = match;
      const name = decodeURIComponent(encodedName), distance = Number(metres);
      if (String(distance) !== metres || encodeURIComponent(name) !== encodedName) throw new Error('Noncanonical carrier');
      if (difficulty === undefined) return { name, distance };
      if (!DIFFICULTIES.includes(difficulty)) throw new Error('Invalid difficulty mark');
      return { name, distance, difficulty };
    });
    const chain = { count: Number(count), flame: Number(flame), total: Number(total), seed: Number(seed), carriers };
    return validChain(chain) ? chain : null;
  } catch { return null; }
}

// ------------------------------------------------------------ flame-a's reader (formats 1 and 2), unchanged
const A_MIN_LEG = 16, A_MAX_LEG = 2040;
function validNameA(name) {
  return typeof name === 'string' && Array.from(name).length <= 16 &&
    !/[^\p{L}0-9 _.\-]/u.test(name) && name === name.trim();
}
function validChainA({ count, flame, total, seed, carriers }) {
  if (!integer(count, 1, UINT32_MAX) || !integer(flame, 1, 100) ||
      !integer(total, 0, count * A_MAX_LEG) || !integer(seed, 0, UINT32_MAX) ||
      !Array.isArray(carriers) || carriers.length !== Math.min(8, count)) return false;
  let visible = 0;
  for (const carrier of carriers) {
    if (!carrier || !validNameA(carrier.name) || !integer(carrier.distance, A_MIN_LEG, A_MAX_LEG)) return false;
    if (carrier.difficulty !== undefined && !DIFFICULTIES.includes(carrier.difficulty)) return false;
    visible += carrier.distance;
  }
  const hidden = count - carriers.length;
  return integer(total - visible, hidden * A_MIN_LEG, hidden * A_MAX_LEG);
}
const checksumA = payload => fnv('river.coals.v2/', payload);
export function decodeA(hash) {
  if (typeof hash !== 'string' || hash.length > 2048 || !hash.startsWith('#f=')) return null;
  const fields = hash.slice(3).split('~');
  const version = fields.shift();
  if (version !== '1' && version !== '2') return null;
  const signature = version === '2' ? fields.shift() : null;
  if (fields.length < 5 || fields.length > 12) return null;
  // Chat clients sometimes trim the final colon from an anonymous carrier.
  if (/^[0-9]+(?:-[a-z]+)?$/.test(fields.at(-1))) fields[fields.length - 1] += ':';
  if (version === '2' && checksumA(fields.join('~')) !== signature) return null;
  const [count, flame, total, seed, ...rows] = fields;
  if ([count, flame, total, seed].some(value => String(Number(value)) !== value || !/^[0-9]+$/.test(value))) return null;
  if (!integer(Number(count), rows.length, UINT32_MAX)) return null;
  try {
    const carriers = rows.map(row => {
      const match = /^([0-9]+)(?:-([a-z]+))?:(.*)$/u.exec(row);
      if (!match || match[0] !== row) throw new Error('Invalid carrier row');
      const [, meters, difficulty, encodedName] = match;
      const name = decodeURIComponent(encodedName);
      const distance = Number(meters);
      if (String(distance) !== meters || encodeURIComponent(name) !== encodedName)
        throw new Error('Noncanonical carrier');
      if (difficulty === undefined) return { name, distance };
      if (version !== '2' || !DIFFICULTIES.includes(difficulty))
        throw new Error('Invalid difficulty mark');
      return { name, distance, difficulty };
    });
    const chain = { count: Number(count), flame: Number(flame), total: Number(total), seed: Number(seed), carriers };
    if (version === '1') {
      const hiddenMeters = chain.total - carriers.reduce((sum, c) => sum + c.distance, 0);
      const possibleHidden = rows.length === 8 ? Math.floor(hiddenMeters / A_MIN_LEG) : 0;
      chain.count = Math.min(chain.count, rows.length + possibleHidden);
    }
    return validChainA(chain) ? chain : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ flame-b's reader (?flame=1.…), unchanged
const B_TOP = { chain: 99999, flame: 100, total: 99999999, seed: 2 ** 31, leg: 9999 };
const B_LEG = { min: 1700, max: 1960 };
const B_KEY = 'pass-the-flame/b/2026-11-27';
function checksumB(text) {
  const str = B_KEY + '|' + text;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(8, '0').slice(-8);
}
const cleanNameB = v => String(v ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
const NAME_B = /^[\p{L}\p{N} _.-]{0,16}$/u;
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
function validB(f) {
  if (!f || typeof f !== 'object') return false;
  if (!whole(f.chain, 1, B_TOP.chain) || !whole(f.flame, 1, B_TOP.flame) || !whole(f.total, 0, B_TOP.total) || !whole(f.seed, 1, B_TOP.seed - 1)) return false;
  if (!Array.isArray(f.carriers) || f.carriers.length < 1 || f.carriers.length > 8 || f.carriers.length > f.chain) return false;
  let sum = 0;
  for (const c of f.carriers) {
    if (!c || typeof c.name !== 'string' || !NAME_B.test(c.name) || c.name !== cleanNameB(c.name) || !whole(c.dist, 0, B_TOP.leg)) return false;
    sum += c.dist;
  }
  return sum <= f.total;
}
const SHAPE_B = /^1\.([1-9]\d{0,4})\.([1-9]\d{0,2})\.(0|[1-9]\d{0,7})\.([0-9a-z]{1,7})\.(.{1,240})$/su;
function parseB(text) {
  if (text.length > 320) return null;
  const m = SHAPE_B.exec(text);
  if (!m) return null;
  const parts = m[5].split('*');
  if (parts.length % 2 !== 0 || parts.length > 8 * 2) return null;
  const carriers = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!/^(0|[1-9]\d{0,3})$/.test(parts[i + 1])) return null;
    carriers.push({ name: parts[i], dist: Number(parts[i + 1]) });
  }
  const seedText = m[4];
  if (seedText !== String(seedText).replace(/^0+(?=.)/, '')) return null; // no leading zeros: one spelling per seed
  const f = { chain: Number(m[1]), flame: Number(m[2]), total: Number(m[3]), seed: parseInt(seedText, 36), carriers };
  return validB(f) ? f : null;
}
// The value of ?flame=, as flame-b held it: { chain, flame, total, seed, carriers: [{ name, dist }] }, or null.
export function decodeB(text) {
  if (typeof text !== 'string' || text.length > 330) return null;
  let body = text, signed = false;
  const tilde = text.lastIndexOf('~');
  if (tilde >= 0) {
    body = text.slice(0, tilde);
    if (!/^[0-9a-z]{8}$/.test(text.slice(tilde + 1)) || checksumB(body) !== text.slice(tilde + 1)) return null;
    signed = true;
  }
  const f = parseB(body);
  if (!f) return null;
  if (signed) return f;
  // No checksum: only what a real chain of legs could have made.
  let sum = 0;
  for (const c of f.carriers) { if (c.dist < B_LEG.min || c.dist > B_LEG.max) return null; sum += c.dist; }
  const n = f.carriers.length;
  // fewer than eight names: every carrier is listed; eight: each unlisted carrier rowed at least a full leg
  const chain = Math.min(f.chain, n < 8 ? n : n + Math.floor((f.total - sum) / B_LEG.min));
  if (f.total > chain * B_LEG.max) return null;                       // more metres than the carriers could have rowed
  return { ...f, chain };
}
// flame-b's flame as a chain. A signed flame-b link may claim more metres than 9,999 a carrier; the total is held to that.
export function chainFromB(f) {
  if (!f) return null;
  const chain = { count: f.chain, flame: f.flame, total: Math.min(f.total, f.chain * TOP_LEG), seed: f.seed, carriers: f.carriers.map(c => ({ name: c.name, distance: c.dist })) };
  return validChain(chain) ? chain : null;
}

// ------------------------------------------------------------ reading an address
// read({ hash, search }) gives { chain, from } for a flame ('3', 'a' or 'b'), { chain: null, from, refused: true } for a
// link that was there and was refused, and { chain: null, from: null } for an address with no flame in it.
// A fragment is looked at first: it is the newer place, and a redirect from an old page keeps it.
export function decodeHash(hash) {
  if (typeof hash !== 'string' || hash.length > 2048 || !hash.startsWith('#f=')) return null;
  if (hash.startsWith('#f=3~')) return decode3(hash);
  const chain = decodeA(hash);
  return chain && validChain(chain) ? chain : null;
}
export function read({ hash = '', search = '' } = {}) {
  if (typeof hash === 'string' && hash.startsWith('#f=')) {
    const chain = decodeHash(hash), from = hash.startsWith('#f=3~') ? '3' : 'a';
    if (chain) return { chain, from };
    const other = read({ search }); // an old ?flame= beside a fragment that does not read
    return other.chain ? other : { chain: null, from, refused: true };
  }
  if (typeof search === 'string' && search.length > 4096) return { chain: null, from: 'b', refused: true };
  let value = null;
  try { value = new URLSearchParams(typeof search === 'string' ? search : '').get('flame'); } catch { value = null; }
  if (value === null) return { chain: null, from: null };
  const chain = chainFromB(decodeB(value));
  return chain ? { chain, from: 'b' } : { chain: null, from: 'b', refused: true };
}

// The chain after this leg: the carrier's name and distance added, the oldest dropped past eight.
export function addCarrier(chain, name, distance, flame, seed, difficulty) {
  const metres = Math.max(0, Math.min(TOP_LEG, Math.round(distance)));
  const carrier = { name, distance: metres };
  if (difficulty !== undefined) carrier.difficulty = difficulty;
  const carriers = [...(chain ? chain.carriers : []), carrier].slice(-KEEP);
  // A forged but in-range receipt at the format limit must still be playable.
  const count = Math.min(UINT32_MAX, (chain ? chain.count : 0) + 1);
  const visible = carriers.reduce((sum, c) => sum + c.distance, 0);
  const next = {
    count, total: Math.max(visible, Math.min(count * TOP_LEG, (chain ? chain.total : 0) + metres)),
    flame: Math.max(1, Math.min(100, Math.round(flame))), seed: seed >>> 0, carriers,
  };
  if (!validChain(next)) throw new RangeError('Cannot add this carrier');
  return next;
}
// The address of a flame: this page's origin and path with only ?mode=flame, so ?lang= or a recording mark never travel.
export function linkFor(chain, href) {
  const u = new URL(href);
  return `${u.origin}${u.pathname}?mode=flame${encodeLink(chain)}`;
}
