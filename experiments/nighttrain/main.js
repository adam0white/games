import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, play, save, replay, reply, evening, lines, JOBS, SKILL, GEAR, PRICE, BONUS, RAILS, ENERGY,
  site, open, danger, payday, trust, score, stars, carry, left, done } from './sim.js';
import { foremen } from './people.js';
import { valley, coats } from './scene.js';
import { tables, speech } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); if (content != null) e.textContent = content; if (cls) e.className = cls; return e; };
const query = new URLSearchParams(location.search);
const auto = query.get('auto') === '1';
const { t, lang, apply } = words(tables);
playZoom({ surface: null });
const rec = auto ? null : lab('nighttrain', { lang, version: '1', notice: 'a' });
rec?.notice($('notice'));
rec?.toggle($('record'));
hubLink('#more', { lang });
hubLink('#moreEnd', { lang });

const KEY = 'nighttrain:works';
const prefs = { look: ['moon', 'ember'], sound: ['on', 'off'], motion: ['full', 'still'], gear: GEAR };
const defaults = { look: 'moon', sound: 'on', motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full', gear: 'none' };
const blank = () => ({ kept: 0, broken: 0, pushed: 0, hurt: 0, good: 0 });
const stored = auto ? null : readJson(KEY);
const data = { v: 1, unlocked: 0, seed: 1, best: {}, stars: {}, trust: [.5, .5, .5, .5], memory: [0, 1, 2, 3].map(blank),
  ...defaults, ...(stored?.v === 1 ? stored : {}) };
if (!Number.isInteger(data.unlocked) || data.unlocked < 0 || data.unlocked > lines.length) data.unlocked = 0;
if ((data.seed >>> 0) !== data.seed) data.seed = 1;
for (const key of ['best', 'stars']) if (!data[key] || typeof data[key] !== 'object') data[key] = {};
if (!Array.isArray(data.trust) || data.trust.length !== 4 || data.trust.some(v => !(v >= .2 && v <= .8))) data.trust = [.5, .5, .5, .5];
if (!Array.isArray(data.memory) || data.memory.length !== 4) data.memory = [0, 1, 2, 3].map(blank);
for (const [key, values] of Object.entries(prefs)) if (!values.includes(data[key])) data[key] = defaults[key];
const allStars = () => Object.values(data.stars).reduce((a, b) => a + (b | 0), 0);
const gearOpen = g => allStars() >= GEAR.indexOf(g) * 2;
if (!gearOpen(data.gear)) data.gear = 'none';
function warning(id) { text('warning', t(id)); $('warning').hidden = false; }
function persist() { if (!auto && !writeJson(KEY, data)) warning('storage'); }
const options = settings('nighttrain', Object.fromEntries(Object.entries(prefs)
  .map(([id, values]) => [id, { values, live: true, def: () => data[id] }])), { rec });
const { cue, snd, music } = audio(() => !auto && data.sound === 'on', rec, lang);
let draw;
try { draw = valley($('valley')); } catch (error) { console.error(error); }
$('board').classList.toggle('flat', !draw);

let screen, previous, daily = false, level = Math.min(lines.length - 1, data.unlocked);
let state, view, orders = [], heard = [], plain = [], pick = 0, buy = new Set(), settle = new Set(), fire;
let pass = null, run = null, ride = false, news = '', award = '', flash = 0;
const show = screens(['menu', 'options', 'game', 'end', 'roster', 'ride'], page => {
  screen = document.body.dataset.screen = page;
  $('pause').hidden = page === 'end' || page === 'ride' || page === 'roster';
  text('pause', t(page === 'menu' ? 'options' : 'pause'));
  $('whistle').hidden = page !== 'ride' && page !== 'end';
  window.scrollTo(0, 0);
});
const motion = () => !auto && data.motion === 'full' && draw;
const keyFor = s => s.setup.day || String(s.setup.level);
const best = s => data.best[keyFor(s)] || 0;
const lineName = s => t(lines[s.setup.level].id);
const skyWord = k => t(k === 'frost' ? 'frost_' : k);
const fresh = () => daily ? start({ day: utcDay() }) : start({ level, seed: data.seed, gear: data.gear, trust: data.trust });

// A foreman's face, drawn here. Brows and mouth follow how far they trust you.
function face(cv, i, faith, c = null) {
  const g = cv.getContext('2d'), s = cv.width, mood = Math.max(-1, Math.min(1, (faith - .5) * 5));
  g.save(); g.scale(s / 96, s / 96); g.clearRect(0, 0, 96, 96);
  g.fillStyle = ['#3c2a1a', '#1c3442', '#42201c', '#2c3a1c'][i]; g.fillRect(0, 0, 96, 96);
  const skin = ['#e9b995', '#d9a57e', '#a8714c', '#f0c9a8'][i];
  g.fillStyle = coats[i]; g.beginPath(); g.ellipse(48, 104, 40, 26, 0, 0, 7); g.fill();
  g.fillStyle = skin; g.beginPath(); g.ellipse(48, 52, 25, 29, 0, 0, 7); g.fill();
  g.fillStyle = '#2a1d1a';
  if (i === 0) { g.fillStyle = '#c8433c'; g.beginPath(); g.ellipse(48, 34, 28, 17, 0, Math.PI, 0); g.fill(); g.fillRect(20, 32, 56, 6); g.beginPath(); g.arc(76, 40, 6, 0, 7); g.fill(); }
  if (i === 1) { g.fillStyle = '#6d7480'; g.beginPath(); g.ellipse(48, 30, 28, 12, 0, 0, 7); g.fill(); g.fillRect(40, 34, 44, 6); g.fillStyle = '#8a8f98'; g.beginPath(); g.ellipse(48, 67, 14, 5, 0, 0, 7); g.fill(); }
  if (i === 2) { g.fillStyle = '#2f3f66'; g.fillRect(22, 26, 52, 11); g.fillStyle = '#00000030'; g.beginPath(); g.ellipse(48, 68, 21, 13, 0, 0, Math.PI); g.fill(); g.strokeStyle = '#7a3b30'; g.lineWidth = 2; g.beginPath(); g.moveTo(63, 40); g.lineTo(69, 56); g.stroke(); }
  if (i === 3) { g.fillStyle = '#8a6a3a'; g.beginPath(); g.ellipse(48, 30, 40, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(48, 24, 20, 12, 0, Math.PI, 0); g.fill(); g.fillStyle = '#5a3a22'; g.fillRect(19, 40, 7, 36); g.fillRect(70, 40, 7, 36); }
  const tired = c && c.streak >= 3;
  g.fillStyle = '#1d1512';
  for (const x of [38, 58]) { g.beginPath(); g.arc(x, 50, 3.2, 0, 7); g.fill(); }
  if (tired) { g.fillStyle = skin; g.fillRect(32, 44, 32, 5); g.strokeStyle = '#00000040'; g.lineWidth = 1.5; for (const x of [38, 58]) { g.beginPath(); g.arc(x, 56, 5, .2, 2.9); g.stroke(); } }
  g.strokeStyle = '#1d1512'; g.lineWidth = 3; g.lineCap = 'round';
  for (const [x, d] of [[38, 1], [58, -1]]) { g.beginPath(); g.moveTo(x - 6, 42 + mood * 3 * d * -1 - (mood < 0 ? 0 : 1)); g.lineTo(x + 6, 42 + mood * 3 * d - (mood < 0 ? 0 : 1)); g.stroke(); }
  g.beginPath(); g.moveTo(39, 68); g.quadraticCurveTo(48, 68 + mood * 8, 57, 68); g.stroke();
  if (c?.hurt) { g.fillStyle = '#f4f1e6'; g.save(); g.translate(48, 38); g.rotate(-.2); g.fillRect(-28, -4, 56, 8); g.restore(); }
  g.restore();
}
const trustTier = v => v < .25 ? 0 : v < .42 ? 1 : v < .56 ? 2 : v < .68 ? 3 : 4;

function bars() {
  const row = $('bars');
  row.replaceChildren();
  if (!state) return;
  state.works.forEach((w, i) => {
    const kind = w.kind === 'plain' ? 'track' : w.kind, span = el('span', null, done(w) ? 'done' : danger(view || state, kind) && site(view || state, kind === 'tunnel' && !w.shored ? 'shore' : kind) === i ? 'risk' : '');
    span.style.setProperty('--w', w.need);
    span.setAttribute('role', 'listitem');
    span.setAttribute('aria-label', `${t(kind + 'Short')} ${Math.min(w.done, w.need)}/${w.need}`);
    const fill = el('i'); fill.style.width = Math.min(100, w.done / w.need * 100) + '%';
    span.append(fill, el('b', `${t(kind + 'Short')[0]} ${Math.min(w.done, w.need)}/${w.need}`));
    row.append(span);
  });
}

function menu() {
  show('menu');
  apply();
  document.title = t('title');
  music.draw();
  pass = run = null; ride = false; news = '';
  state = fresh(); view = null; orders = [];
  const locked = !daily && level > data.unlocked;
  text('title', t('title'));
  text('eyebrow', t('subtitle'));
  pressed($('daily'), daily); pressed($('campaign'), !daily);
  $('prev').hidden = $('next').hidden = daily;
  $('prev').disabled = level === 0; $('next').disabled = level === lines.length - 1;
  const got = data.stars[keyFor(state)] | 0;
  text('where', (daily ? state.setup.day + ' UTC' : `${level + 1} / ${lines.length}`) + ' · ' + lineName(state) + (got ? ' · ' + '★'.repeat(got) : ''));
  text('problem', locked ? t('locked') : t(lines[state.setup.level].id + 'Info') + (best(state) ? ' ' + t('best', { n: best(state) }) : ''));
  $('play').disabled = locked;
  $('resume').hidden = !data.current;
  $('rideMenu').hidden = !data.won;
  text('wagon', t('depot') + ': ' + t(daily ? 'none' : data.gear).split(' · ')[0].toLowerCase());
  $('wagon').disabled = daily;
  bars();
}
$('prev').onclick = () => { level--; menu(); };
$('next').onclick = () => { level++; menu(); };
$('daily').onclick = () => { daily = true; menu(); };
$('campaign').onclick = () => { daily = false; menu(); };

function change(id, value) {
  options.track(id, value, data[id]);
  data[id] = value;
  persist();
  preferences();
}
function preferences() {
  $('prefs').replaceChildren();
  for (const id of ['look', 'sound', 'motion', 'gear']) {
    if (id === 'gear' && (previous !== 'menu' || daily)) continue;
    const row = el('p');
    row.append(t(id), el('br'));
    for (const value of prefs[id]) {
      const b = el('button', id === 'gear' && !gearOpen(value) ? t('gearLocked', { n: GEAR.indexOf(value) * 2 }) : t(value));
      b.disabled = id === 'gear' && !gearOpen(value);
      pressed(b, data[id] === value);
      b.onclick = () => change(id, value);
      row.append(b);
    }
    $('prefs').append(row);
  }
}
function pause() {
  if (screen !== 'menu' && screen !== 'game') return;
  previous = screen;
  snd.hold();
  show('options');
  preferences();
  $('leave').hidden = previous !== 'game';
  text('return', t(previous === 'game' ? 'resume' : 'close'));
}
function resume() {
  snd.release();
  if (previous === 'menu') menu(); else { show('game'); render(); }
}
$('pause').onclick = $('wagon').onclick = pause;
$('return').onclick = resume;
$('leave').onclick = () => { rec?.end('left', { night: state.night }); snd.release(); menu(); };
onLeave(() => { if (!auto && screen === 'game') pause(); });
addEventListener('keydown', event => {
  if (!onControl(event) && isPauseKey(event)) { if (screen === 'game') pause(); else if (screen === 'options') resume(); }
});

// The crews' book: what each foreman thinks of you and what they remember.
let bookFrom = 'menu';
function book(from) {
  bookFrom = from;
  show('roster');
  const list = $('people');
  list.replaceChildren();
  foremen.forEach((f, i) => {
    const live = from !== 'menu' && state, faith = live ? trust(state, i) : data.trust[i], m = data.memory[i];
    const card = el('article'); card.style.setProperty('--coat', coats[i]);
    const cv = el('canvas'); cv.width = cv.height = 144; face(cv, i, faith);
    const meter = el('meter'); meter.min = 0; meter.max = 1; meter.low = .4; meter.high = .56; meter.optimum = .9; meter.value = faith;
    meter.setAttribute('aria-label', t('trustWord'));
    const kinds = [['kept', 'memKept'], ['broken', 'memBroken'], ['pushed', 'memPushed'], ['hurt', 'memHurt'], ['good', 'memGood']]
      .filter(([k]) => m[k]).map(([k, w]) => `${m[k]} × ${t(w)}`);
    card.append(cv, el('b', f.name), el('em', t('gang' + SKILL[i]) + ' · ' + t('t' + trustTier(faith))), meter,
      el('span', kinds.length ? t('remembers') + ': ' + kinds.join(', ') : t('noMemory')));
    list.append(card);
  });
}
$('book').onclick = () => book('menu');
$('bookEnd').onclick = () => book('end');
$('shut').onclick = () => { if (bookFrom === 'menu') menu(); else show('end'); };

// One evening: who is asked to do what, and what each of them says to it.
const move = () => ({ orders: orders.map(o => ({ ...o })), ...(buy.size && { buy: [...buy] }), ...(settle.size && { settle: [...settle] }), ...(fire !== undefined && { fire }) });
function suggest(previous = []) {
  return state.crews.map((c, i) => {
    if (c.hurt || c.rest || c.owed === 'rest') return { job: 'camp' };
    const last = previous[i]?.job;
    for (const job of [last, SKILL[i], 'track', 'bridge', 'tunnel', 'haul']) if (job && job !== 'camp' && open(state, job) && !danger(state, job)) return { job };
    return { job: 'camp' };
  });
}
function listen() {
  try { view = evening(state, move()); } catch { buy.clear(); settle.clear(); view = evening(state, move()); }
  heard = orders.map((o, i) => reply(view, i, o));
  plain = orders.map((o, i) => o.promise || o.insist ? reply(view, i, { job: o.job }) : heard[i]);
}
const agrees = r => r.verdict === 'assented' || r.verdict === 'complied';
function header() {
  const s = state, n = Math.min(s.night + (s.outcome ? 0 : 1), s.nights);
  text('eyebrow', (s.setup.day ? s.setup.day + ' · ' : '') + lineName(s) + ' · ' + t('night', { n, m: s.nights }) + ' · ' + skyWord(s.sky[Math.max(0, n - 1)]));
  text('title', t('goal'));
}
function render() {
  if (screen !== 'game' || !state) return;
  const s = state;
  header(); bars();
  const ahead = s.setup.gear === 'wire' ? 6 : 3;
  $('sky').replaceChildren(...s.sky.slice(s.night, s.night + ahead).map((k, i) => el('em', (i ? '' : t('tonight') + ' ') + skyWord(k))));
  text('railsN', t('rails') + ' ' + view.rails);
  text('coinN', t('coin') + ' ' + view.coin);
  const owe = s.crews.reduce((sum, c) => sum + c.pay, 0) * BONUS, until = 2 - s.night % 3;
  text('due', payday(s.night) ? t('payday', { n: owe }) : t('paydayIn', { n: until, c: owe }));
  const c = s.crews[pick];
  text('voice', news || speech(t, foremen[pick].name, heard[pick], orders[pick], c));
  s.crews.forEach((crew, i) => {
    let b = $('crew' + i);
    if (!b) {
      b = el('button'); b.id = 'crew' + i; b.style.setProperty('--coat', coats[i]);
      const cv = el('canvas'); cv.width = cv.height = 88;
      b.append(cv, el('b'), el('em'), el('span'));
      b.onclick = () => { pick = i; news = ''; cue(agrees(heard[i]) ? 'select' : 'no', b); render(); };
      $('crew').append(b);
    }
    const r = heard[i], o = orders[i], yes = agrees(r);
    face(b.children[0], i, trust(view, i), crew);
    b.children[1].textContent = foremen[i].name;
    const debt = crew.hurt ? t('hurt') : crew.owed ? t(crew.owed === 'pay' ? 'owesPay' : 'owesRest') : crew.rest ? t('restDue') : crew.pay ? t('promisedPay') : '';
    b.children[2].textContent = `${debt || t('skill' + SKILL[i])} · ⚡${crew.energy} ☾${crew.streak}`;
    const mark = r.verdict === 'hurt' ? t('hurt') : o.job === 'camp' ? t('campShort')
      : yes ? `${t(o.job + 'Short')} ✓${r.verdict === 'complied' ? ' !' : o.promise ? ' +' : ''}`
        : `${t(o.job + 'Short')} ✗ ${t(r.action + 'Short').toLowerCase()}`;
    b.children[3].textContent = mark;
    b.className = yes ? 'yes' : 'no';
    b.disabled = Boolean(pass);
    b.setAttribute('aria-label', `${foremen[i].name}, ${t('skill' + SKILL[i])}. ${mark}. ${t('t' + trustTier(trust(view, i)))}`);
    pressed(b, pick === i);
  });
  // Jobs for the foreman in front of you.
  const o = orders[pick];
  JOBS.forEach(job => {
    let b = $('job-' + job);
    if (!b) { b = el('button', t(job + 'Short')); b.id = 'job-' + job; b.onclick = () => setJob(job); $('jobs').append(b); }
    b.disabled = Boolean(pass || c.hurt || (job !== 'camp' && !open(view, job) && !(job === 'tunnel' && site(view, 'shore') >= 0)));
    b.setAttribute('aria-label', t(job));
    pressed(b, o.job === job);
  });
  const deal = $('deal');
  deal.replaceChildren();
  if (!c.hurt && o.job !== 'camp' && (!agrees(plain[pick]) || o.promise || o.insist)) {
    for (const [id, label, on, flip] of [
      ['rest', t('askRest'), o.promise === 'rest', () => ({ job: o.job, ...(o.promise !== 'rest' && { promise: 'rest' }) })],
      ['pay', t('askPay', { n: BONUS }), o.promise === 'pay', () => ({ job: o.job, ...(o.promise !== 'pay' && { promise: 'pay' }) })],
      ['insist', t('insist'), !!o.insist, () => ({ job: o.job, ...(!o.insist && { insist: true }) })],
    ]) {
      const b = el('button', label); b.id = 'deal-' + id; pressed(b, on); b.disabled = Boolean(pass);
      b.onclick = () => { orders[pick] = flip(); news = ''; listen(); cue(agrees(heard[pick]) ? 'yes' : 'no', b); record('ask'); render(); };
      deal.append(b);
    }
  }
  const shop = $('shop');
  shop.replaceChildren();
  const hearth = el('button', t(fire === pick ? 'sitting' : 'sit', { name: foremen[pick].name })); hearth.id = 'fire';
  pressed(hearth, fire === pick); hearth.disabled = Boolean(pass);
  hearth.onclick = () => {
    fire = fire === pick ? undefined : pick;
    listen();
    news = fire === pick ? `${foremen[pick].name}: “${t('fire' + pick + 'abc'[Math.min(2, Math.max(0, trustTier(trust(view, pick)) - 1))])}”` : '';
    cue('select', hearth); rec?.event('fire', { night: state.night, who: fire ?? -1 }); render();
  };
  $('deal').prepend(hearth);
  const spent = [...buy].reduce((sum, b) => sum + PRICE[b], 0) + settle.size * PRICE.settle;
  const stock = [['rails', t('buyRails', { n: RAILS, c: PRICE.rails }), true],
    ['lamps', t('buyLamps', { c: PRICE.lamps }), !s.lamps && s.works.some(w => w.kind === 'bridge' && !done(w))],
    ['timber', t('buyTimber', { c: PRICE.timber }), site(s, 'shore') >= 0],
    ['feast', t('buyFeast', { c: PRICE.feast }), true]];
  for (const [id, label, offered] of stock) if (offered) {
    const b = el('button', label); b.id = 'buy-' + id; pressed(b, buy.has(id));
    b.disabled = Boolean(pass) || (!buy.has(id) && spent + PRICE[id] > s.coin);
    b.onclick = () => { buy.has(id) ? buy.delete(id) : buy.add(id); news = ''; listen(); cue('coin', b); render(); };
    shop.append(b);
  }
  s.crews.forEach((crew, i) => {
    if (crew.owed !== 'pay') return;
    const b = el('button', t('settle', { name: foremen[i].name, c: PRICE.settle })); b.id = 'settle-' + i; pressed(b, settle.has(i));
    b.disabled = Boolean(pass) || (!settle.has(i) && spent + PRICE.settle > s.coin);
    b.onclick = () => { settle.has(i) ? settle.delete(i) : settle.add(i); news = ''; listen(); cue('coin', b); render(); };
    shop.append(b);
  });
  // What tonight would do, by the same rules that will run it.
  const after = play(s, move()), parts = [];
  const gain = kind => after.works.reduce((sum, w, i) => sum + (w.kind === kind ? w.done - s.works[i].done : 0), 0);
  for (const [kind, key] of [['plain', 'outTrack'], ['bridge', 'outBridge'], ['tunnel', 'outTunnel']]) if (gain(kind)) parts.push(t(key, { n: gain(kind) }));
  if (after.works.some((w, i) => w.shored && !s.works[i].shored)) parts.push(t('outShore'));
  if (after.rails !== s.rails) parts.push(`${t('rails')} ${s.rails}→${after.rails}`);
  if (after.coin !== s.coin) parts.push(`${t('coin')} ${s.coin}→${after.coin}`);
  text('effect', parts.length ? t('tonight') + ': ' + parts.join(' · ') : t('nothing'));
  text('send', t(s.night === s.nights - 1 ? 'sendLast' : 'send'));
  $('send').disabled = Boolean(pass);
}
function setJob(job) {
  orders[pick] = { job };
  news = '';
  listen();
  cue(agrees(heard[pick]) ? 'yes' : 'no', $('crew' + pick));
  record('ask');
  render();
}
function record(kind) {
  const r = heard[pick], o = orders[pick];
  rec?.event(kind, { night: state.night, who: pick, job: o.job, promise: o.promise || '', insist: !!o.insist, verdict: r.verdict, reason: r.reason || '', action: r.action });
}

function dusk(previous) {
  buy.clear(); settle.clear(); fire = undefined;
  orders = suggest(previous);
  listen();
  const objector = heard.findIndex((r, i) => !agrees(r) && !state.crews[i].hurt);
  pick = objector >= 0 ? objector : 0;
  rec?.event('dusk', { night: state.night, answers: heard.map(r => [r.verdict, r.reason || '', r.action]) });
  render();
}
function begin(s) {
  state = s;
  daily = Boolean(s.setup.day);
  if (!daily) level = s.setup.level;
  pass = run = null; ride = false; award = ''; news = '';
  snd.unlock();
  cue('whistle');
  rec?.start({ ...options.snapshot(), ...music.snapshot(), mode: daily ? 'daily' : 'campaign', ...save(s) });
  show('game');
  data.current = save(s);
  persist();
  dusk();
}
function eventsText(last) {
  const lines_ = [];
  for (const [kind, i, what] of last.events) {
    if (kind === 'kept') lines_.push(t('eventKept', { name: foremen[i].name, what: t(what === 'pay' ? 'whatPay' : 'whatRest') }));
    if (kind === 'broke') lines_.push(t('eventBroke', { name: foremen[i].name, what: t(what === 'pay' ? 'whatPay' : 'whatRest') }));
    if (kind === 'hurt') lines_.push(t('eventHurt', { name: foremen[i].name }));
    if (kind === 'built') lines_.push(t('eventBuilt'));
    if (kind === 'settled') lines_.push(t('eventSettled', { name: foremen[i].name }));
  }
  return [...new Set(lines_)].join(' ');
}
function commit() {
  if (pass || screen !== 'game') return;
  const m = move(), next = play(state, m);
  rec?.event('night', { night: state.night, move: m, said: next.last.said.map(r => [r.verdict, r.reason || '', r.job, r.out]), events: next.last.events, left: left(next), coin: next.coin });
  data.current = save(next);
  persist();
  cue('send');
  pass = { next, u: 0, previous: orders };
  if (!motion()) settle_(); else render();
}
function settle_() {
  const { next, previous: before } = pass;
  state = next; pass = null; flash = 1;
  const kinds = next.last.events.map(e => e[0]);
  cue(kinds.includes('hurt') ? 'hurt' : kinds.includes('broke') ? 'broke' : kinds.includes('built') ? 'built' : 'chuff');
  news = eventsText(next.last);
  if (state.outcome) {
    view = state; orders = state.crews.map(() => ({ job: 'camp' }));
    run = { u: 0, won: state.outcome === 'won' };
    cue(run.won ? 'whistle' : 'lost');
    if (!motion()) finish();
  } else { const keep = news; dusk(before); news = keep; render(); }
}
$('send').onclick = commit;
$('play').onclick = () => begin(fresh());
$('retry').onclick = () => begin(start(state.setup));
$('forward').onclick = () => { level = state.setup.level + 1; daily = false; begin(fresh()); };
$('home').onclick = menu;
$('resume').onclick = () => {
  try { const s = replay(data.current); if (s.outcome) { state = s; view = s; finish(true); } else begin(s); }
  catch (error) { console.error(error); warning('invalid'); }
};

function finish(again = false) {
  const s = state;
  run = null;
  if (!again) {
    rec?.end(s.outcome, { night: s.night, score: score(s), left: left(s), ...s.tally });
    data.current = null;
    data.last = save(s);
    if (s.outcome === 'won') data.won = save(s);
    if (!s.setup.day) {
      data.seed = (data.seed + 1) >>> 0;
      data.trust = carry(s);
      s.crews.forEach((c, i) => {
        const m = data.memory[i];
        for (const fact of c.ledger) {
          if (fact[0] === 'k') m.kept++; else if (fact === 'b') m.broken++; else if (fact === '-0.5') m.pushed++;
          else if (fact === '-0.8') m.hurt++; else if (fact[0] === '+') m.good++;
        }
      });
    }
    const before = GEAR.filter(gearOpen).length;
    if (stars(s) > (data.stars[keyFor(s)] | 0)) data.stars[keyFor(s)] = stars(s);
    if (!s.setup.day && s.outcome === 'won' && data.unlocked === s.setup.level) {
      data.unlocked++;
      if (data.unlocked === lines.length) award = t('complete');
    }
    const now = GEAR.filter(gearOpen);
    if (now.length > before) award = t('award', { gear: t(now[now.length - 1]) });
    if (score(s) > best(s)) data.best[keyFor(s)] = score(s);
    persist();
    cue(s.outcome === 'won' ? 'won' : 'lost');
  }
  show('end');
  header(); bars();
  const won = s.outcome === 'won';
  text('outcome', t(won ? 'won' : 'lost') + (won ? ' ' + '★'.repeat(stars(s)) : ''));
  text('report', (won ? t('wonReport', { n: s.nights - s.night }) : t('lostReport', { n: left(s) })) + ' ' + t('points', { n: score(s) }) + ' · ' + t('best', { n: best(s) }));
  text('lesson', t('tallies', s.tally) + (s.setup.day ? '' : ' ' + t('carried')));
  text('award', award);
  $('forward').hidden = Boolean(s.setup.day || !won || s.setup.level === lines.length - 1);
  $('rideEnd').hidden = !won;
  tomorrow('#tomorrow', { on: Boolean(s.setup.day), zone: 'utc', day: s.setup.day, lang });
}
function rideLine(saved) {
  try { state = replay(saved); } catch (error) { console.error(error); return warning('invalid'); }
  view = state; orders = state.crews.map(() => ({ job: 'camp' }));
  show('ride'); header(); bars();
  ride = true; run = { u: 0, won: true };
  snd.unlock(); cue('whistle');
}
$('rideEnd').onclick = () => rideLine(data.last);
$('rideMenu').onclick = () => rideLine(data.won);
$('rideAgain').onclick = () => { run = { u: 0, won: true }; cue('whistle'); };
$('rideBack').onclick = menu;
$('whistle').onclick = () => cue('whistle', $('whistle'));
$('valley').onclick = () => { if (run && screen === 'game') finish(); };

let last = 0, time = 0, puff = 0;
function animate(now) {
  const dt = Math.min(.1, (now - last) / 1000);
  if (screen !== 'options' && screen !== 'roster' && !document.hidden && dt >= 1 / 45) {
    last = now;
    if (motion()) time += dt;
    flash = Math.max(0, flash - dt * 2);
    if (pass) { pass.u += dt / .9; if (pass.u >= 1 || !motion()) settle_(); }
    if (run && run.u < 1) {
      run.u = Math.min(1, run.u + dt / (ride ? 9 : 4.5));
      if ((puff += dt) > .28) { puff = 0; cue('chuff'); }
      if (run.u >= 1 && screen === 'game') finish();
    }
    if (state) draw?.(view || state, { time, look: data.look, orders: pass ? pass.previous : orders, pick: screen === 'game' && !pass ? pick : -1, run, ride, flash: motion() ? flash : 0 });
  }
  requestAnimationFrame(animate);
}
menu();
requestAnimationFrame(animate);

// ?auto=1 plays a whole line through the real buttons with the careful bot.
if (auto) {
  const { choose } = await import('./bots.js');
  const wait = () => new Promise(resolve => requestAnimationFrame(resolve));
  level = Math.min(lines.length - 1, Math.max(0, +query.get('level') || 0));
  data.unlocked = lines.length; data.seed = (+query.get('seed') || 1) >>> 0;
  menu();
  $('play').click();
  await wait();
  if (!heard.some(r => !agrees(r))) throw Error('No foreman objected on the first evening');
  if (!$('voice').textContent.includes('“')) throw Error('No answer is shown');
  const stop = +query.get('stop') || Infinity;
  while (screen === 'game' && state.night < stop) {
    const night = state.night, want = choose(state, query.get('bot') || 'careful');
    if (want.fire !== undefined) { $('crew' + want.fire).click(); $('fire').click(); }
    for (const b of want.buy || []) $('buy-' + b).click();
    for (const i of want.settle || []) $('settle-' + i).click();
    for (const [i, o] of want.orders.entries()) {
      $('crew' + i).click();
      if (orders[i].job !== o.job || orders[i].promise || orders[i].insist) $('job-' + o.job).click();
      if (o.promise) $('deal-' + o.promise).click();
      if (o.insist) $('deal-insist').click();
    }
    if (JSON.stringify(move()) !== JSON.stringify({ orders: want.orders.map(({ job, promise, insist }) => ({ job, ...(promise && { promise }), ...(insist && { insist: true }) })), ...(want.buy?.length && { buy: want.buy }), ...(want.settle?.length && { settle: want.settle }), ...(want.fire !== undefined && { fire: want.fire }) }))
      throw Error('The buttons did not make the order: ' + JSON.stringify([move(), want]));
    $('send').click();
    await wait();
    if (state.night !== night + 1) throw Error('The night did not pass');
  }
  if (state.outcome && score(replay(data.last)) !== score(state)) throw Error('Replay mismatch');
  document.body.dataset.auto = state.outcome || 'stopped';
}
