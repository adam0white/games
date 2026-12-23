import { lab } from '../kit/lab.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { resultCard } from '../kit/keys.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, play, save, replay, reply, evening, lines, puzzles, JOBS, SKILL, GEAR, PRICE, BONUS, RAILS,
  site, open, danger, payday, trust, score, stars, carry, left, done } from './sim.js';
import { foremen } from './people.js';
import { valley, coats } from './scene.js';
import { t, lang, apply, speech } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); if (content != null) e.textContent = content; if (cls) e.className = cls; return e; };
const query = new URLSearchParams(location.search);
const auto = query.get('auto') === '1';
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

let screen, previous, daily = false, level = Math.min(lines.length - 1, data.unlocked), puzzle = -1;
const slot = () => puzzle < 0 ? 'current' : 'puzzleRun';
let state, view, orders = [], heard = [], pick = 0, buy = new Set(), settle = new Set(), fire;
let pass = null, run = null, ride = false, news = '', award = '', flash = 0;
const show = screens(['menu', 'options', 'game', 'end', 'roster', 'ride'], page => {
  screen = document.body.dataset.screen = page;
  $('pause').hidden = page === 'end' || page === 'ride' || page === 'roster';
  text('pause', t(page === 'menu' ? 'options' : 'pause'));
  $('whistle').hidden = page !== 'ride' && page !== 'end';
  window.scrollTo(0, 0);
});
// Enter takes Forward, or Retry after a loss. A won daily or last line names no next step, so its card stays as it is.
const endKeys = resultCard('end', () => screen !== 'end' ? null : !$('forward').hidden ? $('forward') : $('rideEnd').hidden ? $('retry') : null, { title: ['outcome'], text: ['report', 'lesson', 'award'] });
const motion = () => !auto && data.motion === 'full' && draw;
const keyFor = s => s.setup.puzzle || s.setup.day || String(s.setup.level);
const best = s => data.best[keyFor(s)] || 0;
const lineName = s => t(s.setup.puzzle || lines[s.setup.level].id);
const skyWord = k => t(k === 'frost' ? 'frost_' : k);
const fresh = () => puzzle >= 0 ? start({ puzzle: puzzles[puzzle].id }) :
  daily ? start({ day: utcDay() }) : start({ level, seed: data.seed, gear: data.gear, trust: data.trust });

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

function bars(after) {
  const row = $('bars');
  row.replaceChildren();
  if (!state) return;
  const s = view || state;
  s.works.forEach((w, i) => {
    const kind = w.kind === 'plain' ? 'track' : w.kind, span = el('span', null, done(w) ? 'done' : danger(s, kind) && site(s, kind === 'tunnel' && !w.shored ? 'shore' : kind) === i ? 'risk' : '');
    span.style.setProperty('--w', s.works.length > 4 ? 1 : w.need);
    span.setAttribute('role', 'listitem');
    span.setAttribute('aria-label', `${t(kind + 'Short')} ${Math.min(w.done, w.need)}/${w.need}`);
    const fill = el('i'); fill.style.width = Math.min(100, w.done / w.need * 100) + '%';
    const label = s.works.length <= 4 ? t(kind + 'Short') : t(kind + 'Abbr');
    if (after && after.works[i].done > w.done) {
      const preview = el('i', null, 'gain');
      preview.style.width = after.works[i].done / w.need * 100 + '%';
      span.append(preview);
    }
    span.append(fill, el('b', label + ' ' + w.done + '/' + w.need));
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
  const short = puzzle >= 0, locked = !short && !daily && level > data.unlocked;
  const index = short ? puzzle : level, list = short ? puzzles : lines;
  text('title', t('title'));
  text('eyebrow', t('subtitle'));
  pressed($('daily'), daily); pressed($('campaign'), !daily && !short); pressed($('puzzles'), short);
  $('prev').hidden = $('next').hidden = daily;
  $('prev').disabled = index === 0; $('next').disabled = index === list.length - 1;
  const got = data.stars[keyFor(state)] | 0;
  const mark = short ? (best(state) ? ' ✓' : '') : got ? ' · ' + '★'.repeat(got) : '';
  text('where', (daily ? state.setup.day + ' UTC' : `${index + 1} / ${list.length}`) + ' · ' + lineName(state) + mark);
  text('problem', locked ? t('locked') : t((state.setup.puzzle || lines[state.setup.level].id) + 'Info') + (best(state) ? ' ' + t('best', { n: best(state) }) : ''));
  $('play').disabled = locked;
  $('resume').hidden = !data[slot()];
  if (data[slot()]) {
    const setup = data[slot()].setup;
    const name = setup?.puzzle || lines[setup?.level]?.id;
    text('resume', t('resume') + (name ? ' · ' + t(name) : ''));
  }
  $('rideMenu').hidden = !data.won;
  text('wagon', t('depot') + ': ' + t(daily ? 'none' : data.gear).split(' · ')[0].toLowerCase());
  $('wagon').hidden = daily || short;
  bars();
}
$('prev').onclick = () => { if (puzzle >= 0) puzzle--; else level--; menu(); };
$('next').onclick = () => { if (puzzle >= 0) puzzle++; else level++; menu(); };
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
  preferences();
}
function preferences() {
  $('prefs').replaceChildren();
  for (const id of ['look', 'sound', 'motion', 'gear']) {
    if (id === 'gear' && (previous !== 'menu' || daily || puzzle >= 0)) continue;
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
  if (run || (screen !== 'menu' && screen !== 'game')) return;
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
  view = evening(state, move());
  if (!open(view, 'shore')) {
    orders = orders.map(o => o.job === 'shore' ? { job: 'camp' } : o);
  }
  heard = orders.map((o, i) => reply(view, i, o));
}
// A visit may have turned a no into a yes. Keep the original offers available.
function canOffer(i) {
  const o = orders[i];
  if (view.crews[i].hurt || o.job === 'camp') return false;
  if (o.promise || o.insist || !agrees(heard[i])) return true;
  return fire === i && !agrees(reply(evening(state, { ...move(), fire: undefined }), i, o));
}
const agrees = r => r.verdict === 'assented' || r.verdict === 'complied';
function header(after) {
  const s = state, n = s.night + (s.outcome ? 0 : 1);
  text('eyebrow', lineName(s) + ' · ' + t('night', { n, m: s.nights }) + (after ? ' · ' + skyWord(s.sky[s.night]) : ''));
  text('title', after ? t('goal', { n: left(s), m: left(after) }) : t('title'));
}
function advice(after) {
  const s = state, said = after.last.said, r = said[pick], o = orders[pick];
  const hurt = said.findIndex(a => a.hurt);
  if (hurt >= 0) return t('willHurt', { name: foremen[hurt].name });
  if (after.tally.broken > s.tally.broken) {
    const broken = after.last.events.find(e => e[0] === 'broke');
    return broken ? t('willBreak', { name: foremen[broken[1]].name, what: t(broken[2] === 'pay' ? 'whatPay' : 'whatRest') }) : t('shortPay');
  }
  if (after.outcome === 'won') return t('ready');
  const idle = said.findIndex(a => !a.out && a.job !== 'camp');
  if (idle >= 0) {
    const a = said[idle], w = site(view, a.job);
    const short = a.job === 'track' && !done(after.works[w]);
    return t(short ? 'noRails' : 'noWork', { name: foremen[idle].name });
  }
  if (r.verdict === 'hurt') return t('recover');
  if (r.reason === 'norm:owed') return t(view.crews[pick].owed === 'pay' ? 'payTip' : 'restTip');
  if (r.reason === 'norm:spent') return t('restTip');
  if (danger(view, o.job)) return t(o.job === 'tunnel' ? 'braceTip' : s.sky[s.night] === 'rain' ? 'lampTip' : 'stormTip');
  if (!agrees(r)) return t('tip');
  if (r.verdict === 'complied') return t('pushTip');
  if (o.promise === 'rest' && !after.outcome) return t('restDeal');
  if (o.promise === 'pay') return t('payDeal');
  if (r.job === 'shore') return t('braceTomorrow');
  if (r.job === 'haul') return t('haulTip');
  if (r.job === 'camp') return t('campTip');
  if (site(view, 'shore') >= 0 && !said.some(a => a.job === 'shore')) return t('braceTip');
  if (s.sky[s.night] === 'frost') return t('frostTip');
  return t('changeTip');
}
function render() {
  if (screen !== 'game' || !state || run) return;
  const s = state, after = pass?.next || play(s, move());
  header(after); bars(after);
  const ahead = s.setup.gear === 'wire' ? 6 : 3;
  $('sky').replaceChildren(...s.sky.slice(s.night, s.night + ahead).map((k, i) => {
    const chip = el('em', ahead === 6 ? skyWord(k).slice(0, 2) : skyWord(k));
    chip.setAttribute('aria-label', t('night', { n: s.night + i + 1, m: s.nights }) + ' ' + skyWord(k));
    return chip;
  }));
  const change = key => t(key) + ' ' + s[key] + (after[key] === s[key] ? '' : '→' + after[key]);
  text('railsN', change('rails'));
  text('coinN', change('coin'));
  const due = s.crews.reduce((sum, c) => sum + c.pay, 0) * BONUS;
  const promised = after.last.events.filter(([k, , what]) => k === 'promised' && what === 'pay').length * BONUS;
  const tonight = payday(s.night), closing = Boolean(after.outcome);
  const bill = closing ? t('closing', { n: due + promised }) : tonight ? t('payday', { n: due, m: promised })
    : t('paydayIn', { n: Math.min(s.nights, s.night + 3 - s.night % 3), c: due + promised });
  $('due').replaceChildren(el('span', bill), el('span', eventsText(s.last)));
  const c = view.crews[pick];
  text('voice', news || speech(t, foremen[pick].name, heard[pick], orders[pick], c));
  view.crews.forEach((crew, i) => {
    let b = $('crew' + i);
    if (!b) {
      b = el('button'); b.id = 'crew' + i; b.style.setProperty('--coat', coats[i]);
      const cv = el('canvas'); cv.width = cv.height = 88;
      b.append(cv, el('b'), el('em'), el('span'));
      b.onclick = () => { pick = i; news = ''; cue(agrees(heard[i]) ? 'select' : 'no', b); render(); };
      $('crew').append(b);
    }
    const r = after.last.said[i], faith = Math.round(100 * trust(view, i));
    face(b.children[0], i, trust(view, i), crew);
    b.children[1].textContent = foremen[i].name + '  ♥' + faith;
    const debt = crew.owed ? t(crew.owed === 'pay' ? 'owesPay' : 'owesRest') : crew.rest ? t('restDue') :
      crew.pay || (agrees(r) && r.promise === 'pay') ? t('promisedPay') : agrees(r) && r.promise === 'rest' ? t('promisedRest') : '';
    b.children[2].textContent = (debt || t('skill' + SKILL[i])) + ' · ⚡' + crew.energy + ' ☾' + crew.streak;
    const mark = r.verdict === 'hurt' ? t('hurt') : r.hurt ? t('injury') :
      !agrees(r) ? t('refuses') + ' → ' + t(r.job + 'Short') :
      r.job === 'camp' ? t('campShort') + ' +' + (after.crews[i].energy - crew.energy) + '⚡' :
      t(r.job + 'Short') + ' +' + r.out + (r.verdict === 'complied' ? ' !' : '');
    b.children[3].textContent = mark;
    b.className = agrees(r) && !r.hurt && (r.out || r.job === 'camp') ? 'yes' : 'no';
    b.disabled = Boolean(pass);
    b.setAttribute('aria-label', [foremen[i].name, t('gang' + SKILL[i]), t('trustWord') + ' ' + faith,
      debt, t('energy', { n: crew.energy, m: crew.streak }), t(r.asked), mark].filter(Boolean).join('. '));
    pressed(b, pick === i);
  });
  // Jobs for the foreman in front of you.
  const o = orders[pick];
  JOBS.forEach(job => {
    let b = $('job-' + job);
    if (!b) { b = el('button', t(job + 'Short')); b.id = 'job-' + job; b.onclick = () => setJob(job); $('jobs').append(b); }
    b.disabled = Boolean(pass || c.hurt || (job !== 'camp' && !open(view, job) && !(job === 'tunnel' && site(view, 'shore') >= 0)));
    b.classList.toggle('unsafe', !b.disabled && danger(view, job));
    b.setAttribute('aria-label', t(job) + (b.classList.contains('unsafe') ? ', ' + t('unsafe') : ''));
    pressed(b, o.job === job);
  });
  const deal = $('deal');
  deal.replaceChildren();
  if (canOffer(pick)) {
    for (const [id, label, on, flip] of [
      ['rest', t('askRest'), o.promise === 'rest', () => ({ job: o.job, ...(o.promise !== 'rest' && { promise: 'rest' }) })],
      ['pay', t('askPay', { n: BONUS }), o.promise === 'pay', () => ({ job: o.job, ...(o.promise !== 'pay' && { promise: 'pay' }) })],
      ['insist', t('insist'), !!o.insist, () => ({ job: o.job, ...(!o.insist && { insist: true }) })],
    ]) {
      const b = el('button', label); b.id = 'deal-' + id; pressed(b, on);
      b.disabled = Boolean(pass || (!on && id === 'insist' && heard[pick].kind === 'willNot'));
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
  deal.prepend(hearth);
  if (deal.children.length === 1) {
    deal.append(el('span', t('visitTip', { name: fire === undefined ? t('noneYet') : foremen[fire].name })));
  }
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
  // Only the selected crew's debt belongs beside the four supplies.
  if (s.crews[pick].owed === 'pay') {
    const i = pick, b = el('button', t('settle', { name: foremen[i].name, c: PRICE.settle }));
    b.id = 'settle-' + i; pressed(b, settle.has(i));
    b.disabled = Boolean(pass) || (!settle.has(i) && spent + PRICE.settle > s.coin);
    b.onclick = () => { settle.has(i) ? settle.delete(i) : settle.add(i); news = ''; listen(); cue('coin', b); render(); };
    shop.append(b);
  }
  text('effect', advice(after));
  $('effect').classList.toggle('warn', after.tally.hurt > s.tally.hurt || after.tally.broken > s.tally.broken);
  text('send', t(pass ? 'working' : s.night === s.nights - 1 ? 'sendLast' : 'send', { n: left(s) - left(after) }));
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
function selectLine(s) {
  state = s;
  daily = Boolean(s.setup.day);
  puzzle = puzzles.findIndex(p => p.id === s.setup.puzzle);
  if (!daily && puzzle < 0) level = s.setup.level;
}
function begin(s) {
  selectLine(s);
  pass = run = null; ride = false; award = ''; news = '';
  snd.unlock();
  cue('whistle');
  rec?.start({ ...options.snapshot(), ...music.snapshot(), mode: puzzle >= 0 ? 'puzzle' : daily ? 'daily' : 'campaign', ...save(s) });
  show('game');
  data[slot()] = save(s);
  persist();
  dusk(s.moves.at(-1)?.orders);
}
function eventsText(last) {
  if (!last) return '';
  const tags = [];
  for (const [kind, i] of last.events) {
    if (['hurt', 'broke', 'kept', 'settled'].includes(kind)) tags.push(t('event_' + kind, { name: foremen[i].name }));
  }
  const built = last.events.filter(([kind]) => kind === 'built').length;
  if (built) tags.unshift(t('eventBuilt', { n: built * 2 }));
  return tags[0] || '';
}
function commit() {
  if (pass || run || screen !== 'game') return;
  const m = move(), next = play(state, m);
  rec?.event('night', { night: state.night, move: m, said: next.last.said.map(r => [r.verdict, r.reason || '', r.job, r.out]), events: next.last.events, left: left(next), coin: next.coin });
  data[slot()] = save(next);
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
  news = '';
  if (state.outcome) {
    view = state; orders = state.crews.map(() => ({ job: 'camp' }));
    run = { u: 0, won: state.outcome === 'won' };
    header(); bars();
    $('pause').hidden = true;
    text('title', t(run.won ? 'won' : 'lost'));
    text('send', t('skip'));
    $('send').disabled = false;
    cue(run.won ? 'whistle' : 'lost');
    if (!motion()) finish();
  } else dusk(before);
}
$('send').onclick = () => run && screen === 'game' ? finish() : commit();
$('play').onclick = () => begin(fresh());
$('retry').onclick = () => begin(start(state.setup));
$('forward').onclick = () => { if (puzzle >= 0) puzzle++; else level++; begin(fresh()); };
$('home').onclick = menu;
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
  const won = s.outcome === 'won', short = puzzle >= 0;
  data[slot()] = null;
  data.last = save(s);
  if (won) data.won = save(s);
  if (!s.setup.day && !short) {
    data.seed = (data.seed + 1) >>> 0;
    data.trust = carry(s);
    s.crews.forEach((c, i) => {
      const m = data.memory[i];
      for (const fact of c.ledger) {
        if (fact[0] === 'k') m.kept++; else if (fact === 'b') m.broken++; else if (fact === '-0.5') m.pushed++;
        else if (fact === '-0.8') m.hurt++; else if (fact[0] === '+') m.good++;
      }
    });
    if (won && data.unlocked === s.setup.level) {
      data.unlocked++;
      if (data.unlocked === lines.length) award = t('complete');
    }
  }
  if (!short) {
    const before = GEAR.filter(gearOpen).length;
    if (stars(s) > (data.stars[keyFor(s)] | 0)) data.stars[keyFor(s)] = stars(s);
    const now = GEAR.filter(gearOpen);
    if (now.length > before) award = t('award', { gear: t(now.at(-1)) });
  }
  if ((!short || won) && score(s) > best(s)) data.best[keyFor(s)] = score(s);
  persist();
  cue(won ? 'won' : 'lost');
  show('end');
  header(); bars();
  text('outcome', t(won ? 'won' : 'lost') + (won ? short ? ' ✓' : ' ' + '★'.repeat(stars(s)) : ''));
  const report = won ? t('wonReport', { n: s.nights - s.night }) : t('lostReport', { n: left(s) });
  text('report', report + ' ' + t('points', { n: score(s) }) + (best(s) ? ' · ' + t('best', { n: best(s) }) : ''));
  text('lesson', t('tallies', s.tally) + ' ' + (short ? t(won ? 'solved' : s.setup.puzzle + 'Hint') : t('starTip')));
  text('award', award);
  text('forward', t(short ? 'nextPuzzle' : 'forward'));
  $('forward').hidden = !won || daily || (short ? puzzle === puzzles.length - 1 : level === lines.length - 1);
  $('rideEnd').hidden = !won;
  tomorrow('#tomorrow', { on: Boolean(s.setup.day), zone: 'utc', day: s.setup.day, lang });
  endKeys.shown();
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
  if (!$('voice').textContent.includes('“')) throw Error('No answer is shown');
  const stop = +query.get('stop') || Infinity;
  while (screen === 'game' && state.night < stop) {
    const night = state.night, want = choose(state, query.get('bot') || 'careful');
    if (want.fire !== undefined) { $('crew' + want.fire).click(); $('fire').click(); }
    for (const b of want.buy || []) $('buy-' + b).click();
    for (const i of want.settle || []) { $('crew' + i).click(); $('settle-' + i).click(); }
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
