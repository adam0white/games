import { calmPercent, canClose, closeFold, command, createGame, dailyEvening, decisive, LIMIT_LEVEL, NEWS, RESCUE_POINTS, step, tooFew, underPar } from './sim.js';
import { farm, valley } from './valley.js';
import { draw, stance } from './art.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { music } from '../kit/music.js';
import { SONG, mood, look as counts, heard, sing } from './song.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';
import { keyBoard, arrow } from '../kit/keys.js';
import { playZoom } from '../kit/zoom.js';
import { screens } from '../kit/screens.js';
import { hint } from '../kit/hint.js';
import { lab } from '../kit/lab.js';
import { home } from '../kit/home.js';
import { tomorrow } from '../kit/tomorrow.js'; // one quiet line on a daily's result: when the next one comes, and /today/
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { cue, steerable, waiting } from './teach.js';
import { bestIn, mergeBest, shown, dayOf, nextStreak, streakOn, rankOf } from './records.js';
import { t, lang, apply, setLang, num } from './words.js';
import { langLabel } from '../kit/lang.js';
import { dayCard } from '../kit/daycard.js';
import { dayShare } from '../kit/share.js';

playZoom({ surface: '#field' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const el = id => document.getElementById(id);
const canvas = el('field');
const ctx = canvas.getContext('2d');
const query = new URLSearchParams(location.search);
const key = 'night-flock-2:save';
const old = readJson(key);
const saved = {
  v: 1,
  unlocked: Number.isInteger(old?.unlocked) ? Math.min(LIMIT_LEVEL, Math.max(1, old.unlocked)) : 1,
  best: Number.isSafeInteger(old?.best) && old.best >= 0 ? old.best : 0,
  sound: old?.sound !== false,
  played: old?.played === true
};
const starsKey = 'night-flock-2:stars';
const dailyKey = 'night-flock-2:daily';
const stars = {};
let dailyRecord = readJson(dailyKey);
function readStars() {
  const previous = readJson(starsKey);
  for (let n = 1; n <= LIMIT_LEVEL; n++) {
    if (Number.isInteger(previous?.[n])) stars[n] = (stars[n] || 0) | (previous[n] & 7);
  }
}
readStars();
let storageOK = true;
// Another open field can have a higher count or a later evening; the map merges them too before it draws.
function merge(latest = readJson(key)) {
  if (Number.isSafeInteger(latest?.best)) saved.best = Math.max(saved.best, latest.best);
  if (Number.isInteger(latest?.unlocked)) saved.unlocked = Math.min(LIMIT_LEVEL, Math.max(saved.unlocked, latest.unlocked));
  if (latest?.played === true) saved.played = true;
  return latest;
}
function store(soundChanged = false) {
  const latest = merge();
  if (!soundChanged && typeof latest?.sound === 'boolean') saved.sound = latest.sound;
  storageOK = writeJson(key, saved);
}

// Music (kit/music.js, 2026-11-24): the bell preset, played by the flock (song.js). Its own key, '0' when turned off.
const musicKey = 'night-flock-2:music';
let musicOn = read(musicKey) !== '0', song = null, songFor = null;
const audio = sound({ on: () => saved.sound, setup: ac => { song = music(ac, { preset: SONG.preset }); song.volume(SONG.volume); } });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let mode = 'campaign', level = saved.unlocked, wave = 1, carried = 0, endlessSeed = 0, calmCount = false;
let game, screen, lastFrame = null, owner = null, target = null, fromFields = 'paused';
let gesture = null, tutorialMoved = false;
// Send by tap (2026-12-22): a short still press leaves its mark, and the dog runs on to it after the finger or the mouse
// button lifts, as the arrows' mark always has (Options, Tap: "Stops on release" keeps the old way). sentAt times the
// mark's ring. byKeys is the input last used (a key or a press): it picks words and pictures only, never whether a key acts.
let sentAt = -9, byKeys = false, gateWait = 0;
const heldArrows = new Map(); // the arrow keys that are down (runHeld)
const outrunKeysKey = 'night-flock-2:keys-outrun'; // how many outruns were whistled by key (the Q and E arcs stop at 3)
let outrunKeys = Number(read(outrunKeysKey)) || 0;
let dailyDate = '', dailySeed = 0;
// Something to chase (2026-12-22 polish, records.js), each in a key of its own; the save, stars and daily keys are as
// they were: the best all-home time of each evening, and the streak of daily evenings won.
const bestsKey = 'night-flock-2:bests', streakKey = 'night-flock-2:streak';
const bestOf = n => bestIn(readJson(bestsKey), n);
const streakNow = (today = new Date().toISOString().slice(0, 10)) => streakOn(readJson(streakKey), today);
// recordLost: this evening's best or streak did not save. Its own flag, because the next successful save of the
// progress (store) sets storageOK again before the card is drawn.
let newBest = false, recordLost = false;
// From the 2026-12-03 daily on, everyone plays the daily at standard pace, so a shared card compares like with like
// (2026-12-02: Calm needed 34 of 40 and Brisk 37 of 40 on the same field). Earlier dailies keep the player's pace.
const DAILY_STANDARD_FROM = '2026-12-03';
const starNames = ['noneLost', 'calmKept', 'underPar'];
// Play recording for the game lab: one run for each evening the player touches.
// Opened from the small games' home (?from=small), the first and end cards get the way back, and a won run is reported there.
const rec = home(lab('flock', { lang }), { slug: 'flock', back: ['#start .card', '#end .card'], lang });
// Share today (kit/daycard.js): the evening's three stars (all home, kept calm, under par); never the time, the par or the field.
const dayButton = dayShare(el('shareDay'), () => {
  if (mode !== 'daily' || !['won', 'lost'].includes(game?.status)) return '';
  const got = resultStars(), won = game.status === 'won';
  return dayCard({ game: 'flock', day: dailyDate, lang: lang(), marks: [1, 2, 4].map(b => got & b ? 'star' : 'nostar'), score: won ? { n: countStars(got), of: 3 } : { lost: true, of: 3 } });
}, { lang });
// Options (kit/settings.js, owner 2026-11-27): each with a recorded default; snapshot() goes into every run's start.
const options = settings('flock', {
  look: { values: ['pine', 'heather'], def: 'pine' },
  pace: { values: ['calm', 'standard', 'brisk'], def: 'standard' },
  press: { values: ['quick', 'standard', 'long'], def: 'standard' },
  aim: { values: ['finger', 'above'], def: 'finger' },
  // A tap sends the dog on to its mark, or (as before 2026-12-22) the dog stops when the finger lifts.
  tap: { values: ['send', 'stop'], def: 'send' },
  // 2026-12-22 polish. lie: a "Lie down" button on the field while sheep wait at a closed cross-gate (the same order as
  // the still press and H). lantern: the lantern-night experiment, a picture only (art.js lantern).
  lie: { values: ['button', 'press'], def: 'button' },
  lantern: { values: ['off', 'on'], def: 'off' },
}, { rec });
// An old link with ?look=heather still opens on that look, and keeps it as the setting.
if (['pine', 'heather'].includes(query.get('look'))) options.set('look', query.get('look'));
const PRESS = { quick: .3, standard: .43, long: .6 };
const KEY_LEASH = 56; // world units: the farthest an arrow's mark may stand from the dog
const AIM_ABOVE = 34; // world units above the contact: about a thumb's width at 320 CSS px
const { fx, bump, log: fxLog } = feedback({ canSound: () => saved.sound });
let running = false, tally = null, picture = null;
function summary() {
  const missing = decisive(game);
  return { level: game.level, mode: game.mode, home: game.home, sheep: game.sheep.length, lost: game.lost, rescued: game.rescued,
    t: Math.round(game.time * 10) / 10, calm: Math.round(game.minCalm * 100), stars: countStars(resultStars()),
    need: game.need, taken: game.taken, closed: !!game.closed,
    ...tally, ...(missing ? { lostTo: missing.lostTo } : {}) };
}
function began() {
  if (running || !game.started) return;
  running = true;
  tally = { holds: 0, flicks: 0, wrongFlicks: 0, sends: 0, gateAt: null, gatheredAt: null };
  rec.start({ ...options.snapshot(), pace: game.pace, level: game.level, mode: game.mode, wave: game.mode === 'endless' ? wave : undefined, seed: game.seed, sheep: game.sheep.length, need: game.need, lang: lang() });
}
function ended(outcome) {
  if (!running) return;
  running = false;
  rec.end(outcome, summary());
}
const calmStar = .78;
let endWait = 0, message = '', messageUntil = 0, clock = 0;

// The destination and its tap ring go together: every place that drops the mark drops the ring's timer with it, and an
// arrow still down stops moving it until it is pressed again (the newer order stands).
// (holdIfStill keeps its own `target = null`: bots.mjs runs that function's text, and a press is down there, so no
// ring is drawn; the lift that follows comes through release.)
function clearMark() {
  target = null;
  sentAt = -9;
  for (const run of heldArrows.values()) run.spent = true;
}
function release() {
  const previous = owner;
  owner = null;
  clearMark();
  gesture = null;
  if (previous !== null && canvas.hasPointerCapture(previous)) canvas.releasePointerCapture(previous);
}
const display = screens(['start', 'paused', 'evenings-screen', 'end', 'options'], id => {
  screen = id === 'evenings-screen' ? 'evenings' : id;
  if (screen !== 'play') el('close').hidden = el('lie').hidden = true;
  document.querySelector('.folio').inert = screen !== 'play';
  if (screen !== 'play') (el(id).querySelector('button.primary:not([hidden])') ?? el(id).querySelector('button:not([hidden]):not(:disabled)'))?.focus({preventScroll: true});
  lastFrame = null;
});
const farmName = n => t(farm(n));
function describe() {
  if (mode === 'endless') return t('endlessRun', { n: wave });
  if (mode === 'daily') return t('dailyRun', { date: t.day(dailyDate) }) + (dailyDate >= DAILY_STANDARD_FROM ? ' · ' + t('dailySamePace') : '');
  return t('evening', { n: String(level).padStart(2, '0'), total: LIMIT_LEVEL });
}
// Every label that names the evening in play.
function relabel() {
  el('farm').textContent = mode === 'endless' ? t('common') : t('farmLine', { farm: farmName(level) });
  const { mist, wind } = game.weather;
  el('weather').textContent = [mist ? t('mist') : '', wind ? t('wind', { arrow: wind < 0 ? '←' : '→' }) : ''].filter(Boolean).join(' · ') || t('still');
  for (const id of ['chapter', 'start-chapter', 'pause-chapter']) el(id).textContent = describe();
  el('play').textContent = mode === 'campaign' ? t('playEvening', { n: level }) : t('play');
  const news = newsKey();
  el('news-line').textContent = news ? t(news) : '';
  el('start-news').replaceChildren(...(news ? [Object.assign(document.createElement('b'), { textContent: t('newTonight') }), t(news)] : []));
  // Evening 2 names its cross-gate before play: its "new tonight" names the wolf, and that wolf waits for the gate.
  el('start-gate').textContent = gateFirst() ? t('gateFirst') : '';
  el('start-gate').hidden = !gateFirst();
  // The same on the field, under "new tonight": an evening 2 reached by Next has no first card.
  el('news-gate').textContent = gateFirst() ? t('gateFirstShort') : '';
  el('news-gate').hidden = !gateFirst();
  el('need').firstElementChild.textContent = t('need', { n: game.need });
  el('need').lastElementChild.textContent = '≥' + num(game.need);
  el('need').setAttribute('aria-label', t('need', { n: game.need }));
}
// What is new tonight: each campaign evening names its one new thing; the daily names its evening's; endless its rule.
function newsKey() {
  if (mode === 'endless') return wave === 1 ? 'newEndless' : null;
  return NEWS[level] ?? null;
}
// Evening 2 (and a daily on its field) holds its wolf until the cross-gate is open (sim.js moveWolf).
const gateFirst = () => game.level === 2 && mode !== 'endless' && !!game.terrain.gate;
// A closed cross-gate with sheep at it and the dog still standing after three seconds: one line says what opens it.
// A dog lying down where it cannot open the gate says why (2026-12-22 polish): no sheep at the gate, or too far from it
// (125 units, sim.js step).
function gateTip() {
  const gate = game.terrain.gate;
  if (!gate || gate.open) return '';
  if (game.dog.mode === 'hold') {
    if (!waiting(game).length) return t('gateNoSheep');
    return Math.hypot(game.dog.x - gate.x, game.dog.y - gate.y) >= 125 ? t('gateFar') : '';
  }
  return gateWait > 3 ? t(byKeys ? 'gateTipKeys' : 'gateTip') : '';
}
// The "Lie down" button: on the field while sheep wait at a closed cross-gate and the dog is on its feet.
function lieWanted() {
  const gate = game.terrain.gate;
  return options.get('lie') === 'button' && screen === 'play' && game.status === 'play' && game.started && !!gate && !gate.open &&
    game.dog.mode !== 'hold' && steerable(game) && waiting(game).length > 0;
}
function fresh() {
  if (game?.status === 'play') ended('left');
  running = false;
  release();
  tutorialMoved = false;
  let seed = level;
  if (mode === 'endless') seed = (endlessSeed + Math.imul(wave, 2654435761)) >>> 0;
  if (mode === 'daily') seed = dailySeed;
  game = createGame(mode === 'endless' ? LIMIT_LEVEL + wave : level, seed, { pace: mode === 'daily' ? dailyPace() : options.get('pace') });
  game.mode = mode;
  // One flock at Calm makes the whole count an easier one (recordCount); a new count starts clean (endless).
  if (mode === 'endless' && game.pace === 'calm') calmCount = true;
  el('close').hidden = true;
  wolfSeen = 0; bellAt = 0; bleatAt = 0; lostSeen.clear(); gateWait = 0; sentAt = -9; newBest = false; recordLost = false; wasWading = false; wasUp = false; hunting.clear();
  el('lie').hidden = true;
  el('hint-outrun').classList.toggle('left', (game.terrain.outrun?.x ?? 180) < 180);
  message = null;
  endWait = 0;
  picture = cue(game);
  relabel();
  hintLabels();
  el('total').textContent = game.sheep.length;
  updateLedger();
}
function campaign(n) {
  mode = 'campaign';
  level = n;
  wave = 1;
  carried = 0;
  fresh();
}
function endless() {
  mode = 'endless';
  wave = 1;
  carried = 0;
  calmCount = false;
  endlessSeed = crypto.getRandomValues(new Uint32Array(1))[0];
  fresh();
}
function dailyPace() {
  return dailyDate >= DAILY_STANDARD_FROM ? 'standard' : options.get('pace');
}
function daily() {
  dailyDate = new Date().toISOString().slice(0, 10);
  ({ level, seed: dailySeed } = dailyEvening(dailyDate));
  mode = 'daily';
  wave = 1;
  carried = 0;
  fresh();
}
// Three stars, each one a separate test that can be missed on a win: every sheep home (none taken, none left out), the
// flock kept calm, and the evening under par. Until 2026-11-29 a lost sheep ended the evening, so the first was free.
function resultStars() {
  if (game.status !== 'won') return 0;
  return (game.home === game.sheep.length ? 1 : 0) | (game.minCalm >= calmStar ? 2 : 0) | (underPar(game) ? 4 : 0);
}
function award() {
  if (game.status !== 'won' || mode === 'endless') return;
  const earned = resultStars();
  if (mode === 'daily') {
    const recent = readJson(dailyKey), today = new Date().toISOString().slice(0, 10);
    // A later evening already stored stays (dayOf: unless its day cannot be right).
    if (!(dayOf(recent?.date, today) > dailyDate)) {
      const prior = dailyRecord?.date === dailyDate ? dailyRecord.stars : 0;
      dailyRecord = {date: dailyDate, stars: earned | prior | (recent?.date === dailyDate ? recent.stars : 0)};
      storageOK = writeJson(dailyKey, dailyRecord);
    }
    // The streak is read here, merged and read back: a write that did not land shows the stored streak and the notice.
    const streak = nextStreak(readJson(streakKey), dailyDate, today);
    if (streak) {
      const back = writeJson(streakKey, streak) ? readJson(streakKey) : null;
      if (!back || back.last < streak.last || back.last === streak.last && !(back.n >= streak.n)) recordLost = true;
    }
  } else {
    saved.unlocked = Math.max(saved.unlocked, Math.min(LIMIT_LEVEL, level + 1));
    store();
    readStars();
    stars[level] = (stars[level] || 0) | earned;
    storageOK = writeJson(starsKey, stars) && storageOK;
    // The best is compared with what storage holds at this moment (another tab may have saved a faster one), and
    // announced only once it reads back: a failed write shows the stored best and the storage notice.
    const took = shown(game.time), held = readJson(bestsKey), before = bestIn(held, level);
    const merged = mergeBest(held, level, took, { allHome: game.home === game.sheep.length, pace: game.pace });
    if (merged) {
      const back = writeJson(bestsKey, merged) ? bestOf(level) : null;
      if (back === took) newBest = before !== null; // a first clear is not a record beaten
      else if (back === null || back > took) recordLost = true; // a faster one from another tab is not a loss
    }
  }
}
// Which moving-hand lesson is due: the page pictures the same thing on the field (teach.js).
function lesson() {
  if (picture?.kind === 'outrun') return 'outrun';
  if (picture?.kind === 'hold') return game.dog.mode === 'hold' ? null : 'hold';
  if (picture && picture.kind !== 'drag' && picture.kind !== 'bring') return null;
  return game.lesson === 'drag' || mode === 'endless' && !saved.played ? 'drag' : null;
}
// The endless best. A count with a flock at Calm pace in it does not raise it, as Calm sets no best time (records.js).
function recordCount() {
  if (mode === 'endless' && !calmCount && carried + game.home > saved.best) {
    saved.best = carried + game.home;
    store();
  }
}
function say(key, vars) {
  message = [key, vars];
  messageUntil = game.time + 3;
}
function setText(id, value) {
  const node = el(id);
  if (node.textContent !== String(value)) node.textContent = value;
}
function updateLedger() {
  setText('home', game.home);
  setText('time', clockText(game.limit - game.time));
  el('light').style.transform = 'scaleX(' + Math.max(0, 1 - game.time / game.limit) + ')';
  const calm = Math.round(game.calm * 100);
  if (el('calm').value !== calm) el('calm').value = calm;
  setText('calm-value', calm + '%');
  setText('score', mode !== 'endless' ? t('points', { n: num(game.score) }) : t('counted', { n: carried + game.home, best: saved.best }));
  setText('remark', !storageOK ? t('sessionOnly') : message && game.time < messageUntil ? t(...message) : game.status === 'play' ? gateTip() : '');
}
function syncSound() {
  el('sound').textContent = t(saved.sound ? 'soundOn' : 'soundOff');
  el('sound').setAttribute('aria-pressed', String(saved.sound));
  el('music').textContent = t(musicOn ? 'musicOn' : 'musicOff');
  el('music').setAttribute('aria-pressed', String(musicOn));
}
// The time until dark, as the round clock shows it (1∶11): whole seconds, rounded up.
function clockText(left) {
  const seconds = Math.max(0, Math.ceil(left));
  return Math.floor(seconds / 60) + '∶' + String(seconds % 60).padStart(2, '0');
}
// whys: under each star, what earns it and what this evening scored against that (end card only).
function starRow(holder, names, earned, whys = [], unearned = 'missed') {
  holder.replaceChildren(...names.map((name, index) => {
    const wonStar = Boolean(earned & (1 << index));
    const item = document.createElement('div');
    item.className = wonStar ? 'star earned' : 'star';
    item.style.setProperty('--order', index);
    const mark = document.createElement('span');
    mark.textContent = wonStar ? '★' : '☆';
    mark.setAttribute('aria-label', t(wonStar ? 'earned' : unearned));
    item.append(mark, name);
    if (whys[index]) item.append(Object.assign(document.createElement('small'), { className: 'why', textContent: whys[index] }));
    return item;
  }));
}
function renderEnd() {
  const won = game.status === 'won';
  const last = won && mode === 'campaign' && level === LIMIT_LEVEL;
  el('end').classList.toggle('finale', last);
  el('end-caption').textContent = describe();
  const missing = decisive(game);
  const out = game.sheep.length - game.home;
  const short = !won && tooFew(game);
  // The all-home finale is for 80 of 80; a final fold shut early keeps the celebration but tells the real count.
  const whole = last && !out;
  el('end-title').textContent = t(whole ? 'finale' : won ? (out ? 'shut' : 'won') : short ? (missing?.lostTo === 'woods' ? 'woods' : missing?.lostTo === 'stream' ? 'stream' : 'tooFew') : 'night');
  el('end-line').textContent = whole ? t('finaleLine') : won && out ? t('shutLine', { home: game.home, total: game.sheep.length, out }) : t('inFold', { home: game.home, total: game.sheep.length }) +
    (game.rescued ? ' · ' + t(game.rescued === 1 ? 'stray' : 'strays', { n: game.rescued }) : '') + '.';
  // A lost evening whose cross-gate never opened says so: that, not the clock, was the cause.
  if (!won && game.terrain.gate && !game.terrain.gate.open) el('end-line').textContent += ' ' + t('gateNever');
  const best = mode === 'campaign' && won ? bestOf(level) : null;
  const run = mode === 'daily' && won ? streakNow() : 0;
  const eased = mode === 'endless' && calmCount && carried + game.home > saved.best; // says why the best did not move
  el('end-best').textContent = eased ? t('calmCount') : run ? t(run === 1 ? 'streakOne' : 'streakLine', { n: run }) : best ? t(newBest ? 'bestNew' : 'bestLine', { time: best.toFixed(1) }) : '';
  el('end-best').hidden = !el('end-best').textContent;
  el('end-best').classList.toggle('new', newBest && !run);
  el('end-score').textContent = (mode === 'endless'
    ? t('endlessScore', { points: num(game.score), count: carried + game.home, best: saved.best }) : t('points', { n: num(game.score) })) +
    (storageOK && !recordLost ? '' : ' · ' + t('sessionShort'));
  el('stars').hidden = mode === 'endless';
  // Each star says what earns it and how this evening did (2026-11-30: "59.5 s / 19 s par" did not say what was timed,
  // and the round clock counts down to dark, not the time taken).
  const took = game.time.toFixed(1);
  // A lost evening earns no star, even with the calm kept: it says so, not "87% · needs 78%+" beside a missed star (2026-12-23).
  const calmWhy = () => {
    const why = t('calmWhy', { calm: calmPercent(game.minCalm), need: Math.round(calmStar * 100) });
    return !won && game.minCalm >= calmStar ? t('needsWin', { why }) : why;
  };
  starRow(el('stars'), starNames.map(name => t(name)), resultStars(), [
    t('homeWhy', { home: game.home, total: game.sheep.length }),
    calmWhy(),
    t('parWhy', { time: took, par: game.par }),
  ]);
  if (mode !== 'endless') el('end-score').textContent += ' · ' + t('result', { time: took, left: clockText(game.limit - game.time) });
  if (last) {
    const all = Object.values(stars).reduce((n, bits) => n + countStars(bits), 0);
    el('end-score').textContent += ' · ★ ' + all + ' / ' + LIMIT_LEVEL * 3;
  }
  el('next').hidden = !won;
  el('retry').classList.toggle('primary', !won);
  el('next').textContent = t(mode === 'endless' ? 'nextFlock' : mode === 'daily' ? 'toCampaign' : level === LIMIT_LEVEL ? 'endless' : 'next');
  el('retry').textContent = t(mode === 'endless' ? 'newCount' : 'again');
  dayButton.show(mode === 'daily');
  tomorrow('#end .card', { on: mode === 'daily', zone: 'utc', day: dailyDate, lang });
}
function chime(notes, gap = 110) {
  notes.forEach((note, index) => setTimeout(() => { if (screen === 'end') audio.tone(note, .3, .04, 'sine', 12); }, index * gap));
}
function finish() {
  release();
  renderEnd();
  display('end');
  const won = game.status === 'won';
  const fanfare = () => {
    if (won && mode === 'campaign' && level === LIMIT_LEVEL) chime([392, 494, 587, 784, 587, 784, 988], 150);
    else if (won) chime([523, 659, 784]);
    else audio.tone(196, .5, .04, 'sine', -40);
  };
  fx(won ? 'evening-won' : 'evening-lost', fanfare, () => {
    // The stars land one at a time; each earned one rings.
    if (won && newBest) setTimeout(() => { if (screen === 'end') fx('best', () => chime([784, 988, 1175, 1568], 90), () => bump(el('end-best'))); }, 1250);
    if (won) el('stars').querySelectorAll('.star.earned').forEach((star, i) => setTimeout(() => { if (screen === 'end' && saved.sound) audio.tone(880 + i * 220, .12, .02, 'triangle'); }, 380 + i * 260));
  });
}
function renderPause() {
  el('pause-stars').hidden = mode === 'endless';
  starRow(el('pause-stars'), [t('noneLost'), t('calmGoal', { n: Math.round(calmStar * 100) }), t('parGoal', { n: game.par })],
    mode === 'campaign' ? stars[level] || 0 : 0, [], 'notYet');
  const best = mode === 'campaign' ? bestOf(level) : null;
  el('pause-best').textContent = best ? t('bestLine', { time: best.toFixed(1) }) : '';
  el('pause-best').hidden = !best;
  syncSound();
}
function pause() {
  if (screen !== 'play') return;
  if (game.status !== 'play') { finish(); return; }
  release();
  audio.hold();
  renderPause();
  display('paused');
}
function resume() {
  if (screen !== 'paused') return;
  display('play');
  audio.release();
}
function fields() {
  if (screen !== 'evenings') fromFields = screen;
  merge();
  readStars();
  valley(el('valley'), el('levels'), saved.unlocked, mode === 'campaign' ? level : null, stars, n => { campaign(n); display('play'); }, t);
  const starCount = Object.values(stars).reduce((n, bits) => n + countStars(bits), 0);
  // A name for the star total: five ranks, the last for all sixty.
  const rank = ['rank0', 'rank1', 'rank2', 'rank3', 'rank4'][rankOf(starCount)];
  el('total-stars').replaceChildren('★ ' + starCount + ' / ' + LIMIT_LEVEL * 3, Object.assign(document.createElement('small'), { textContent: t(rank) }));
  const today = new Date().toISOString().slice(0,10);
  const lastDaily = readJson(dailyKey) || dailyRecord;
  const run = streakNow(today);
  el('record').textContent = (run > 1 ? t('streakRecord', { n: run }) : '') + (lastDaily?.date === today ? t('dailyRecord', { n: countStars(lastDaily.stars) }) : '') +
    t('endlessRecord', { n: saved.best }) + (storageOK ? '' : ' · ' + t('sessionShort'));
  if (screen !== 'evenings') display('evenings-screen');
}
function countStars(bits) {
  return (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1);
}
el('field-map').onclick = () => {
  pause();
  const interrupted = screen === 'paused';
  fields();
  if (interrupted) fromFields = 'play';
};
el('daily').onclick = () => { daily(); display('play'); };
el('play').onclick = () => {
  if (screen !== 'start') return;
  display('play');
  audio.release();
  audio.unlock();
  audio.tone(523, .14, .03);
};
el('pause').onclick = pause;
let drawOptions = null;
function optionsPanel() {
  const names = { look: ['pine', 'heather'], pace: ['paceCalm', 'paceStandard', 'paceBrisk'], press: ['pressQuick', 'pressStandard', 'pressLong'], aim: ['aimFinger', 'aimAbove'], tap: ['tapSend', 'tapStop'], lie: ['lieShow', 'lieHide'], lantern: ['lanternOff', 'lanternOn'] };
  const values = { look: ['pine', 'heather'], pace: ['calm', 'standard', 'brisk'], press: ['quick', 'standard', 'long'], aim: ['finger', 'above'], tap: ['send', 'stop'], lie: ['button', 'press'], lantern: ['off', 'on'] };
  drawOptions = options.panel(el('settings'), {
    label: id => t(id),
    name: (id, v) => t(names[id][values[id].indexOf(v)]),
    what: (id) => id === 'pace' ? t('paceLine') : id === 'aim' ? t('aimLine') : id === 'tap' ? t('tapLine') : null,
    onChange: (id) => { fx('setting-' + id, () => audio.tone(660, .08, .02)); if (id === 'look' || id === 'lantern') paint(); },
  });
}
el('options-open').onclick = () => { if (screen !== 'paused') return; if (!drawOptions) optionsPanel(); else drawOptions(); display('options'); };
el('options-done').onclick = () => { renderPause(); display('paused'); };
// The pace applies from the next evening: the one under way keeps the gradient it started on.
el('close').onclick = () => {
  if (screen !== 'play' || game.status !== 'play' || !closeFold(game)) return;
  began();
  settle();
  updateLedger();
  fx('fold-shut', () => { audio.noise(.09, .16, 420); audio.tone(147, .35, .05, 'triangle', -30); }, () => { el('close').hidden = true; bump(el('home')); document.querySelector('.plate').classList.remove('fold-shut'); void document.querySelector('.plate').offsetWidth; document.querySelector('.plate').classList.add('fold-shut'); });
};
el('lie').onclick = () => {
  if (!lieWanted()) return;
  release(); // a finger still down gives no order when it lifts: the dog stays down
  whistle('hold');
  fx('lie', null, () => { el('lie').hidden = true; });
};
el('resume').onclick = resume;
el('evenings').onclick = fields;
el('end-evenings').onclick = fields;
function closeMap() {
  display(fromFields);
  if (fromFields === 'play') audio.release();
}
el('back').onclick = closeMap;
el('endless').onclick = () => { endless(); display('play'); };
el('retry').onclick = () => { if (mode === 'endless') endless(); else fresh(); display('play'); };
el('next').onclick = () => {
  if (mode === 'endless') {
    carried += game.home;
    wave++;
    fresh();
  } else if (mode === 'daily') campaign(saved.unlocked);
  else if (level === LIMIT_LEVEL) endless();
  else campaign(level + 1);
  display('play');
};
el('sound').onclick = () => {
  saved.sound = !saved.sound;
  store(true);
  syncSound();
  if (saved.sound) {
    audio.release();
    audio.unlock();
    audio.tone(523, .16, .03);
  } else audio.hold();
};
el('music').onclick = () => {
  musicOn = !musicOn;
  write(musicKey, musicOn ? '1' : '0');
  syncSound();
};
onLeave(pause);
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (game.started || owner !== null) pause();
});
addEventListener('keydown', event => {
  if (!isPauseKey(event)) { keyField(event); return; }
  if (event.repeat) return;
  if (screen === 'play') pause();
  else if (screen === 'paused') { resume(); canvas.focus({ preventScroll: true }); }
  else if (screen === 'evenings') closeMap();
  else if (screen === 'options') { renderPause(); display('paused'); }
  event.preventDefault();
});

// The dog's destination is the absolute contact position on the pasture.
function point(event) {
  const r = canvas.getBoundingClientRect();
  const x = 360 * Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
  const y = 520 * Math.min(1, Math.max(0, (event.clientY - r.top) / r.height));
  // Above the finger: the dog goes 34 units above the contact, easing to none over the bottom strip of the field so
  // the rear (sheep reach y 500) stays reachable. The mapping still rises steadily with the finger.
  const lift = options.get('aim') === 'above' ? AIM_ABOVE * Math.min(1, Math.max(0, (500 - y) / 60)) : 0;
  return { x, y: Math.max(0, y - lift) };
}
canvas.addEventListener('pointerdown', event => {
  if (screen !== 'play' || game.status !== 'play' || owner !== null || !event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  owner = event.pointerId;
  for (const run of heldArrows.values()) run.spent = true; // the newer order: letting go of an arrow must not move this mark
  input(false);
  target = point(event);
  // path: all the way the contact has travelled; far: its greatest distance from the press; dragged: a deliberate drag
  // was seen. A tap has none of the three (pointerup).
  gesture = {start: target, anchor: target, previous: target, arc: 0, began: event.timeStamp, stillFor: 0, held: false, path: 0, far: 0, dragged: false};
  try { canvas.setPointerCapture(owner); } catch { /* Dispatched pointers have no capture. */ }
  audio.release();
  audio.unlock();
  if (!saved.played) { saved.played = true; store(); }
  // A quick tap can end between two animation frames. Accept its first step here.
  if (!game.started) step(game, 1 / 60, steer());
  began();
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== owner) return;
  const next = point(event);
  const moved = Math.hypot(next.x - gesture.previous.x, next.y - gesture.previous.y);
  gesture.arc += moved;
  gesture.path += moved;
  gesture.far = Math.max(gesture.far, Math.hypot(next.x - gesture.start.x, next.y - gesture.start.y));
  gesture.previous = next;
  const drift = Math.hypot(next.x - gesture.anchor.x, next.y - gesture.anchor.y);
  // Accept a slow, deliberate drag, even before it exceeds the tremor radius.
  const directed = !gesture.held && drift >= 2.5 && drift >= .82 * gesture.arc;
  if (!gesture.held && drift >= 1.2 && drift >= .82 * gesture.arc) gesture.stillFor = 0;
  if (drift > 8 || directed) {
    gesture.dragged = true;
    gesture.anchor = next;
    gesture.arc = 0;
    gesture.stillFor = 0;
    gesture.held = false;
  }
  if (!gesture.held) target = next;
  const uphill = gesture.start.y - next.y;
  if (uphill >= 14 && uphill >= Math.abs(next.x - gesture.start.x)) {
    tutorialMoved = true;
    if (lesson() === 'drag') hints.drag.done();
  }
});
// Evening 1 teaches the drag: until the first uphill drag, a finger held still above the dog does not send it, so a still
// press on the fold no longer drives the flock home for three stars (2026-12-02: 12/12 in 6.2 s at full calm, 9 of 9
// seeds). A press beside the dog and any drag still steer.
function steer() {
  if (owner === null || !target || !gesture || mode !== 'campaign' || level !== 1 || tutorialMoved) return target;
  const still = Math.hypot(target.x - gesture.start.x, target.y - gesture.start.y) < 8;
  return still && target.y < game.dog.y - 14 ? { x: game.dog.x, y: game.dog.y } : target;
}
function whistle(kind, direction) {
  began();
  if (kind === 'hold') {
    if (tally.holds++ < 12) rec.event('hold', { t: Math.round(game.time * 10) / 10, asked: picture?.kind === 'hold' });
  } else {
    const asked = picture?.kind === 'outrun' ? picture.dir : 0;
    if (asked && asked !== direction) tally.wrongFlicks++;
    if (tally.flicks++ < 12) rec.event('flick', { t: Math.round(game.time * 10) / 10, dir: direction, asked });
  }
  command(game, kind, direction);
  const high = kind === 'outrun';
  audio.tone(high ? 1100 : 660, high ? .21 : .13, .025, 'sine', high ? 360 : -120);
}
canvas.addEventListener('pointerup', event => {
  if (event.pointerId !== owner) return;
  const end = point(event);
  const dx = end.x - gesture.start.x, dy = end.y - gesture.start.y;
  const duration = Math.max(1, event.timeStamp - gesture.began);
  const flick = !gesture.held && duration <= 300 && Math.abs(dx) >= 28 && Math.abs(dx) >= Math.abs(dy) * .72 &&
      Math.abs(dx) / duration >= .18;
  if (flick) whistle('outrun', Math.sign(dx));
  // A tap: shorter than the lie-down press, and never a drag. It is judged by the whole path the contact travelled and
  // by its greatest distance from the press, so a drag out and back is not a tap, and neither is a short deliberate
  // drag (the same test that lets a slow drag steer). Its mark stays and the dog runs on to it. A drag still ends
  // where the finger lifts. Evening 1 keeps its rule (steer, above): until the first uphill drag, a mark above the dog
  // does not send it. With Tap set to "Stops on release" nothing is a tap.
  // The lift point counts too: the last stretch may never have come as a move.
  const far = Math.max(gesture.far, Math.hypot(dx, dy));
  const path = gesture.path + Math.hypot(end.x - gesture.previous.x, end.y - gesture.previous.y);
  const tap = options.get('tap') === 'send' && !flick && !gesture.held && !gesture.dragged &&
    duration <= 1000 * (PRESS[options.get('press')] ?? .43) && far < 8 && path < 8 && steer() === target;
  release();
  if (tap) send(end);
});
function send(to) {
  target = to;
  sentAt = clock;
  began();
  if (tally.sends++ < 12) rec.event('send', { t: Math.round(game.time * 10) / 10 });
  fx('send', () => audio.tone(784, .07, .014, 'sine', 60));
}
// Which input the player is using: the lesson hands, the gate line and the outrun arcs name keys for a keyboard player.
function input(keys) {
  if (byKeys === keys) return;
  byKeys = keys;
  hintLabels();
}
// The path the dog would take on an outrun to that side, from the rule itself (sim.js command) run on a copy that holds
// only what the rule reads. The field in play is not touched.
function outrunPath(direction) {
  const copy = { status: 'play', dog: { x: game.dog.x, y: game.dog.y }, sheep: game.sheep, leadId: game.leadId, terrain: game.terrain };
  command(copy, 'outrun', direction);
  return copy.dog.route;
}
// The outrun arcs to preview now. By keys: the side the field asks for, or both sides (marked Q and E) for the first
// eight seconds of an evening, until three outruns have been whistled by key. By touch or mouse: the side of a
// sideways stroke while it is being made.
function previews() {
  if (screen !== 'play' || game.status !== 'play' || game.dog.mode === 'outrun' || !steerable(game) || query.get('hint') === '0') return [];
  // By keys the arcs show exactly while Q and E would act (keysPlay): the keys act wherever the focus is.
  const arc = (dir, strong) => ({ dir, strong, key: byKeys ? (dir < 0 ? 'Q' : 'E') : '', route: outrunPath(dir) });
  if (gesture && !gesture.held) {
    const dx = gesture.previous.x - gesture.start.x, dy = gesture.previous.y - gesture.start.y;
    return performance.now() - gesture.began <= 300 && Math.abs(dx) >= 12 && Math.abs(dx) >= Math.abs(dy) * .72 ? [arc(Math.sign(dx), true)] : [];
  }
  if (!byKeys || !keysPlay()) return [];
  if (picture?.kind === 'outrun') return [arc(picture.dir, true)];
  return outrunKeys < 3 && game.time < 8 ? [arc(-1, false), arc(1, false)] : [];
}
for (const name of ['pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => { if (event.pointerId === owner) release(); });
}
// Keys: arrows move the dog's destination (the marker a press draws) and the first one starts the clock as a first press
// does; H is the hold whistle, Q and E the outrun to the left and to the right, the same orders a still finger and a flick give.
const keyTip = keyBoard(canvas, () => t('keys'));
// A field reached by Tab is being played by keys: the arcs and the key words show before the first arrow.
canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible')) input(true); });
// The one rule for when the arrows, H, Q and E act (2026-12-22 review): the field is in play, no finger is steering,
// no modifier is held, and the key was not typed into a text field. It is asked at each keydown from the event and the
// game, so it holds wherever the focus is: on the field, on the page after a click, or on a button such as Pause (whose
// own Enter and Space are never taken here). The arcs for Q and E are drawn under the same rule (previews).
// H is the exception to the finger: Lie down, by button or by key, ends the gesture in progress and the dog stays down.
function keysPlay(key) {
  return screen === 'play' && game.status === 'play' && (owner === null || key === 'h');
}
function keysAct(event) {
  return keysPlay(event.key.toLowerCase()) && !onControl(event) && !event.altKey && !event.ctrlKey && !event.metaKey;
}
// A held arrow moves the mark itself, every frame, from the moment the dog would reach the first step's mark, so the dog
// runs on without waiting for the system's key repeat (2026-12-22). Repeats, the system's and the kit's (?keys=1), are
// not used. A press shorter than ARROW_TAP is one step: a mark that had started to run on goes back to that step, or to
// the dog if it is already past.
const DOG_PACE = 188, ARROW_PACE = 256, ARROW_TAP = .18; // units a second (sim.js DOG_SPEED; the mark), seconds
function holdArrow(event, dir, step) {
  for (const run of heldArrows.values()) run.mark = target; // two arrows tapped together: the last let go keeps both steps
  heldArrows.set(event.key, { dir, step, from: performance.now(), after: step / DOG_PACE, down: 0, mark: target, spent: false });
}
function runHeld(dt) {
  if (!keysPlay()) return;
  let x = 0, y = 0;
  for (const run of heldArrows.values()) {
    if (run.spent) continue;
    run.down += dt;
    if (run.down >= run.after - 1 / 60) { x += run.dir[0]; y += run.dir[1]; }
  }
  const length = Math.hypot(x, y);
  if (!length) return;
  const from = target ?? game.dog, reach = ARROW_PACE * dt / length;
  // Shift's long steps may already stand past the leash: a held arrow then waits for the dog, it does not pull them back.
  const lead = Math.max(KEY_LEASH, Math.hypot(from.x - game.dog.x, from.y - game.dog.y));
  target = leashed({ x: from.x + x * reach, y: from.y + y * reach }, lead);
}
function leashed(mark, lead) {
  const ahead = Math.hypot(mark.x - game.dog.x, mark.y - game.dog.y), k = ahead > lead ? lead / ahead : 1;
  return { x: Math.min(360, Math.max(0, game.dog.x + (mark.x - game.dog.x) * k)), y: Math.min(520, Math.max(0, game.dog.y + (mark.y - game.dog.y) * k)) };
}
addEventListener('keyup', event => {
  const run = heldArrows.get(event.key);
  if (!run) return;
  heldArrows.delete(event.key);
  if (run.spent || [...heldArrows.values()].some(other => !other.spent) || !target || performance.now() - run.from >= 1000 * ARROW_TAP) return;
  const past = (game.dog.x - run.mark.x) * run.dir[0] + (game.dog.y - run.mark.y) * run.dir[1] > 0;
  // Past it, only this arrow's way ends at the dog: what another arrow tapped with it still asks for stays.
  target = past ? { x: run.dir[0] ? game.dog.x : run.mark.x, y: run.dir[1] ? game.dog.y : run.mark.y } : run.mark;
}, true);
// A modifier pressed while an arrow is down stops the run (and macOS sends no keyup for a key let go under Command).
addEventListener('keydown', event => { if (['Control', 'Alt', 'Meta'].includes(event.key)) for (const run of heldArrows.values()) run.spent = true; }, true);
addEventListener('blur', () => heldArrows.clear());
function keyField(event) {
  if (!keysAct(event)) return;
  const k = arrow(event), key = event.key.toLowerCase();
  if (k) {
    event.preventDefault();
    if (event.repeat) return; // runHeld moves the mark while the key is down
    input(true);
    const from = target ?? { x: game.dog.x, y: game.dog.y }, n = event.shiftKey ? 40 : 16;
    target = { x: Math.min(360, Math.max(0, from.x + k[0] * n)), y: Math.min(520, Math.max(0, from.y + k[1] * n)) };
    // A held arrow moved the mark 256 units a second against the dog's 188, so a one-second hold left the dog running
    // 350 px on after the key lifted (2026-12-15 playtest). The mark now stays within KEY_LEASH of the dog: the dog
    // stops within a third of a second of the release. Shift and an arrow (the long step) is not leashed.
    if (!event.shiftKey) target = leashed(target, KEY_LEASH);
    if (event.isTrusted) holdArrow(event, k, n); // a made event has no keyup to end it: one step
    audio.release(); audio.unlock();
    if (!saved.played) { saved.played = true; store(); }
    if (!game.started) step(game, 1 / 60, target);
    began();
    if (k[1] < 0) { tutorialMoved = true; if (lesson() === 'drag') hints.drag.done(); }
  } else if (key === 'h' || key === 'q' || key === 'e') {
    event.preventDefault();
    if (event.repeat) return;
    input(true);
    if (key === 'h') { if (!game.started || !steerable(game)) return; release(); whistle('hold'); }
    // The arrows' marker stays after they let go, and a marker cancels the circle in the next step: after any arrow, Q and E
    // did nothing (2026-12-15 playtest). As the first key of an evening they did nothing either (2026-12-22): they now
    // start it, as a flick does.
    else {
      if (!game.started) {
        audio.release(); audio.unlock();
        if (!saved.played) { saved.played = true; store(); }
        step(game, 1 / 60, { x: game.dog.x, y: game.dog.y }); // the first step needs a destination: the dog's own place
        began();
      }
      clearMark();
      whistle('outrun', key === 'q' ? -1 : 1);
      if (outrunKeys < 3) write(outrunKeysKey, String(++outrunKeys));
    }
  }
}
function holdIfStill(dt) {
  if (!gesture || gesture.held) return;
  // The dog finishes its circle round the bellwether before it takes another order.
  if (!steerable(game)) { gesture.stillFor = 0; return; }
  // A blocked display can also delay pointer events. Missing frames cannot certify a hold.
  gesture.stillFor += Math.min(dt, .05);
  if (gesture.stillFor < (PRESS[options.get('press')] ?? .43)) return;
  // Let the dog catch up while it is moving. At the bank it can come to a stop short of the finger.
  const { dog } = game;
  if (target && Math.hypot(target.x - dog.x, target.y - dog.y) > 14 && Math.hypot(dog.vx, dog.vy) > 1) return;
  gesture.held = true;
  target = null;
  whistle('hold');
}
const hints = {};
const gestures = {
  drag: ['hold-and-move', 'hintDrag', 6500],
  hold: ['tap', 'hintHold', 1200],
  outrun: ['drag', 'hintOutrun', 2200]
};
for (const [name, [kind, label, delay]] of Object.entries(gestures)) {
  // An inert anchor lets an unrelated gesture leave this lesson available.
  hints[name] = hint(el('hint-' + name), {
    kind, label: t(label), key: 'night-flock-2:hint-' + name,
    when: () => screen === 'play' && game?.status === 'play' && owner === null &&
      game.dog.mode !== 'outrun' && lesson() === name,
    // The lie-down and outrun lessons end when they have worked (the gate opens, the bellwether is gathered), not at any key.
    delay, reach: 27, manual: name !== 'drag'
  });
}
// A keyboard player reads the key in the lesson's words (the hand still shows where).
const keyWords = { hold: 'hintHoldKeys', outrun: 'hintOutrunKeys' };
function hintLabels() {
  for (const [name, [, label]] of Object.entries(gestures)) {
    const words = document.querySelector('#hint-' + name + ' + .kit-hint .label');
    if (!words) continue;
    const dir = (game?.terrain.outrun?.x ?? 180) < 180 ? -1 : 1;
    words.textContent = byKeys && keyWords[name] ? t(keyWords[name], { key: dir < 0 ? 'Q' : 'E' }) : t(label);
  }
}

function resize() {
  const scale = Math.min(2, devicePixelRatio || 1);
  const box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * scale));
  canvas.height = Math.max(1, Math.round(box.height * scale));
  if (box.width) plate.style.setProperty('--unit', box.width / 360 + 'px'); // the flick lesson's hand moves in field units (style.css)
}
const plate = document.querySelector('.plate');
function paint() {
  ctx.setTransform(canvas.width / 360, 0, 0, canvas.height / 520, 0, 0);
  // A tap's mark (or an arrow's) does not take the first evening's guide away: only a press that is steering does.
  const guide = mode === 'campaign' && level === 1 && !tutorialMoved && (owner === null || !target || steer() !== target) && game.status === 'play'
    && query.get('hint') !== '0';
  const shown = game.status === 'play' && picture?.kind !== 'drag' && query.get('hint') !== '0' ? picture : null;
  plate.classList.toggle('cue-hold', shown?.kind === 'hold');
  if (shown?.kind === 'hold') {
    // The moving hand of the lie-down lesson sits where the field asks for the press.
    plate.style.setProperty('--cue-x', shown.x / 3.6 + '%');
    plate.style.setProperty('--cue-y', shown.y / 5.2 + '%');
  }
  const still = reducedMotion.matches;
  draw(ctx, game, { clock: still && (!game.started || guide) ? 1.7 : clock, look: options.get('look'), pressed: target, guide,
    picture: shown, hand: !hints.hold.shown && !hints.outrun.shown, keys: byKeys, arcs: previews(), night: options.get('lantern') === 'on',
    sent: owner === null && target && clock - sentAt < .6 ? (still ? .5 : (clock - sentAt) / .6) : null });
}
// Sound for what the flock does (kit/fx.js names each one in a log a check can read): a bleat when a sheep takes
// fright, the bellwether's bell while she walks, and a low howl when eyes show at a bank.
let wolfSeen = 0, bellAt = 0, bleatAt = 0, wasWading = false, wasUp = false, lieAt = -9;
const lostSeen = new Set(), hunting = new Set();
function juice() {
  // The dog leaps a gate or a wall and splashes into the water (art.js stance): one sound each time it starts.
  const { lift, wade } = stance(game), up = lift > 5 && game.dog.mode !== 'hold' && Math.hypot(game.dog.vx, game.dog.vy) > 40;
  if (wade && !wasWading) fx('splash', () => audio.noise(.16, .05, 1400));
  if (up && !wasUp) fx('leap', () => audio.tone(392, .12, .012, 'sine', 240));
  wasWading = wade; wasUp = up;
  // A running wolf that turns back with nothing in its mouth while the dog is on it: driven off.
  for (const wolf of game.wolves) {
    if (wolf.active) hunting.add(wolf);
    else if (hunting.delete(wolf) && wolf.phase === 'leave' && wolf.carry < 0 && Math.hypot(game.dog.x - wolf.x, game.dog.y - wolf.y) < 60) {
      say('wolfOff');
      fx('wolf-off', () => { audio.tone(520, .22, .03, 'sawtooth', -260); audio.tone(196, .18, .02, 'triangle', 80); });
    }
  }
  if (game.wolfCount > wolfSeen) {
    wolfSeen = game.wolfCount;
    fx('wolf-eyes', () => audio.tone(262, 1.1, .022, 'sine', 90));
  }
  if (game.time > bleatAt) {
    const fright = game.sheep.find(s => s.status === 'field' && s.panic > .55);
    if (fright) {
      bleatAt = game.time + .7;
      const pitch = fright.kind === 'lamb' ? 620 : fright.kind === 'ram' ? 300 : 440;
      fx('bleat', () => { audio.tone(pitch, .2, .018, 'sawtooth', -70); audio.tone(pitch * 1.01, .2, .012, 'square', -60); });
    }
  }
  const lead = game.sheep[game.leadId];
  if (lead?.status === 'field' && Math.hypot(lead.vx, lead.vy) > 14 && game.time > bellAt) {
    bellAt = game.time + .55;
    fx('bell', () => { audio.tone(1568, .32, .01, 'sine'); audio.tone(2349, .2, .005, 'sine'); });
  }
}
// The evening is over (the field ended it, or the player shut the fold): record it, award it, let go of the dog.
function settle() {
  ended(game.status === 'won' ? 'won' : tooFew(game) ? 'lost' : 'dark');
  award();
  release();
  endWait = .65;
}
function frame(now) {
  const dt = lastFrame === null ? 0 : Math.min(.12, (now - lastFrame) / 1000);
  lastFrame = now;
  if (song && songFor !== game) { songFor = game; song.start(game.seed); } // each evening its own tune, from its seed
  song?.set({ on: musicOn && saved.sound && screen === 'play' && game.status === 'play' && game.started, ...mood(game) });
  if (screen === 'play') {
    clock += reducedMotion.matches && !game.started ? 0 : dt;
    if (game.status === 'play') {
      const home = game.home, rescued = game.rescued, lost = game.lost;
      const flank = game.terrain.outrun;
      const gathering = flank && !flank.gathered;
      const closed = game.terrain.gate && !game.terrain.gate.open;
      holdIfStill(dt);
      runHeld(dt);
      const before = counts(game);
      step(game, dt, steerable(game) ? steer() : null);
      const heardNow = heard(before, game);
      began();
      picture = cue(game);
      if (gathering && flank.gathered) {
        hints.outrun.done();
        if (running) { tally.gatheredAt = Math.round(game.time * 10) / 10; rec.event('gathered', { t: tally.gatheredAt }); }
      }
      if (closed && game.terrain.gate.open) hints.hold.done(); // the lie-down worked: not at the order, which may be too far off
      if (closed && game.terrain.gate.open && running) {
        tally.gateAt = Math.round(game.time * 10) / 10;
        rec.event('gate', { t: tally.gateAt });
      }
      // Evening 2 holds its wolf until the cross-gate is open: the open gate says the wolf is next.
      if (closed && game.terrain.gate.open) {
        if (gateFirst() && Number.isFinite(game.nextWolf)) say('gateOpen'); else say('gateOpenShort');
        fx('gate-open', () => { audio.noise(.22, .05, 500); audio.tone(294, .16, .03, 'triangle', 90); audio.tone(440, .3, .03, 'sine'); }, () => bump(el('remark')));
      }
      gateWait = closed && !game.terrain.gate.open && waiting(game).length ? gateWait + dt : 0;
      // With the music on, each sheep into the fold plays the next note of the evening's tune; a stray is a note not
      // played; a lost sheep thins the music. An arrival the tune refuses (its queue is full), or any with the music
      // off, gets the fold's own chime: one a frame however many were refused, so a crowd does not get loud.
      const refused = musicOn && song ? sing(song, heardNow.notes) : heardNow.notes;
      for (let i = 0; i < heardNow.misses; i++) song?.miss();
      // A blow thins the music for two bars; a second loss inside that stretch adds nothing (the music is already bare).
      if (heardNow.blows && !song?.bare) song?.hit();
      if (game.home > home) {
        recordCount();
        if (refused) fx('fold-chime', () => audio.tone(musicOn && song ? song.chime(game.home - 1) : [392, 494, 587, 659][(game.home - 1) % 4], .24, .035, 'sine'));
      }
      if (game.rescued > rescued) say('rescued', { n: num(RESCUE_POINTS) });
      if (game.lost > lost) {
        // The sheep lost in this step (not the highest-numbered lost one): a wolf's take or a bank.
        const gone = game.sheep.filter(s => s.status === 'lost' && !(lostSeen.has(s.id)));
        gone.forEach(s => lostSeen.add(s.id));
        if (gone.some(s => s.lostTo === 'wolf')) { say('takenOne'); fx('taken', () => { audio.tone(740, .16, .03, 'sawtooth', -420); audio.noise(.12, .08, 900); }); }
        else { say('lostOne'); fx('lost', () => audio.tone(330, .3, .03, 'sine', -160)); }
      }
      if (game.home > home) bump(el('home'));
      juice(dt);
      const closable = canClose(game);
      if (el('close').hidden === closable) {
        el('close').hidden = !closable;
        if (closable) {
          el('close').textContent = t('closeFold', { home: game.home, total: game.sheep.length });
          fx('fold-ready', () => audio.tone(988, .14, .02, 'triangle'));
        }
      } else if (closable) el('close').textContent = t('closeFold', { home: game.home, total: game.sheep.length });
      if (closable) el('close').setAttribute('aria-label', t('closeLabel', { home: game.home, total: game.sheep.length }));
      const lie = lieWanted();
      if (el('lie').hidden === lie) {
        el('lie').hidden = !lie;
        // Its chime at most once in four seconds: sheep stepping in and out of the gateway would ring it over and over.
        if (lie && clock - lieAt > 4) { lieAt = clock; fx('lie-ready', () => audio.tone(587, .1, .014, 'sine')); }
      }
      if (lie) setText('lie', t(byKeys ? 'lieDownKeys' : 'lieDown'));
      const news = el('news'), showNews = !!newsKey() && game.time < 3.2;
      if (news.hidden === showNews) news.hidden = !showNews && game.time > 3.8;
      news.classList.toggle('fade', game.time > 2.6);
      if (game.status !== 'play') settle();
      updateLedger();
    } else if ((endWait -= dt) <= 0) finish();
    paint();
  }
  requestAnimationFrame(frame);
}
// The recording notice is on the first card; its switch is on the pause card, where the notice says it is.
const notice = rec.notice(el('start').firstElementChild);
const recordingToggle = rec.toggle(el('paused').firstElementChild);
const recordingChoice = recordingToggle?.querySelector('input');
// The kit draws and translates its styled notices (?notice=b, quiet), which have no link or leading text to swap.
const plainNotice = notice && !notice.dataset.style ? notice : null;
if (plainNotice) plainNotice.querySelector('a').dataset.i18n = 'privacy';
function updateRecording() {
  if (plainNotice) plainNotice.firstChild.data = t(recordingChoice?.checked ? 'recordingOn' : 'recordingOff') + ' ';
  if (recordingToggle) recordingToggle.lastChild.data = ' ' + t('recordingToggle');
}
recordingChoice?.addEventListener('change', updateRecording);
addEventListener('storage', updateRecording);
function syncNotes() {
  document.getElementById('notes-button')?.setAttribute('aria-label', t('notes'));
}
document.addEventListener('DOMContentLoaded', syncNotes, { once: true });
function translatePage() {
  document.title = t('title');
  apply(); keyTip.update();
  relabel();
  updateLedger();
  updateRecording();
  syncNotes();
  hintLabels();
  for (const button of document.querySelectorAll('.language')) langLabel(button, lang());
  if (screen === 'paused') renderPause();
  if (screen === 'end') renderEnd();
  if (screen === 'evenings') fields();
  if (drawOptions) drawOptions();
  syncSound();
}
for (const id of ['lang-start', 'lang-pause']) {
  const button = el(id);
  button.onclick = () => {
    setLang(lang() === 'en' ? 'tr' : 'en');
    // Keep an explicit link consistent with the new choice after refresh.
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', lang());
      history.replaceState(history.state, '', url);
    }
    translatePage();
  };
}
fresh();
translatePage();
display('start');
new ResizeObserver(() => { resize(); paint(); }).observe(canvas);
resize();
paint();
requestAnimationFrame(frame);

// Read-only snapshot for phone checks. It cannot steer the dog or advance time.
window.flockState = () => structuredClone({game, screen, mode, wave, saved, stars, dailyDate, pressed: owner !== null,
  lang: lang(), picture: picture?.kind ?? null, recording: rec.on, sent: rec.sent, music: musicOn, options: options.snapshot(),
  closable: !el('close').hidden, fx: fxLog(), target, byKeys, stance: stance(game), lie: !el('lie').hidden, bests: readJson(bestsKey), streak: readJson(streakKey), ring: clock - sentAt < .6, arcs: previews()});
window.flockMusic = () => song && { ...song.melody, on: song.state.on, step: song.step, notes: song.log.length, kinds: song.log.map(l => l.kind) }; // read by the phone check
// The daily link opens on the first card with the day's field ready: the recording notice is seen before Play.
if (query.get('daily') === '1') daily();
