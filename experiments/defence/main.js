// Body Defense: the page. sim.js holds the rules of one site, campaign.js what carries between sites, explain.js what
// the cards say; this file draws, listens, sounds and saves.
import {
  newRun, step, act, done, result, toSave, fromSave, fromOldSave, incompatibleChallengeSave, retry, canRetry, hopeless, retryAt, canOpen, canGrow, canSignal, signalOpen, memoryOf, canCall, callBonus,
  zonesNow, siteFor, waveCount, branching, nextWave, nextByLane, openLanes, foeRadius, breathAt, waiting, ringOf, carryOf, signalFree, rangeOf, scarIn, SCAR_COST, laneLength,
  COST, GROW, ALL_KINDS, TPS, DT, SAVE_KEY, RUN_KEY, SIGNAL, HOME, COLLECTOR, ORDER, SITES, signalRate, canSell, canSwap, sellFor, swapCost, signalCost,
  mendable, mendCost, mendGain, owedOf, MEND, filmsOf, filmDue, peelers, FILM, GUARD, guardReady, guardLeft, guardWait, canGuard, TEARS, wildRun, eaterForHost,
  SHIELD_RULES, SHIELD_WAVE, shieldRule, shieldUnlocked,
} from './sim.js';
import * as camp from './campaign.js';
import * as explain from './explain.js';
import * as art from './art.js';
import * as story from './story.js';
import { createTraining } from './training.js';
import { t, lang, apply, setLang } from './words.js';
import { langLabel } from '../kit/lang.js';
import { read, write, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { onLeave, isPauseKey } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { lab } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { keyBoard, keyAssist, resultCard } from '../kit/keys.js';
import { playZoom } from '../kit/zoom.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home, hubLink } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';

const VERSION = '0.6.1';
playZoom({ surface: '#c' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = () => performance.now() / 1000;
const loadAt = performance.now();
function el(tag, cls, text, kids) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (kids) e.append(...kids); return e; }
function pic(kind, px = 44) { const c = document.createElement('canvas'); c.width = px * 2; c.height = px * 2; c.style.width = c.style.height = `${px}px`; art.icon(c.getContext('2d'), kind, px * 2); return c; }

// ---------------------------------------------------------------- saves
// A campaign run: RUN_KEY (defence:run:v2) holds the whole sim state, saved at each wave and whenever play stops.
// A run from rounds 1 and 2 (SAVE_KEY, defence:run:v1) is read once and continued under its own rules; that key is
// never written with a new shape, only set to null when the run it held has ended or been replaced.
// The campaign (marks, traits, field guide) lives under camp.CAMPAIGN_KEY. Sound and the round 2 counts stay in PREFS.
const PREFS = 'defence:prefs';
const TRAINING_RUN = 'defence:training:run:v1';
const TRAINING_DONE = 'defence:training:done:v1';
let openingSeen = false;
const prefs = { v: 1, sound: true, runs: 0, wins: 0, best: 0, ...readJson(PREFS, {}) };
const storePrefs = () => writeJson(PREFS, prefs);
const stored = raw => raw !== null && raw !== 'null';
const firstCampaign = read(camp.CAMPAIGN_KEY), activeCampaign = camp.loadRaw(firstCampaign);
const hadSave = readJson(SAVE_KEY, null) !== null || readJson(RUN_KEY, null) !== null || firstCampaign !== null;
let campRefused = stored(firstCampaign) && !activeCampaign;
const knownAwards = new Set();
function readAward(key) {
  const value = read(key);
  if (value === '1') knownAwards.add(key);
  return value;
}
function mirrorAwards(c) {
  camp.keepAwards(c, readAward, (key, value) => { if (write(key, value)) knownAwards.add(key); });
}
// Only a reset removes award keys. A tab may see those removals before its storage events arrive.
const resetPending = () => [...knownAwards].some(key => read(key) === null);
let C = camp.readProgress(firstCampaign, () => readJson(PREFS, null), readAward);
const storageKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(Boolean);
// Number new slots inside the existing UUID suffix, so storage enumeration cannot move a reserved copy.
const archiveSlot = key => Number(key.slice(camp.UNREADABLE.length).match(/^defe000([0-2])-/)?.[1] ?? -1);
function archiveCampaign(raw) {
  try {
    const keys = storageKeys().filter(key => key.startsWith(camp.UNREADABLE)).sort((a, b) => archiveSlot(a) - archiveSlot(b));
    // Retain the first two copies and use the third entry for the latest bytes.
    const last = keys[2] ?? `${camp.UNREADABLE}defe000${keys.length}${crypto.randomUUID().slice(8)}`;
    const newest = raw ?? (keys.length > 3 ? read(keys.at(-1)) : null);
    if (newest !== null && !keys.slice(0, 3).some(key => read(key) === newest) && !write(last, newest)) return false;
    for (const key of keys.slice(3)) localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
archiveCampaign(camp.needsArchive(firstCampaign, activeCampaign) ? firstCampaign : null);
if (activeCampaign) mirrorAwards(C);
// Re-read at every write. Newer writers merge the primary, and the individual award keys also survive older writers.
function storeCamp() {
  if (resetPending()) return;
  const raw = read(camp.CAMPAIGN_KEY), there = camp.loadRaw(raw);
  campRefused = stored(raw) && !there;
  const preserved = !camp.needsArchive(raw, there) || archiveCampaign(raw);
  if (there) C = camp.merge(C, there);
  C = camp.readAwards(C, readAward);
  if (preserved) mirrorAwards(C);
  if (campRefused || !preserved) return;
  writeJson(camp.CAMPAIGN_KEY, C);
}
function resetCampaign(raw) {
  if (camp.needsArchive(raw) && !archiveCampaign(raw)) return false;
  const blank = camp.fresh();
  // Check that the primary is writable and ensure its removal signals the reset even for an award-only save.
  if (!write(camp.CAMPAIGN_KEY, raw ?? JSON.stringify(blank))) return false;
  try {
    for (const key of storageKeys()) if (camp.isAwardKey(key) || camp.isChallengeKey(key)) localStorage.removeItem(key);
    localStorage.removeItem(camp.CAMPAIGN_KEY);
  } catch { return false; }
  knownAwards.clear();
  C = blank;
  campRefused = false;
  if (!writeJson(camp.CAMPAIGN_KEY, C)) return false;
  openingSeen = false;
  write(story.OPENING_KEY, '0'); writeJson(TRAINING_RUN, null); write(TRAINING_DONE, '0');
  return true;
}
let checkpoint = read(RUN_KEY), oldSeen = read(SAVE_KEY);
// A run to go on with, or a lost run that still has its second chance (kept so a reload on the end card keeps it).
const usable = run => !!run && (!done(run) || canRetry(run));
function parse(value, from) {
  try { const run = from(JSON.parse(value)); return usable(run) ? run : null; } catch { return null; }
}
const loadRun = value => parse(value, fromSave) ?? (stored(value) ? null : parse(read(SAVE_KEY), fromOldSave));
// A save that passes its checks but breaks the rules on its first step is refused too, never left to freeze the page.
const sound1 = run => { if (!run || done(run)) return run; try { step(structuredClone(run)); return run; } catch (err) { console.error(err); return null; } };
let runRefused = false, challengeRefused = false, tookOld = false;
function takeStored() {
  checkpoint = read(RUN_KEY); oldSeen = read(SAVE_KEY);
  const run = sound1(loadRun(checkpoint));
  // 0.3.2: taken from the round 2 key, or a round 2 run this page already continued and saved under the new key
  // (same seed): either way it is this page's to let go when it ends
  tookOld = !!run && (parse(checkpoint, fromSave) === null || (!!run.opts.classic && parse(oldSeen, fromOldSave)?.seed === run.seed));
  runRefused = !run && (stored(checkpoint) || (stored(oldSeen) && parse(oldSeen, fromOldSave) === null));
  challengeRefused = false;
  if (runRefused) {
    try { challengeRefused = incompatibleChallengeSave(JSON.parse(checkpoint)); } catch { /* damaged save */ }
  }
  return run;
}
function writeCheckpoint(run) {
  const value = JSON.stringify(run ? toSave(run) : null);
  if (write(RUN_KEY, value)) { checkpoint = value; runRefused = false; }
}
const ownsCheckpoint = () => read(RUN_KEY) === checkpoint;
// The round 2 key is let go once its run is over or replaced, and only if no other tab has written it since we looked.
// 0.3.2: and never while it holds a run this page did not take (an old tab's run, left where it is while a lost
// campaign run waited here for its second chance).
const dropOld = () => { if (readJson(SAVE_KEY, null) !== null && read(SAVE_KEY) === oldSeen && (tookOld || parse(oldSeen, fromOldSave) === null)) { if (write(SAVE_KEY, 'null')) { oldSeen = 'null'; tookOld = false; } } };
const forget = () => { if (!runRefused && ownsCheckpoint()) { writeCheckpoint(null); dropOld(); } };
let s = takeStored();
const store = () => { if (screen === 'play' && s && !done(s) && ownsCheckpoint()) writeCheckpoint(s); };

// ---------------------------------------------------------------- sound and feedback
const snd = sound({ on: () => prefs.sound });
const tone = (f, d, v, type = 'triangle', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const { fx, bump, log: fxLog } = feedback({ canSound: () => prefs.sound });
const voice = {
  open: k => { const b = { eat: 262, rush: 392, mark: 330, help: 294 }[k]; tone(b, 0.25, 0.06); setTimeout(() => tone(b * 1.5, 0.3, 0.05), 90); },
  grow: lv => { tone(392 + lv * 98, 0.2, 0.05); setTimeout(() => tone(523 + lv * 131, 0.35, 0.05, 'sine'), 110); },
  signal: () => { noise(0.6, 0.05, 500); tone(150, 0.9, 0.07, 'sawtooth', 60); },
  refuse: () => tone(140, 0.18, 0.06, 'square', -30),
  select: () => tone(700, 0.06, 0.03, 'sine'),
  look: () => tone(880, 0.09, 0.03, 'sine', 120),
  pick: n => tone(620 + n * 120, 0.08, 0.04, 'sine'),
  unload: n => { for (let i = 0; i < n; i++) setTimeout(() => tone(880 + i * 110, 0.12, 0.04, 'sine'), i * 70); },
  wave: () => { tone(196, 0.5, 0.06, 'triangle', 20); setTimeout(() => tone(247, 0.6, 0.05, 'triangle'), 180); },
  clear: () => tone(520 + Math.random() * 120, 0.06, 0.025, 'sine', -80),
  split: () => { tone(420, 0.08, 0.035, 'square', 200); noise(0.08, 0.03, 1800); },
  strip: () => tone(1200, 0.07, 0.025, 'sine', -400),
  bind: () => noise(0.05, 0.03, 2400),
  leak: () => tone(90, 0.35, 0.08, 'sine', -20),
  infect: () => tone(300, 0.4, 0.04, 'sine', -120),
  cleanse: () => { tone(660, 0.2, 0.04, 'sine'); setTimeout(() => tone(990, 0.3, 0.035, 'sine'), 90); },
  scar: () => tone(110, 0.6, 0.06, 'triangle', -30),
  knit: () => [330, 392, 494].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.04, 'sine'), i * 90)),
  guide: () => { tone(784, 0.12, 0.035, 'sine'); setTimeout(() => tone(1047, 0.2, 0.03, 'sine'), 100); },
  won: () => [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, 0.6, 0.05, 'sine'), i * 160)),
  lost: () => [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.7, 0.05, 'triangle'), i * 220)),
  button: () => tone(600, 0.07, 0.04),
};

// ---------------------------------------------------------------- lab and options
const labRec = lab('defence', { lang });
const rec = home(labRec, { slug: 'defence' });
hubLink('#menu > div', { lang });
siteMark('#menu > div', { lang });
siteMark('#end > div', { lang });
// 0.6.1: the Shield's unlock rule for new runs (NOTES.md, round 8, for the trial behind this default).
const SHIELD_DEFAULT = 'one';
const opts = settings('defence', {
  hints: { values: ['on', 'off'], def: 'on' },
  speed: { values: ['1', '1.4', '2'], def: '1' },
  buy: { values: ['preview', 'direct'], def: 'preview' },   // a first tap shows what a pool does, a second places it
  names: { values: ['on', 'off'], def: 'on' },              // names on the cards during play
  retry: { values: ['on', 'off'], def: 'on' },              // a lost wave can be tried again in the campaign
  story: { values: ['on', 'off'], def: 'on' },
  training: { values: ['auto', 'on', 'off'], def: 'auto' },
  shield: { values: SHIELD_RULES, def: SHIELD_DEFAULT },     // 0.6.1: when the Shield unlocks (a new run keeps its rule)
  nudge: { values: ['on', 'off'], def: 'on' },               // 0.6.1: light an empty spot after a quiet stretch
}, { rec: labRec });
const hintsOn = () => opts.get('hints') === 'on';
const speed = () => Number(opts.get('speed')) || 1;
const twoTap = () => opts.get('buy') !== 'direct';
const named = text => opts.get('names') === 'off' ? '' : text;
// Keep the notice and its switch together above the optional settings. The pause card has the switch too.
rec.notice($('menuLab')); rec.toggle($('menuLab'));
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- canvas and layout
const canvas = $('c'), g = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1, V = null, safe = { t: 0, b: 0 };
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;top:env(safe-area-inset-top);bottom:env(safe-area-inset-bottom);pointer-events:none;visibility:hidden';
document.body.append(probe);
const TRAY_W = 124, CARD_H = 74, sideways = matchMedia('(min-aspect-ratio: 6/5)');
const TRAINING_H = 110;
let introSpace = 0, trainingSpace = 0;
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const cs = getComputedStyle(probe); safe = { t: parseFloat(cs.top) || 0, b: parseFloat(cs.bottom) || 0 };
  layoutField();
  lastCard = '';
}
function layoutField() {
  const top = 52 + safe.t + 2, side = sideways.matches;
  document.body.classList.toggle('side', side);
  // Wide screens (landscape phones, desktops) put the tray in a column on the right, so the field keeps its height.
  const start = top + (side ? 0 : Math.max(introSpace, trainingSpace));
  const box = side ? { x: 6, y: top, w: W - 12 - TRAY_W, h: H - top - safe.b - 6 } : { x: 6, y: start, w: W - 12, h: Math.max(80, H - start - 96 - safe.b) };
  V = art.view(W, H, box);
  // The card: beside the field where there is room, else across its top; a tall screen moves the field down to make
  // room, so the card covers as little of the field as the screen allows.
  const card = $('card').style, room = V.ox - 14;
  if (side && room >= 170) { card.left = '8px'; card.right = 'auto'; card.width = `${Math.min(room, 300)}px`; card.top = `${top + 4}px`; }
  else {
    const spare = box.h - V.h, width = Math.min(W - 16, Math.max(V.w, 300)); V.oy = box.y + (introSpace || trainingSpace ? 0 : Math.min(spare, CARD_H));
    card.left = `${Math.max(8, Math.min(W - 8 - width, V.ox + V.w / 2 - width / 2))}px`; card.right = 'auto'; card.width = `${width}px`; card.top = `${top}px`;
  }
  $('toast').style.bottom = `${side ? 14 + safe.b : 104 + safe.b}px`;
  $('guardNotice').style.bottom = `${side ? 50 + safe.b : 200 + safe.b}px`;
  $('trainingNote').style.top = `${top}px`;
}
addEventListener('resize', resize);
const toWorld = (x, y) => ({ x: (x - V.ox) / V.s, y: (y - V.oy) / V.s });
const toScreen = (x, y) => ({ x: Math.round(V.ox + x * V.s), y: Math.round(V.oy + y * V.s) });

// ---------------------------------------------------------------- play state
let screen = 'menu', paused = false, sel = null, acc = 0, last = now(), sparks = [], firstOpenAt = null, playAt = null, lastClear = 0, frames = 0;
let pending = null;   // a choice shown but not yet paid for: { t: 'open', kind } or { t: 'grow', br }; 0.3.3: { t: 'change' }
                      // (the pool's other kinds and Sell are shown), { t: 'swap', kind }, { t: 'sell' }
const changing = () => ['change', 'swap', 'sell'].includes(pending?.t);
let inspect = null;   // what a held finger asked about: { what, card, x, y, r, fid, until }
let press = null;     // a finger down on the field: { id, x, y, t0 }
let aimed = false, toastUntil = 0, gained = [], lastSite = 'gut', mapSel = null;
const SIGNAL_HOLD_MS = 800, INSPECT_MS = 450, INSPECT_SHOW_MS = 4500;
let hold = null; // a signal being held: { n, pointerId, t0 }
const playing = () => screen === 'play' && !paused && s && !done(s);
const site = () => siteFor(s);
const tear = () => !s.opts.noTears && site().tear;
const pump = () => { for (const e of s.ev) handle(e); s.ev.length = 0; lastHud = ''; };
// What to tap now (0.3.1), worked out twice a second: the first pool while the first wave waits for it; after that,
// what the board has no answer for (explain.need). The spot beats on the field and the status line says why.
let wantAt = -99, wantNow = null;
function want() {
  if (!s || done(s) || !hintsOn()) return null;
  if (Math.abs(s.tick - wantAt) < 10) return wantNow;
  wantAt = s.tick;
  if (!s.pools.some(Boolean)) {
    const foe = nextWave(s)?.[0]?.k ?? 'bac', film = explain.filmNeed(s);
    wantNow = film ? { ...film, first: true } : explain.tearNeed(s) ?? { n: site().crossing[1], first: true, why: foe, kind: explain.answers(foe, s.site)[0] ?? 'rush' };
  }
  else wantNow = explain.need(s);
  return wantNow;
}
const previewWarning = w => w && !w.first && !w.later && nextWave(s)?.some(e => e.k === w.why) ? w.why : null;
// The signal is taught by doing (0.3.3; the rule is explain.guide). One pool is ringed and a card says what a signal
// does and costs. On the first place the game holds still while that card is up, for at most GUIDE_HOLD seconds in a
// run, so the lesson cannot be missed and cannot trap anyone. The first signal burns nothing (sim: opts.teach).
const GUIDE_HOLD = 20;
let guideHeld = 0;
const teachPool = () => !training && opts.get('training') !== 'off' && hintsOn() ? explain.guide(s) : null;
const guided = () => !!s && s.site === 'gut' && !s.opts.classic && !s.opts.noGuide && guideHeld < GUIDE_HOLD && teachPool() !== null && (sel === null || sel === teachPool()); // held only while the lesson card or the taught pool is what the player sees
let training = null, trainingOwner = null, lesson = null, trainingMs = 0;
let trainingTarget = null, trainingText = '', previewRead = false;
const trainingWanted = () => opts.get('training') === 'on' || (opts.get('training') === 'auto' && !camp.held(C, 'gut'));
const trainingActive = () => !!training && !training.skipped && trainingWanted();

function prepareTraining(fresh) {
  if (trainingOwner === s && !fresh) return;
  trainingOwner = s;
  const eligible = s.site === 'gut' && !s.opts.classic && !wildRun(s);
  const saved = fresh ? null : readJson(TRAINING_RUN, null);
  const matching = saved?.seed === s.seed && (saved.status === 'active' || saved.status === 'skipped');
  training = eligible && (fresh || matching) ? createTraining() : null;
  if (matching && saved.status === 'skipped') training?.skip();
  if (training && fresh) writeJson(TRAINING_RUN, { seed: s.seed, status: 'active' });
  lesson = null; trainingMs = 0; previewRead = false; trainingLogged = false; trainingFinished = false;
  trainingSpace = trainingActive() ? TRAINING_H : 0;
  introSpace = 0;
  layoutField();
}

function updateTraining() {
  // A Grow preview is still awaiting confirmation. Keep the lesson on that pool
  // across its timeout or a wave change, without stopping the simulation.
  if (trainingActive() && pending?.t === 'grow' && lesson?.action?.t === 'grow'
      && sel === lesson.action.n && canGrow(s, sel)) return;
  lesson = trainingActive() ? training.prompt(s, trainingMs) : null;
  if (trainingActive() && training.gathered && !trainingLogged) {
    trainingLogged = true;
    rec.event('training_step', { step: 'gather', ...training.gathered });
  }
  if (trainingActive() && training.finished && !trainingFinished) {
    trainingFinished = true;
    if (read(TRAINING_DONE) !== '1') write(TRAINING_DONE, '1');
    rec.event('training_done', { wave: s.wave });
  }
}
let trainingLogged = false, trainingFinished = false;

function trainingLabels() {
  const a = lesson?.action;
  if (a?.t !== 'preview') previewRead = false;
  let kind = a?.kind ? t('open_' + a.kind) : '';
  let target = null, point = null, key = lesson?.key, cost = lesson?.cost;
  if (lesson && pending?.t === 'open' && sel !== null && !s.pools[sel]) {
    kind = t('open_' + pending.kind);
    target = 'p_' + pending.kind;
    cost = COST[pending.kind] - s.prot;
    key = cost > 0 ? 'open_short' : 'open_again';
  } else if (a?.t === 'open' || a?.t === 'grow' || a?.t === 'signal' || a?.t === 'swap') {
    if (sel !== a.n) {
      point = site().niches[a.n];
      key = a.t === 'open' ? 'spot' : `select_${a.t}`;
    } else if (a.t === 'open') {
      target = 'p_' + a.kind; key = twoTap() ? 'open_preview' : 'open';
    } else if (a.t === 'grow') {
      target = changing() ? 'p_swap' : a.br === 'b' ? 'p_growb' : 'p_grow';
      key = changing() ? 'close_change' : pending?.t === 'grow' && pending.br === (a.br ?? 'a') ? 'grow_again' : key;
    } else if (a.t === 'swap') {
      target = changing() ? 'p_' + a.kind : 'p_swap'; key = changing() ? 'swap' : 'change';
    } else {
      target = changing() ? 'p_swap' : 'p_signal';
      key = changing() ? 'signal_back' : 'signal';
    }
  } else if (a?.t === 'call') {
    if (sel !== null) { point = site().niches[sel]; key = 'call_clear'; }
    else if (mendAt() !== null) key = 'call_clear_card';
    else { target = 'status'; key = callArmed() ? 'call_again' : 'call'; }
  } else if (a?.t === 'preview') {
    target = 'wavePreview'; key = previewRead ? 'preview_read' : 'preview';
  } else if (a?.t === 'aim' || a?.t === 'guard') {
    point = [a.x, a.y];
    if (a.t === 'guard') { target = changing() ? 'p_swap' : 'guard'; if (changing()) key = 'close_change'; }
  } else if (lesson?.n != null) point = site().niches[lesson.n];
  else if (lesson?.x != null) point = [lesson.x, lesson.y];
  if (target !== trainingTarget) {
    if (trainingTarget) $(trainingTarget).classList.remove('trainingTarget');
    if (target) $(target).classList.add('trainingTarget');
    trainingTarget = target;
  }
  const note = $('trainingNote');
  note.hidden = !lesson; document.body.classList.toggle('training', !!lesson);
  const preview = $('wavePreview');
  preview.hidden = a?.t !== 'preview';
  if (!preview.hidden) preview.textContent = t(previewRead ? 'storyNext' : 'training_preview_button');
  const list = previewRead && a?.t === 'preview' ? Object.entries(explain.ahead(s, 1).reduce((kinds, foe) => {
    kinds[foe.k] = (kinds[foe.k] ?? 0) + foe.n; return kinds;
  }, {})).map(([k, n]) => `${n} ${t('k_' + k)}`).join(' · ') : '';
  const text = key ? t('training_' + key, { kind, list, n: GUARD.secs, bonus: callBonus(s), cost, growth: a?.t === 'grow' ? facts(explain.growth(s.pools[a.n].kind, s.pools[a.n].lv, a.br ?? 'a')) : '' }) : '';
  if (text !== trainingText) { trainingText = text; $('trainingText').textContent = text; }
  trainingPoint = point;
}
let trainingPoint = null;

$('trainingSkip').addEventListener('click', () => {
  if (!trainingActive()) return;
  training.skip(); lesson = null; previewRead = false;
  writeJson(TRAINING_RUN, { seed: s.seed, status: 'skipped' });
  rec.event('training_skip', { wave: s.wave });
  trainingLabels(); lastCard = ''; lastHud = '';
});
$('wavePreview').addEventListener('click', () => {
  if (!trainingActive() || lesson?.action?.t !== 'preview') return;
  if (previewRead) { training.input('preview'); previewRead = false; updateTraining(); }
  else previewRead = true;
  trainingLabels();
});
// A full board, every pool at full size, and protein lying idle: the status line says what it can still buy.
const SPARE = 10;
// fix round (cold play 7): with a full grown board, spare protein has one more use on every place but the last: unspent,
// it goes ahead when the place is held (campaign.sendOf). The line counts it live, so that banking is a choice one can see.
const spareSay = () => { const next = wildRun(s) ? null : ORDER[ORDER.indexOf(s.site) + 1], n = camp.sendOf(s.prot); return !next ? t('spare') : t(n >= camp.SEND.cap ? 'spareBankFull' : 'spareBank', { n, cap: camp.SEND.cap, per: camp.SEND.per, next: t('site_' + next) }); };
const spare = () => !!s && !done(s) && hintsOn() && s.prot >= SPARE && s.pools.every(p => p && p.lv >= 2) && canSell(s, 0);
// Said once in a visit, where the thing first appears.
const saidOnce = new Set();
const once = (key, text) => { if (saidOnce.has(key) || !hintsOn()) return; saidOnce.add(key); toast(text, 5200); };
// Protein lies outside the collector's ring and the ring has never been moved: the one thing about it worth teaching.
const strayDrop = () => hintsOn() && !aimed && s.wave >= 1 ? s.drops.find(d => d.age > 2 * TPS && d.age < 1e9 && Math.hypot(d.x - s.col.ax, d.y - s.col.ay) > ringOf(s)) ?? null : null;

function beginRun(id = camp.nextSite(C), wild = false) {
  if (resetPending()) { refreshRun(); return; }
  if (wild && !camp.held(C, id)) return;
  if (!wild && !camp.open(C, id)) id = camp.nextSite(C);
  s = newRun((Date.now() ^ (Math.random() * 1e9)) >>> 0, { traits: camp.chosen(C), supply: camp.supplyFor(C, id), ...(camp.sentFor(C, id) ? { sent: camp.sentFor(C, id) } : {}), ...(wild ? { wild: true } : C.seen.signal ? {} : { teach: true }), shield: opts.get('shield') }, id);
  runRefused = false; // the player starts new: this is the one write over a refused run
  storeCamp(); dropOld(); writeCheckpoint(s); prepareTraining(true);
  const opening = !wild && story.shouldOpen(C, openingSeen ? '1' : read(story.OPENING_KEY), opts.get('story'));
  if (opening) { openingSeen = true; write(story.OPENING_KEY, '1'); }
  if (!wild && opts.get('story') === 'on') {
    playStory([...(opening ? story.opening() : []), ...story.before(id)], () => { if (ownsCheckpoint()) enterPlay(true); else refreshRun(); });
  } else enterPlay(true);
}
// Starting a run where another one waits (here or in another tab) asks for a second tap on the same button and says
// which run would end. A lost run on its end card is not a waiting run.
let armed = null;
function mayReplace(button, sayIn, challenge = null, restart = false) {
  const raw = read(camp.CAMPAIGN_KEY);
  campRefused = stored(raw) && !camp.loadRaw(raw);
  const reset = restart || campRefused;
  const same = armed && armed.button === button && performance.now() < armed.until;
  if (reset && !(same && armed.camp && armed.raw === raw)) {
    armed = { button, camp: true, raw, until: performance.now() + 8000 };
    const message = t(campRefused ? 'campOver' : 'campaignAgainAsk');
    if (sayIn) { sayIn.textContent = message; sayIn.hidden = false; }
    say(message); fx('ask', voice.refuse, () => bump(button)); return false;
  }
  if (reset) challenge = null;
  const waitingNow = read(RUN_KEY), oldNow = read(SAVE_KEY);
  const current = waitingNow === checkpoint && oldNow === oldSeen && s ? s : sound1(loadRun(waitingNow));
  const live = current && !done(current) ? current : null;
  const namedRun = same && armed.run && armed.waitingNow === waitingNow && armed.oldNow === oldNow;
  if (restart || (!live && !challenge) || (namedRun && armed.challenge === challenge)) {
    if (reset && resetCampaign(raw)) {
      rec.event('camp_over', {});
      armed = null; if (sayIn) sayIn.hidden = true;
      beginRun(); return false;
    }
    if (restart) { sayIn.textContent = t('campaignAgainBlocked'); say(t('campaignAgainBlocked')); return false; }
    armed = null; if (sayIn) sayIn.hidden = true; return true;
  }
  armed = { button, run: true, camp: reset, raw, challenge, waitingNow, oldNow, until: performance.now() + (challenge ? 20000 : 8000) };
  const message = [
    live ? t(wildRun(live) ? 'endRunWild' : 'endRun', { site: t('site_' + live.site), n: Math.max(1, live.wave) }) : '',
    challenge ? [t('wildRule_' + challenge), t('wildSafe'), t('wildAsk')].join(' ') : '',
  ].filter(Boolean).join(' ');
  if (sayIn) {
    sayIn.textContent = message; sayIn.hidden = false;
    if (challenge) sayIn.scrollIntoView?.({ block: 'nearest' });
  }
  say(message); fx('ask', voice.refuse, () => bump(button));
  return false;
}
function enterPlay(fresh) {
  snd.unlock?.(); snd.release?.();
  sel = null; pending = null; inspect = null; press = null; acc = 0; paused = false; playAt ??= performance.now(); lastSite = s.site; guideHeld = 0; if (fresh) retryTip = null;
  wantAt = -99; wantNow = null;
  const here = site();
  if (trainingOwner !== s) prepareTraining(false);
  $('mem').replaceChildren(...here.foes.filter(k => !s.opts.classic || ['bac', 'vir', 'fun'].includes(k)).map(k => { const c = pic(k, 20); c.id = 'm_' + k; return c; }));
  if (camp.see(C, ['col', 'tissue', ...(here.rule === 'breath' ? ['breath'] : []), ...(tear() ? ['tear'] : [])])) storeCamp();
  show('play'); ringAt = null;
  guardMoment = null; fieldMoment = null; guardExplained = false; guardCueUntil = 0;
  quietFrom = s.tick; idle = { quiet: 0, empty: 0, emptyRun: 0, nudges: 0 }; nudgeNow = null;
  updateTraining(); trainingLabels();
  // 0.3.2: each place says its own tissue as its own, so a smaller number does not read as damage carried over
  if (fresh && !s.opts.classic) toast(wildRun(s) ? t('wildRule_' + s.site) : t('ownTissue', { site: t('site_' + s.site), n: here.vit }));
  rec.start({ ...opts.snapshot(), v: VERSION, seed: s.seed, wave: s.wave, fresh: !!fresh, lang: lang(), site: s.site, traits: (s.opts.traits ?? []).join('+'), supply: s.opts.supply ?? 0, sent: s.opts.sent ?? 0, classic: !!s.opts.classic, wild: wildRun(s), retries: s.stats.retries ?? 0, shieldRule: shieldRule(s) });
  fx('enter', fresh ? voice.wave : voice.button, () => bump('#statusLine'));
}

// The field guide fills as things are met; the first meeting of each is said once.
function meet(keys, quiet = false) {
  const fresh = keys.filter(k => camp.GUIDE.includes(k) && !C.seen[k]);
  if (!fresh.length || !camp.see(C, fresh)) return;
  storeCamp();
  if (!quiet) { toast(t('newGuide', { name: t('g_' + fresh[0]) })); fx('guide', voice.guide, null); }
}
function toast(text, ms = 2800) { const e = $('toast'); e.textContent = text; e.hidden = false; toastUntil = performance.now() + ms; say(text); }
let guardNoticeUntil = 0;
function showGuardNotice(key, vars, ms = 3600) {
  const note = $('guardNotice'); note.textContent = t(key, vars); note.hidden = false;
  guardNoticeUntil = performance.now() + ms; say(note.textContent);
}
let guardMoment = null, fieldMoment = null, guardExplained = false, guardTaught = false;
// 0.6.1 idle measure (the run record's idleQuiet, idleEmpty, nudges) and the nudge. Game seconds after wave 1 began:
// the longest stretch without an action, and the longest with an empty spot and protein for a pool but no action.
// The same measure as shield.mjs `idle`, so lab records and bots can be compared. Session only, not saved.
let quietFrom = 0, idle = { quiet: 0, empty: 0, emptyRun: 0, nudges: 0 }, nudgeNow = null;
const ACTS = new Set(['open', 'grow', 'swap', 'sell', 'signal', 'mend', 'guard', 'call']);
function idleTick() {
  if (s.wave < 1 || done(s)) { quietFrom = s.tick; return; }
  idle.quiet = Math.max(idle.quiet, (s.tick - quietFrom) / TPS);
  const cheapest = Math.min(...site().kinds.map(k => COST[k]));
  if (s.pools.some(p => !p) && s.prot >= cheapest) idle.empty = Math.max(idle.empty, ++idle.emptyRun / TPS); else idle.emptyRun = 0;
  const n = opts.get('nudge') === 'on' && !lesson && !trainingActive() ? explain.nudgeSpot(s, (s.tick - quietFrom) / TPS) : null;
  if (n !== null && n !== nudgeNow) { idle.nudges++; rec.event('nudge', { n, wave: s.wave, quiet: Math.round((s.tick - quietFrom) / TPS) }); }
  nudgeNow = n;
}
let guardCueUntil = 0;

function handle(e) {
  const at = (x, y, col, r0 = 4, r1 = 18, life = 0.5, style) => { if (!reduced) sparks.push({ x, y, col, r0, r1, life, style, t0: now() }); };
  const spot = n => site().niches[n];
  if (ACTS.has(e.e)) { quietFrom = s.tick; idle.emptyRun = 0; nudgeNow = null; }
  switch (e.e) {
    case 'open': { const [x, y] = spot(e.n); fx('open', () => voice.open(e.kind), () => { at(x, y, art.C[e.kind], 10, 40, 0.7); bump('#prot'); }); rec.event('open', { n: e.n, kind: e.kind, wave: s.wave, t: s.tick }); if (firstOpenAt === null) firstOpenAt = performance.now(); help.done(); meet([e.kind], true); break; }
    case 'grow': {
      const [x, y] = spot(e.n); fx('grow', () => voice.grow(e.lv), () => { at(x, y, '#ffd98a', 20, 70, 0.8); bump('#prot'); });
      rec.event('grow', { n: e.n, lv: e.lv, wave: s.wave, t: s.tick });
      if (e.lv === 2 && branching(s) && e.kind !== 'help') { rec.event('branch', { n: e.n, kind: e.kind, br: e.br, wave: s.wave }); meet(['branch'], true); }
      break;
    }
    case 'signal': { const [x, y] = spot(e.n); fx('signal', voice.signal, () => { at(x, y, '#ff6a3a', 10, SIGNAL.r, 1.2); bump('#vit'); }); rec.event('signal', { n: e.n, wave: s.wave, t: s.tick }); meet(['signal']); break; }
    case 'aid': toast(t('aid', { n: e.n })); fx('unload', () => voice.unload(1), () => bump('#prot')); rec.event('aid', { n: e.n, wave: s.wave }); break;
    // 0.3.3: a refusal for want of protein says what the thing costs and how much is missing
    case 'refuse': fx('refuse', voice.refuse, () => shakeTray()); if (e.why === 'protein' && e.need > 0) toast(t('short', { need: e.need, have: s.prot, miss: e.need - s.prot })); break;
    case 'sell': { const [x, y] = spot(e.n); fx('sell', () => voice.unload(2), () => { at(x, y, art.C.drop, 24, 6, 0.5); bump('#prot'); }); toast(t('sold', { n: e.back })); rec.event('sell', { n: e.n, kind: e.kind, back: e.back, wave: s.wave, t: s.tick }); break; }
    case 'swap': { const [x, y] = spot(e.n); fx('swap', () => voice.open(e.kind), () => { at(x, y, art.C[e.kind], 10, 40, 0.7); bump('#prot'); }); toast(t('swapped', { kind: t('open_' + e.kind) })); rec.event('swap', { n: e.n, kind: e.kind, from: e.from, cost: e.cost, wave: s.wave, t: s.tick }); meet([e.kind], true); break; }
    case 'pick': fx('pick', () => voice.pick(e.carry), () => at(s.col.x, s.col.y, art.C.drop, 4, 14, 0.35)); break;
    case 'unload': fx('unload', () => voice.unload(e.n), () => { bump('#prot'); at(s.col.x, s.col.y, art.C.home, 8, 30, 0.6); }); break;
    case 'wave': {
      fieldMoment = { kind: 'wave', text: t('say_wave', { n: e.wave }), at: now() };
      callArm = -1; retryTip = null; fx('wave', voice.wave, () => bump('#waveHud')); say(t('say_wave', { n: e.wave })); store(); rec.event('wave', { wave: e.wave, vit: +s.vit.toFixed(2), prot: s.prot });
      meet([...new Set(s.queue.map(q => q.k))].filter(k => k !== 'bac' || e.wave === 1));
      break;
    }
    case 'calm': {
      store();
      // a gap that sends nothing more: the wound has knitted there
      const cl = explain.closing(s);
      const patch = hintsOn() ? filmsOf(s).findIndex((f, i) => f.from === s.wave && f.from > 0 && !s.films?.[i]?.up && !peelers(s, i).length) : -1;
      if (cl?.shut.length) { toast(t('knitNow', { side: t('gap_' + cl.shut[0].side) }) + (cl.idle.length ? ' ' + t('knitIdle', { n: cl.idle.length }) : ''), 6500); fx('knit', voice.knit, null); meet(['knit'], true); }
      else if (patch >= 0) toast(t('filmSoon', { n: patch + 1, g: FILM.grow }), 6500);
      else if (cl?.soon.length && hintsOn()) toast(t('knitSoon', { side: t('gap_' + cl.soon[0].side), n: s.wave + 1 }) + (cl.idle.length ? ' ' + t('knitIdle', { n: cl.idle.length }) : ''), 6500); // one wave ahead
      break;
    }
    case 'peel': toast(t('filmPeeled'), 5000); fx('peel', voice.knit, null); at(filmsOf(s)[e.i].x, filmsOf(s)[e.i].y, '#f4eec4', 10, 40, 0.7); meet(['film'], true); break;
    case 'film': toast(t('filmFormed'), 6500); break;
    case 'tear': fx('tear', voice.strip, () => at(e.x, e.y, art.C.tear, 6, 24, 0.45)); once('tear', t('tearSwept')); break;
    case 'clear': if (now() - lastClear > 0.08) { lastClear = now(); fx('clear', e.split ? voice.split : voice.clear, null); } at(e.x, e.y, e.split ? art.C.clu : '#ffffff', 3, e.split ? 26 : 14, 0.4, 'eat'); if (s.stats.cleared === 6) meet(['memory']); break;
    case 'bind': at(e.x, e.y, art.C.rush, 2, e.net ? 22 : 10, 0.3, 'hit'); if (now() - lastClear > 0.06) { lastClear = now(); fx('bind', voice.bind, null); } break;
    case 'strip': at(e.x, e.y, art.C.coat, 6, 22, 0.45); fx('strip', voice.strip, null); break;
    case 'mark': if (e.cloud) at(e.x, e.y, art.C.mark, 6, 28, 0.4); break;
    case 'leak': fx('leak', voice.leak, () => { bump('#vit'); if (!reduced) flash = now(); }); if (!s.opts.classic) once('vessel', t('tellVessel')); break;
    case 'guard': fx('guard', voice.select, () => bump('#prot')); rec.event('guard', { wave: s.wave, cost: e.cost }); break;
    case 'guarded': guardMoment = { kind: 'block', x: e.x, text: t('guardBlockWord'), at: now() }; fx('guarded', voice.cleanse, null); showGuardNotice('guardSaved'); rec.event('guarded', { wave: s.wave, kind: e.k }); break;
    case 'guardExpired': guardMoment = { kind: 'expire', at: now() }; showGuardNotice('guardExpired'); break;
    case 'call': fx('call', voice.wave, () => { bump('#prot'); bump('#statusLine'); }); rec.event('call', { wave: s.wave, bonus: e.bonus, over: e.over ? 1 : 0 }); break;
    case 'infect': fx('infect', voice.infect, null); say(t('say_infect')); once('infect', t('tellInfect')); break;
    case 'cleanse': fx('cleanse', voice.cleanse, () => { const h = s.hosts[e.h]; at(h.x, h.y, '#ffffff', 10, 30, 0.6, 'eat'); }); say(t('say_cleanse')); break;
    case 'mend': fx('mend', voice.cleanse, () => { const h = s.hosts[e.h]; at(h.x, h.y, '#ffe9c8', 12, 34, 0.7); }); toast(t(e.gain <= 0 ? 'mendedSay0' : e.now ? 'mendedSay' : 'mendedLater', { g: loose(e.gain), n: mendCost(s) })); rec.event('mend', { wave: s.wave, cost: e.cost, gain: e.gain, scar: e.scar, n: s.stats.mends }); break;
    case 'mended': fx('mended', voice.cleanse, () => bump('#vit')); toast(t('mendedBack', { n: loose(e.n) })); break;
    // fix round (cold play 2): the mend tip comes with the first scar that can be mended, and says what a scar gives against a healthy cell at the same price
    case 'scar': fx('scar', voice.scar, () => bump('#vit')); if (mendable(s, e.h) && !saidOnce.has('mend') && hintsOn()) { saidOnce.add('mend'); saidOnce.add('scar'); toast(t('tellMendScar', { n: SCAR_COST, c: mendCost(s), g: loose(mendGain(s, e.h)), one: MEND.gain }), 8000); } else once('scar', t('tellScar', { n: SCAR_COST })); break;
    case 'won': case 'lost': finish(); break;
  }
}
let flash = -9;
const say = text => { $('say').textContent = text; };
// Numbers in the player's language (Turkish writes %59 and 5,0).
const num = (x, d = 0) => new Intl.NumberFormat(lang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
const loose = x => new Intl.NumberFormat(lang(), { maximumFractionDigits: 2 }).format(x);
const pct = x => new Intl.NumberFormat(lang(), { style: 'percent' }).format(x);
function shakeTray() { for (const b of document.querySelectorAll('.pick')) if (!b.hidden) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }

let advice = [], newTraits = [], retryTip = null, sentWas = 0; const told = {};
const adviceLine = (a, siteId = s?.site) => { const key = a.key === 'sold_back' && siteId && explain.closures(siteId).length ? 'sold_back_shut' : a.key; const text = a.foe ? t('adv_' + key, { n: num(Math.round(a.n)), foe: t('k_' + a.foe), kind: t('open_' + a.kind), side: a.side ? t('side_' + a.side) : '' }) : t('adv_' + key, { n: num(Math.round(a.n)) }); return text.charAt(0).toLocaleUpperCase(lang()) + text.slice(1); };
function finish() {
  if (resetPending()) return;
  const r = result(s);
  camp.rememberChallenge(r, read, write);
  // what this place's losses were already told is not told again; a second loss gets the concrete line first
  advice = explain.advise(explain.sinceTry(r), told[r.site] ?? []); if (r.lost) told[r.site] = [...(told[r.site] ?? []), ...advice.map(a => a.key)];
  prefs.runs++;
  if (r.won && !r.wild) { prefs.wins++; prefs.best = Math.max(prefs.best, r.kept); }
  storePrefs();
  const before = camp.TRAITS.filter(tr => camp.traitOpen(C, tr));
  sentWas = camp.sentBy(C, r.site); gained = camp.record(C, r); storeCamp(); // storeCamp joins what another tab earned meanwhile
  newTraits = camp.TRAITS.filter(tr => camp.traitOpen(C, tr) && !before.includes(tr));
  for (const m of gained) rec.event('mark', { site: r.site, mark: m === 'third' ? site().third : m });
  if (r.won && !r.wild && ORDER[ORDER.indexOf(r.site) + 1]) rec.event('sent', { site: r.site, n: camp.sendOf(r.prot), unspent: Math.floor(r.prot) });
  const { pools, ...flat } = r;
  rec.end(r.won ? 'won' : 'lost', { ...flat, v: VERSION, marks: camp.MARKS.filter(m => r.marks[m]).length, gained: gained.length, advice: advice.map(a => a.key).join('+'), seed: s.seed, shieldRule: shieldRule(s), idleQuiet: Math.round(idle.quiet), idleEmpty: Math.round(idle.empty), nudges: idle.nudges, seconds: Math.round(r.seconds), played: Math.round((performance.now() - (playAt ?? loadAt)) / 1000) });
  // a lost run that still has its second chance stays stored (phase lost), so a reload on the end card keeps the offer
  if (canRetry(s) && opts.get('retry') === 'on' && ownsCheckpoint()) writeCheckpoint(s); else forget();
  fx(r.won ? 'won' : 'lost', r.won ? voice.won : voice.lost, null);
  say(t(r.won ? 'say_won' : 'say_lost'));
  fieldMoment = { kind: r.won ? 'won' : 'lost', text: t(r.won ? 'say_won' : 'say_lost'), at: now() };
  endCard(r);
  const completed = s;
  // the end card comes up only over the play screen: a player who left for the menu in that moment is not pulled back
  setTimeout(() => { if (s === completed && screen === 'play') showResult(r); }, reduced ? 0 : 900);
}
const endKeys = resultCard('end', () => screen === 'end' ? ['endNext', 'endRetry', 'endAgain'].map($).find(b => !b.hidden) : null, { title: ['endTitle'], text: ['endStory', 'endSub'] });
function showResult(r) {
  const card = () => { show('end'); endKeys.shown(); };
  if (opts.get('story') === 'on' && !r.wild && !s.opts.classic) {
    playStory(story.after(r.site, r.won, r.won && camp.allHeld(C) && (r.site === ORDER.at(-1) || gained.includes('held'))), card);
  } else card();
}
const markName = (id, m) => t('mk_' + (m === 'third' ? SITES[id].third : m));
const markHow = (id, m) => t('mkd_' + (m === 'third' ? SITES[id].third : m), { n: TEARS.clear });
// The end card: the story's one line, the marks, where the tissue went and what would have stopped it.
function endCard(r) {
  const name = t('site_' + r.site), i = ORDER.indexOf(r.site), next = r.wild ? null : ORDER[i + 1];
  const complete = r.won && !r.wild && i === ORDER.length - 1 && camp.allHeld(C);
  $('endTitle').textContent = t(r.wild ? (r.won ? 'wildWon' : 'wildLost') : r.won ? 'won' : 'lost', { site: name });
  $('endStory').textContent = complete ? t('campaignEnd') : r.wild ? t('wildRule_' + r.site) : t(`st_${r.site}_${r.won ? 'won' : 'lost'}`);
  $('endMarks').replaceChildren(...(r.wild ? ['wild'] : camp.MARKS).map(m => {
    const got = r.won && r.marks[m], fresh = gained.includes(m);
    const icon = m === 'wild' ? (got ? 'wild_on' : 'wild_off') : got ? 'mark_on' : 'mark_off';
    return el('span', `mark${got ? ' got' : ''}${fresh ? ' new' : ''}`, null, [pic(icon, 26), el('b', null, markName(r.site, m)), el('i', null, fresh ? t('newMark') : markHow(r.site, m))]);
  }));
  // 0.3.3 fix: a second chance shows its own tally (explain.sinceTry: counted from where that try began), and the card
  // never says the chance is "used" beside a button that offers it again
  const again = canRetry(s) && opts.get('retry') === 'on', hope = again && hopeless(s), at = hope ? retryAt(s) : null, tr = explain.sinceTry(r), tried = !!r.from;
  $('endSub').textContent = [
    complete ? t('campaignResult', { places: ORDER.length, n: camp.marksTotal(C), of: ORDER.length * camp.MARKS.length }) : '',
    r.won ? '' : t('lostAt', { n: r.wave, of: r.waves }),
    r.guardSaved > 0 || s.guard ? t('guardSummary', { n: r.guardSaved }) : '',
    r.retries ? t(again && !hope ? 'retriedSoFar' : 'usedRetry', { n: r.retries }) : '',
  ].filter(Boolean).join(' ');
  const lost = explain.losses(tr);
  $('endWent').replaceChildren(...(lost.length ? [el('b', null, t(tried ? 'wentTry' : 'went')), ...lost.map(x => el('span', 'loss', null, [pic(x.what === 'scar' ? 'tissue' : x.what === 'burn' ? 'signal' : x.what, 22),
    el('span', null, x.what === 'scar' ? t('whyScar', { n: num(x.n) }) : x.what === 'burn' ? t('whyBurn', { n: loose(tr.burned) }) : t('whyLeak', { what: t('k_' + x.what), n: num(x.n) }))]))] : []));
  $('endAdvice').replaceChildren(...advice.map(a => el('p', null, adviceLine(a))));
  const m = Math.floor(tr.seconds / 60), sec = Math.round(tr.seconds % 60);
  // the share is the share of the numbers shown: 30 of 32 is 94%
  const kept = explain.keptOf(r), left = kept.a, rows = [...(tried ? [['tryFrom', t('tryFromTo', { a: Math.ceil(tr.tissue - 1e-9), b: left })]] : []), ['kept', t('keptOf', { a: kept.a, b: kept.b, p: pct(kept.p) })], ...(tr.mends > 0 || tr.mended > 0 ? [['mendedRow', t('mendedOf', { n: loose(tr.mended), m: tr.mends })]] : []), ['signalsRow', t('signalsCost', { n: tr.signals, b: loose(tr.burned) })], ...(r.swept != null ? [['sweptRow', num(r.swept)]] : []), ['gathered', num(tr.gathered)], ['time', t('minutes', { m, s: sec })]];
  $('results').replaceChildren(...rows.flatMap(([k, v]) => [el('span', 'r_' + k, t(k)), el('b', 'r_' + k, v)]));
  const sends = r.won && next ? camp.supplyFor(C, next) : 0;
  $('endSends').textContent = sends ? t('sends', { site: name, n: sends, next: t('site_' + next) }) : '';
  // 0.4.0 sent ahead: its own line, with the sum (what was unspent, what goes on, the rule); a poorer replay takes nothing back
  const goes = camp.sendOf(r.prot), unspent = Math.floor(r.prot);
  $('endSent').textContent = r.won && next ? (goes < sentWas ? t('sentKept', { p: unspent, n: goes, m: sentWas }) : goes > 0 ? t('sentLine', { p: unspent, n: goes, next: t('site_' + next) }) : t('sentNone', { p: unspent, next: t('site_' + next) })) : '';
  $('endNext').hidden = !(r.won && next); if (next) $('endNext').textContent = t('next', { site: t('site_' + next) });
  // a second chance the place's plan itself would lose from (too little tissue held when that wave began) is not
  // offered: the place's start is, and the card says why
  $('endRetry').hidden = !again || hope; $('retryNote').hidden = !again; if (again) $('endRetry').textContent = t('retry', { n: r.wave });
  $('retryNote').textContent = hope ? t('retryHopeless', { n: at.wave + 1, v: Math.ceil(at.vit - 1e-9), site: name }) : t('retryNote');
  $('endAgain').textContent = r.wild ? t('playWildAgain') : hope ? t('startOver', { site: name }) : t('playAgain');
  $('endAgain').classList.toggle('main', !(r.won && next) && (!again || hope));
  // 0.3.2: the marrow is offered on the win card when a trait is new or a slot stands empty
  const openTraits = r.wild ? [] : camp.TRAITS.filter(tr => camp.traitOpen(C, tr)), free = camp.chosen(C).length < Math.min(camp.slots(C), openTraits.length);
  $('endMarrow').hidden = !(r.won && (newTraits.length > 0 || free));
}

// ---------------------------------------------------------------- the frame
function frame() {
  requestAnimationFrame(frame); frames++;
  const tn = now(), dt = Math.min(0.1, tn - last); last = tn;
  const stop = screen === 'play' && !paused ? 0 : -1; // Tab reaches the field only while it is in play
  if (canvas.tabIndex !== stop) { canvas.tabIndex = stop; if (!stop && keyed) canvas.focus({ preventScroll: true }); }
  if (screen === 'play' && !paused && s && !done(s)) {
    trainingMs += dt * 1000; updateTraining();
    // the guided signal: the game stands still while its card is up
    if (lesson?.hold) acc = 0;
    else if (guided()) { guideHeld += dt; acc = 0; } else acc += dt * speed();
    try { while (acc >= DT && !done(s)) { step(s); for (const e of s.ev) handle(e); s.ev.length = 0; acc -= DT; idleTick(); } }
    catch (err) { console.error(err); forget(); s = null; show('menu'); }
  }
  if (playing() && hold) {
    const progress = (performance.now() - hold.t0) / SIGNAL_HOLD_MS;
    sig.style.setProperty('--fill', `${Math.min(100, progress * 100)}%`);
    if (progress >= 1) completeSignal(hold.n);
  }
  if (playing() && press && performance.now() - press.t0 >= INSPECT_MS) { const p = press; press = null; look(p.x, p.y); }
  // fix round: a cell's card and its Mend button stay while the cell can be mended (through the end of a wave too); the next touch, a mend or a pool chosen ends them
  if (inspect && performance.now() > inspect.until && mendAt() === null) { inspect = null; lastHud = ''; }
  if (inspect?.what === 'host' && playing() && s.hosts[inspect.h]) { const c = cellCard(inspect.h); if (c.more !== inspect.card.more || c.text !== inspect.card.text) { inspect.card = c; lastHud = ''; } }
  if (toastUntil && performance.now() > toastUntil) { toastUntil = 0; $('toast').hidden = true; }
  if (guardNoticeUntil && performance.now() > guardNoticeUntil) { guardNoticeUntil = 0; $('guardNotice').hidden = true; }
  if (screen === 'play') {
    if (!paused) {
      if (s && !done(s)) updateTraining(); else lesson = null;
      trainingLabels();
    }
    hud(); draw(tn);
  }
  if (screen === 'map') drawMap(tn);
}
let ringAt = null, ringT = 0, cardLow = 0;
// The wave after the next one: the kinds it adds to what the next one brings (0.3.3: a late threat shows two waves ahead).
const thenList = () => { if (!hintsOn() || s.opts.classic) return null; const a = explain.ahead(s, 2), near = new Set(a.filter(e => e.in === 1).map(e => e.k)), list = a.filter(e => e.in === 2 && !near.has(e.k)).map(e => ({ k: e.k, n: e.n })); return list.length ? { label: t('then'), list } : null; };
const restGhost = () => !!s && hintsOn() && !s.opts.classic && s.wave === 0 && !aimed && (C.sites[s.site]?.plays ?? 0) === 0;
function draw(tn) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#2a1420'; g.fillRect(0, 0, W, H);
  if (!s || !V) return;
  const tt = reduced ? 0 : tn, p = sel === null ? null : s.pools[sel];
  // what a choice would look like before it is paid for: the ring of a new pool, or of this pool one size up
  const ghost = sel === null ? null : !p ? (pending?.t === 'open' ? { n: sel, kind: pending.kind, lv: 0 } : null) : pending?.t === 'swap' ? { n: sel, kind: pending.kind, lv: p.lv, br: p.br } : changing() ? null : p.lv < 2 ? { n: sel, kind: p.kind, lv: p.lv + 1 } : null;
  g.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * V.ox, dpr * V.oy);
  g.save(); g.beginPath(); g.rect(0, 0, 360, 600); g.clip();
  art.field(g, s, tt);
  const w0 = sel === null && !lesson ? want() : null;
  if (s.phase === 'calm' && !done(s)) art.coming(g, s, tt, cardLow, previewWarning(w0), thenList(), s.site === 'eye' ? t('ifCalledNow') : null);
  art.zones(g, s, tt);
  art.hosts(g, s, tt);
  const w = w0, tp = teachPool();
  art.niches(g, s, tt, sel, w && !w.swap ? w.n : sel === null && playing() ? nudgeNow : null, ghost, hold ? hold.n : null, sel === null ? hoverPool : null, keyed);
  art.drops(g, s, tt);
  art.cells(g, s, tt);
  art.foes(g, s, tt);
  art.films(g, s, tt); // over what walks under it: a standing patch hides them, as the rule does
  // 0.3.2: the ring is seen moving to where it was sent; at the start of a place never played, the board says once where it rests
  if (!ringAt || reduced) ringAt = { x: s.col.ax, y: s.col.ay }; else { const k = Math.min(1, (tn - ringT) * 10); ringAt.x += (s.col.ax - ringAt.x) * k; ringAt.y += (s.col.ay - ringAt.y) * k; }
  ringT = tn;
  const rest = !lesson && restGhost();
  art.collector(g, s, tt, (!lesson && !!strayDrop()) || rest, ringAt, rest ? t('restHere') : null);
  if (tp !== null && sel !== tp) { const q = s.pools[tp]; art.inspectRing(g, q.x, q.y, 30, tt); }
  else if (w?.swap && s.pools[w.n]) { const q = s.pools[w.n]; art.inspectRing(g, q.x, q.y, 30, tt); } // the pool to change
  if (!lesson && !inspect && sel === null && playing()) { const mh = mendTip(); if (mh?.can) { const q = s.hosts[mh.h]; art.inspectRing(g, q.x, q.y, 16, tt); } }
  if (!lesson && inspect) { const f = inspect.fid ? s.foes.find(x => x.id === inspect.fid) : null; art.inspectRing(g, f?.x ?? inspect.x, f?.y ?? inspect.y, inspect.r, tt); }
  if (trainingPoint) art.inspectRing(g, ...trainingPoint, 22, tt);
  if (now() < guardCueUntil) art.inspectRing(g, 180, 575, 19, tt);
  sparks = sparks.filter(q => tn - q.t0 < q.life).slice(-80); art.sparks(g, sparks, tn);
  if (guardMoment && tn - guardMoment.at < 1.4) art.guardFx(g, { ...guardMoment, age: tn - guardMoment.at }, reduced, s);
  if (fieldMoment && tn - fieldMoment.at < 1.35) art.moment(g, { ...fieldMoment, age: tn - fieldMoment.at }, reduced);
  if (tn - flash < 0.4) { g.fillStyle = `rgba(255,60,60,${0.3 * (1 - (tn - flash) / 0.4)})`; g.fillRect(0, 560, 360, 40); }
  g.restore();
}

// ---------------------------------------------------------------- the card: what the chosen thing does
const UNIT = { regen: 'unit_s', every: 'unit_s', tag: 'unit_s', rest: 'unit_s', rate: 'unit_x' };
const fact = (key, v) => t(UNIT[key] ?? 'unit_n', { n: loose(v) });
// A growth in plain words: what changes, not the units behind it ("wider ring, one more cell").
const CHG = ['range', 'cells', 'regen', 'every', 'dps', 'rate', 'tag', 'rest', 'cloud', 'burst'];
const change = c => c.key === 'cells' ? (c.to - c.from === 1 ? t('chg_cells_1') : c.to > c.from ? t('chg_cells', { n: c.to - c.from }) : t('chg_cells_less')) : t(CHG.includes(c.key) ? 'chg_' + c.key : 'chg_other');
const facts = gr => [...new Set(gr.changes.map(change))].join(', ');
const shortOf = need => s.prot < need ? t('short', { need, have: s.prot, miss: need - s.prot }) : '';
function poolCard(p) {
  const title = [named(t('open_' + p.kind)), t('level', { n: p.lv + 1 })].filter(Boolean).join(' · ');
  const two = p.lv === 1 && branching(s) && p.kind !== 'help';
  // 0.3.3: changing or selling this pool
  if (pending?.t === 'swap') {
    // a grown pool keeps its size and its branch letter: the card names the branch it becomes; the price is shown as a sum
    const k = pending.kind, sum = explain.swapSum(p, k), br = p.lv >= 2 && branching(s) && k !== 'help' ? p.br ?? 'a' : null, said = t('swapSum', { old: t('open_' + p.kind), back: sum.back, kind: t('open_' + k), full: sum.full, n: sum.pay });
    return { icon: br ? `${k}_${br}` : k, title: `${title} → ${t('open_' + k)}${br ? ` · ${t(`br_${k}_${br}`)}` : ''}`, text: br ? `${t(`br_${k}_${br}`)}: ${t(`bl_${k}_${br}`)}` : t('c_' + k), vs: explain.versus(k, s.site), sum, becomes: br ? `${k}_${br}` : k, more: `${said} ${shortOf(sum.pay) || t('tapAgainSwap', { n: sum.pay })}` };
  }
  if (pending?.t === 'sell') return { icon: 'protein', title, text: t('sellCard', { n: sellFor(p) }), more: t('tapAgainSell') };
  if (pending?.t === 'change') return { icon: 'branch', title, text: t('changeCard', { n: sellFor(p) }) };
  if (p.lv >= 2) return { icon: `${p.kind}_${p.br ?? 'a'}`, title, text: branching(s) ? `${t(`br_${p.kind}_${p.br ?? 'a'}`)}. ${t(`bl_${p.kind}_${p.br ?? 'a'}`)}` : t('c_' + p.kind) };
  if (two && pending?.t === 'grow') { const br = pending.br; return { icon: `${p.kind}_${br}`, title: `${title} → ${t(`br_${p.kind}_${br}`)}`, text: [t(`bl_${p.kind}_${br}`), p.kind !== 'help' && explain.growth(p.kind, 1, br).changes.some(c => c.key === 'range') ? t('alsoWider') : ''].filter(Boolean).join(' '), more: shortOf(GROW[1]) || t('tapAgainGrow') }; }
  // which of the two suits what this place still sends (explain.branchFor): said on the card, marked in the tray
  if (two) { const bf = hintsOn() ? explain.branchFor(s, sel) : null; return { icon: 'branch', title, text: ['a', 'b'].map(br => `${t(`br_${p.kind}_${br}`)}: ${t(`bl_${p.kind}_${br}`)}`).join('\n'), more: bf ? t('suits', { br: t(`br_${p.kind}_${bf.br}`), foe: t('k_' + bf.why) }) : '' }; }
  return { icon: `${p.kind}_0`, title, text: `${t('grow')}: ${facts(explain.growth(p.kind, p.lv, 'a'))}`, more: pending?.t === 'grow' ? shortOf(GROW[p.lv]) || t('tapAgainGrow') : p.lv === 0 && p.kind !== 'help' && s.pools.some(q => !q) ? t('fillFirst') : '' };
}
function cardNow() {
  if (!s || done(s) || paused || lesson) return null;
  if (hold && s.pools[hold.n]) { const f = explain.signalFacts(s, hold.n); return { icon: 'signal', title: '', text: t('sigCard', { x: t(signalRate(s) < 2 ? 'sigSlow' : 'sigTwice'), pools: f.pools, secs: f.secs, burn: f.burn <= 0 ? t('sigBurn0') : t('sigBurn', { c: loose(signalPrice()) }) }) }; }
  if (inspect) return inspect.what === 'gap' ? gapCard(inspect.lane) : inspect.card;
  const tp = teachPool(); if (tp !== null && sel === null) return { icon: 'signal', title: t('g_signal'), text: t('teachCard', { x: t(signalRate(s) < 2 ? 'sigSlow' : 'sigTwice'), secs: SIGNAL.secs, n: loose(Math.round(signalCost({ ...s, stats: { ...s.stats, signals: 1 } }) * 100) / 100) }), more: t(guided() ? 'teachWait' : 'teachSignal') };
  if (sel !== null) {
    const p = s.pools[sel];
    if (p) return poolCard(p);
    if (pending?.t === 'open') { const k = pending.kind; return { icon: k, title: named(t('open_' + k)), text: t('c_' + k), vs: explain.versus(k, s.site), more: shortOf(COST[k]) || t('tapAgain') }; }
    // 0.3.3: the glowing spot says which kind it asks for, and why
    const w = want(); if (w && w.n === sel && !w.swap && !w.mute && w.why === 'film') return { icon: 'eat', title: '', text: t('spotWantsFilm', { n: FILM.peel[0] }) };
    if (w?.n === sel && w.why === 'tears') return { icon: 'mark', title: '', text: t('spotWantsTears') };
    if (w && w.n === sel && !w.swap && !w.mute && w.why !== 'host') return { icon: w.kind, title: '', text: t(w.edge ? 'spotWantsEdge' : 'spotWants', { kind: t('open_' + w.kind), foe: t('k_' + (w.why === 'coc' ? 'clu' : w.why)) }) };
    return { icon: 'grow', title: '', text: t('i_spot') };
  }
  // 0.3.3: then, until the first wave comes, what this place will send and what answers each (explain.brief)
  // a second chance: what the loss card said to change, while the calm before the wave lasts (before the opening card:
  // a second chance at the first wave is still in wave 0)
  if (retryTip && s.phase === 'calm') return { icon: 'memory', title: t('retryTitle', { n: s.wave + 1 }), text: retryTip };
  if (s.wave === 0 && tear() && hintsOn() && !s.pools.some(Boolean)) return { icon: 'tear', title: t('g_tear'), text: t('rule_eye') };
  if (s.wave === 0 && !s.opts.classic && hintsOn()) { const brief = explain.brief(s.site).map(b => (b.kind ? { ...b, cost: COST[b.kind] } : b)), shut = explain.closures(s.site); return { icon: tear() ? 'tear' : site().rule ?? 'tissue', title: t('briefTitle'), text: '', brief, shut, more: [site().films ? t('briefFilm', { n: site().films.find(f => f.from > 0)?.from ?? 0, s: FILM.peel[0] }) : '', brief.some(b => b.foe === 'fun') ? t('briefFun') : '', ...shut.map(c => t('briefShut', { side: t('gap_' + c.side), n: c.after })), shut.length ? t('briefShutSo') : ''].filter(Boolean).join(' ') }; }
  // protein lies on the ground and the collector has never been sent anywhere
  if (strayDrop()) return { icon: 'col', title: '', text: t('colTeach') };
  return null;
}
let lastCard = '';
function drawCard() {
  const c = cardNow(), key = JSON.stringify(c) + lang() + opts.get('names');
  if (key === lastCard) return; lastCard = key;
  $('card').hidden = !c;
  if (!c) {
    if (introSpace) { introSpace = 0; layoutField(); }
    cardLow = 0; return;
  }
  $('card').classList.toggle('story', !!c.story);
  art.icon($('cardIcon').getContext('2d'), c.icon, 96);
  $('cardTitle').textContent = c.title ?? ''; $('cardTitle').hidden = !c.title;
  $('cardText').textContent = c.text ?? '';
  const chips = [];
  const row = (label, list, word = 'k_') => { if (list.length) chips.push(el('span', 'vs', null, [el('i', null, label), ...list.flatMap(x => [pic(x.k, 20), ...(x.n ? [el('b', null, `${x.n}`)] : []), ...(named('x') ? [el('span', null, t(word + x.k))] : [])])])); };
  if (c.vs) { row(t('good'), c.vs.good.map(k => ({ k }))); row(t('weak'), c.vs.weak.map(k => ({ k }))); }
  if (c.chips) row(c.chipLabel ?? t('coming'), c.chips);
  if (c.by) row(t('stoppedBy'), c.by.map(k => ({ k })), 'open_');
  if (c.brief) chips.push(el('span', 'brief', null, c.brief.map(b => el('span', 'vs', null, [pic(b.foe, 20), el('span', null, [named(t('k_' + b.foe)), t('briefWave', { n: b.wave })].filter(Boolean).join(' · ')), el('b', null, '→'), ...(b.kind ? [pic(b.kind, 20), el('span', null, t('open_' + b.kind)), ...(b.cost ? [pic('protein', 14), el('span', 'cost', null, String(b.cost))] : [])] : [])]))));
  $('cardVs').replaceChildren(...chips); $('cardVs').hidden = !chips.length;
  $('cardMore').textContent = c.more ?? ''; $('cardMore').hidden = !c.more;
  // 0.3.2: the wave preview is drawn below a card that lies over the top of the field, never under it
  const box = $('card').getBoundingClientRect?.();
  const opening = s.wave === 0 && sel === null && !inspect && !s.pools.some(Boolean);
  const gap = opening && !trainingSpace && !sideways.matches && Number.isFinite(box?.height) ? Math.ceil(box.height) + 4 : 0;
  if (gap !== introSpace) { introSpace = gap; layoutField(); }
  cardLow = V && box && Number.isFinite(box.bottom) && box.right > V.ox && box.left < V.ox + V.w ? Math.max(0, (box.bottom - V.oy) / V.s) : 0;
}

// A held finger asks what is under it. The answer is a card and a ring; nothing in the run changes.
// 0.4.0 Mend: what the tissue cell's card says about mending it, and which cell the tray's Mend button is for
function mendWords(h) {
  const q = s.hosts[h]; if (s.opts.classic || s.wave < 1 || done(s)) return '';
  if (q.inf === 1 || q.inf === 2) return t('i_mend_taken');
  const owed = owedOf(s) > 0 ? t('i_mend_owed', { n: loose(owedOf(s)) }) : '';
  if (!mendable(s, h)) return owed || t('i_mend_full');
  const g = mendGain(s, h), n = mendCost(s), w = t(s.phase === 'calm' ? 'mendNow' : 'mendWave');
  return [q.inf === 3 ? t(g > 0 ? 'i_mend_scar' : 'i_mend_scar0', { n, g: loose(g), w }) : t('i_mend', { n, g: loose(g), w }), owed].filter(Boolean).join(' ');
}
// the card of one tissue cell, as it is now (fix round: while Mend is offered the card stays and follows the cell, so the price and the gain it names are the ones a tap pays and gets)
function cellCard(hi) {
  const q = s.hosts[hi], reach = explain.hostReach(s, hi), left = scarIn(s, q), eater = eaterForHost(s, hi);
  const help = eater ? t(eater.state === 'assigned' ? 'i_host_assigned' : 'i_host_awake', { n: Math.ceil(eater.secs) })
    : t(reach.state === 'eater' ? left === null ? 'i_host_reach' : 'i_host_busy' : reach.state === 'spot' ? 'i_host_noreach' : 'i_host_never');
  const scar = left === null ? '' : t('i_host_in', { n: Math.ceil(left), cost: SCAR_COST });
  return { icon: 'tissue', title: '', text: t(q.inf === 3 ? 'i_host_scar' : q.inf ? 'i_host_inf' : 'i_host'), more: [mendWords(hi), scar, q.inf === 3 ? '' : help].filter(Boolean).join(' '), by: left === null ? null : ['eat'] };
}
// Use one price for a full Signal and show cumulative tissue already burned separately.
const signalPrice = () => Math.round(signalCost(s) * 100) / 100;
const mendAt = () => s && sel === null && inspect?.what === 'host' && Number.isInteger(inspect.h) && mendable(s, inspect.h) ? inspect.h : null;
const mendTip = () => s && hintsOn() ? explain.mendHint(s) : null;
const quickMend = tip => sel === null && !inspect && tip?.can ? tip.h : null;
function crowdSignal() {
  if (!hintsOn() || sel !== null || inspect || s.phase !== 'wave' || !s.pools.every(p => p?.lv === 2) || zonesNow(s).length) return null;
  let best = null, most = 4;
  for (let n = 0; n < s.pools.length; n++) {
    if (!canSignal(s, n)) continue;
    const p = s.pools[n], count = s.foes.filter(f => !f.dead && !f.gone && Math.hypot(f.x - p.x, f.y - p.y) <= rangeOf(p)).length;
    if (count > most) { best = n; most = count; }
  }
  return best;
}
// which film patch a world point lies on: one that stands or is due (-1: none)
const filmHit = w => s.films ? filmsOf(s).findIndex((f, i) => (s.films[i].up || filmDue(s, i)) && Math.hypot(f.x - w.x, f.y - w.y) <= f.r) : -1;
const tearHit = w => { const fork = tear(); return fork && Math.hypot(fork.x - w.x, fork.y - w.y) <= 23; };
function gapCard(lane) {
  const here = site();
  const index = Math.min(Math.max(0, s.wave - (s.phase === 'wave' ? 1 : 0)), waveCount(s) - 1);
  if (!openLanes(s, index).includes(lane)) return { icon: 'knit', title: '', text: t('knit') };
  const breath = here.rule === 'breath' ? t(breathAt(s) >= 1 ? 'breathIn' : 'breathOut') : '';
  const next = nextWave(s), exact = s.site === 'eye' && next ? nextByLane(s).filter(e => e.lane === lane) : null;
  const chips = exact ?? next?.filter(e => e.lanes.includes(lane)).map(e => ({ k: e.k, n: e.n })) ?? null;
  return { icon: here.tear ? 'tear' : here.rule ?? 'bac', title: '', text: [t('rule_' + here.id), breath].filter(Boolean).join(' '), chipLabel: exact ? t('ifCalledNow') : null, chips };
}
function look(cx, cy) {
  const w = toWorld(cx, cy), near = (x, y) => Math.hypot(x - w.x, y - w.y);
  let what = null, card = null, x = w.x, y = w.y, r = 14, fid = null, hi = null, lane = null;
  const f = s.foes.filter(q => !q.dead && !q.gone).map(q => [near(q.x, q.y) - foeRadius(q), q]).sort((a, b) => a[0] - b[0])[0];
  const h = s.hosts.map(q => [near(q.x, q.y), q]).sort((a, b) => a[0] - b[0])[0];
  if (f && f[0] <= 14) {
    const q = f[1], k = q.k === 'cap' && !q.coat ? 'cap_bare' : q.k, mem = memoryOf(s, q.k);
    what = q.k; fid = q.id; r = foeRadius(q);
    card = { icon: k, title: '', text: t('i_' + k), by: explain.answers(q.k, s.site), more: [t('i_health', { a: Math.ceil(q.hp), b: Math.ceil(q.max) }), mem > 1.005 ? t('i_known', { n: Math.round((mem - 1) * 100) }) : '', q.tag > s.tick ? t('i_tagged') : ''].filter(Boolean).join(' · ') };
    meet([q.k === 'coc' ? 'clu' : q.k], true);
  } else if (h && h[0] <= 22) { const q = h[1]; what = 'host'; x = q.x; y = q.y; r = 16; hi = s.hosts.indexOf(q); card = cellCard(hi); rec.event('look_cell', { taken: q.inf === 1 || q.inf === 2, reach: explain.hostReach(s, hi).state }); }
  else if (filmHit(w) >= 0 && !(near(s.col.x, s.col.y) <= 20) && !s.pools.some(p => p && near(p.x, p.y) <= 22) && !siteFor(s).niches.some(([nx, ny]) => near(nx, ny) <= 22)) { const i = filmHit(w), f = filmsOf(s)[i], m = s.films[i], by = peelers(s, i); what = 'film'; x = f.x; y = f.y; r = f.r; card = { icon: 'film', title: '', text: t(m.up ? (by.length ? 'i_film_peel' : 'i_film') : by.length ? 'i_film_off' : 'i_film_soon', { n: FILM.peel[by.length ? Math.max(...by.map(n => s.pools[n].lv)) : 0], left: Math.max(1, Math.ceil((m.up && by.length ? FILM.peel[Math.max(...by.map(n => s.pools[n].lv))] : FILM.grow) - m.t)), g: FILM.grow }) }; meet(['film'], true); }
  else if (tearHit(w)) { what = 'tear'; ({ x, y } = tear()); r = 23; card = { icon: 'tear', title: t('g_tear'), text: t('rule_eye') }; }
  else if (near(s.col.x, s.col.y) <= 20) { what = 'col'; x = s.col.x; y = s.col.y; card = { icon: 'col', title: '', text: t('i_col', { n: carryOf(s) }) }; }
  else if (s.drops.some(d => near(d.x, d.y) <= 14)) { const d = s.drops.find(q => near(q.x, q.y) <= 14); what = 'drop'; x = d.x; y = d.y; r = 6; card = { icon: 'protein', title: '', text: t('i_drop', { n: COLLECTOR.dropLife }) }; }
  else if (near(HOME.x, HOME.y) <= HOME.r + 4) { what = 'home'; x = HOME.x; y = HOME.y; r = HOME.r; card = { icon: 'protein', title: '', text: t('i_home') }; }
  else if (w.y < 62) {
    // a gap: what the next wave sends, or that this gap has closed
    const here = site();
    lane = here.lanes.map((l, i) => [Math.abs(l[0][0] - w.x), i]).sort((a, b) => a[0] - b[0])[0][1];
    what = 'gap'; x = here.lanes[lane][0][0]; y = 46; r = 16;
    card = gapCard(lane);
  }
  if (!card) return;
  inspect = { what, card, x, y, r, fid, h: hi, lane, until: performance.now() + INSPECT_SHOW_MS }; lastHud = '';
  rec.event('inspect', { what, wave: s.wave });
  fx('inspect', voice.look, null);
}

// ---------------------------------------------------------------- top bar and tray
for (const [id, k] of [['iTissue', 'tissue'], ['iProtein', 'protein']]) art.icon($(id).getContext('2d'), k, $(id).width);
for (const k of [...ALL_KINDS, 'signal']) { const c = $('p_' + k).querySelector('canvas'); art.icon(c.getContext('2d'), k, c.width); }
let lastHud = '';
function hud() {
  const here = site(), vit = Math.ceil(s.vit), burning = zonesNow(s).length > 0, secs = Math.max(0, Math.ceil((s.next - s.tick) / TPS));
  const breath = here.rule === 'breath' && s.phase === 'wave' ? ` · ${t(breathAt(s) >= 1 ? 'breathIn' : 'breathOut')}` : '';
  const w = lesson ? null : want(), tp = teachPool(), holds = waiting(s) && !lesson, mh = mendTip(), ma = mendAt(), quick = quickMend(mh), crowd = tp === null && !trainingActive() ? crowdSignal() : null;
  const foeWord = k => t('k_' + (k === 'coc' ? 'clu' : k));
  const whereThreat = previewWarning(w) ? '' : '_live';
  const filmSay = w && w.why === 'film' && !w.mute ? (w.swap ? t(s.prot >= w.cost ? 'need_film_swap' : 'need_film_swap_short', { n: w.cost, miss: w.cost - s.prot }) : t(s.films?.[w.film]?.up ? 'need_film' : 'need_film_soon')) : '';
  const prompt = lesson ? '' : w?.why === 'tears' ? t('need_tears') : filmSay && (holds || tp === null) ? filmSay : holds ? t('placeFirst', { kind: t('open_' + (w?.kind ?? 'rush')), foe: foeWord(w?.why ?? 'bac') }) : tp !== null ? t(guided() ? 'teachWait' : 'teachSignal')
    : w && !w.first && !w.mute ? (w.why === 'host' ? t('need_host') : w.swap ? t(s.prot >= w.cost ? 'need_swap' : 'need_swap_short', { foe: foeWord(w.why), kind: t('open_' + w.kind), n: w.cost, miss: w.cost - s.prot })
      : w.later ? t('need_later', { foe: foeWord(w.why), kind: t('open_' + w.kind), n: explain.brief(s.site).find(b => b.foe === w.why)?.wave ?? s.wave + 1 }) : t((w.edge ? 'need_foe_edge' : 'need_foe') + whereThreat, { foe: foeWord(w.why), kind: t('open_' + w.kind) }))
    : quick !== null ? t('mendHint', { n: mh.cost, g: loose(mh.gain) }) : spare() ? spareSay() : nudgeNow !== null && sel === null ? t('nudgeSay') : '';
  if (!lesson && mh?.can) once('mend', t('tellMend', { cap: MEND.cap, scar: SCAR_COST, one: MEND.gain }));
  if (callArmed() && (performance.now() > callArm || !canCall(s) || sel !== null)) callArm = -1;
  const confirming = callArmed();
  const status = confirming ? t('callSure', { w: s.wave + 1 }) : prompt || (s.phase === 'calm' ? t(s.wave === 0 ? 'firstIn' : 'nextIn', { n: secs }) : t('holding', { n: s.wave }) + breath);
  drawCard();
  $('status').classList.toggle('call', canCall(s)); $('status').setAttribute('aria-disabled', String(!canCall(s)));
  const left = Math.ceil(guardLeft(s)), wait = Math.ceil(guardWait(s));
  const ready = guardReady(s);
  if (ready && !guardExplained) {
    guardExplained = true; guardCueUntil = now() + 6;
    showGuardNotice('guardDetail', { n: GUARD.secs }, 6000);
  }
  $('guard').style.setProperty('--guardFill', `${100 * guardWait(s) / GUARD.cooldown}%`);
  const imminent = canGuard(s) && s.foes.some(f => !f.dead && !f.gone && (!f.held || (f.k === 'fun' && !f.grip)) && laneLength(f.lane, s.site) - f.d <= 80);
  // 0.6.1: the first time the Shield could stop something, the page says so once (the taught first use)
  if (imminent && !guardTaught && guardExplained && performance.now() > guardNoticeUntil) { guardTaught = true; guardCueUntil = now() + 5; showGuardNotice('guardTeach', { n: GUARD.secs }, 5000); }
  const key = [vit, burning, canCall(s), s.prot, s.wave, s.phase, sel, ma, quick, crowd, mendCost(s), JSON.stringify(pending), status, lang(), secs, holds, tp, left, wait, imminent, s.stats.swept, loose(s.stats.burned), Math.floor(s.stats.filmSecs ?? 0), w?.n, w?.kind, w?.swap, guided(), ...s.pools.map(p => p ? p.kind + p.lv + (p.cd > s.tick ? Math.ceil((p.cd - s.tick) / TPS) : 0) : '-'), Object.values(s.mem).map(m => m > 0).join()].join('|');
  if (key === lastHud) return; lastHud = key;
  // the bar is the number: the pale part is the tissue shown, the red part what signals have burned so far (the
  // caption says that number), the dark rest what pathogens and scars took
  const burnt = s.stats.burned;
  $('vitBar').classList.toggle('burn', burning); $('capTissue').textContent = burnt > 0 ? t('cap_tissue_burn', { n: here.vit, b: loose(burnt) }) : t('cap_tissue_of', { n: here.vit });
  $('capTissue').setAttribute('aria-label', burnt > 0 ? t('tissueBurnAria', { n: here.vit, b: loose(burnt) }) : t('cap_tissue_of', { n: here.vit }));
  $('vit').textContent = vit; $('vitBar').style.width = `${100 * Math.max(0, vit) / here.vit}%`; $('burnBar').style.width = `${100 * Math.min(burnt, here.vit - vit) / here.vit}%`;
  const waveLabel = t(s.phase === 'calm' && !done(s) ? 'cap_next' : 'cap_wave');
  $('capWave').textContent = wildRun(s) ? t('cap_wild') : waveLabel;
  $('capWave').classList.toggle('wildMode', wildRun(s));
  $('prot').textContent = s.prot; $('waveHud').textContent = t('waveShort', { n: s.wave + (s.phase === 'calm' && !done(s) ? 1 : 0), of: waveCount(s) });
  for (const k of here.foes) { const m = $('m_' + k); if (m) { m.hidden = !(s.mem[k] > 0); m.style.opacity = String(0.6 + 0.4 * Math.min(1, (memoryOf(s, k) - 1) / 0.6)); } }
  $('memCap').hidden = !here.foes.some(k => s.mem[k] > 0); if (!$('memCap').hidden && !s.opts.classic) once('known', t('tellKnown'));
  if ($('statusLine').textContent !== status) {
    $('statusLine').textContent = status;
    $('statusLine').scrollTop = 0;
  }
  const call = $('callAction');
  call.hidden = !canCall(s);
  call.textContent = confirming ? t('callSure', { w: s.wave + 1 }) : t(s.phase === 'wave' ? 'callStackButton' : callBonus(s) ? 'callButton' : 'callPlainButton', { n: callBonus(s), w: s.wave + 1 });
  $('status').setAttribute('data-pending', String(confirming));
  // fix round (cold play 5): on the gum the seconds a film has stood are counted where the player can see them, against the mark's 30
  const counter = $('filmCount'), stood = here.films && !s.opts.classic ? Math.floor(s.stats.filmSecs ?? 0) : null;
  const swept = tear() ? s.stats.swept ?? 0 : null;
  counter.hidden = stood === null && swept === null;
  if (!counter.hidden) {
    const n = swept ?? stood, limit = swept === null ? FILM.bare : TEARS.clear;
    counter.textContent = t(swept === null ? 'filmCount' : 'tearCount', { a: n, b: limit });
    counter.classList.toggle('over', n > limit);
  }
  $('dots').replaceChildren(...Array.from({ length: waveCount(s) }, (_, i) => el('i', i < s.wave - (s.phase === 'wave') ? 'done' : i === s.wave - 1 && s.phase === 'wave' ? 'now' : '')));
  const p = sel === null ? null : s.pools[sel], empty = sel !== null && !p;
  if ($('status').hidden && sel === null) statusBack = performance.now();
  $('status').hidden = sel !== null || ma !== null;
  $('quickSignal').hidden = crowd === null;
  $('quickSignal').textContent = t('crowdSignal');
  const guard = $('guard');
  const guardEnabled = !s.opts.classic && !s.opts.noGuard;
  const rule = shieldRule(s), unlocked = shieldUnlocked(s);
  // 0.6.1: the locked button shows once its rule can be read off the board (rule `full`: as before 0.6.1)
  const shown = guardEnabled && (rule === 'full' ? s.pools.every(Boolean) : rule === 'one' ? s.pools.some(Boolean) : s.wave >= 1);
  $('guardSlot').hidden = changing() || (!guardEnabled && !left);
  guard.hidden = changing() || (!shown && !left);
  guard.disabled = !canGuard(s);
  guard.classList.toggle('imminent', imminent);
  const grown = s.pools.filter(p => p?.lv === 2).length;
  $('guardLabel').textContent = t(left ? 'guardOn' : wait ? 'guardWait' : !unlocked ? 'guardLocked' : 'guardBuy', { n: left || wait || GUARD.cost });
  $('guardDetail').textContent = !left && !wait && !ready
    ? t(unlocked ? 'guardBetween' : rule === 'one' ? 'guardGrowOne' : rule === 'wave' ? 'guardWave' : 'guardGrow', { n: grown, of: s.pools.length, w: SHIELD_WAVE })
    : t('guardTrayDetail', { n: GUARD.secs });
  const guardWhere = t('guardDetail', { n: GUARD.secs });
  guard.setAttribute('title', guardWhere);
  guard.setAttribute('aria-label', [$('guardLabel').textContent, !$('guard').disabled || left || wait ? guardWhere : $('guardDetail').textContent, imminent ? t('guardThreat') : ''].filter(Boolean).join('. '));
  $('p_mend').hidden = ma === null && quick === null;
  if (!$('p_mend').hidden) {
    $('p_mend').querySelector('.cost').textContent = mendCost(s);
    $('p_mend').classList.toggle('poor', s.prot < mendCost(s));
    $('p_mend').classList.toggle('want', ma !== null && s.prot >= mendCost(s));
  }
  // 0.3.3: with a pool chosen, Change shows the other kinds (each at what the change costs) and Sell
  const chg = !!p && changing() && canSell(s, sel);
  for (const k of ALL_KINDS) {
    const b = $('p_' + k), cost = chg ? swapCost(p, k) : COST[k];
    // Keep an empty fourth slot where Helpers are unavailable.
    const there = here.kinds.includes(k), ghost = (empty && !there && k === 'help') || (chg && (!there || k === p.kind));
    b.hidden = !(empty || chg) || (!there && !ghost);
    b.classList.toggle('ghost', ghost); b.disabled = ghost;
    if (!b.hidden && !ghost) { b.classList.toggle('poor', s.prot < cost); b.querySelector('.cost').textContent = cost; }
    b.classList.toggle('chosen', (pending?.t === 'open' || pending?.t === 'swap') && pending.kind === k);
    b.classList.toggle('want', !!w && w.n === sel && w.kind === k && pending?.kind !== k && !w.mute && (empty || !!w.swap));
  }
  const two = !!p && p.lv === 1 && branching(s) && p.kind !== 'help', bf = two && hintsOn() ? explain.branchFor(s, sel) : null;
  $('p_grow').hidden = !p || chg; $('p_growb').hidden = !two || chg;
  if (p) {
    const full = p.lv >= 2; $('growWord').textContent = full ? t('full') : two ? t(`br_${p.kind}_a`) : t('grow');
    for (const [id, br] of [['p_grow', 'a'], ['p_growb', 'b']]) {
      const b = $(id), cost = b.querySelector('.cost'); cost.textContent = full ? '' : GROW[p.lv]; cost.hidden = full;
      b.classList.toggle('poor', full || s.prot < GROW[p.lv]); b.classList.toggle('chosen', two && pending?.t === 'grow' && pending.br === br);
      b.classList.toggle('want', !!bf && bf.br === br && !(pending?.t === 'grow' && pending.br === br));
      art.icon(b.querySelector('canvas').getContext('2d'), two ? `${p.kind}_${br}` : 'grow', 80);
    }
    if (two) $('growbWord').textContent = t(`br_${p.kind}_b`);
  }
  $('p_swap').hidden = !p || !canSell(s, sel); $('p_swap').classList.toggle('chosen', chg); $('p_swap').classList.toggle('want', !!w && !!w.swap && w.n === sel && !chg);
  $('p_sell').hidden = !chg; if (chg) { $('p_sell').querySelector('.backAmount').textContent = `+${sellFor(p)}`; $('p_sell').classList.toggle('chosen', pending?.t === 'sell'); }
  $('p_signal').hidden = !p || !signalOpen(s) || chg;
  // the signal's price in tissue is the number on its button
  if (p) { const wait = Math.ceil((p.cd - s.tick) / TPS); $('signalWord').textContent = wait > 0 ? t('signalWait', { n: wait }) : t('g_signal'); $('signalHold').textContent = wait > 0 ? '' : signalFree(s) ? t('signalFree') : t('signalCostWord', { n: loose(signalPrice()) }); $('p_signal').classList.toggle('poor', wait > 0); $('p_signal').classList.toggle('want', tp !== null && tp === sel); }
}
art.icon($('p_swap').querySelector('canvas').getContext('2d'), 'branch', 80); art.icon($('p_mend').querySelector('canvas').getContext('2d'), 'tissue', 80); art.icon($('p_sell').querySelector('canvas').getContext('2d'), 'protein', 80);
art.icon($('sellProtein').getContext('2d'), 'protein', $('sellProtein').width);

// ---------------------------------------------------------------- input
const gaps = new Map();
function gapOf(here) { if (!gaps.has(here.id)) gaps.set(here.id, here.niches.map(([x, y], n) => Math.min(...here.niches.filter((_, m) => m !== n).map(([u, v]) => Math.hypot(u - x, v - y))))); return gaps.get(here.id); }
let dragging = null; // the pointerId steering the collector; a second finger does not take over
function nicheAt(x, y) {
  // A finger is about 26 px wide; the reach never passes 40 world units, so a tap between two spots can steer.
  // Each spot also stops short of halfway to its nearest neighbour, so the middle between two spots always steers.
  const w = toWorld(x, y), reach = Math.max(30, Math.min(40, 26 / V.s)), here = site(), GAP = gapOf(here);
  let best = null, bd = Infinity;
  for (const [n, [nx, ny]] of here.niches.entries()) { const d = Math.hypot(nx - w.x, ny - w.y); if (d < Math.min(reach, GAP[n] * 0.45) && d < bd) { bd = d; best = n; } }
  // a tap nearer to a tissue cell than to the spot beside it is a tap on the cell (its card), not on the spot
  if (best !== null && s.hosts.some(h => { const d = Math.hypot(h.x - w.x, h.y - w.y); return d <= 18 && d < bd; })) return null;
  return best;
}
function poolNear(x, y) { const w = toWorld(x, y); let best = null, bd = 40; for (const [n, q] of s.pools.entries()) if (q) { const d = Math.hypot(q.x - w.x, q.y - w.y); if (d < bd) { bd = d; best = n; } } return best; }
function choose(n) { endHold(); sel = sel === n ? null : n; pending = null; inspect = null; lastHud = ''; if (sel !== null && s.pools[sel]?.lv === 1 && branching(s)) meet(['branch'], true);
  if (sel !== null && !s.pools[sel] && site().kinds.includes('help') && !C.seen.help) once('help', t('tellHelp')); }
canvas.addEventListener('pointerdown', e => {
  if (!playing()) return;
  const asked = !!inspect; // 0.3.2: a card someone asked for is a panel too: a tap on open ground only closes it
  e.preventDefault(); help.done(); inspect = null;
  const w = toWorld(e.clientX, e.clientY), aim = lesson?.action;
  if (aim?.t === 'aim' && Math.hypot(aim.x - w.x, aim.y - w.y) <= 20) {
    endHold(); sel = null; pending = null;
    aimCollector(w.x, w.y);
    return;
  }
  const n = nicheAt(e.clientX, e.clientY);
  if (n !== null) { choose(n); fx('select', voice.select, () => { const [x, y] = site().niches[n]; if (!reduced) sparks.push({ x, y, col: '#ffffff', r0: 18, r1: 14, life: 0.3, t0: now() }); }); return; }
  // 0.3.1: only a tap on open field, with nothing chosen, moves the collector's ring. Closing a panel, a tap on the top
  // bar, on a card, on a tissue cell or on a pathogen never does; the last two show their card at once.
  // 0.3.3 fix: with something chosen, a tap that lands near another pool (within 40, wider than a spot's own reach)
  // chooses that pool; before, it only let go of the first one and the next tap went astray
  if (w.x < 0 || w.x > 360 || w.y < 0 || w.y > 600) return;
  const cardBox = $('card').hidden ? null : $('card').getBoundingClientRect();
  if (cardBox && e.clientX >= cardBox.left && e.clientX <= cardBox.right && e.clientY >= cardBox.top && e.clientY <= cardBox.bottom) { lastHud = ''; return; }
  if (s.hosts.some(h => Math.hypot(h.x - w.x, h.y - w.y) <= 18) || s.foes.some(f => !f.dead && !f.gone && Math.hypot(f.x - w.x, f.y - w.y) <= foeRadius(f) + 8) || tearHit(w)) {
    endHold(); sel = null; pending = null; look(e.clientX, e.clientY); return;
  }
  if (sel !== null) { const near = poolNear(e.clientX, e.clientY); if (near !== null && near !== sel) { choose(near); fx('select', voice.select, null); return; } endHold(); sel = null; pending = null; lastHud = ''; return; }
  if (asked) { lastHud = ''; return; }
  if (dragging !== null) return;
  dragging = e.pointerId; canvas.setPointerCapture?.(e.pointerId);
  // The ring moves at once; a finger that then stays put for a moment also asks what is there.
  aimCollector(w.x, w.y);
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: performance.now() };
  fx('aim', null, () => { if (!reduced) sparks.push({ x: w.x, y: w.y, col: art.C.col, r0: 2, r1: 12, life: 0.35, t0: now() }); });
});
// 0.6.1: a mouse over a pool shows its reach (a tap chooses the pool, which shows it too); touch has no hover
let hoverPool = null;
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && dragging === null && s && V) hoverPool = poolNear(e.clientX, e.clientY);
  if (dragging !== e.pointerId || paused || !s) return;
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) press = null;
  const w = toWorld(e.clientX, e.clientY); aimCollector(w.x, w.y);
});
const stopDrag = e => { if (e.pointerId === dragging) { dragging = null; press = null; } };
canvas.addEventListener('pointerup', stopDrag); canvas.addEventListener('pointercancel', stopDrag); canvas.addEventListener('pointerleave', () => { hoverPool = null; });
function aimCollector(x, y) {
  if (!act(s, { t: 'aim', x, y })) return;
  aimed = true;
  if (trainingActive()) training.input({ t: 'aim', x, y });
}

for (const k of ALL_KINDS) $('p_' + k).addEventListener('click', () => {
  if (sel === null || !playing()) return;
  const n = sel;
  // 0.3.3: with a pool here and Change open, this kind is what the pool becomes; always two taps (the first says the price)
  if (s.pools[n]) {
    if (!changing()) return;
    if (!(pending.t === 'swap' && pending.kind === k)) { pending = { t: 'swap', kind: k }; lastHud = ''; rec.event('preview', { kind: k, swap: 1, wave: s.wave }); fx('preview', voice.select, null); meet([k], true); return; }
    if (act(s, { t: 'swap', n, kind: k })) { pending = null; bump('#p_' + k); }
    pump(); return;
  }
  // the first tap shows what this kind does here (the ring on the field, the card); the second places it
  if (twoTap() && !(pending?.t === 'open' && pending.kind === k)) { pending = { t: 'open', kind: k }; lastHud = ''; rec.event('preview', { kind: k, wave: s.wave }); fx('preview', voice.select, null); meet([k], true); return; }
  if (act(s, { t: 'open', n, kind: k })) { sel = null; pending = null; bump('#p_' + k); }
  pump();
});
for (const [id, br] of [['p_grow', 'a'], ['p_growb', 'b']]) $(id).addEventListener('click', () => {
  if (sel === null || !playing()) return;
  const p = s.pools[sel], two = !!p && p.lv === 1 && branching(s) && p.kind !== 'help';
  // 0.3.1: growing takes the same two taps as placing (the first shows the wider ring and what changes); the buy
  // setting "one tap" makes both one tap.
  if (p && p.lv < 2 && twoTap() && !(pending?.t === 'grow' && pending.br === br)) { pending = { t: 'grow', br }; lastHud = ''; rec.event('preview', { kind: p.kind, br, wave: s.wave }); fx('preview', voice.select, null); return; }
  act(s, { t: 'grow', n: sel, br }); pending = null; pump(); bump('#' + id);
});
$('p_swap').addEventListener('click', () => {
  if (sel === null || !playing() || !s.pools[sel]) return;
  pending = changing() ? null : { t: 'change' }; lastHud = ''; fx('change', voice.select, null);
});
$('p_mend').addEventListener('click', () => {
  if (!playing()) return;
  const h = mendAt() ?? quickMend(mendTip()); if (h === null) return;
  if (act(s, { t: 'mend', h })) { inspect = null; lastHud = ''; }
  pump();
});
$('p_sell').addEventListener('click', () => {
  if (sel === null || !playing() || !s.pools[sel] || !changing()) return;
  if (pending.t !== 'sell') { pending = { t: 'sell' }; lastHud = ''; fx('preview', voice.select, null); return; }
  if (act(s, { t: 'sell', n: sel })) { pending = null; bump('#p_sell'); }
  pump();
});
// The signal is held, not tapped: the button fills over 0.7 s; letting go early cancels. While it fills, the field
// shows the ring it will heat and the tissue cells it will burn, and the card says what it costs.
const sig = $('p_signal');
$('quickSignal').addEventListener('click', () => {
  if (!playing()) return;
  const n = crowdSignal();
  if (n !== null) { choose(n); toast(t('signal')); fx('select', voice.select, null); }
});
sig.addEventListener('pointerdown', e => {
  e.preventDefault(); if (sel === null || !playing() || hold) return;
  if (!canSignal(s, sel)) { act(s, { t: 'signal', n: sel }); pump(); return; }
  hold = { n: sel, pointerId: e.pointerId, t0: performance.now() }; sig.setPointerCapture?.(e.pointerId); fx('charge', () => tone(220, 0.7, 0.03, 'sine', 200), null);
});
function endHold() { hold = null; sig.style.setProperty('--fill', '0%'); lastHud = ''; }
function completeSignal(n) { endHold(); act(s, { t: 'signal', n }); pump(); }
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) sig.addEventListener(type, e => {
  if (!hold || hold.pointerId !== e.pointerId) return;
  if (type === 'pointerup' && playing() && performance.now() - hold.t0 >= SIGNAL_HOLD_MS) completeSignal(hold.n);
  else { endHold(); toast(t('signal')); rec.event('signal_short', { wave: s?.wave ?? 0 }); fx('cancel', () => tone(180, 0.1, 0.03, 'sine'), () => bump('#p_signal')); } // 0.3.2: a short tap says what the button wants
});
sig.addEventListener('click', e => { if (e.detail === 0 && sel !== null && playing()) { act(s, { t: 'signal', n: sel }); pump(); } });

// Keyboard play: the key line shows while the field has keyboard focus, and the spots carry the numbers that choose them.
let keyed = keyAssist();
const keyTip = keyBoard(canvas, () => t('keys'));
canvas.tabIndex = -1;
canvas.setAttribute('aria-label', t('title'));
addEventListener('pointerdown', () => { keyed = keyAssist(); if (!keyed) keyTip.el.classList.remove('on'); }, true);
addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^(Shift|Control|Meta|Alt)$/.test(e.key)) keyed = true; }, true);
const spotLine = n => { const p = s.pools[n]; return t('spotSay', { n: n + 1, what: p ? `${t('g_' + p.kind)}, ${t('level', { n: p.lv + 1 })}` : t('spotEmpty') }); };
addEventListener('keydown', e => {
  if (screen === 'story') {
    if (e.key === 'Escape') { e.preventDefault(); endStory(); }
    else if (e.key === 'ArrowRight' || ((e.key === 'Enter' || e.key === ' ') && e.target?.tagName !== 'BUTTON')) { e.preventDefault(); nextStory(); }
    return;
  }
  if (isPauseKey(e)) { if (screen === 'play') { paused ? resume() : pause(); } return; }
  if (screen !== 'play' || paused || !s) return;
  const n = Number(e.key);
  // The same number again lets go of the spot, and the status line (call the next wave early) comes back.
  if (n >= 1 && n <= site().niches.length) { choose(n - 1); canvas.focus({ preventScroll: true }); if (sel !== null) say(spotLine(sel)); fx('select', voice.select, null); return; }
  // Enter on the field goes to the chosen spot's buttons.
  if (e.key === 'Enter' && e.target === canvas && sel !== null) {
    const b = [...document.querySelectorAll('#tray button')].find(x => !x.disabled && x.getClientRects().length);
    if (b) { e.preventDefault(); b.focus({ preventScroll: true }); }
    return;
  }
  // Arrow keys and WASD nudge where the collector rests, 30 units a press.
  const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (nudge) { e.preventDefault(); aimCollector(s.col.ax + 30 * nudge[0], s.col.ay + 30 * nudge[1]); fx('aim', null, null); }
});

// ---------------------------------------------------------------- menu, pause, end
const cards = screens(['menu', 'paused', 'end', 'map', 'guide', 'storyScreen']);
let storyFlow = null;
function playStory(sequence, returnTo) {
  storyFlow = { sequence, index: 0, returnTo };
  show('story');
  $('storyNext').focus({ preventScroll: true });
}
function drawStory() {
  if (!storyFlow) return;
  const { sequence, index } = storyFlow, card = sequence[index];
  $('storyProgress').textContent = t('storyProgress', { n: index + 1, of: sequence.length });
  $('storyTitle').textContent = t(card.key + '_title');
  $('storyBody').textContent = t(card.key + '_body');
  $('storyNext').textContent = t(index < sequence.length - 1 ? 'storyNext' : 'storyDone');
  const c = $('storyArt');
  art.story(c.getContext('2d'), c.width, c.height, card.art, reduced ? 0 : index, card.tone);
}
function endStory() {
  if (!storyFlow) return;
  const { returnTo } = storyFlow;
  storyFlow = null; returnTo();
}
function nextStory() {
  if (!storyFlow) return;
  if (storyFlow.index + 1 === storyFlow.sequence.length) endStory();
  else { storyFlow.index++; drawStory(); }
}
$('storyNext').addEventListener('click', nextStory);
$('storyArt').addEventListener('pointerup', nextStory); // a touch on a canvas brings no click here
$('storySkip').addEventListener('click', endStory);
for (const [id, back] of [['mapStory', 'map'], ['guideStory', 'guide']]) $(id).addEventListener('click', () => {
  playStory(story.opening(), () => { show(back); $(id).focus({ preventScroll: true }); });
});
function show(name) {
  screen = name; paused = false; endHold(); dragging = null; press = null;
  if (name !== 'story') storyFlow = null;
  cards(name === 'story' ? 'storyScreen' : name === 'play' ? null : name);
  if (name === 'end') $('end').firstElementChild.scrollTop = 0; // the card opens at its title, also after a tap on Try again scrolled the last one
  $('pause').style.display = name === 'play' ? 'grid' : 'none';
  $('hud').classList.toggle('on', name === 'play' || name === 'end');
  $('tray').classList.toggle('on', name === 'play');
  $('tray').inert = name !== 'play';
  if (name !== 'play') { $('card').hidden = true; $('toast').hidden = true; $('guardNotice').hidden = true; $('trainingNote').hidden = true; document.body.classList.remove('training'); guardNoticeUntil = 0; lastCard = ''; }
  armed = null; callArm = -1;
  if (name === 'menu') menuLabels();
  if (name === 'map') mapLabels();
  if (name === 'guide') guideLabels();
  if (name === 'story') drawStory();
  lastHud = '';
}
function menuLabels() {
  const going = s && !done(s), next = camp.nextSite(C), n = camp.marksTotal(C);
  $('play').textContent = going ? t(wildRun(s) ? 'continueWild' : 'continueWave', { site: t('site_' + s.site), n: Math.max(1, s.wave) }) : n > 0 ? t('playSite', { site: t('site_' + next) }) : t('begin');
  $('again2').textContent = t(going && wildRun(s) ? 'wildAgain' : 'again');
  $('again2').hidden = !going; $('leftNote').hidden = !going && !runRefused && !campRefused; $('leftNote').textContent = t(runRefused && challengeRefused ? 'challengeRefused' : runRefused || campRefused ? 'refused' : 'leftNote');
  $('menuWarn').hidden = true; $('campaignWarn').hidden = true; armed = null;
  $('menuMarks').textContent = n > 0 ? t('marksCount', { n, of: ORDER.length * 3 }) : '';
  $('version').textContent = t('version', { v: VERSION }); $('version').hidden = $('menuOpts').hidden;
}

// The map: one small body, the places on it, what each sends to the next, the marrow, and the ladder above.
function mapLabels() {
  mapSel ??= s && !done(s) ? s.site : camp.nextSite(C);
  mapPaint = {
    sel: mapSel,
    next: camp.allHeld(C) ? null : camp.nextSite(C),
    sites: Object.fromEntries(ORDER.map(id => [id, { open: camp.open(C, id), held: camp.held(C, id), marks: camp.marksAt(C, id) }])),
    supply: Object.fromEntries(ORDER.map(id => [id, camp.supplyFor(C, id)])),
  };
  const going = s && !done(s) ? s.site : null;
  $('mapCount').textContent = t('marksCount', { n: camp.marksTotal(C), of: ORDER.length * 3 });
  $('siteList').replaceChildren(...ORDER.map(id => {
    const marks = camp.MARKS.map(m => pic(C.sites[id]?.[m] ? 'mark_on' : 'mark_off', 16));
    if (camp.wildHeld(C, id)) marks.push(pic('wild_on', 16));
    const b = el('button', `site${mapSel === id ? ' on' : ''}${camp.open(C, id) ? '' : ' shut'}`, null, [el('b', null, `${SITES[id].n}. ${t('site_' + id)}`), el('span', 'stars', null, marks)]);
    b.addEventListener('click', () => { mapSel = id; fx('site', voice.select, null); mapLabels(); });
    return b;
  }), el('p', 'small quiet', t('mapNext')));
  const id = mapSel, open = camp.open(C, id), i = ORDER.indexOf(id), sup = camp.supplyFor(C, id);
  const go = el('button', 'main', going === id && !wildRun(s) ? t('continueWave', { site: t('site_' + id), n: Math.max(1, s.wave) }) : t('playSite', { site: t('site_' + id) }));
  go.id = 'mapPlay';
  const warn = el('p', 'small warn'); warn.id = 'mapWarn'; warn.hidden = true;
  go.addEventListener('click', () => playSite(id, go, warn));
  const isHeld = camp.held(C, id), mk = camp.marksAt(C, id), met = isHeld ? (camp.MET[id] ?? []).filter(k => C.seen[k]) : [];
  const wildWon = camp.wildHeld(C, id), wildGoing = going === id && wildRun(s), best = camp.challengeBest(id, read);
  $('wildHistory').hidden = !isHeld || !best;
  $('wildHistory').textContent = best ? t('wildTried', { n: best, of: waveCount({ site: id, opts: { wild: true } }) }) : '';
  const challenge = isHeld ? el('button', 'wildButton', null, [pic(wildWon ? 'wild_on' : 'wild_off', 22), el('span', null, null, [
    el('b', null, t(wildGoing ? 'wildResume' : wildWon ? 'wildReplay' : 'wildPlay')),
    el('small', null, t('wildRule_' + id)),
  ])]) : null;
  if (challenge) { challenge.id = 'mapWild'; challenge.addEventListener('click', () => playSite(id, challenge, warn, true)); }
  const metBtn = met.length ? el('button', 'link met', t('metHere', { list: met.map(k => t('g_' + k)).join(', ') })) : null;
  if (metBtn) { metBtn.id = 'mapMet'; metBtn.addEventListener('click', () => { guideFrom = 'map'; guideTab = Object.keys(GUIDE_TABS).find(g => GUIDE_TABS[g].includes(met.at(-1))) ?? 'body'; fx('guide', voice.button, null); rec.event?.('guide_open', { met: camp.GUIDE.filter(k => C.seen[k]).length, from: 'map' }); show('guide'); }); }
  // the one choice made between places: the marrow's trade, named on the card of the place it will hold in
  const picked = camp.chosen(C), anyTrait = camp.TRAITS.some(tr => camp.traitOpen(C, tr));
  const traitBtn = open && anyTrait && (!isHeld || id === camp.nextSite(C)) ? el('button', 'link trade', picked.length ? null : t('traitNone'), picked.length ? picked.flatMap(tr => [el('b', 'tn', t('tr_' + tr)), el('span', 'nums', `: ${t('trd_' + tr)} `)]).concat(el('b', null, ' ›')) : []) : null;
  if (traitBtn) { traitBtn.id = 'mapTrade'; traitBtn.addEventListener('click', () => { mapTab = 'marrow'; fx('tab', voice.select, null); mapLabels(); }); }
  // fix round (cold play 6): the place just held has its two lines on the card of the place that comes next, where the map opens after a hold
  const before = i > 0 ? ORDER[i - 1] : null, prevBeats = !isHeld && before && camp.held(C, before) ? [`beat_${before}_1`, `beat_${before}_2`] : null;
  // fix round (cold play 4): a held place says what a replay starts with, in one quiet line (it read as news about the place before); the last place sends nothing on, so it does not say it does
  const sentIn = camp.sentFor(C, id), last = i === ORDER.length - 1;
  const from = before ? t('site_' + before) : '', supplyRows = isHeld ? (sup + sentIn ? [['supplyReplay', sup + sentIn, 'how']] : []) : [...(sup ? [['supplyLine', sup, 'supply']] : []), ...(sentIn ? [['sentAhead', sentIn, 'supply']] : [])];
  mapSaid = { id, heal: isHeld ? 'heal_' + mk : null, beats: isHeld ? [`beat_${id}_1`, `beat_${id}_2`] : null, prev: prevBeats, supply: supplyRows.map(r => r[0]), how: !last, met, trade: traitBtn ? (picked.length ? picked : 'none') : null };
  $('siteCard').classList.toggle('done', isHeld);
  $('siteCard').replaceChildren(
    // 0.4.0: a held place shows how far it has recovered (by its marks), what was at stake there and what is next
    el('b', null, t('site_' + id) + (isHeld ? ' · ' + t('heal_' + mk) : '')),
    $('wildHistory'),
    open ? go : el('p', 'small lock', t('lockedSite', { site: t('site_' + ORDER[i - 1]) })), ...(challenge ? [challenge] : []), warn,
    ...(!isHeld && i === 0 ? [el('p', 'small beat', t('campaignStart'))] : []),
    ...(isHeld ? [el('p', 'small beat', t(`beat_${id}_1`)), el('p', 'small beat', t(`beat_${id}_2`, { n: ORDER.filter(site => camp.held(C, site)).length, of: ORDER.length }))] : [
      el('p', 'small' + (prevBeats ? ' ruleAfter' : ''), t('rule_' + id)),
      ...(prevBeats ? prevBeats.map((key, i) => el('p', `small beat was${i === 0 ? ' one' : ''}`, `${i === 0 ? t('earlierScene', { site: t('site_' + before) }) + ' ' : ''}${t(key)}`)) : []),
    ]),
    el('div', 'marks', null, camp.MARKS.map(m => el('span', `mark${C.sites[id]?.[m] ? ' got' : ''}`, null, [pic(C.sites[id]?.[m] ? 'mark_on' : 'mark_off', 22), el('b', null, markName(id, m)), el('i', null, markHow(id, m))]))),
    ...(isHeld && mk < 3 ? [el('p', 'small todo', (m => `${markName(id, m)}: ${markHow(id, m)}`)(camp.MARKS.find(m => !C.sites[id]?.[m])))] : []),
    ...(metBtn ? [metBtn] : []),
    ...supplyRows.map(([k, n, cls]) => el('p', 'small ' + cls, t(k, { n, site: from }))),
    ...(traitBtn ? [traitBtn] : []),
    ...(last ? [] : [el('p', 'small how', t('supplyHow') + ' ' + t('sentHow') + (camp.sentBy(C, id) ? ' ' + t('sentSoFar', { n: camp.sentBy(C, id) }) : ''))]),
  );
  const any = camp.TRAITS.some(tr => camp.traitOpen(C, tr)), mine = camp.chosen(C);
  $('marrowSub').textContent = t(any ? 'marrowSub' : 'marrowLocked');
  $('traits').replaceChildren(...camp.TRAITS.map(tr => {
    const ok = camp.traitOpen(C, tr), o = camp.TRAIT_OPENS[tr];
    const b = el('button', `trait${mine.includes(tr) ? ' on' : ''}${ok ? '' : ' shut'}`, null, [pic(ok ? tr : 'lock', 30), el('span', null, null, [el('b', null, t('tr_' + tr)), el('i', null, ok ? t('trd_' + tr) : o.site ? t('trLockSite', { site: t('site_' + o.site) }) : t('trLockMarks', { n: o.marks }))])]);
    b.setAttribute('aria-pressed', String(mine.includes(tr))); b.disabled = !ok;
    b.addEventListener('click', () => { if (camp.toggleTrait(C, tr)) { storeCamp(); rec.event?.('trait', { trait: tr, on: camp.chosen(C).includes(tr) }); traitSaid = { tr, on: camp.chosen(C).includes(tr) }; fx('trait', voice.select, null); mapLabels(); } });
    return b;
  }));
  $('slotNote').textContent = [traitSaid ? t(traitSaid.on ? 'traitOn' : 'traitOff', { name: t('tr_' + traitSaid.tr) }) : '', t(camp.slots(C) < 2 ? 'slot2' : 'slot2Open', { n: camp.SECOND_SLOT })].filter(Boolean).join(' ');
  $('mapPlaces').hidden = mapTab !== 'places'; $('mapMarrow').hidden = mapTab !== 'marrow';
  $('tabPlaces').classList.toggle('on', mapTab === 'places'); $('tabMarrow').classList.toggle('on', mapTab === 'marrow');
}
// The map is two short pages (the places, the marrow) so that neither is a list cut off by the edge of the screen.
let mapTab = 'places', traitSaid = null, mapSaid = null, mapPaint = null;
for (const [id, tab] of [['tabPlaces', 'places'], ['tabMarrow', 'marrow']]) $(id).addEventListener('click', () => { mapTab = tab; fx('tab', voice.select, null); mapLabels(); });
// The map's Play: the run that waits there goes on; any other place first says which run would end.
function playSite(id, button, warn, wild = false) {
  if (wild && !camp.held(C, id)) return;
  if (s && !done(s) && s.site === id && wildRun(s) === wild) { fx('play', voice.button, null); enterPlay(false); }
  else if (mayReplace(button, warn, wild ? id : null)) { fx('play', voice.button, null); beginRun(id, wild); }
}
function drawMap(tn) {
  const c = $('bodyMap');
  if (mapPaint) art.bodyMap(c.getContext('2d'), c.width, c.height, reduced ? 0 : tn, mapPaint);
}
$('bodyMap').addEventListener('pointerup', e => { // a touch on a canvas brings no click here
  const c = $('bodyMap'), b = c.getBoundingClientRect(), k = Math.min(b.width / 200, b.height / 300), x = (e.clientX - b.left - (b.width - 200 * k) / 2) / k, y = (e.clientY - b.top - (b.height - 300 * k) / 2) / k;
  const hit = ORDER.map(id => [Math.hypot(art.BODY_AT[id][0] - x, art.BODY_AT[id][1] - y), id]).sort((a, b2) => a[0] - b2[0])[0];
  if (hit[0] <= 30) { mapSel = hit[1]; fx('site', voice.select, null); mapLabels(); }
});
// The field guide in three short pages; an entry no page names lands in "the body".
const GUIDE_TABS = { cells: ['eat', 'rush', 'mark', 'help', 'branch'], body: ['col', 'tissue', 'signal', 'memory'], foes: ['bac', 'vir', 'fun', 'cap', 'clu'], places: ['breath', 'knit', 'film', 'tear'] };
let guideTab = 'cells';
for (const g of Object.keys(GUIDE_TABS)) $('gt_' + g).addEventListener('click', () => { guideTab = g; fx('tab', voice.select, null); guideLabels(); });
function guideLabels() {
  const met = camp.GUIDE.filter(k => C.seen[k]).length;
  $('guideCount').textContent = t('guideCount', { n: met, of: camp.GUIDE.length });
  for (const g of Object.keys(GUIDE_TABS)) $('gt_' + g).classList.toggle('on', guideTab === g);
  $('guideList').replaceChildren(...camp.GUIDE.filter(k => (GUIDE_TABS[guideTab].includes(k)) || (guideTab === 'body' && !Object.values(GUIDE_TABS).flat().includes(k))).map(k => {
    const seen = !!C.seen[k], note = seen && opts.get('story') === 'on' && story.fieldNote(k);
    return el('div', `entry${seen ? '' : ' unmet'}`, null, [pic(seen ? k : 'lock', 34), el('span', null, null, [
      el('b', null, seen ? t('g_' + k) : '?'),
      el('i', null, seen ? t('gd_' + k) : t('notMet')),
      ...(note ? [el('small', 'fieldNote', t(note))] : []),
    ])]);
  }));
}
let cameFrom = 'menu';
const openMap = from => { cameFrom = from; traitSaid = null; fx('map', voice.button, null); show('map'); };
$('mapButton').addEventListener('click', () => openMap('menu'));
$('endMap').addEventListener('click', () => { const wild = wildRun(s); mapSel = wild ? s.site : camp.nextSite(C); if (wild) mapTab = 'places'; forget(); s = null; openMap('menu'); });
$('endMarrow').addEventListener('click', () => { if (wildRun(s)) return; fx('marrow', voice.button, null); rec.event('marrow_from_win', { fresh: newTraits.length }); forget(); s = null; mapSel = camp.nextSite(C); mapTab = 'marrow'; openMap('menu'); });
$('mapBack').addEventListener('click', () => { fx('back', voice.button, null); show(cameFrom); });
$('guideButton').addEventListener('click', () => { fx('guide', voice.button, null); rec.event?.('guide_open', { met: camp.GUIDE.filter(k => C.seen[k]).length }); show('guide'); });
// 0.3.3: the pause card opens the field guide too (toasts point to it); Back returns to where it was opened from
let guideFrom = 'menu';
$('guideBack').addEventListener('click', () => { fx('back', voice.button, null); if (guideFrom === 'paused' && s && !done(s)) { show('play'); pause(); } else show(guideFrom === 'map' ? 'map' : 'menu'); guideFrom = 'menu'; });
$('pauseGuide').addEventListener('click', () => { guideFrom = 'paused'; store(); fx('guide', voice.button, null); rec.event?.('guide_open', { met: camp.GUIDE.filter(k => C.seen[k]).length, from: 'pause' }); show('guide'); });

const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() {
  apply(); keyTip.update(); canvas.setAttribute('aria-label', t('title')); for (const b of document.querySelectorAll('.language')) langLabel(b, lang()); document.title = t('title'); menuLabels(); soundLabel(); redrawOpts(); lastHud = ''; lastCard = '';
  if (s && done(s)) endCard(result(s));
  if (screen === 'map') mapLabels();
  if (screen === 'guide') guideLabels();
  if (screen === 'story') drawStory();
}
for (const b of document.querySelectorAll('.language')) b.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); localize(); fx('lang', voice.button, () => bump(b)); });
const toggleSound = () => { prefs.sound = !prefs.sound; storePrefs(); soundLabel(); if (prefs.sound) { snd.unlock?.(); if (!paused) snd.release?.(); } else snd.hold?.(); fx('sound', voice.button, () => bump('#sound')); };
$('sound').addEventListener('click', toggleSound); $('sound2').addEventListener('click', toggleSound);
// Play goes straight into a run: the one that waits, or the first place not yet held. The map is never in the way.
$('play').addEventListener('click', () => {
  refreshRun();
  if (s && !done(s)) { fx('play', voice.button, () => bump('#play')); enterPlay(false); }
  else if (mayReplace($('play'), $('menuWarn'))) { fx('play', voice.button, () => bump('#play')); beginRun(); }
});
$('startCampaign').addEventListener('click', () => {
  mayReplace($('startCampaign'), $('campaignWarn'), null, true);
});
$('again2').addEventListener('click', () => { if (!mayReplace($('again2'), $('menuWarn'), wildRun(s) ? s.site : null)) return; fx('again', voice.button, () => bump('#again2')); beginRun(s && !s.opts.classic ? s.site : 'gut', wildRun(s)); });
$('endAgain').addEventListener('click', () => {
  const wild = wildRun(s);
  if (wild && !mayReplace($('endAgain'), $('retryNote'), lastSite)) return;
  fx('again', voice.button, () => bump('#endAgain')); beginRun(lastSite, wild);
});
$('endNext').addEventListener('click', () => { if (wildRun(s)) return; fx('next', voice.button, () => bump('#endNext')); beginRun(ORDER[ORDER.indexOf(lastSite) + 1] ?? lastSite); });
// The second chance: the lost run as it stood when the calm before its last wave began. It can earn Held only.
$('endRetry').addEventListener('click', () => {
  // never over a run another tab has started since this one was lost
  const again = s && canRetry(s) && !hopeless(s) && ownsCheckpoint() ? retry(s) : null; if (!again) { $('endRetry').hidden = true; $('retryNote').hidden = true; return; }
  retryTip = advice.map(adviceLine).join('\n') || null;
  s = again; writeCheckpoint(s); fx('retry', voice.button, () => bump('#endRetry')); enterPlay(false); rec.event('retry', { wave: s.wave, n: s.stats.retries });
});
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); forget(); s = null; show('menu'); });
$('optsButton').addEventListener('click', () => { const open = $('menuOpts').hidden; $('menuOpts').hidden = !open; $('campaignReset').hidden = !open; $('campaignWarn').hidden = true; armed = null; $('version').hidden = !open; $('optsButton').setAttribute('aria-expanded', String(open)); fx('options', voice.button, () => bump('#optsButton')); });
const optWords = { label: id => t('set_' + id), name: (id, v) => t('set_' + id + '_' + v.replace('.', '_')) };
// 0.6.1: the Shield rule and the nudge are set from the menu; the pause panel keeps its rows (it has no room at 568 px)
const redraws = [opts.panel($('menuOpts'), optWords), opts.panel($('pauseOpts'), { ...optWords, only: opts.ids.filter(id => id !== 'shield' && id !== 'nudge') })];
function redrawOpts() { for (const r of redraws) r(); }
function pause() {
  if (screen !== 'play' || paused) return;
  paused = true; endHold(); dragging = null; press = null; cards('paused'); $('card').hidden = true; $('toast').hidden = true; toastUntil = 0; lastCard = ''; $('pause').style.display = 'none'; snd.hold?.(); store();
  $('trainingNote').hidden = true; document.body.classList.remove('training');
  $('tray').inert = true;
  $('resume').focus({ preventScroll: true }); fx('pause', voice.button, null);
}
function resume() {
  if (!paused) return;
  if (trainingActive() && !trainingSpace) { trainingSpace = TRAINING_H; layoutField(); }
  paused = false; $('tray').inert = false; snd.release?.(); cards(null); $('pause').style.display = 'grid'; last = now(); lastHud = ''; lastCard = ''; fx('resume', voice.button, () => bump('#pause'));
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (s && !done(s)) { store(); rec.end('left', { wave: s.wave, vit: +s.vit.toFixed(2), seconds: Math.round(s.tick / TPS), site: s.site, v: VERSION, wild: wildRun(s) }); }
  paused = false; snd.release?.(); fx('menu', voice.button, null); show('menu');
});
// Calling the next wave early: tap the status line between waves. What it brings already waits at the gaps.
// The first tap asks. The second calls while that question is shown. The HUD clears the question after 4 s.
// A tap in the half second after the line came back (the build bar stood there a moment ago) does nothing.
let callArm = -1, statusBack = 0;
const callArmed = () => callArm >= 0;
$('status').addEventListener('click', () => {
  if (!playing() || !canCall(s)) return;
  const tn = performance.now(); if (statusBack && tn - statusBack < 500) return;
  if (!callArmed()) { callArm = tn + 4000; lastHud = ''; hud(); say($('callAction').textContent); fx('ask', voice.select, () => bump('#callAction')); rec.event('call_ask', { wave: s.wave }); return; }
  callArm = -1; act(s, { t: 'call' }); pump();
});
$('status').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('status').click(); }
  if (e.key === 'PageDown' || e.key === 'PageUp') {
    const line = $('statusLine');
    e.preventDefault();
    line.scrollTop += e.key === 'PageDown' ? line.clientHeight : -line.clientHeight;
  }
});
$('guard').addEventListener('click', () => {
  if (!playing() || $('guard').hidden || !act(s, { t: 'guard' })) return;
  callArm = -1; lastHud = ''; pump();
});
onLeave(pause);
// What another tab (or an older build in one) has stored since this page last looked: the campaign key, and the
// round 2 key too, which an old build still writes. A lost run on its end card stays while nothing else was stored.
function refreshRun() {
  if (read(RUN_KEY) === checkpoint && read(SAVE_KEY) === oldSeen) return;
  s = takeStored();
  if (s && done(s)) showLost(); else show('menu');
}
// A lost run that still has its second chance, found in storage: its end card again, counted once (finish() is not run).
function showLost() { gained = []; newTraits = []; lastSite = s.site; advice = explain.advise(explain.sinceTry(result(s)), told[s.site] ?? []); endCard(result(s)); show('end'); endKeys.shown(); }
addEventListener('storage', e => {
  if (e.key === RUN_KEY || e.key === SAVE_KEY || e.key === null) refreshRun();
  // A removed primary signals a reset. Award deletions alone must never trigger a mirror write.
  const reset = e.key === null || (e.key === camp.CAMPAIGN_KEY && e.newValue === null);
  if (!reset && ((camp.isAwardKey(e.key) && e.newValue === null) || resetPending())) return;
  if (reset) { knownAwards.clear(); C = camp.fresh(); openingSeen = false; }
  if (e.key === camp.CAMPAIGN_KEY) {
    for (const raw of [e.oldValue, e.newValue]) {
      if (typeof raw === 'string' && camp.needsArchive(raw)) archiveCampaign(raw);
    }
  }
  if (e.key === camp.CAMPAIGN_KEY || camp.isAwardKey(e.key) || e.key === null) {
    const raw = read(camp.CAMPAIGN_KEY), there = camp.loadRaw(raw);
    campRefused = stored(raw) && !there;
    if (camp.needsArchive(raw, there) && (e.key !== camp.CAMPAIGN_KEY || e.newValue === raw)) archiveCampaign(raw);
    if (there) C = camp.merge(C, there);
    C = camp.readAwards(C, readAward);
    if (there && e.key === camp.CAMPAIGN_KEY && e.newValue === raw) mirrorAwards(there);
    if (screen !== 'play') show(screen);
  }
});

// ---------------------------------------------------------------- first-time help
const help = hint(canvas, {
  kind: 'tap', key: 'defence:hint', delay: 3000, label: t('hintTap'),
  bottom: () => Math.round(H - safe.b - toScreen(...(s ? site() : SITES.gut).niches[(s ? site() : SITES.gut).crossing[1]]).y),
  when: () => screen === 'play' && !paused && !lesson && hintsOn() && !!s && !s.pools.some(Boolean) && sel === null,
  played: hadSave || prefs.runs > 0,
});

// ---------------------------------------------------------------- for checks
window.defenceState = () => ({
  screen, paused, sound: prefs.sound, settings: opts.snapshot(), lang: lang(), version: VERSION,
  story: storyFlow && { key: storyFlow.sequence[storyFlow.index].key, total: storyFlow.sequence.length, index: storyFlow.index },
  training: screen === 'play' && !paused ? lesson : null, trainingPoint: screen === 'play' && trainingPoint ? toScreen(...trainingPoint) : null, mapSelected: mapSel,
  site: s?.site ?? null, classic: !!s?.opts.classic, wild: wildRun(s), waves: s ? waveCount(s) : null, retries: s?.stats.retries ?? 0,
  wave: s?.wave ?? null, phase: s?.phase ?? null, vit: s ? +s.vit.toFixed(2) : null, prot: s?.prot ?? null, tick: s?.tick ?? 0, sel, pending,
  pools: s ? s.pools.map(p => p && { kind: p.kind, lv: p.lv, br: p.br ?? null, hot: p.hot > s.tick }) : null, zones: s ? (s.zones ?? []).filter(z => z.until > s.tick).length : 0,
  foes: s?.foes.length ?? 0, carry: s?.col.carry ?? 0, collector: s ? toScreen(s.col.x, s.col.y) : null, rest: s ? { x: s.col.ax, y: s.col.ay } : null,
  niches: V && s ? site().niches.map(([x, y]) => toScreen(x, y)) : V ? SITES.gut.niches.map(([x, y]) => toScreen(x, y)) : null, view: V && { ox: V.ox, oy: V.oy, w: V.w, h: V.h, s: V.s },
  things: s && V ? { foes: s.foes.slice(0, 12).map(f => ({ k: f.k, ...toScreen(f.x, f.y) })), hosts: s.hosts.map(h => ({ inf: h.inf, ...toScreen(h.x, h.y) })), home: toScreen(HOME.x, HOME.y) } : null,
  card: (() => { const c = s && screen === 'play' ? cardNow() : null; return c && { icon: c.icon, title: c.title, text: c.text, more: c.more ?? '', ...(c.brief ? { brief: c.brief } : {}), ...(c.shut ? { shut: c.shut } : {}), ...(c.sum ? { sum: c.sum, becomes: c.becomes } : {}) }; })(),
  guided: !!s && screen === 'play' && guided(), status: $('statusLine').textContent, want: s && screen === 'play' ? want() : null,
  films: s?.films ? s.films.map((f, i) => ({ up: f.up, ...toScreen(filmsOf(s)[i]?.x ?? 0, filmsOf(s)[i]?.y ?? 0) })) : null,
  tear: s && V && tear() ? { ...toScreen(tear().x, tear().y), swept: s.stats.swept ?? 0 } : null,
  inspect: inspect?.what ?? null, marks: camp.marksTotal(C), held: ORDER.filter(id => camp.held(C, id)), traits: camp.chosen(C), seen: Object.keys(C.seen).length,
  firstOpenMs: firstOpenAt === null ? null : Math.round(firstOpenAt - (playAt ?? loadAt)), result: s && done(s) ? result(s) : null,
  teach: s && screen === 'play' ? teachPool() : null, restGhost: !!s && restGhost(), chipsTop: s && V && s.phase === 'calm' && !done(s) ? Math.round(V.oy + (54 + Math.max(0, cardLow + 8 - 54) - 2) * V.s) : null,
  fx: fxLog().slice(-30), hint: !!help?.shown, frames,
});
// Checks play a run forward with the scripted players in bots.mjs (the same inputs a player has), to reach a screen.
if (new URLSearchParams(location.search).has('test')) window.defenceAdvance = async (name, seconds) => {
  const { drive } = await import('./bots.mjs');
  drive(s, name, Math.round(seconds * TPS), e => handle(e));
  lastHud = ''; return window.defenceState();
};

resize();
localize();
if (s && done(s)) { if (opts.get('retry') === 'on') showLost(); else { forget(); s = null; } }
requestAnimationFrame(frame);
