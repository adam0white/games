import { lab } from '../kit/lab.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { resultCard } from '../kit/keys.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { keyLine } from '../kit/keys.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, play, save, replay, reply, evening, yields, why, promisable, affordable, lines, puzzles, JOBS, SKILL, GEAR, PRICE, BONUS, RAILS,
  site, open, danger, payday, trust, score, stars, marks, spare, carry, left, done, rulesOf } from './sim.js';
import { foremen } from './people.js';
import { suggest } from './suggest.js';
import { valley, coats } from './scene.js';
import { valley as flat } from './flat.js';
import { shift } from './night.js';
import { caption, dawn, moments, names } from './report.js';
import { t, lang, apply, speech } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); if (content != null) e.textContent = content; if (cls) e.className = cls; return e; };
const query = new URLSearchParams(location.search);
const auto = query.get('auto') === '1';
playZoom({ surface: null });
const rec = auto ? null : lab('nighttrain', { lang, version: '2', notice: 'a' });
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
// `taught` is how much of the page the first line has opened so far, 0 to 4. A save from before it had everything.
if (!(data.taught >= 0 && data.taught <= 4)) data.taught = stored?.v === 1 ? 4 : 0;
if (auto || data.unlocked) data.taught = 4;
for (const key of ['best', 'stars']) if (!data[key] || typeof data[key] !== 'object') data[key] = {};
if (!Array.isArray(data.trust) || data.trust.length !== 4 || data.trust.some(v => !(v >= .2 && v <= .8))) data.trust = [.5, .5, .5, .5];
if (!Array.isArray(data.memory) || data.memory.length !== 4 || data.memory.some(x => !x || typeof x !== 'object')) data.memory = [0, 1, 2, 3].map(blank);
for (const [key, values] of Object.entries(prefs)) if (!values.includes(data[key])) data[key] = defaults[key];
const allStars = () => Object.values(data.stars).reduce((a, b) => a + (b | 0), 0);
const gearOpen = g => allStars() >= GEAR.indexOf(g) * 2;
if (!gearOpen(data.gear)) data.gear = 'none';
function warning(id) { text('warning', t(id)); $('warning').hidden = false; }
function persist() { if (!auto && !writeJson(KEY, data)) warning('storage'); }
const options = settings('nighttrain', Object.fromEntries(Object.entries(prefs)
  .map(([id, values]) => [id, { values, live: true, def: () => data[id] }])), { rec });
const { cue, snd, music } = audio(() => !auto && data.sound === 'on', rec, lang);
// 3D where the browser has it, else the same valley drawn flat. A canvas that failed one may refuse the other, so each try gets a fresh one.
let draw = null;
function picture(kind) {
  const old = $('valley'), fresh = old.cloneNode();
  if (kind === 'flat') old.replaceWith(fresh);
  try { draw = (kind === '3d' ? valley : flat)($('valley')); } catch { draw = null; }
  document.body.dataset.picture = draw ? kind : 'none';
  return draw;
}
// ?picture=flat or 3d keeps one of them, for checks and for looking.
const wanted = query.get('picture');
(wanted !== 'flat' && picture('3d')) || picture('flat');
$('board').hidden = !draw;

let screen, previous, daily = false, level = Math.min(lines.length - 1, data.unlocked), puzzle = -1;
const slot = () => puzzle < 0 ? 'current' : 'puzzleRun';
let state, view, orders = [], heard = [], can = [], pick = 0, buy = new Set(), settle = new Set(), fire, stage = 4;
let pass = null, run = null, ride = false, note = '', word = '', award = '', flash = 0, quiet = 0, tale = [];
const show = screens(['menu', 'options', 'help', 'game', 'end', 'roster', 'ride'], page => {
  screen = document.body.dataset.screen = page;
  $('pause').hidden = ['end', 'ride', 'roster', 'help'].includes(page);
  text('pause', t(page === 'menu' ? 'options' : 'pause'));
  $('whistle').hidden = page !== 'ride' && page !== 'end';
  $('caption').hidden = true;
  window.scrollTo(0, 0);
});
// Enter takes Forward, or Retry after a loss. A won daily or last line names no next step, so its card stays as it is.
const endKeys = resultCard('end', () => screen !== 'end' ? null : !$('forward').hidden ? $('forward') : $('rideEnd').hidden ? $('retry') : null, { title: ['outcome'], text: ['report', 'lesson', 'award'] });
const motion = () => !auto && data.motion === 'full' && draw;
const keyFor = s => s.setup.puzzle || s.setup.day || String(s.setup.level);
const best = s => data.best[keyFor(s)] || 0;
const lineName = s => t(s.setup.puzzle || lines[s.setup.level].id);
const skyWord = k => t(k === 'frost' ? 'frost_' : k);
const lesson = () => !auto && puzzle < 0 && !daily && level === 0 && data.taught < 4;
const fresh = () => puzzle >= 0 ? start({ puzzle: puzzles[puzzle].id }) :
  daily ? start({ day: utcDay() }) : start({ level, seed: data.seed, gear: data.gear, trust: data.trust });
// A button with a small second line: what it costs or gives.
function button(id, label, sub, on, press, off = false) {
  const b = el('button', label); b.id = id;
  if (sub) b.append(el('i', sub));
  if (on !== null) pressed(b, on);
  b.disabled = Boolean(pass || off);
  b.onclick = press;
  return b;
}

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
const hearts = v => Math.round(100 * v);

const signs = { track: 'M1 5h14M1 10h14M3 3v9M8 3v9M13 3v9', bridge: 'M1 4h14M3 4v8M13 4v8M3 12q5-9 10 0', tunnel: 'M2 13V8a6 6 0 0 1 12 0v5M6 13V9a2 2 0 0 1 4 0v4' };
function sign(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 16 15'); path.setAttribute('d', signs[kind]); svg.append(path);
  return svg;
}
// The stretches in order. Those open to a crew tonight say how much is left there: that is all one night can finish.
function bars(after) {
  const row = $('bars'), s = view || state;
  row.replaceChildren();
  const tonight = screen === 'game' && !s.outcome ? ['track', 'bridge', 'tunnel', 'shore'].map(job => site(s, job)) : [];
  s.works.forEach((w, i) => {
    const kind = w.kind === 'plain' ? 'track' : w.kind, now = tonight.includes(i), job = kind === 'tunnel' && !w.shored ? 'shore' : kind;
    const span = el('span', null, (done(w) ? 'done' : now ? 'now' : '') + (now && (job === 'shore' || danger(s, kind)) ? ' risk' : ''));
    span.style.setProperty('--w', now ? 2.2 : 1);
    span.setAttribute('role', 'listitem');
    span.setAttribute('aria-label', `${t(kind + 'Short')} ${w.done}/${w.need}`);
    const fill = el('i'); fill.style.width = w.done / w.need * 100 + '%';
    if (after && after.works[i].done > w.done) {
      const preview = el('i', null, 'gain');
      preview.style.width = after.works[i].done / w.need * 100 + '%';
      span.append(preview);
    }
    const label = el('b', done(w) ? '✓' : now ? t('tonightLeft', { n: w.need - w.done }) : t('nextUp', { n: w.need - w.done }));
    label.prepend(sign(kind));
    span.append(fill, label);
    row.append(span);
  });
}

function menu() {
  show('menu');
  apply();
  document.title = t('title');
  music.draw();
  pass = run = null; ride = false; note = word = '';
  state = fresh(); view = null; orders = [];
  const short = puzzle >= 0, locked = !short && !daily && level > data.unlocked;
  const index = short ? puzzle : level, list = short ? puzzles : lines;
  text('title', t('title'));
  text('eyebrow', t('subtitle'));
  pressed($('daily'), daily); pressed($('campaign'), !daily && !short); pressed($('puzzles'), short);
  $('lineBack').hidden = $('lineOn').hidden = daily;
  $('lineBack').disabled = index === 0; $('lineOn').disabled = index === list.length - 1;
  const got = data.stars[keyFor(state)] | 0;
  const mark = short ? (best(state) ? ' ✓' : '') : got ? ' · ' + '★'.repeat(got) : '';
  text('where', (daily ? state.setup.day + ' UTC' : `${index + 1} / ${list.length}`) + ' · ' + lineName(state) + mark);
  text('problem', locked ? t('locked') : t((state.setup.puzzle || lines[state.setup.level].id) + 'Info', { n: left(state) }) + (best(state) ? ' ' + t('best', { n: best(state) }) : ''));
  $('play').disabled = locked;
  $('resume').hidden = !data[slot()];
  if (data[slot()]) {
    const setup = data[slot()].setup;
    const name = setup?.puzzle || lines[setup?.level]?.id;
    text('resume', t('resume') + (name ? ' · ' + t(name) : ''));
  }
  $('rideMenu').hidden = !data.won;
  text('wagon', t('depot') + ': ' + t(data.gear).split(' · ')[0]);
  $('wagon').hidden = daily || short || !gearOpen('cook');
  bars();
}
$('lineBack').onclick = () => { if (puzzle >= 0) puzzle--; else level--; menu(); };
$('lineOn').onclick = () => { if (puzzle >= 0) puzzle++; else level++; menu(); };
$('daily').onclick = () => { puzzle = -1; daily = true; menu(); };
$('campaign').onclick = () => { puzzle = -1; daily = false; menu(); };
$('puzzles').onclick = () => {
  daily = false;
  puzzle = Math.max(0, puzzles.findIndex(p => !data.best[p.id]));
  menu();
};

function change(id, value) {
  options.track(id, value, data[id]);
  data[id] = value;
  persist();
  preferences(id === 'gear');
}
// Settings, or with `wagon` only the one item that rides along.
function preferences(wagon = false) {
  $('prefs').replaceChildren();
  text('optionsName', t(wagon ? 'depot' : 'options'));
  for (const id of ['music', 'record', 'howPause']) $(id).hidden = wagon;
  for (const id of wagon ? ['gear'] : ['look', 'sound', 'motion']) {
    const row = el('p');
    row.append(t(id), el('br'));
    for (const value of prefs[id]) {
      const locked = id === 'gear' && !gearOpen(value), b = el('button', locked ? t('gearLocked', { n: GEAR.indexOf(value) * 2 }) : t(value));
      b.disabled = locked;
      pressed(b, data[id] === value);
      b.onclick = () => change(id, value);
      row.append(b);
    }
    $('prefs').append(row);
  }
}
function pause(wagon = false) {
  if (run || (screen !== 'menu' && screen !== 'game')) return;
  previous = screen;
  snd.hold();
  show('options');
  preferences(wagon);
  $('leave').hidden = previous !== 'game';
  text('return', t(previous === 'game' ? 'resume' : 'close'));
}
function resume() {
  snd.release();
  if (previous === 'menu') menu(); else { show('game'); render(); }
}
$('pause').onclick = () => pause();
$('wagon').onclick = () => pause(true);
$('return').onclick = resume;
$('leave').onclick = () => { rec?.end('left', { night: state.night }); snd.release(); menu(); };
let helpFrom = 'menu';
$('how').onclick = $('howPause').onclick = () => { helpFrom = screen; show('help'); };
$('shutHelp').onclick = () => helpFrom === 'menu' ? menu() : show(helpFrom);
onLeave(() => { if (!auto && screen === 'game') pause(); });

// Keys: a number picks a crew, a letter presses the button it names, Enter sends.
const KEYS = { 1: 'crew0', 2: 'crew1', 3: 'crew2', 4: 'crew3', t: 'job-track', b: 'job-bridge', u: 'job-tunnel', h: 'job-haul', r: 'job-shore', c: 'job-camp',
  f: 'deal-rest', m: 'deal-pay', i: 'deal-insist', v: 'fire', enter: 'send' };
let keyTip;
addEventListener('keydown', event => {
  if (onControl(event)) return;
  if (isPauseKey(event)) {
    if (screen === 'game') pause(); else if (screen === 'options') resume(); else if (screen === 'help') $('shutHelp').click();
    return;
  }
  const id = screen === 'game' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && KEYS[event.key.toLowerCase()];
  if (!id) return;
  event.preventDefault();
  if ($(id)?.checkVisibility()) $(id).click();
});

// A click or a tap leaves no focus behind, so Enter sends straight after it.
$('game').addEventListener('click', event => { if (event.detail) document.activeElement?.blur(); });

// The crews' book: what each foreman thinks of you and what they remember.
let bookFrom = 'menu';
function book(from) {
  bookFrom = from;
  show('roster');
  const list = $('people');
  list.replaceChildren();
  foremen.forEach((f, i) => {
    const live = from !== 'menu' && state && !state.setup.puzzle && !state.setup.day, faith = live ? trust(state, i) : data.trust[i], m = data.memory[i];
    const card = el('article'); card.style.setProperty('--coat', coats[i]);
    const cv = el('canvas'); cv.width = cv.height = 144; face(cv, i, faith);
    const meter = el('meter'); meter.min = 0; meter.max = 1; meter.low = .4; meter.high = .56; meter.optimum = .9; meter.value = faith;
    meter.setAttribute('aria-label', t('trustWord'));
    const kinds = [['kept', 'memKept'], ['broken', 'memBroken'], ['pushed', 'memPushed'], ['hurt', 'memHurt'], ['good', 'memGood']]
      .filter(([k]) => m[k]).map(([k, w]) => `${m[k]} × ${t(w)}`);
    card.append(cv, el('b', f.name), el('em', t('gang' + SKILL[i]) + ' · ' + t(`tier${trustTier(faith)}`) + ' · ♥' + hearts(faith)), meter,
      el('span', kinds.length ? t('remembers') + ': ' + kinds.join(', ') : t('noMemory')));
    list.append(card);
  });
}
$('book').onclick = () => book('menu');
$('bookEnd').onclick = () => book('end');
$('shut').onclick = () => { if (bookFrom === 'menu') menu(); else show('end'); };

// One evening: who is asked to do what, and what each of them says to it.
const camps = () => state.crews.map(() => ({ job: 'camp' }));
const move = () => ({ orders: orders.map(o => ({ ...o })), ...(buy.size && { buy: [...buy] }), ...(settle.size && { settle: [...settle] }), ...(fire !== undefined && { fire }) });
const agrees = r => r.verdict === 'assented' || r.verdict === 'complied';
const jobOpen = (s, job) => job === 'camp' || open(s, job) || (job === 'tunnel' && site(s, 'shore') >= 0);
function listen() {
  view = evening(state, { ...move(), orders: camps() });
  orders = orders.map(o => jobOpen(view, o.job) ? o : { job: 'camp' });
  heard = orders.map((o, i) => reply(view, i, o));
  can = yields(view, orders);
}
// Every tap goes through here. A move the rules refuse is put back, so evening() and play() only ever see a legal one.
function attempt(change) {
  const was = [orders, new Set(buy), new Set(settle), fire];
  orders = [...orders];
  change();
  let ok = affordable(state, { ...move(), orders: camps() });
  if (ok) { listen(); ok = affordable(state, move()); }
  if (!ok) { [orders, buy, settle, fire] = was; listen(); }
  return ok;
}
// Only offers that turn this no into a yes, and only for work that adds something. HF answers each one.
function offers(i) {
  const o = orders[i], bare = { job: o.job };
  if (stage < 2 || view.crews[i].hurt || o.job === 'camp') return [];
  const yes = agrees(reply(view, i, bare)), others = orders.filter((x, j) => j !== i && x.promise === 'pay').length;
  return ['rest', 'pay', 'insist'].filter(kind => {
    if (kind === 'insist' ? o.insist : o.promise === kind) return true;
    if (yes || !can[i][o.job].adds) return false;
    if (kind === 'insist') return stage > 3 && reply(view, i, { ...bare, insist: true }).verdict === 'complied';
    return promisable(view, kind, others) && reply(view, i, { ...bare, promise: kind }).verdict === 'assented';
  });
}
// Why a willing crew would add nothing tonight, or ''.
const idle = i => agrees(heard[i]) && orders[i].job !== 'camp' && !can[i][orders[i].job].adds ? can[i][orders[i].job].idle : '';
const onStrike = i => Boolean(view.crews[i].owed) && !agrees(reply(view, i, { job: 'haul' }));

function header(after) {
  const s = state, n = s.night + (s.outcome ? 0 : 1);
  text('eyebrow', lineName(s) + ' · ' + t('night', { n, m: s.nights }));
  text('title', !after ? t('title') : left(after) === left(s) ? t.count('yardsLeft', left(s)) : t('goal', { n: left(s), m: left(after) }));
}
function teaching() {
  if (!lesson()) return '';
  const no = heard.flatMap((r, i) => !agrees(r) && r.verdict !== 'hurt' ? [i] : []);
  if (stage === 1) return t('teachSend', { name: names(state.crews.flatMap((c, i) => c.streak > 1 ? [i] : [])) });
  if (state.night === 2) return t('teachPay');
  if (state.night === 3) return t('teachAll');
  return no.length ? t('teachNo', { name: names(no) }) : state.night === 1 ? t('teachYes') : '';
}
const broke = after => after.last.events.filter(e => e[0] === 'broke');
function advice(after) {
  const s = state, said = after.last.said, r = said[pick], o = orders[pick], c = view.crews[pick];
  const hurt = said.findIndex(a => a.hurt);
  // Both can come of one order, and both are said.
  const [, whose, what] = broke(after)[0] || [];
  if (hurt >= 0 || what) return [hurt >= 0 && t('willHurt', { name: foremen[hurt].name }), what && t(what === 'pay' ? 'willBreakPay' : 'willBreakRest', { name: foremen[whose].name })].filter(Boolean).join(' ');
  if (after.outcome === 'won') return t(after.waited ? 'readyRest' : 'ready');
  if (note) return note;
  const empty = idle(pick) ? pick : [0, 1, 2, 3].find(i => idle(i));
  if (empty !== undefined && (agrees(heard[pick]) || r.verdict === 'hurt')) {
    const name = foremen[empty].name, w = view.works[site(view, orders[empty].job)];
    return { full: () => t.count('idleFull', w.need - w.done, { name }), rails: () => t('idleRails', { name }), braced: () => t('idleBraced', { name }) }[idle(empty)]?.() || t('idleNone', { name });
  }
  if (r.verdict === 'hurt') return t('recover');
  const fact = why(view, pick, o);
  if (fact === 'owed') return t('tipOwed');
  if (danger(view, o.job)) return t(o.job === 'tunnel' ? 'braceTip' : s.sky[s.night] === 'rain' ? 'lampTip' : 'stormTip');
  if (!agrees(r)) {
    if (stage < 4) return '';
    if (!can[pick][o.job].adds) return t('tipEmpty');
    if (offers(pick).some(kind => kind !== 'insist' && o.promise !== kind)) return teaching() ? '' : t('tip');
    return t(c.streak >= 4 || c.energy <= 1 ? 'tipTired' : fact === 'unpaid' || (c.pay && rulesOf(s) > 1) ? 'tipUnpaid' : fact === 'tired' ? 'tipRest' : 'tipNone');
  }
  if (r.verdict === 'complied') return t('pushTip');
  // Weather keeps everybody in: say so, and what would change it.
  if (stage > 3 && said.every(a => a.job === 'camp') && site(view, 'bridge') >= 0 && danger(view, 'bridge')) return t(s.sky[s.night] === 'rain' ? 'lampTip' : 'stormTip');
  if (o.promise && agrees(reply(view, pick, { job: o.job }))) return t('needless');
  if (o.promise === 'rest') return t('restDeal');
  if (o.promise === 'pay') return t(s.night === s.nights - 1 ? 'payDealLast' : 'payDeal');
  if (stage < 4) return '';
  if (r.job === 'shore') return t('braceTomorrow');
  if (r.job === 'haul' && pick < 3) return t('haulTip');
  if (r.job === 'camp') return t('campTip');
  if (site(view, 'shore') >= 0 && !said.some(a => a.job === 'shore')) return t('braceTip');
  if (s.sky[s.night] === 'frost') return t('frostTip');
  return teaching() ? '' : t('changeTip');
}
// The button says what sending costs, so no night is lost without a word.
function sendWord(after) {
  if (pass) return t('skipNight');
  const { events, said } = after.last, n = left(state) - left(after), rails = said.reduce((sum, r) => sum + (r.job === 'haul' ? r.out : 0), 0);
  const hurt = events.filter(e => e[0] === 'hurt').map(e => e[1]);
  if (hurt.length) return t(broke(after).length ? 'sendBoth' : 'sendHurt', { name: names(hurt) });
  if (broke(after).length) return t('sendBreak', { name: names(broke(after).map(e => e[1])) });
  if (after.outcome === 'won') return t('sendWin');
  if (after.outcome) return t.count('sendLost', left(after));
  return n ? t.count('send', n) : rails ? t('sendRails', { n: rails }) : t('sendZero');
}
function moneyWord(after) {
  const s = view, due = s.crews.reduce((sum, c) => sum + c.pay, 0) * BONUS, said = after.last.said, last = Boolean(after.outcome);
  const fresh = said.filter(r => r.promise === 'pay' && r.job !== 'camp' && agrees(r)).length * BONUS, now = last ? due + fresh : payday(s.night) ? due : 0;
  const coin = s.coin + after.last.events.filter(e => e[0] === 'built').length * 2, short = now > coin ? ' ' + t('payShort', { n: coin }) : '';
  if (last) return now ? t('payLast', { n: now }) + short : '';
  if (payday(s.night)) return (due ? t('payTonight', { n: due }) + short : '') + (fresh ? ' ' + t('payNext', { n: fresh }) : '');
  return due + fresh ? t('payLater', { n: Math.min(s.nights, s.night + 3 - s.night % 3), c: due + fresh }) : '';
}
function mark(r, i, crew, after) {
  if (r.verdict === 'hurt') return t('markHurt');
  if (r.hurt) return t('markInjury');
  if (!agrees(r)) return t(r.job === 'shore' ? 'markNoBrace' : 'markNo');
  if (idle(i)) return t(r.asked + 'Short') + ': ' + t({ rails: 'markRails', braced: 'markBraced' }[idle(i)] || 'markFull');
  const gain = after.crews[i].energy - crew.energy;
  if (r.job === 'camp') return t('campShort') + (gain > 0 ? ' +' + gain + ' ⚡' : '');
  return t(r.job + 'Short') + (r.job === 'shore' ? '' : ' +' + r.out) + (r.verdict === 'complied' ? ' · ' + t('markForced') : '');
}
function render() {
  if (screen !== 'game' || !state || run) return;
  const focus = document.activeElement?.id;
  const s = state, after = pass?.next || play(s, move()), c = view.crews[pick], o = orders[pick];
  header(after); bars(after);
  document.body.classList.toggle('night', Boolean(pass));
  $('game').dataset.stage = stage;
  text('teach', teaching());
  $('dawn').replaceChildren(...(s.last ? dawn(s) : arrivals()).map(([tone, line]) => el('span', line, tone)));
  // Weather only where it can change, and what was bought to last.
  const ahead = s.setup.gear === 'wire' ? 6 : 3, dry = !s.setup.puzzle && !lines[s.setup.level].sky.slice(1).some(Boolean);
  $('sky').replaceChildren(...(dry ? [] : s.sky.slice(s.night, s.night + ahead).map((k, i) => {
    const chip = el('em', ahead === 6 && i ? skyWord(k).slice(0, 2) : skyWord(k));
    chip.setAttribute('aria-label', t('night', { n: s.night + i + 1, m: s.nights }) + ' ' + skyWord(k));
    return chip;
  })), ...(view.lamps && s.works.some(w => w.kind === 'bridge' && !done(w)) ? [el('u', t('lampsLit'))] : []),
  ...(view.works.some(w => w.kind === 'tunnel' && w.shored && !done(w)) ? [el('u', t('rockSafe'))] : []));
  text('railsN', t('rails', { n: view.rails }) + (after.rails === view.rails ? '' : ' → ' + after.rails));
  text('coinN', view.coin === s.coin ? t('coin', { n: s.coin }) : t('spend', { n: s.coin, c: s.coin - view.coin }));
  text('due', stage > 2 || view.crews.some(c => c.pay) || orders.some(o => o.promise === 'pay') ? moneyWord(after) : '');
  $('who').replaceChildren(...[foremen[pick].name, t('whoTrust', { n: hearts(trust(view, pick)) }), t('whoEnergy', { n: c.energy }),
    c.streak ? t.count('whoNights', c.streak) : t('whoRested')].map(x => el('span', x)));
  text('said', word || speech(heard[pick], o, c, agrees(heard[pick]) ? '' : why(view, pick, o), idle(pick), pick, offers(pick).includes('pay')));
  // A broken word and what mends it, for every crew, whoever is picked.
  $('strike').replaceChildren(...s.crews.flatMap((crew, i) => {
    if (!crew.owed) return [];
    const row = el('p'), name = foremen[i].name, paid = settle.has(i), rest = crew.owed === 'rest', out = onStrike(i);
    row.append(el('span', rest ? t(orders[i].job === 'camp' ? crew.rest ? 'campOther' : 'campClears' : out ? 'strikeRest' : 'oweNight', { name }) : t(out ? 'strikePay' : 'oweBonus', { name })));
    if (rest && orders[i].job === 'camp') row.firstChild.prepend(t('oweNight', { name }) + ' ');
    else if (rest) row.append(button('camp-' + i, t('giveCamp'), '', null, () => { pick = i; setJob('camp'); }));
    else if (paid || affordable(s, { ...move(), settle: [...settle, i] })) row.append(button('settle-' + i, t(paid ? 'paying' : 'payNow', { n: PRICE.settle }), '', paid, event => {
      attempt(() => paid ? settle.delete(i) : settle.add(i));
      pick = i; note = ''; word = paid ? '' : t('square' + i); cue('coin', event.currentTarget); render();
    }));
    else row.append(el('span', t('needCoin', { n: PRICE.settle })));
    return [row];
  }));
  view.crews.forEach((crew, i) => {
    let b = $('crew' + i);
    if (!b) {
      b = el('button'); b.id = 'crew' + i; b.style.setProperty('--coat', coats[i]);
      const cv = el('canvas'); cv.width = cv.height = 88;
      b.append(cv, el('b'), el('em'), el('span'));
      b.onclick = () => { pick = i; note = word = ''; cue(agrees(heard[i]) ? 'select' : 'no', b); render(); };
      $('crew').append(b);
    }
    const r = after.last.said[i], faith = hearts(trust(view, i)), yes = agrees(r) && r.job !== 'camp';
    face(b.children[0], i, trust(view, i), crew);
    const tag = crew.owed ? t(onStrike(i) ? 'tagStrike' : 'tagOwed') : crew.rest ? t('tagDue') : crew.pay ? t('tagBonus') : yes && r.promise === 'rest' ? t('tagRest') : yes && r.promise === 'pay' ? t('tagPay') : '';
    const label = el('i', tag || t('gang' + SKILL[i]).replace(/ crew$/, ''), crew.owed ? 'owed' : tag ? 'vow' : '');
    b.children[1].replaceChildren(el('small', i + 1), foremen[i].name, label);
    b.children[2].textContent = `♥${faith}  ⚡${crew.energy}  ☾${crew.streak}`;
    const line = mark(r, i, crew, after);
    b.children[3].textContent = line;
    b.className = agrees(r) && !r.hurt && !idle(i) ? 'yes' : 'no';
    b.disabled = Boolean(pass);
    b.setAttribute('aria-label', [i + 1 + ' ' + foremen[i].name, t('gang' + SKILL[i]), t('whoTrust', { n: faith }), t('whoEnergy', { n: crew.energy }), t.count('whoNights', crew.streak), tag, t(r.asked), line].filter(Boolean).join('. '));
    pressed(b, pick === i);
  });
  // Jobs for the crew in front of you, each with what it would really add tonight.
  const track = s.works.some(w => w.kind === 'plain' && !done(w));
  $('jobs').replaceChildren(...(stage < 3 ? [] : JOBS.filter(job => jobOpen(view, job) && (job !== 'haul' || track || o.job === 'haul'))).map(job => {
    const { adds } = can[pick][job], unsafe = danger(view, job);
    const b = button('job-' + job, t(job + 'Short'), job === 'camp' ? c.energy < 5 ? t('gainRest', { n: Math.min(5 - c.energy, s.setup.gear === 'cook' ? 3 : 2) }) : '☾ 0' : !adds ? '0' : job === 'shore' ? t('gainBrace') : job === 'haul' ? t('gainRails', { n: adds }) : '+' + adds, o.job === job, () => setJob(job));
    // A hurt crew keeps the row, greyed, so that nothing on the screen moves under a finger.
    if (c.hurt) b.disabled = true;
    b.className = (unsafe ? 'unsafe' : '') + (adds || job === 'camp' ? '' : ' none');
    b.setAttribute('aria-label', [t(job), b.lastChild.textContent, unsafe && t('unsafe')].filter(Boolean).join(', '));
    return b;
  }));
  const deals = { rest: [t('askRest'), t('askRestNote')], pay: [t('askPay', { n: BONUS }), t('askPayNote')], insist: [t('insist'), t('insistNote')] };
  $('deal').replaceChildren(...offers(pick).map(kind => {
    const on = kind === 'insist' ? !!o.insist : o.promise === kind;
    return button('deal-' + kind, ...deals[kind], on, event => {
      const b = event.currentTarget;
      attempt(() => { orders[pick] = { job: o.job, ...(!on && (kind === 'insist' ? { insist: true } : { promise: kind })) }; });
      note = word = ''; cue(agrees(heard[pick]) ? 'yes' : 'no', b); record('ask'); render();
    });
  }));
  if (stage > 3) $('deal').append(button('fire', t(fire === pick ? 'visiting' : 'visit', { name: foremen[pick].name }), visitNote(), fire === pick, event => {
    attempt(() => { fire = fire === pick ? undefined : pick; });
    note = ''; word = fire === pick ? fireside(pick) : '';
    cue('select', event.currentTarget); rec?.event('fire', { night: state.night, who: fire ?? -1 }); render();
  }));
  // Supplies you can pay for and could use.
  const need = s.works.reduce((sum, w) => sum + (w.kind === 'plain' ? w.need - w.done : 0), 0);
  $('shop').replaceChildren(...(stage < 4 ? [] : [['rails', t('buyRails', { n: RAILS }), need > s.rails, 'railsNote'],
    ['lamps', t('buyLamps'), !s.lamps && s.works.some(w => w.kind === 'bridge' && !done(w)), 'lampsLast'],
    ['timber', t('buyTimber'), site(s, 'shore') >= 0, 'timberLast'],
    ['feast', t('buyFeast'), true, 'feastNote']]).filter(([id, , use]) => buy.has(id) || (use && PRICE[id] <= s.coin)).map(([id, label, , lasts]) =>
    button('buy-' + id, label, t('cost', { n: PRICE[id] }), buy.has(id), event => {
      const on = buy.has(id), b = event.currentTarget, was = heard;
      attempt(() => on ? buy.delete(id) : buy.add(id));
      word = ''; note = on ? '' : [turned(was).length ? t('nowGo', { name: names(turned(was)) }) : '', t(lasts)].filter(Boolean).join(' '); cue('coin', b); render();
    }, !buy.has(id) && !affordable(s, { ...move(), buy: [...buy, id] }))));
  const send = sendWord(after), warn = !pass && (after.tally.hurt > s.tally.hurt || broke(after).length > 0);
  text('effect', pass ? '' : advice(after));
  $('effect').classList.toggle('warn', warn);
  $('send').classList.toggle('warn', warn);
  text('send', send);
  if (focus && document.activeElement?.id !== focus) $(focus)?.focus({ preventScroll: true });
}
// The first evening of a line: who comes tired, and why trust is not where you left it.
function arrivals() {
  const s = state, tired = s.crews.flatMap((c, i) => c.streak > 1 ? [i] : []), out = [];
  if (stage > 1 && tired.length) out.push(['', t(tired.length > 1 ? 'startTiredMany' : 'startTired', { name: names(tired) })]);
  if (!s.setup.day && !s.setup.puzzle && s.setup.trust.some(v => v !== .5)) out.push(['', t('startTrust')]);
  return out;
}
// What an evening at this crew's fire does to their trust: the number on the card, not a promise of one.
function visitNote() {
  const with_ = f => hearts(trust(evening(state, { ...move(), orders: camps(), fire: f }), pick)), gain = with_(pick) - with_(undefined);
  return t(gain > 0 ? 'visitGain' : 'visitNone', { n: gain });
}
// What they say at the fire. A crew that still says no says so; nobody talks of work this line has not got.
function fireside(i) {
  if (!agrees(heard[i])) return t('still' + i);
  const tier = Math.min(2, Math.max(0, trustTier(trust(view, i)) - 1)), rock = site(view, 'shore') >= 0;
  if (i === 2 && tier && !(rock && (tier < 2 || agrees(reply(view, 2, { job: 'tunnel' }))))) return t('fire2d');
  if (i === 1 && tier === 1 && !view.works.some(w => w.kind === 'bridge' && !done(w))) return t('fire1d');
  if (i === 3 && tier === 1 && !view.works.some(w => w.kind === 'plain' && !done(w))) return t('fire3c');
  return t('fire' + i + 'abc'[tier]);
}
// A purchase can change an answer without a word, so say whose.
const turned = was => heard.flatMap((r, i) => orders[i].job !== 'camp' && agrees(r) && !agrees(was[i]) ? [i] : []);
function setJob(job) {
  attempt(() => { orders[pick] = { job }; });
  note = word = '';
  cue(agrees(heard[pick]) ? 'yes' : 'no', $('crew' + pick));
  record('ask');
  render();
}
function record(kind) {
  const r = heard[pick], o = orders[pick];
  rec?.event(kind, { night: state.night, who: pick, job: o.job, promise: o.promise || '', insist: !!o.insist, verdict: r.verdict, reason: r.reason || '', action: r.action });
}

function dusk(previous) {
  buy.clear(); settle.clear(); fire = undefined; note = word = '';
  stage = lesson() ? Math.min(4, Math.max(data.taught, state.night + 1)) : 4;
  orders = suggest(state, previous);
  listen();
  // The very first shift has no refusals in it: whoever comes tired is already in camp.
  if (stage === 1) { orders = orders.map((o, i) => agrees(heard[i]) ? o : { job: 'camp' }); listen(); }
  const objector = heard.findIndex((r, i) => !agrees(r) && !state.crews[i].hurt), willing = orders.findIndex(o => o.job !== 'camp');
  pick = objector >= 0 ? objector : Math.max(0, willing);
  rec?.event('dusk', { night: state.night, answers: heard.map(r => [r.verdict, r.reason || '', r.action]) });
  render();
  if (lesson() && data.taught !== stage && state.night > 0) { data.taught = stage < 4 ? stage : 3; persist(); }
}
function selectLine(s) {
  state = s;
  daily = Boolean(s.setup.day);
  puzzle = puzzles.findIndex(p => p.id === s.setup.puzzle);
  if (!daily && puzzle < 0) level = s.setup.level;
}
function begin(s) {
  selectLine(s);
  pass = run = null; ride = false; award = ''; quiet = 0;
  snd.unlock();
  cue('whistle');
  rec?.start({ ...options.snapshot(), ...music.snapshot(), mode: puzzle >= 0 ? 'puzzle' : daily ? 'daily' : 'campaign', taught: data.taught, picture: document.body.dataset.picture, ...save(s) });
  show('game');
  data[slot()] = save(s);
  persist();
  dusk(s.moves.at(-1)?.orders);
  keyTip ??= keyLine(() => t('keys'));
}
function commit() {
  if (run || screen !== 'game' || performance.now() < quiet) return;
  if (pass) return settle_(true);
  const m = move(), next = play(state, m);
  rec?.event('night', { night: state.night, move: m, said: next.last.said.map(r => [r.verdict, r.reason || '', r.job, r.out]), events: next.last.events, left: left(next), coin: next.coin });
  // Night 4 of the first line has shown every tool.
  if (lesson() && stage === 4) data.taught = 4;
  data[slot()] = save(next);
  persist();
  cue('send');
  pass = { next, u: 0, previous: orders, shift: shift(view, next), told: -1 };
  quiet = performance.now() + (motion() ? 350 : 0);
  if (!motion()) settle_(true); else render();
}
// While the night plays: the line on the picture, each card as its crew is done, and a sound with each event.
function telling() {
  const { shift: plan, u } = pass, at = u * plan.length, beats = plan.beats;
  let now = -1;
  beats.forEach((b, i) => { if (at >= b.from) now = i; });
  if (now === pass.told) return;
  for (let i = pass.told + 1; i <= now; i++) {
    const b = beats[i], sound = { hurt: 'hurt', built: 'built', broke: 'broke', work: 'send', brace: 'send', haul: 'chuff' }[b.kind] || (b.kind === 'kept' ? b.what === 'pay' ? 'coin' : 'yes' : '');
    if (sound) cue(sound);
  }
  pass.told = now;
  $('caption').hidden = now < 0;
  if (now >= 0) text('caption', caption(beats[now]));
  for (let i = 0; i < 4; i++) $('crew' + i).classList.toggle('told', beats.some((b, j) => j <= now && b.crew === i));
}
function settle_(skipped) {
  const { next, previous: before } = pass;
  state = next; pass = null; flash = 1;
  $('caption').hidden = true;
  document.body.classList.remove('night');
  // A second tap on Send must not send the next night unread.
  if (!auto && screen === 'game') quiet = performance.now() + 450;
  const kinds = next.last.events.map(e => e[0]);
  cue(!skipped ? 'chuff' : kinds.includes('hurt') ? 'hurt' : kinds.includes('broke') ? 'broke' : kinds.includes('built') ? 'built' : 'chuff');
  if (state.outcome) {
    view = state; orders = camps();
    run = { u: 0, won: state.outcome === 'won' };
    header(); bars();
    $('pause').hidden = true;
    $('game').dataset.stage = 0;
    text('title', t(run.won ? 'won' : 'lost'));
    text('send', t('skip'));
    $('send').classList.remove('warn');
    $('dawn').replaceChildren(...dawn(state).map(([tone, line]) => el('span', line, tone)));
    cue(run.won ? 'whistle' : 'lost');
    if (!motion()) finish();
  } else dusk(before);
}
$('send').onclick = () => run && screen === 'game' ? performance.now() >= quiet && finish() : commit();
$('play').onclick = () => begin(fresh());
$('retry').onclick = () => begin(start(state.setup));
$('forward').onclick = () => { if (puzzle >= 0) puzzle++; else level++; begin(fresh()); };
$('home').onclick = () => { if (state.outcome === 'won' && puzzle < 0 && !daily && level < lines.length - 1) level++; menu(); };
$('resume').onclick = () => {
  try {
    const saved = data[slot()], s = replay(saved);
    if (!s.outcome) return begin(s);
    // A reload during the train ride left the last move saved but uncredited.
    selectLine(s);
    view = s;
    award = '';
    finish(true);
  }
  catch (error) { console.error(error); warning('invalid'); }
};

function finish(recovered = false) {
  const s = state;
  run = null;
  if (!recovered) rec?.end(s.outcome, { night: s.night, score: score(s), left: left(s), ...s.tally });
  const won = s.outcome === 'won', short = puzzle >= 0, line = !s.setup.day && !short;
  data[slot()] = null;
  data.last = save(s);
  if (won) data.won = save(s);
  if (line) {
    data.seed = (data.seed + 1) >>> 0;
    data.trust = carry(s);
    s.crews.forEach((c, i) => {
      const m = data.memory[i];
      for (const fact of c.ledger) {
        if (fact[0] === 'k') m.kept++; else if (fact === 'b') m.broken++; else if (fact === '-0.5') m.pushed++;
        else if (fact === '-0.8') m.hurt++; else if (fact[0] === '+') m.good++;
      }
    });
    if (won) data.taught = 4;
    if (won && data.unlocked === s.setup.level) {
      data.unlocked++;
      if (data.unlocked === lines.length) award = t('complete');
    }
  }
  if (!short) {
    const before = GEAR.filter(gearOpen).length;
    if (stars(s) > (data.stars[keyFor(s)] | 0)) data.stars[keyFor(s)] = stars(s);
    const now = GEAR.filter(gearOpen);
    if (now.length > before) {
      const empty = data.gear === 'none';
      if (empty) data.gear = now.at(-1);
      award = t(empty ? 'awardOn' : 'award', { gear: t(now.at(-1)) });
    }
  }
  if ((!short || won) && score(s) > best(s)) data.best[keyFor(s)] = score(s);
  persist();
  cue(won ? 'won' : 'lost');
  show('end');
  header(); bars();
  text('title', t('title'));
  text('outcome', t(won ? 'won' : 'lost') + (won ? short ? ' ✓' : ' ' + marks(s).map(on => on ? '★' : '☆').join('') : ''));
  const report = won ? t('wonReport', { n: spare(s) }) + (s.waited ? ' ' + t('wonWaited') : '') : t.count('lostReport', left(s));
  text('report', report + ' ' + t('points', { n: score(s) }) + (best(s) ? ' · ' + t('best', { n: best(s) }) : ''));
  text('lesson', t('tallies', s.tally) + ' ' + (short ? t(won ? 'solved' : s.setup.puzzle + 'Hint') : !won ? t('starLost') : ['star1', 'star2', 'star3'].map((k, i) => (marks(s)[i] ? '★ ' : '☆ ') + t(k)).join(' ')));
  text('award', award);
  const drift = line ? foremen.map((f, i) => [f.name, hearts(trust(s, i)), hearts(data.trust[i])]).filter(([, a, b]) => a !== b) : [];
  text('drift', drift.length ? t('drift', { list: drift.map(([name, a, b]) => `${name} ♥${a} → ${b}`).join(', ') }) : '');
  text('forward', t(short ? 'nextPuzzle' : 'forward'));
  $('forward').hidden = !won || daily || (short ? puzzle === puzzles.length - 1 : level === lines.length - 1);
  $('rideEnd').hidden = !won;
  // The big button was where these links are: a last tap to skip must not leave the game.
  $('moreEnd').inert = true; setTimeout(() => { $('moreEnd').inert = false; }, 900);
  tomorrow('#tomorrow', { on: Boolean(s.setup.day), zone: 'utc', day: s.setup.day, lang });
  endKeys.shown();
}
let onward = false;
function rideLine(saved) {
  try { state = replay(saved); tale = moments(saved); } catch (error) { console.error(error); return warning('invalid'); }
  view = state; orders = camps();
  show('ride'); header(); bars();
  text('title', t('ride'));
  $('moments').replaceChildren(...tale.filter(Boolean).map(m => el('li', m.text)));
  $('rideAgain').hidden = !motion();
  ride = true; run = { u: motion() ? 0 : 1, won: true, at: -1 };
  snd.unlock(); cue('whistle');
}
// Which stretch the engine is on, from the same path both pictures use.
function passing() {
  const u = run.u * run.u * (3 - 2 * run.u), x = (u * 13.4 - .6) / 11, total = state.works.reduce((sum, w) => sum + w.need, 0);
  let at = -1, sum = 0;
  state.works.forEach((w, i) => { if (x * total > sum) at = i; sum += w.need; });
  if (at === run.at) return;
  run.at = at;
  const m = tale[at], rows = [...$('moments').children];
  $('caption').hidden = !m;
  if (m) text('caption', m.text);
  rows.forEach((row, i) => row.classList.toggle('now', m && tale.filter(Boolean).indexOf(m) === i));
}
$('rideEnd').onclick = () => { rideLine(data.last); onward = puzzle < 0 && !daily; };
$('rideMenu').onclick = () => { onward = false; rideLine(data.won); };
$('rideAgain').onclick = () => { run = { u: 0, won: true, at: -1 }; cue('whistle'); };
// Straight from a finished line, the menu waits on the next one.
$('rideBack').onclick = () => { if (onward && level < lines.length - 1) level++; onward = false; menu(); };
$('whistle').onclick = () => cue('whistle', $('whistle'));
$('board').onclick = event => {
  if (screen !== 'game' || event.target.closest('button') || performance.now() < quiet) return;
  if (run) finish(); else if (pass) settle_(true);
};

let last = 0, time = 0, puff = 0, beat = 0, slow = 0, drawn = 0, spells = 0;
function animate(now) {
  const dt = Math.min(.1, (now - last) / 1000), lively = pass || run;
  // A browser that draws 3D in software manages a few frames a second. Two spells of that in a row and the flat picture takes over; one is only a busy moment.
  if (document.body.dataset.picture === '3d' && !wanted && !document.hidden) {
    const gap = now - beat;
    if (gap > 1000) slow = drawn = spells = 0; else { slow += gap; drawn++; }
    if (slow > 2500) { spells = drawn < 36 ? spells + 1 : 0; if (spells > 1) picture('flat'); slow = drawn = 0; }
  }
  beat = now;
  if (!['options', 'help', 'roster'].includes(screen) && !document.hidden && dt >= (lively ? 1 / 70 : 1 / 45)) {
    last = now;
    if (motion()) time += dt;
    flash = Math.max(0, flash - dt * 2);
    if (pass) { pass.u = Math.min(1, pass.u + dt / pass.shift.length); telling(); if (pass.u >= 1 || !motion()) settle_(); }
    if (run && run.u < 1) {
      run.u = Math.min(1, run.u + dt / (ride ? 5 + 3.2 * state.works.length : 4.5));
      if ((puff += dt) > .28) { puff = 0; cue('chuff'); }
      if (ride) passing();
      if (run.u >= 1 && screen === 'game') finish();
    }
    const planning = screen === 'game' && !run;
    if (state) draw?.(view || state, { time, look: data.look, replies: planning ? heard : [],
      pick: planning && !pass ? pick : -1, pass, run, ride, flash: motion() ? flash : 0 });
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
  if (!$('said').textContent) throw Error('No answer is shown');
  const stop = +query.get('stop') || Infinity;
  while (screen === 'game' && state.night < stop) {
    const night = state.night, want = choose(state, query.get('bot') || 'careful');
    for (const b of want.buy || []) $('buy-' + b).click();
    for (const i of want.settle || []) $('settle-' + i).click();
    for (const [i, o] of want.orders.entries()) {
      $('crew' + i).click();
      if (orders[i].job !== o.job || orders[i].promise || orders[i].insist) $('job-' + o.job).click();
      if (o.promise) $('deal-' + o.promise).click();
      if (o.insist) $('deal-insist').click();
    }
    // The visit comes last: it can turn a no into a yes, and then no offer is shown.
    if (want.fire !== undefined) { $('crew' + want.fire).click(); $('fire').click(); }
    if (JSON.stringify(move()) !== JSON.stringify({ orders: want.orders.map(({ job, promise, insist }) => ({ job, ...(promise && { promise }), ...(insist && { insist: true }) })), ...(want.buy?.length && { buy: want.buy }), ...(want.settle?.length && { settle: want.settle }), ...(want.fire !== undefined && { fire: want.fire }) }))
      throw Error('The buttons did not make the order: ' + JSON.stringify([move(), want]));
    $('send').click();
    await wait();
    if (state.night !== night + 1) throw Error('The night did not pass');
  }
  if (state.outcome && score(replay(data.last)) !== score(state)) throw Error('Replay mismatch');
  document.body.dataset.auto = state.outcome || 'stopped';
}
