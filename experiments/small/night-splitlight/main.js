import { sound, musicSwitch } from '../../kit/audio.js';
import { drag } from '../../kit/drag.js?v=2';
import { hint } from '../../kit/hint.js';
import { home } from '../../kit/home.js';
import { lab, agentRun } from '../../kit/lab.js';
import { isPauseKey, onLeave } from '../../kit/pause.js';
import { keyLine } from '../../kit/keys.js';
import { shareLink } from '../../kit/room.js';
import { tomorrow } from '../../kit/tomorrow.js';
import { withSrc } from '../../kit/friend.js';
import { read, readJson, readNumber, write, writeJson } from '../../kit/save.js';
import { screens } from '../../kit/screens.js';
import { settings } from '../../kit/settings.js';
import { stuck } from '../../kit/stuck.js';
import { playZoom } from '../../kit/zoom.js';
import { bandColour, draw, effects, receiverPoint } from './art.js';
import { isLit, lightNews, ordinals } from './cues.js';
import { controlsOf, denseLights, exposeFor, fed, makeBench, setValue, trace } from './bench.js';
import { current, dailyLevel, today } from './daily.js';
import { freeBench } from './free.js';
import { film } from './film.js';
import { liveRun as runAlive, readRun, saveDaily } from './streak.js';
import { DIAL_KEYS, turnCounter } from './turns.js';
// The day of the bench on screen. A shared link (?daily&day=) opens its day; Today from the plates opens the real UTC
// day at the moment it is pressed, so a tab left open past midnight or a shared bench never stands in for today.
const nowDay = () => new Date().toISOString().slice(0, 10);
let benchDay = today, pastDay = today !== current;
// From this day the daily's par is the play rule's (solver.js playPar); days before keep the par they showed.
const PLAY_PAR_FROM = '2026-12-10';
import { LEVEL_SETS } from './levels.js';
import { par as solverPar, playPar } from './solver.js';
import { lang } from './words.js';

const { t } = lang;
const tip = keyLine(() => t('keys')); // with ?keys=1 (docs/agent-play.md)
const el = id => document.getElementById(id);
const canvas = el('field'), ctx = canvas.getContext('2d'), slider = el('angle');
const key = 'night-splitlight:';
// The finish is a setting (Nocturne by default); ?look=oxide still opens the copper finish for that visit.
const askedLook = new URLSearchParams(location.search).get('look') === 'oxide' ? 'oxide' : null;
let look = askedLook || 'nocturne';
// The plates in play: the wide set by default, the earlier ones by the Plates setting (levels.js). Same count in both.
let LEVELS = LEVEL_SETS.wide;
playZoom({ surface: '#field' }); // menus and text zoom, the play surface does not (WCAG 1.4.4; note #74)
const COUNT = LEVELS.length;
// The saved plate is the highest unlocked plate, a plain number, as in the first version (1 to 6 then, 1 to 18 now).
const lastPlate = () => Math.min(COUNT, Math.max(1, Math.trunc(readNumber(key + 'plate', 1))));
let high = lastPlate(), audible = read(key + 'sound') !== 'off';
// A bright bell bed under the bench (beads lab-13r); the device-wide Music switch silences it, Sound silences all.
const audio = sound({ on: () => audible, music: { preset: 'bell', bpm: 72, key: 4, volume: 0.85 } });
let mus = null;
let level, state, rules, dense, screen, reveal = 0, previous = performance.now(), redraw = true, mode = 'plates';
let parInfo = { par: 1 }, lastKeyTurn = -Infinity, nextTickSound = 0, nextChargeSound = 0;
// The hint (kit/stuck.js): the trace at the plate's answer, drawn as dashed last legs (art.js target) once asked for.
let ghost = null, lastWords = '';
// Each colour is a pitch of a pentatonic scale on C, red lowest, so any set of receivers sounds as a chord.
const PITCH = [261.63, 293.66, 329.63, 392, 440, 523.25];
// White sounds as an open C major triad on the same pitches as the colours, so it never beats against red.
const WHITE = [261.63, 392, 523.25];
const litCount = () => state.targets.filter(isLit).length;
// Sparks, rings and the flash of an exposure, in canvas units (art.js effects). Haptics where the browser has them.
// sweeps: the spectrum running round the rail from a receiver when the plate is exposed ({ at: angle, age, wide }).
const fx = { sparks: [], rings: [], sweeps: [], flash: 0 };
const buzz = pattern => { try { if (audible && !reducedMotion.matches && navigator.vibrate) navigator.vibrate(pattern); } catch {} };
function spark(target, n, speed) {
  if (reducedMotion.matches) return;
  const [x, y] = receiverPoint(target, state.elapsed);
  fx.rings.push({ x, y, age: 0, band: target.band });
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + target.band, v = speed * (.45 + ((i * 37) % 11) / 11 * .55);
    fx.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .6 + ((i * 13) % 7) / 14, band: target.band < 0 ? i % 6 : target.band });
  }
}
function stepFx(dt) {
  fx.flash = Math.max(0, fx.flash - dt * 2.2);
  for (const r of fx.rings) r.age += dt;
  fx.rings = fx.rings.filter(r => r.age < .7);
  for (const p of fx.sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy = p.vy * .96 + 40 * dt; }
  fx.sparks = fx.sparks.filter(p => p.life > 0);
  for (const w of fx.sweeps) w.age += dt;
  fx.sweeps = fx.sweeps.filter(w => w.age < 1.2);
}
const fxLive = () => fx.flash > 0 || fx.rings.length || fx.sparks.length || fx.sweeps.length;
const best = () => { const b = readJson(key + 'best', {}); return b && typeof b === 'object' ? b : {}; };

const show = screens(['paused', 'result'], name => {
  const returningToPlay = name === 'play' && (screen === 'paused' || screen === 'result');
  screen = name;
  document.querySelector('.instrument').inert = name === 'paused';
  el('pause').disabled = name === 'result';
  // No enabled dial with nothing to turn (the free bench with every part removed).
  // Nor while an exposed plate waits for its result (a pause and Resume in those 1.4 s used to switch the dial on).
  slider.disabled = name === 'result' || !!state?.won || (mode === 'free' && !free.selected());
  document.body.classList.toggle('finished', name === 'result');
  fitName(); // on its side the name shares its row with the buttons while the result is up
  previous = performance.now();
  if (returningToPlay) (!slider.disabled ? slider : mode === 'free' ? el('free-tools').querySelector('button:not(:disabled)') : el('pause'))?.focus({ preventScroll: true });
  else if (name !== 'play') el(name === 'paused' ? 'resume' : 'next').focus({ preventScroll: true });
});

// Play recording for the game lab (kit/lab.js): one run for each plate the player starts to turn. kit/home.js adds
// the way back to /small/ and tells the home how the run ended.
const rec = home(lab('night-splitlight', { lang: lang.lang, notice: 'b' }), { back: ['#paused .card', '#result .pair'], lang: lang.lang });
mus = musicSwitch({ rec, buttons: ['music'], words: on => t(on ? 'musicOn' : 'musicOff') });
// The pause card records each change and every run starts with the settings in use.
const set = settings('night-splitlight', {
  plates: { values: ['wide', 'classic'], def: 'wide' },
  look: { values: ['nocturne', 'oxide'], def: 'nocturne' },
  dial: { values: ['normal', 'large', 'fine'], def: 'normal' },
  beams: { values: ['white', 'tinted'], def: 'white' },
  // When a drag costs its turn: as soon as it moves the part (today's rule), or when the player lets go, with the beam
  // as it stood before the drag kept on the bench as a dashed ghost, and no turn for a drag that ends where it began.
  turns: { values: ['move', 'release'], def: 'move' },
  // The free bench only: a coloured receiver lights for any light that holds its colour, or for its colour alone.
  receivers: { values: ['any', 'exact'], def: 'any' },
  // The free bench only, the polish round's wildcard: the bench keeps the light that has crossed it (film.js).
  trails: { values: ['off', 'on'], def: 'off' },
  // Numbers beside the colours, 1 red to 6 violet (cues.js, art.js). Its button is on the pause card of every bench, in a
  // row that was there already: a plate's options have no room for a sixth row.
  marks: { values: ['off', 'on'], def: 'off' },
}, { rec });
const marksOn = () => set.get('marks') === 'on';
const exposure = film();
let filmDue = false;
const trailsOn = () => mode === 'free' && set.get('trails') === 'on';
// The free bench (free.js): its own parts, its own key, no run and no result.
const free = freeBench({ strict: () => set.get('receivers') === 'exact' });
// The options on the pause card are those of the bench in play.
// Turn counts is for the plates: the daily is one bench with one score for everyone, so it keeps the one rule.
const shown = [], PLAY_OPTIONS = ['plates', 'look', 'dial', 'beams', 'turns'], DAILY_OPTIONS = ['plates', 'look', 'dial', 'beams'], FREE_OPTIONS = ['receivers', 'trails', 'look', 'dial'];
shown.push(...PLAY_OPTIONS);
LEVELS = LEVEL_SETS[set.get('plates')] || LEVEL_SETS.wide;
// ?look=oxide sets the finish like a press on the setting would, so the panel shows it and Nocturne switches back
// (automated review, PR 899: the link used to leave the panel on Nocturne, and pressing it did nothing).
if (askedLook && set.get('look') !== askedLook) set.quiet(() => set.set('look', askedLook));
look = set.get('look');
document.documentElement.dataset.look = look;
document.documentElement.dataset.dial = set.get('dial');
let tinted = set.get('beams') === 'tinted';
const drawOptions = set.panel(el('options'), {
  only: shown,
  label: id => t({ plates: 'setPlates', look: 'setLook', dial: 'setDial', beams: 'setBeams', turns: 'setTurns', receivers: 'setReceivers', trails: 'setTrails' }[id]),
  name: (id, v) => t('set-' + v),
  onChange: (id, v) => {
    if (id === 'dial') document.documentElement.dataset.dial = v;
    if (id === 'beams') { tinted = v === 'tinted'; redraw = true; }
    if (id === 'receivers' && mode === 'free') { free.retrace(); freeChanged(); texts(); }
    if (id === 'trails') { exposure.clear(); filmDue = v === 'on'; redraw = true; if (state) texts(); }
    if (id === 'look') { look = v; document.documentElement.dataset.look = look; redraw = true; }
    if (id === 'plates') { LEVELS = LEVEL_SETS[v] || LEVEL_SETS.wide; if (state && mode === 'plates') restart(state.id, 'plates'); }
  },
});
let runOpen = false;
function summary() {
  return { level: state.id, mode, day: mode === 'daily' ? benchDay : undefined, captured: litCount(), targets: state.targets.length,
    seconds: Math.round(state.elapsed * 10) / 10, plate: high, turns: state.turns, par: parInfo.par, hinted: aid.hinted || undefined };
}
function runEnd(outcome) {
  if (!runOpen) return;
  runOpen = false;
  rec.end(outcome, summary());
}

// ---------- words ----------
const CONTROL_WORD = { prism: { turn: 'turnPrism', slide: 'slidePrism' }, mirror: { turn: 'turnMirror', slide: 'slideMirror' },
  grating: { turn: 'turnGrating', slide: 'slideGrating' }, lens: { turn: 'turnLens', slide: 'slideLens' } };
const controlWord = ([p, dof]) => {
  const part = level.parts[p];
  if (part.kind === 'prism' && part.cut.length === 3 && part.cut[1] - part.cut[0] === 90 && level.parts.length > 1) return t('turnGlass');
  return t(CONTROL_WORD[part.kind]?.[dof] || 'turnPrism');
};
const dayLabel = () => { try { return new Date(benchDay + 'T12:00:00Z').toLocaleDateString(lang.lang(), { day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch { return benchDay; } };
function texts() {
  lang.apply();
  document.title = t('title'); tip.update();
  el('pause').setAttribute('aria-label', t('pause'));
  if (!state) { canvas.setAttribute('aria-label', t('canvasAria', { do: t('turnPrism') })); return; }
  // The bench is described by the parts this plate's dial moves (2026-12-14: it said "Turn the glass" on mirror plates).
  canvas.setAttribute('aria-label', t('canvasAria', { do: controlsOf(level).map(controlWord).join(', ') }));
  if (mode === 'free') canvas.setAttribute('aria-label', t('freeAria'));
  el('plate').textContent = mode === 'free' ? t('freePlate') : mode === 'daily' ? t(pastDay ? 'sharedPlate' : 'dailyPlate', { day: dayLabel() }) : t('plate', { n: String(state.id).padStart(2, '0'), of: String(COUNT).padStart(2, '0') });
  el('plate-name').textContent = mode === 'free' ? t('freeName') : mode === 'daily' ? t(pastDay ? 'sharedName' : 'dailyName') : t(level.key);
  const run = runLine(liveRun());
  optics();
  el('daily').textContent = mode === 'plates' ? t('today') : t('plates');
  el('daily').setAttribute('aria-label', el('daily').textContent + (mode === 'plates' && run ? ', ' + run : ''));
  el('daily').classList.toggle('done', mode === 'plates' && dailySave()?.day === nowDay());
  el('free').textContent = mode === 'free' ? t('plates') : t('freeOpen');
  if (mode === 'free') el('restart').textContent = t('freeReset');
  if (card) resultWords(); // an exposed plate's result follows a language switch too
  shown.splice(0, shown.length, ...(mode === 'free' ? FREE_OPTIONS : mode === 'daily' ? DAILY_OPTIONS : PLAY_OPTIONS));
  tools();
  syncDial();
  nameDial();
  el('sound').textContent = audible ? t('soundOn') : t('soundOff');
  el('sound').setAttribute('aria-pressed', String(audible)); mus?.draw();
  el('marks').textContent = marksOn() ? t('marksOn') : t('marksOff');
  el('marks').setAttribute('aria-pressed', String(marksOn()));
  el('pick').textContent = t('choose'); el('pick').hidden = mode !== 'plates';
  readout();
  fitName();
  aid.draw(); drawOptions();
}
// The one line over the bench. A coach line (below) comes first while it is up. The daily shows its run, and before a
// player has any run record, what the daily is. Only the run's own key is read for that, never the daily's record.
function optics() {
  el('optics').textContent = coach ? t(coach)
    : mode === 'free' ? t(set.get('receivers') === 'exact' ? 'freeExact' : trailsOn() ? 'freeTrails' : 'freeHow')
    : mode === 'daily' ? (pastDay || state.won ? '' : runLine(liveRun()) || (storedRun() ? '' : t('dailyHow')))
    : level.idea === 'porro' ? t('reflection') : level.idea === 'gratingMirror' ? t('whiteLight') : '';
}
// One short line at the moment it matters, each shown once (new key night-splitlight:told, { id: 1 }; a lost write only
// shows a line again). It stays 8 seconds, or until the plate is exposed or another bench opens. The flag is written by
// the first frame that has the line on screen (frame()), so a line nobody could see is not spent.
const told = () => { const v = readJson(key + 'told', null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
function tell(id) { const v = told(); if (!v[id]) writeJson(key + 'told', { ...v, [id]: 1 }); }
let coach = '', coachTimer = 0, unsaid = null; // unsaid: { id, on: the screen the line shows on }
function hush() { clearTimeout(coachTimer); unsaid = null; if (!coach) return; coach = ''; if (state) optics(); }
// aloud: also read the line out. Not for a line shown as a plate opens: the plate's own name and dial are being read
// then, and that announcement stays exactly as it was (the line is the bench's description, #optics, all the same).
function coachLine(id, word, aloud = true) {
  if (coach === word || told()[id]) return;
  coach = word; unsaid = { id, on: 'play' }; clearTimeout(coachTimer); coachTimer = setTimeout(hush, 8000);
  optics(); if (aloud) el('say').textContent = t(word);
}
// The dial's name, on its label and on the range itself (a tool that reads only the control still gets it).
const FREE_WORD = { lamp: 'turnLamp', prism: 'turnPrism', mirror: 'turnMirror', receiver: 'moveReceiver' };
function nameDial() {
  const word = mode === 'free' ? t(FREE_WORD[free.selected()?.k] || 'freeEmpty') : controlWord(controlsOf(level)[state.selected]);
  el('dial-label').textContent = word;
  slider.setAttribute('aria-label', word);
}
// A plate name that does not fit on one line drops to two smaller lines, so the header never grows.
function fitName() {
  const name = el('plate-name');
  name.classList.remove('two');
  if (name.scrollWidth > name.clientWidth + 1) name.classList.add('two');
}
addEventListener('resize', fitName);
// The receivers in words, for a screen reader: one line each, the colour it wants and whether it has it. The list is not
// live, and a line is written only when it changes. What is spoken comes from `news`, once the player's move rests; the
// count beside the plate's name is not spoken any more (it was, on every change during a drag).
const lightLine = target => {
  const n = ordinals(state.targets)[state.targets.indexOf(target)];
  return t(isLit(target) ? 'lightOn' : 'lightOff', { colour: colourWord(target.band), n: n ? ' ' + n : '' });
};
function lightList() {
  const box = el('lights');
  while (box.children.length > state.targets.length) box.lastChild.remove();
  state.targets.forEach((target, i) => {
    const row = box.children[i] || box.appendChild(document.createElement('li')), line = lightLine(target);
    if (row.textContent !== line) row.textContent = line;
  });
}
const news = lightNews({ read: () => screen === 'play' ? state.targets : null, say: changed => { el('light-say').textContent = changed.map(lightLine).join('. ') + '.'; } });
let shownTurns = 0;
function readout() {
  el('captured').textContent = litCount() + ' / ' + state.targets.length;
  lightList();
  // A counted turn shows: the count pulses once. The first time a plate goes over par, one line says how to look first.
  if (mode !== 'free' && state.turns > shownTurns) {
    const box = el('turns'); box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick');
    if (!state.won) tickSound();
    // Not on the opening plate: there nothing has said yet what a turn is.
    if (mode === 'plates' && state.id > 1 && !state.won && state.turns > parInfo.par && turnRule() === 'move') coachLine('over', 'coachOver');
  }
  shownTurns = state.turns;
  const counts = { n: state.turns, par: parInfo.par }, none = mode === 'free' && t('freeNoPar');
  el('turns').replaceChildren(Object.assign(document.createElement('span'), { className: 'long', textContent: none || t('turns', counts) }),
    Object.assign(document.createElement('span'), { className: 'short', textContent: none || t('turnsShort', counts) }));
}

// ---------- the free bench's tools ----------
const TOOL_ICON = {
  lamp: '<path d="M3 9h8v6H3zM11 12h6"/>', prism: '<path d="M10 6 18 20H2Z"/>', mirror: '<path d="M4 20 16 8"/><path d="M7 21 19 9" opacity=".45"/>',
  receiver: '<rect x="2" y="10" width="15" height="6" rx="3" transform="rotate(-38 9.5 13)"/><circle cx="15" cy="18" r="1.6"/>',
  next: '<path d="M4 12h14M13 6l6 6-6 6"/>', colour: '<circle cx="12" cy="12" r="7"/><text x="12" y="16" text-anchor="middle"></text>', remove: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
};
const PLUS = '<path d="M20 2v6M17 5h6"/>';
const TOOLS = [['lamp', 'addLamp'], ['prism', 'addPrism'], ['mirror', 'addMirror'], ['receiver', 'addReceiver'], ['next', 'nextPart'], ['colour', 'nextColour'], ['remove', 'removePart']];
const COLOUR_WORD = ['colRed', 'colOrange', 'colYellow', 'colGreen', 'colBlue', 'colViolet'];
const colourWord = band => t(band < 0 ? 'colWhite' : COLOUR_WORD[band]);
el('free-tools').replaceChildren(...TOOLS.map(([id]) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.dataset.tool = id;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${TOOL_ICON[id]}${id in FREE_WORD ? PLUS : ''}</svg>`;
  b.onclick = () => {
    audio.unlock();
    if (mode !== 'free' || screen !== 'play') return;
    el('light-say').textContent = ''; // so the same words after another press are a change, and are read out again
    endCarry(); // a tool pressed while a part is carried (by keyboard, by another finger) ends the carry first
    if (id === 'next') free.next(); else if (id === 'colour') free.colour(); else if (id === 'remove') free.remove(); else free.add(id);
    freeChanged();
    const it = free.selected();
    el('say').textContent = !it ? t('freeEmpty') : id === 'colour' ? colourWord(it.band) : el('dial-label').textContent;
    // A button that has just switched itself off (the last part removed, a kind now full) hands the focus to the dial's row.
    if (b.disabled) (slider.disabled ? el('free-tools').querySelector('button:not(:disabled)') : slider)?.focus({ preventScroll: true });
  };
  return b;
}));
// Two rows on every screen: the four things to add, then next, colour and remove.
el('free-tools').children[3].after(Object.assign(document.createElement('i'), { className: 'break' }));
function tools() {
  const on = mode === 'free', it = on ? free.selected() : null;
  el('free-tools').hidden = !on;
  if (!on) { canvas.removeAttribute('tabindex'); return; }
  canvas.tabIndex = 0;
  for (const b of el('free-tools').querySelectorAll('button')) {
    const id = b.dataset.tool, word = TOOLS.find(([tool]) => tool === id)[1];
    b.disabled = id === 'next' ? free.items().length < 2 : id === 'colour' ? !(it && 'band' in it) : id === 'remove' ? !it : free.full(id);
    b.setAttribute('aria-label', id === 'colour' && it && 'band' in it ? `${t(word)}: ${colourWord(it.band)}` : t(word));
    if (id === 'colour') {
      b.querySelector('circle').style.fill = it && 'band' in it ? bandColour(it.band) : 'none';
      b.querySelector('text').textContent = marksOn() && it?.band >= 0 ? it.band + 1 : '';
    }
  }
  if (screen === 'play') slider.disabled = !it;
}
// After any change on the free bench: take its new trace, sound a receiver that just got its light, redraw the controls.
function freeChanged() {
  ({ level, rules, dense } = free.view());
  const now = performance.now();
  const lit = free.fresh();
  if (now >= nextTickSound && lit.length) { tone(lit[0], .35, .04); buzz(8); nextTickSound = now + 90; }
  filmDue = trailsOn();
  redraw = true;
  syncDial(); nameDial(); readout(); tools();
  news.moved();
}
const here = () => mode === 'free' ? free.value() : state.values[state.selected];

// ---------- the parts the dial can move ----------
const ICON = {
  prism: '<path d="M12 4 21 19H3Z"/>', mirror: '<path d="M5 19 19 5"/><path d="M8 20 20 8" opacity=".45"/>',
  grating: '<path d="M6 4v16M10 4v16M14 4v16M18 4v16"/>', lens: '<path d="M12 3c4 4 4 14 0 18c-4-4-4-14 0-18Z"/>',
  slide: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>', glass: '<path d="M5 19V5h0L19 19Z"/>',
};
function chips() {
  const box = el('parts');
  const list = controlsOf(level);
  box.hidden = list.length < 2;
  box.replaceChildren(...(list.length < 2 ? [] : list.map(([p, dof], i) => {
    const part = level.parts[p];
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.control = i;
    const glass = part.kind === 'prism' && part.cut.length === 3 && part.cut[1] - part.cut[0] === 90;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[dof === 'slide' ? 'slide' : glass ? 'glass' : part.kind]}</svg>`;
    b.setAttribute('aria-label', controlWord([p, dof]));
    b.onclick = () => select(i);
    return b;
  })));
  markChips();
}
function markChips() {
  for (const b of el('parts').children) {
    const on = Number(b.dataset.control) === state.selected;
    b.setAttribute('aria-pressed', String(on));
  }
  document.body.classList.toggle('teach-parts', controlsOf(level).length > 1 && !read(key + 'parts'));
}
function select(i) {
  if (!state || state.won || screen !== 'play' || i === state.selected) return;
  settleTurn(); // a drag still waiting is counted before another part is chosen
  state.selected = i;
  steering.rebase(); // a finger still on the bench turns the new part from where that part stands
  lastKeyTurn = -1e9; // moving another part is another turn
  if (controlsOf(level).length > 1) write(key + 'parts', '1');
  syncDial();
  nameDial();
  markChips();
  redraw = true;
}

// ---------- plates ----------
function dailySave() { const d = readJson(key + 'daily', null); return d && typeof d === 'object' ? d : null; }
// The daily run: how many days in a row today's bench was exposed, in its own key ({ last, run, best }); the daily's own
// record is written as before and never read for the run (it cannot say when its bench was finished). Days are
// the shared UTC day. A gap is never shown as a loss: a run that is not alive shows nothing, and the next bench starts one.
// (streak.js holds the rules.)
const storedRun = () => readRun(readJson(key + 'streak', null));
const liveRun = () => runAlive(storedRun(), nowDay());
let card = null; // the exposed plate's result: what was decided when it was exposed (finishPlate), put in words by resultWords
const runLine = n => n >= 1 ? t(n === 1 ? 'run1' : 'runN', { n }) : '';
function open(next, nextMode = 'plates', day = nowDay()) {
  if (state) { endCarry(); turns.drop(); runEnd('quit'); }
  steering.reset();
  lastKeyTurn = -Infinity; downAt = null;
  const was = mode;
  mode = nextMode;
  if (mode === 'daily') { benchDay = day; pastDay = day !== nowDay(); }
  fx.sparks = []; fx.rings = []; fx.sweeps = []; fx.flash = 0;
  for (const id of glints) clearTimeout(id);
  exposure.clear(); filmDue = trailsOn();
  if (mode === 'free') {
    // The free bench has no run: one event says it was opened, and with how many parts.
    if (was !== 'free') free.load(); // the layout as saved now, unless this page's last write of it failed (free.js)
    if (was !== 'free') rec.event('free-bench', { parts: free.items().length, receivers: set.get('receivers'), trails: set.get('trails') });
    ({ level, state, rules, dense } = free.view());
    parInfo = { par: 0 };
  } else {
    level = mode === 'daily' ? dailyLevel(benchDay) : LEVELS[next - 1];
    state = makeBench(level);
    const parRule = benchDay < PLAY_PAR_FROM ? solverPar : playPar;
    parInfo = mode === 'daily' ? parRule(level, state.targets, state.start, level.answer) : platePar(level);
    // The pars the result's row will ask for, worked out here and not in the frame that exposes the plate.
    if (mode === 'plates') { const b = best(); LEVELS.forEach((plate, i) => atPar(plate, b[i + 1])); }
    retrace();
  }
  reveal = 0; card = null;
  redraw = true;
  hush(); shownTurns = 0;
  if (mode === 'free') tell('free'); // a player who has been here needs no pointer to it
  aid.level(mode + ':' + state.id);
  ghost = aid.hinted && mode === 'plates' ? trace(level, level.answer) : null;
  if (el('share-text')) el('share-text').hidden = true;
  document.body.classList.toggle('guide', mode === 'plates' && state.id === 1);
  document.body.classList.toggle('daily', mode === 'daily');
  document.body.classList.toggle('free', mode === 'free');
  chips();
  texts();
  callControl();
  // The second plate onwards, once: what the count beside "par" is.
  if (mode === 'plates' && state.id > 1) coachLine('turn', 'coachTurn', false);
  audio.release();
  show('play');
  tools();
  el('light-say').textContent = ''; news.reset(state.targets);
}
// A plate that moves something else than the plate before it says so: the dial's label pulses, and the line is read
// aloud (2026-12-14: plate 7 turns the mirror, not the glass, and nothing told the player). Every plate is announced.
function callControl() {
  if (mode === 'free') { lastWords = ''; el('say').textContent = `${el('plate-name').textContent}. ${t('freeHow')}`; return; }
  const words = controlsOf(level).map(controlWord).join(', ');
  const changed = lastWords && words !== lastWords && mode === 'plates';
  lastWords = words;
  el('say').textContent = `${el('plate-name').textContent}. ${words}.`;
  const label = el('dial-label');
  label.classList.remove('call');
  if (changed) { void label.offsetWidth; label.classList.add('call'); }
}
function retrace() {
  rules = trace(level, state.values);
  // 16 and 26 lights put a drawn ray on each of the six rule bands (5k + 1 evenly spaced), so a receiver the rules feed
  // always has a drawn ray reaching it (2026-12-07 review: with 15 a grating's blue could light a receiver unseen).
  dense = trace(level, state.values, denseLights(level.parts.some(p => p.kind === 'grating') ? 16 : 26), 240);
}
// source: the pointer that moved the part, or 'key' for the keyboard and the ±1 buttons.
function setControl(i, position, source = 'key') {
  if (mode === 'free') { if (screen === 'play' && free.dial(position)) freeChanged(); return; }
  if (screen !== 'play' || state.won) return;
  advance(performance.now());
  if (state.won || !Number.isFinite(position)) return;
  // A drag that waits is settled before anything but itself changes the bench: here the part still stands where the drag
  // left it (review 3: Shift+arrow after a drag away and back counted two turns, and the reverse counted one).
  if (turns.claim(source, i)) afterTurn();
  // A press that moves nothing (a still mouse button, a tap at the dial's end) neither starts the clock nor the run.
  if (state.values[i] === Math.max(0, Math.min(1, position))) return;
  const from = state.values[i];
  const changed = setValue(state, i, position);
  if (!runOpen && state.started) { runOpen = true; rec.start({ ...mus.snapshot(), ...set.snapshot(), turns: turnRule(), level: state.id, mode, day: mode === 'daily' ? benchDay : undefined }); }
  help.done();
  if (!changed) return;
  // A turn is one gesture that moves a part: a press-and-drag or tap on the dial or the bench, or a run of keys.
  const now = performance.now();
  // A move that belongs to the open drag of its pointer is that drag's turn (turns.js); anything else is a run of keys.
  if (!turns.moved(source, i, from, rules)) { if (now - lastKeyTurn > 700) state.turns++; lastKeyTurn = now; }
  const before = rules;
  retrace();
  // A soft note sounds when a colour arrives at its receiver.
  if (now >= nextTickSound) {
    for (const target of state.targets) {
      const was = target.fed;
      if (fedNow(target, rules) && !was && !fedNow(target, before)) {
        tone(target.band, .35, .04);
        spark(target, 7, 55); buzz(8);
        nextTickSound = now + 90;
        break;
      }
    }
  }
  // The count follows the light at once: each receiver is checked against the new rays here, not at the next frame
  // (2026-12-14, lab-b38c: the count showed the setting before this one until a frame came).
  for (const target of state.targets) { target.fed = fedNow(target, rules); target.lit = target.fed; if (!target.fed) target.charge = 0; }
  redraw = true;
  if (source === 'key') steering.rebase(); // a finger still on the bench steers on from here
  syncDial();
  document.body.classList.toggle('guide', mode === 'plates' && state.id === 1 && state.values[0] < .3);
  readout();
  news.moved();
}
// The bench and the daily can start between dial ticks. Keep that precision until the player moves to another tick.
const dialTick = () => Math.round(here() * 1000);
function syncDial() {
  slider.value = dialTick();
  el('dial-value').textContent = slider.value;
  const percent = (slider.valueAsNumber / 10).toLocaleString(lang.lang());
  slider.setAttribute('aria-valuetext', slider.value + ' (' + (lang.lang() === 'tr' ? '%' + percent : percent + '%') + ')');
}
const fedNow = (target, field) => fed(target, field.rays, state.elapsed);
function tone(band, dur, vol) {
  if (band < 0) { for (const f of WHITE) audio.tone(f, dur, vol * .6, 'sine'); return; }
  audio.tone(PITCH[band], dur, vol, 'sine');
}
// The chord of a solved bench: every receiver's pitch at once, a low root under it, and an octave shimmer above.
function chord() {
  const notes = new Set();
  for (const target of state.targets) {
    if (target.band < 0) WHITE.forEach(f => notes.add(f)); else notes.add(PITCH[target.band]);
  }
  const list = [...notes].sort((a, b) => a - b);
  audio.tone(65.41 * 2, 2.2, .05, 'sine');
  list.forEach(f => { audio.tone(f, 2.4, .05, 'triangle'); audio.tone(f * 2, 1.4, .012, 'sine'); });
  window.splitlightChord = list;
  return list;
}
// After the chord its notes run upward an octave higher, one by one: the light settling on the plate. The finished
// spectrum runs all six colours twice as far. Timers, so a new bench can stop what has not sounded yet.
let glints = [];
function glint(list, finale) {
  for (const id of glints) clearTimeout(id);
  const run = finale ? [...PITCH, ...PITCH.map(f => f * 2)] : list;
  glints = run.map((f, i) => setTimeout(() => audio.tone(f * 2, .5, finale ? .028 : .022, 'sine'), 140 + i * (finale ? 85 : 110)));
}
// A counted turn: one dry tick, low, so the count is heard as well as seen.
const tickSound = () => audio.tone(180, .045, .028, 'triangle', -60);

function pause() {
  if (screen !== 'play') return;
  advance(performance.now());
  if (screen !== 'play') return;
  interrupt();
  steering.reset();
  audio.hold();
  show('paused');
}
function resume() {
  if (screen !== 'paused') return;
  audio.release();
  show('play');
}
el('pause').onclick = pause;
el('resume').onclick = resume;
onLeave(pause);
addEventListener('keydown', event => {
  // An open plate picker takes Escape for itself, and the pause card under it stays.
  if (!isPauseKey(event) || event.repeat || screen === 'result' || el('picker').open) return;
  event.preventDefault();
  if (screen === 'paused') resume(); else pause();
});
function restart(n, nextMode = mode, day = benchDay) { open(n, nextMode, day); audio.unlock(); }
el('again').onclick = () => restart(state.id, mode);
// On the free bench the same button puts the first layout back.
el('restart').onclick = () => { if (mode !== 'free') { restart(state.id, mode); return; } el('light-say').textContent = ''; endCarry(); free.reset(); exposure.clear(); freeChanged(); resume(); };
el('free').onclick = () => restart(high, mode === 'free' ? 'plates' : 'free');
el('first').onclick = () => restart(1, 'plates');
el('daily').onclick = () => { if (screen === 'play' || screen === 'result') restart(high, mode === 'plates' ? 'daily' : 'plates', nowDay()); };
el('sound').onclick = () => {
  audible = !audible;
  write(key + 'sound', audible ? 'on' : 'off');
  texts();
};
el('lang').onclick = () => {
  lang.setLang(lang.lang() === 'tr' ? 'en' : 'tr'); texts(); chips();
  // The first plate's moving hint keeps a line of words for reduced motion, and the plate is read aloud once: both
  // follow the language (they stayed in the language the page opened in).
  const words = document.querySelector('.kit-hint .label'); if (words) words.textContent = t('hint');
  lastWords = ''; callControl();
  el('light-say').textContent = ''; // what it last said is in the language before; the list has it in this one
};

// ---------- a hint, then a way past (kit/stuck.js) ----------
// After a minute on one plate a Hint button appears by the dial, after two a Skip button; both are always on the pause
// card. Not in the daily (everyone plays the same bench for a score), and the last plate has no skip.
const aid = stuck(el('aid'), {
  hintAfter: 60, skipAfter: 120, rec,
  words: () => ({ hint: t('hintAsk'), hintOn: t('hintOn'), skip: t('skip') }),
  canHint: () => mode === 'plates' && !!state && !state.won,
  canSkip: () => mode === 'plates' && !!state && !state.won && state.id < COUNT,
  info: () => ({ level: state.id, turns: state.turns }),
  onHint() { ghost = trace(level, level.answer); redraw = true; if (screen === 'paused') resume(); },
  onSkip() {
    // A skipped plate opens the next one and leaves no best: the plate stays unlit on the result card's row.
    const next = state.id + 1;
    runEnd('skipped');
    const previous = Math.max(high, lastPlate());
    high = Math.max(previous, next);
    write(key + 'plate', high);
    const skipped = readJson(key + 'skipped', []);
    if (next > previous && Array.isArray(skipped) && !skipped.includes(state.id) && !(best()[state.id] > 0)) writeJson(key + 'skipped', [...skipped, state.id]);
    restart(next, 'plates');
  },
});
aid.buttons(el('aid-menu'));
// Choose plate, beside them: from the middle of a plate to any plate reached. It only opens that plate. The plate left
// behind ends as a restart ends it; nothing is exposed, skipped or counted.
const pick = Object.assign(document.createElement('button'), { id: 'pick', type: 'button', onclick: openPicker });
pick.setAttribute('aria-haspopup', 'dialog');
el('aid-menu').append(pick);
el('marks').onclick = () => { set.set('marks', marksOn() ? 'off' : 'on'); redraw = true; texts(); };
el('share').onclick = shareResult;

// ---------- input ----------
// A drag belongs to the pointer that began it (turns.js): a second finger lifting does not end it. The rule for a drag
// is read when it starts, from the saved setting, so a choice made in another tab holds here too. The daily always
// counts on moving.
const turnRule = () => mode === 'plates' ? set.get('turns') : 'move';
const turns = turnCounter({
  get: c => state.values[c], add: () => { state.turns++; }, won: () => state.won,
  put: (c, v) => { if (setValue(state, c, v)) { retrace(); for (const target of state.targets) { target.fed = fedNow(target, rules); target.lit = target.fed; if (!target.fed) target.charge = 0; } } },
});
const afterTurn = () => { redraw = true; if (state && mode !== 'free') { syncDial(); readout(); news.moved(); } };
const settleTurn = () => { if (turns.settle()) afterTurn(); };
const openGesture = event => { turns.open(event.pointerId, turnRule() === 'release'); afterTurn(); };
const closeGesture = event => { turns.close(event.pointerId); afterTurn(); };
// Anything that takes the bench away from the pointer (the pause card, a lost capture, the window losing focus) counts
// the waiting drag as it stands and ends a carry on the free bench, saved where it is.
// A press whose carry has ended is spent: until it lifts it moves nothing more (it must not turn the part chosen next).
function endCarry() { if (downAt?.grab) { if (downAt.moved) free.drop(); downAt.grab = null; downAt.spent = true; } }
function interrupt() { settleTurn(); endCarry(); }
addEventListener('blur', () => { dialKey = false; interrupt(); });
// The dial's change is a key's while one of the keys that move it is down (turns.js DIAL_KEYS), and otherwise the
// pointer's that holds it. A key that moves a part settles a waiting drag (turns.moved); Shift or any other key does
// nothing to it.
let sliderPointer = 'key', dialKey = false;
slider.addEventListener('keydown', event => { if (DIAL_KEYS.has(event.key)) dialKey = true; });
addEventListener('keyup', () => { dialKey = false; });
slider.addEventListener('pointerdown', event => { audio.unlock(); sliderPointer = event.pointerId; openGesture(event); });
const liftDial = event => { if (event.pointerId === sliderPointer) sliderPointer = 'key'; closeGesture(event); };
addEventListener('pointerup', liftDial);
addEventListener('pointercancel', liftDial);
// A value the dial is given while the game cannot take it (the pause card is up, the plate is won) does not stick: the dial
// goes back to the part's real turn, so the thumb and the prism never disagree (2026-12-15 playtest).
slider.addEventListener('input', () => {
  audio.unlock();
  if (slider.valueAsNumber === dialTick()) return;
  setControl(state.selected, slider.valueAsNumber / 1000, dialKey ? 'key' : sliderPointer);
  if (slider.valueAsNumber !== dialTick()) syncDial();
});
// The fine controls work like the arrow keys, including the same grouping for successive presses.
for (const [id, step] of [['minus', -1], ['plus', 1]]) {
  el(id).onclick = () => {
    audio.unlock();
    const tick = dialTick();
    if (tick + step < 0 || tick + step > 1000) return;
    setControl(state.selected, (tick + step) / 1000);
  };
}
// Keys from anywhere on the page: with nothing focused the arrows turn the chosen part (the dial takes the focus), Shift
// makes a step ten ticks, and 1 to 9 choose a part. They count as the dial's own arrow keys do (a run of keys is a turn).
// Each key that moves a part or chooses one, the dial's own included, first settles a waiting drag and ends a carry, then
// acts. None acts on an exposed plate or under a card.
addEventListener('keydown', event => {
  if (screen !== 'play' || !state || state.won || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  const at = document.activeElement, loose = !at || at === document.body || at === document.documentElement, dial = at === slider;
  if (mode === 'plates' || mode === 'daily') {
    const n = /^[1-9]$/.test(event.key) ? Number(event.key) : 0;
    if (n && n <= controlsOf(level).length && controlsOf(level).length > 1 && (loose || dial)) { event.preventDefault(); select(n - 1); return; }
  }
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
  if (!DIAL_KEYS.has(event.key) || slider.disabled || !(dial || (loose && step))) return;
  advance(performance.now()); // the light so far may have exposed the plate
  if (state.won) { event.preventDefault(); return; }
  interrupt();
  if (dial && !(step && event.shiftKey)) return; // the browser moves the dial for this one
  event.preventDefault();
  if (!dial) slider.focus({ preventScroll: true });
  const tick = Math.max(0, Math.min(1000, dialTick() + step * (event.shiftKey ? 10 : 1)));
  if (tick !== dialTick()) setControl(state.selected, tick / 1000);
});
canvas.style.touchAction = 'none';
let mouseX = null;
// A tap on a part chooses it; a drag anywhere on the bench moves the chosen part.
function pickPart(event) {
  const box = canvas.getBoundingClientRect();
  const x = (event.clientX - box.left) * 360 / box.width, y = (event.clientY - box.top) * 400 / box.height;
  const list = controlsOf(level);
  let bestI = -1, bestD = 40;
  for (const part of rules.parts) {
    const i = rules.parts.indexOf(part);
    const d = Math.hypot(part.x - x, part.y - y) - (part.vertices ? (part.r || 55) * .6 : part.len / 2 * .6);
    if (d < bestD && list.some(([p]) => p === i)) { bestD = d; bestI = i; }
  }
  if (bestI < 0) return;
  const mine = list.map(([p], c) => p === bestI ? c : -1).filter(c => c >= 0);
  if (!mine.length) return;
  const nextC = mine.includes(state.selected) ? mine[(mine.indexOf(state.selected) + 1) % mine.length] : mine[0];
  if (nextC !== state.selected && (!mine.includes(state.selected) || mine.length > 1)) select(nextC);
}
let downAt = null;
const benchPoint = event => { const box = canvas.getBoundingClientRect(); return [(event.clientX - box.left) * 360 / box.width, (event.clientY - box.top) * 400 / box.height]; };
canvas.addEventListener('pointerdown', event => {
  if (screen !== 'play' || !event.isPrimary || event.button !== 0) { event.stopImmediatePropagation(); return; }
  canvas.setPointerCapture(event.pointerId);
  mouseX = event.clientX;
  downAt = { x: event.clientX, y: event.clientY, moved: false, id: event.pointerId };
  // On the free bench a press on a part chooses it, and a drag from there carries it; a drag from anywhere else turns
  // the chosen part, as on a plate.
  if (mode === 'free') {
    const [x, y] = benchPoint(event);
    if (free.grab(x, y)) { const it = free.selected(); downAt.grab = it.k === 'receiver' ? [0, 0] : [x - it.x, y - it.y]; downAt.part = free.index(); freeChanged(); }
  }
  openGesture(event);
  audio.unlock();
});
// The bench steers only after the press has moved past the tap distance (6 px); below it the press is a tap that picks a
// part, and moving nothing (2026-12-07 review: a 4 px tap on the prism moved the mirror and spent a turn).
const TAP = 6;
canvas.addEventListener('pointermove', event => {
  if (downAt && event.pointerId === downAt.id && !downAt.moved && Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > TAP) {
    downAt.moved = true; // a mouse then steers from where it was pressed, a finger from its last move (aim below)
  }
  // A carry holds one part: when another part is chosen meanwhile (Next part by key), the carry ends.
  if (downAt?.grab && free.index() !== downAt.part) endCarry();
  if (mode === 'free' && screen === 'play' && downAt?.grab && downAt.moved && event.pointerId === downAt.id) {
    const [x, y] = benchPoint(event);
    free.moveTo(x - downAt.grab[0], y - downAt.grab[1]); freeChanged();
  }
}, true);
canvas.addEventListener('pointerup', event => { if (downAt && event.pointerId === downAt.id) { endCarry(); if (!downAt.moved && controlsOf(level).length > 1) pickPart(event); downAt = null; } });
// The free bench by keyboard: with the bench focused, the arrow keys carry the chosen part.
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
canvas.addEventListener('keydown', event => {
  if (mode !== 'free' || screen !== 'play' || !ARROWS[event.key] || !free.selected()) return;
  event.preventDefault();
  endCarry();
  free.step(...ARROWS[event.key]); freeChanged();
});
canvas.addEventListener('pointercancel', event => { if (downAt && event.pointerId === downAt.id) { endCarry(); downAt = null; } });
canvas.addEventListener('lostpointercapture', event => { if (event.isPrimary) { steering.drop(); interrupt(); } });
const steering = drag(canvas, {
  playing: () => screen === 'play' && !state.won, paused: () => false, resume,
  from: here, travel: dx => dx / (canvas.clientWidth * .7),
  aim: position => {
    if (!downAt?.moved) { steering.rebase(); return; }
    if (downAt.grab || downAt.spent) return;
    setControl(state.selected, position, downAt.id);
    if (position < 0 || position > 1) steering.rebase();
  },
  settle: 0,
  mouse: event => {
    if ((event.buttons & 1) && mouseX !== null && downAt?.moved && !downAt.grab && !downAt.spent) {
      setControl(state.selected, here() + (event.clientX - mouseX) / (canvas.clientWidth * .7), downAt.id);
      mouseX = event.clientX;
    }
  },
});
const help = hint(document.querySelector('.cue'), {
  kind: 'drag', key: key + 'hint', played: high > 1, delay: 2200, reach: 37,
  when: () => screen === 'play' && mode === 'plates' && state.id === 1 && !state.started,
  label: t('hint'),
});

// The page moves the focus itself (Next on a result, the dial on a new plate). After a touch or a click that focus
// shows no ring (style.css .by-pointer); any key but a modifier brings the ring back.
addEventListener('pointerdown', () => document.body.classList.add('by-pointer'), true);
addEventListener('keydown', event => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) document.body.classList.remove('by-pointer'); }, true);

// ---------- drawing ----------
new ResizeObserver(() => { redraw = true; }).observe(canvas);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
reducedMotion.addEventListener?.('change', () => { redraw = true; });
function paint(time) {
  const scale = Math.min(devicePixelRatio || 1, 2) * canvas.clientWidth / 360;
  const w = Math.round(360 * scale), h = Math.round(400 * scale);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(w / 360, 0, 0, h / 400, 0, 0);
  // The part the dial moves is ringed whenever the bench holds more than one part, so a lone mirror beside a fixed
  // prism reads as the thing to turn.
  const selectedPart = mode === 'free' ? -1 : controlsOf(level).length > 1 || level.parts.length > 1 ? controlsOf(level)[state.selected][0] : -1;
  draw(ctx, state, rules, dense, reducedMotion.matches ? 0 : time, look, selectedPart, ghost, tinted, turns.before(), marksOn());
  if (trailsOn()) {
    if (filmDue) { exposure.expose(dense, w, h); filmDue = false; }
    exposure.draw(ctx, time);
  }
  if (mode === 'free') free.overlay(ctx);
  if (fxLive()) effects(ctx, fx);
  redraw = false;
}
const moving = () => state.targets.some(target => target.swing) && state.started && !state.won;
const fading = () => trailsOn() && exposure.live();
const glowing = () => fxLive() || state.won || !!ghost || state.targets.some(target => target.fed) || level.parts.some(p => p.kind === 'grating');

// ---------- results and sharing ----------
const turnWords = n => t(n === 1 ? 'turn1' : 'turnN', { n });
function finishPlate() {
  turns.settle();
  hush();
  // A plate whose parts left their start took at least one turn, whatever counted it: a best is never 0.
  if (state.turns < 1 && state.values.some((v, c) => v !== state.start[c])) state.turns = 1;
  rec.event('plate-exposed', { level: state.id, mode, seconds: Math.round(state.elapsed * 10) / 10, turns: state.turns, par: parInfo.par });
  let saved = true, wasDark = false, hadBest = 0, keptBest = 0, run = 0;
  if (mode === 'daily') run = liveRun();
  if (mode === 'daily' && !pastDay) {
    const was = dailySave();
    const mine = { day: benchDay, turns: state.turns, par: parInfo.par, seconds: Math.round(state.elapsed * 10) / 10 };
    const same = was?.day === benchDay;
    // A tab opened on an earlier day never writes over a later day's result (2026-12-07 review: an old tab finished after
    // midnight put yesterday back). A record dated after the real day (a clock set ahead) does not block today.
    const newer = typeof was?.day === 'string' && was.day > benchDay && was.day <= nowDay();
    if (!newer) {
      const keep = same && was.turns <= mine.turns ? { ...was } : { ...mine };
      keep.first = same && was.first ? was.first : same ? { turns: was.turns, seconds: was.seconds } : { turns: mine.turns, seconds: mine.seconds };
      // The daily's record first, written as it always was, then the run (streak.js saveDaily). The day the bench is
      // exposed on is the page's UTC day now, not the day it was opened on; a bench finished after its own day gives
      // no credit. When the run cannot be written the card shows the run as storage holds it and says the progress is
      // this session's.
      const done = saveDaily({ run: () => readJson(key + 'streak', null), putDaily: v => writeJson(key + 'daily', v), putRun: v => writeJson(key + 'streak', v) }, keep, benchDay, nowDay());
      run = runAlive(done.run, nowDay());
      saved = done.saved;
    }
  } else if (mode !== 'daily') {
    high = Math.max(high, lastPlate(), Math.min(COUNT, state.id + 1));
    saved = write(key + 'plate', high);
    const skipped = readJson(key + 'skipped', []);
    const b = best();
    hadBest = b[state.id] > 0 ? b[state.id] : 0;
    // Check before removing the skip. Otherwise the last gap looks like a replay.
    wasDark = !exposedPlate(state.id, b, skipped);
    if (Array.isArray(skipped) && skipped.includes(state.id)) writeJson(key + 'skipped', skipped.filter(n => n !== state.id));
    // Every write the campaign needs counts: a lost best or a lost finish is a session-only result too (2026-12-07 review).
    if (!(hadBest && hadBest <= state.turns)) saved = writeJson(key + 'best', { ...best(), [state.id]: state.turns }) && saved;
    keptBest = best()[state.id] > 0 ? best()[state.id] : 0; // read back: only a best that storage holds is announced
    if (state.id === COUNT) saved = write(key + 'done', '1') && saved;
  }
  runEnd('won');
  const notes = chord();
  for (const target of state.targets) spark(target, 30, 120);
  if (!reducedMotion.matches) fx.flash = 1;
  // The last dark plate completes the spectrum wherever it stands (2026-12-15: only plate 18 could).
  const finale = mode === 'plates' && (state.id === COUNT || wasDark && high === COUNT && Number.isFinite(best()[COUNT]) && !firstDark());
  const dark = finale ? firstDark() : 0;
  // The closing moment: the spectrum runs round the rail from each receiver (twice round, and wider, when the last
  // plate is done), and the chord's notes follow one by one. All inside the 1.4 s the bench already holds before the result.
  const whole = finale && !dark;
  if (!reducedMotion.matches) state.targets.forEach((target, i) => { fx.sweeps.push({ at: target.angle, age: -i * .08, wide: whole }); if (whole) fx.sweeps.push({ at: target.angle + Math.PI, age: -.3 - i * .08, wide: true }); });
  glint(notes, whole);
  buzz(whole ? [20, 50, 35, 50, 60] : [20, 50, 35]);
  const ds = dailySave();
  card = {
    saved, hadBest, keptBest, finale, dark, whole, run,
    hinted: aid.hinted && mode === 'plates',
    bestToday: mode === 'daily' && ds?.day === benchDay && ds.turns < state.turns ? ds.turns : 0,
    // A run of one day also says what the next bench does to it (the run's one introduction). Only when the stored run
    // holds today: after a lost write the run shown is yesterday's, and the next bench starts at 1.
    runNext: run === 1 && storedRun()?.last === nowDay(),
    // Once, after the third plate or a later one: where the free bench is (the fan and the bounce are both known by then).
    freeNew: mode === 'plates' && !finale && state.id >= 3 && !told().free,
  };
  if (card.freeNew) unsaid = { id: 'free', on: 'result' };
  resultWords();
  optics(); // the daily's line goes from the bench to the result
  // The daily's result says when the next bench comes (kit/tomorrow.js: one quiet line, no countdown).
  tomorrow('#result', { on: mode === 'daily' && !pastDay, zone: 'utc', day: benchDay, lang: lang.lang });
  el('next').onclick = () => restart(mode === 'daily' ? high : finale ? dark || 1 : state.id + 1, 'plates');
  el('share').hidden = mode !== 'daily';
  el('again').hidden = mode === 'daily';
  slider.disabled = true;
  document.body.classList.remove('guide');
}
// The result in words, from what finishPlate decided. Also run by texts(), so a language switch while the exposed plate
// waits for its result reaches every line of it. It writes nothing to storage.
function resultWords() {
  const secs = (Math.round(state.elapsed * 10) / 10).toFixed(1), { hadBest, keptBest, finale, dark, whole } = card;
  let line = t('resultLine', { turns: turnWords(state.turns), par: parInfo.par, secs });
  if (state.turns <= parInfo.par) line += ' · ' + t('atPar');
  if (card.hinted) line += ' · ' + t('withHint');
  // A plate played before: a better count says so, and otherwise the count that storage holds is named when it is another.
  if (hadBest && state.turns < hadBest && keptBest === state.turns) line += ' · ' + t('newBest');
  const parts = [line + '.'];
  if (hadBest && keptBest && keptBest !== state.turns) parts.push(t('bestLine', { turns: turnWords(keptBest) }));
  if (card.bestToday) parts.push(t('dailyBest', { turns: turnWords(card.bestToday) }));
  if (!card.saved) parts.push(t('savedSession'));
  el('result-line').textContent = parts.join(' ');
  const gold = pips(finale);
  // With every plate exposed the row's next goal is named: how many are at par.
  if (whole) el('teaser').textContent = gold === COUNT ? t('parAll') : t('parCount', { p: gold, of: COUNT });
  if (mode === 'daily' && !pastDay) el('teaser').textContent = runLine(card.run) + (card.runNext ? ' · ' + t('runNext') : '');
  if (card.freeNew) el('teaser').textContent = t('freeNew');
  el('result-title').textContent = mode === 'daily' ? t('dailyExposed') : finale && !dark ? t('complete') : t('exposed');
  el('next').textContent = mode === 'daily' ? t('plates') : dark ? t('darkPlate', { n: dark }) : finale ? t('fromStart') : t('next');
}
// A plate's par by the play rule (solver.js), worked out once a plate.
const pars = new Map();
function platePar(plate) {
  if (!pars.has(plate)) { const bench = makeBench(plate); pars.set(plate, playPar(plate, bench.targets, bench.start, plate.answer)); }
  return pars.get(plate);
}
// At par: 1 turn always is, more turns than parts never is, and only between those is the plate's own par needed.
const atPar = (plate, turns) => Number.isFinite(turns) && (turns <= 1 || (turns <= controlsOf(plate).length && turns <= platePar(plate).par));
const exposedPlate = (n, b = best(), skipped = readJson(key + 'skipped', [])) => Number.isFinite(b[n]) || (n < high && !(Array.isArray(skipped) && skipped.includes(n)));
// After the last plate: the first plate still dark, or 0. "Spectrum complete" used to show with plates dark and no way back
// to them but the whole row again (2026-12-15 playtest).
const firstDark = () => { for (let n = 1; n < COUNT; n++) if (!exposedPlate(n)) return n; return 0; };
// Every plate as the player's saves have it now: exposed, at par, the one on screen.
function plateMarks() {
  const b = best(), skipped = readJson(key + 'skipped', []);
  return LEVELS.map((plate, i) => {
    const n = i + 1, at = atPar(plate, b[n]), done = exposedPlate(n, b, skipped);
    return { n, plate, at, done, look: (at ? 'gold' : done ? 'lit' : '') + (n === state.id ? ' now' : '') };
  });
}
// The plates as a row of pips on the result card: lit when exposed, gold at par, ringed for the one just played.
function pips(finale) {
  const row = el('pips');
  el('choose').hidden = mode === 'daily';
  if (mode === 'daily') { el('teaser').textContent = ''; return 0; }
  const marks = plateMarks(), gold = marks.filter(m => m.at).length;
  row.replaceChildren(...marks.map(m => Object.assign(document.createElement('i'), { className: m.look })));
  row.setAttribute('aria-label', t('pips', { n: marks.filter(m => m.done).length, of: COUNT, p: gold }));
  const next = LEVELS[state.id];
  el('teaser').textContent = next && !finale ? t('teaser', { name: t(next.key) }) : '';
  return gold;
}
// The plate picker, from the result and from a plate's pause card. Filled each time it opens, so a best, a skip or a
// plate reached in another tab is there too.
function openPicker() {
  high = Math.max(high, lastPlate());
  el('plates').replaceChildren(...plateMarks().map(({ n, plate, at, done, look }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = n;
    button.disabled = n > high;
    button.className = look;
    if (n === state.id) button.setAttribute('aria-current', 'true');
    const status = done ? t('exposed') + (at ? ', ' + t('atPar') : '') : t('dark');
    button.setAttribute('aria-label', `${n}. ${t(plate.key)}, ${status}`);
    button.onclick = () => { el('picker').close(); restart(n, 'plates'); };
    return button;
  }));
  el('picker').showModal();
}
el('choose').onclick = openPicker;
// The day's kept run when there is one (its turns and its seconds together), else the run on screen. A worse replay of
// the daily used to share the best run's turns with the replay's seconds.
function shared() {
  const d = dailySave();
  return d?.day === benchDay && Number.isFinite(d.seconds) ? { turns: d.turns, secs: d.seconds } : { turns: state.turns, secs: Math.round(state.elapsed * 10) / 10 };
}
function shareLine() {
  const { turns, secs } = shared();
  const bar = state.targets.map(target => target.band < 0 ? '⬜' : ['🟥', '🟧', '🟨', '🟩', '🟦', '🟪'][target.band]).join('');
  return `${t('shareText', { day: benchDay, turns: turnWords(turns), par: parInfo.par, secs: secs.toFixed(1) })} ${bar}`;
}
// The share picture: the solved bench as it looks now, with the day and the result under it (1080 × 1350).
function picture() {
  try {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    g.fillStyle = '#080f1c'; g.fillRect(0, 0, 1080, 1350);
    g.setTransform(1080 / 360, 0, 0, 1080 / 360, 0, 20);
    draw(g, state, rules, dense, 1, look, -1, null, tinted);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#f5ebd9'; g.font = '64px Georgia, serif'; g.fillText('Splitlight', 70, 1250);
    g.font = '36px ui-monospace, monospace'; g.fillStyle = '#e8c493';
    const { turns, secs } = shared();
    g.fillText(`${benchDay} · ${t('resultLine', { turns: turnWords(turns), par: parInfo.par, secs: secs.toFixed(1) })}`, 70, 1310);
    state.targets.forEach((target, i) => { g.fillStyle = bandColour(target.band); g.beginPath(); g.arc(760 + i * 44, 1236, 16, 0, Math.PI * 2); g.fill(); });
    return new Promise(ok => c.toBlob(blob => ok(blob), 'image/png'));
  } catch { return Promise.resolve(null); }
}
// The link opens the same day's bench for whoever receives it.
const shareUrl = () => withSrc(location.origin + location.pathname + '?daily&day=' + benchDay);
window.splitlightShareUrl = () => shareUrl();
async function shareResult() {
  const text = shareLine(), url = shareUrl();
  rec.event('share', { mode, day: benchDay });
  try {
    const blob = await picture();
    const file = blob && new File([blob], `splitlight-${benchDay}.png`, { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n${url}` }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const how = await shareLink(url, text);
  if (how === 'copied') { el('share').textContent = t('copied'); setTimeout(() => { el('share').textContent = t('share'); }, 1600); }
  // No share sheet and no clipboard: show the text and link to copy by hand (kit/room.js answers 'shown' and shows nothing).
  else if (how === 'shown' && !navigator.share) showShare(`${text}\n${withSrc(url)}`);
}
function showShare(words) {
  let box = el('share-text');
  if (!box) {
    box = Object.assign(document.createElement('textarea'), { id: 'share-text', readOnly: true, rows: 3 });
    box.style.cssText = 'display:block;width:100%;margin-top:.5em;font:inherit;font-size:.8em;background:transparent;color:inherit;border:1px solid currentColor;border-radius:4px;padding:.3em';
    box.setAttribute('aria-label', t('share'));
    el('result-line').after(box);
  }
  box.value = words; box.hidden = false; box.focus(); box.select();
}

// Integrate dwell at the previous setting before a gesture changes the optics.
function advance(now) {
  const dt = Math.max(0, (now - previous) / 1000);
  previous = Math.max(previous, now);
  if (screen !== 'play' || mode === 'free') return; // the free bench has no clock: nothing charges and nothing is won
  if (state.won) {
    reveal += dt;
    if (reveal > (reducedMotion.matches ? .45 : 1.4)) show('result');
    return;
  }
  aid.tick(Math.min(dt, 1)); // play time on this plate, for the hint and the skip; a stalled tab adds a second at most
  if (!state.started) return;
  const before = state.targets.map(target => target.fed).join() + state.charge, charging = state.charge > 0;
  exposeFor(state, rules, dt);
  // Every receiver has its light and the plate begins to charge: a tone that rises for as long as the charge takes.
  if (!charging && state.charge > 0 && now >= nextChargeSound) { audio.tone(196, .42, .035, 'sine', 196); nextChargeSound = now + 600; }
  if (before !== state.targets.map(target => target.fed).join() + state.charge) { redraw = true; readout(); }
  if (state.won) finishPlate();
}
let fxLast = performance.now();
function frame(now) {
  stepFx(Math.min(.05, Math.max(0, (now - fxLast) / 1000))); fxLast = now;
  advance(now);
  // With reduced motion the bench is drawn at a fixed time, so a still bench is painted only when something changed.
  // The film of Long exposure fades there too, or its light would stay until the next change.
  if (redraw || moving() || fading() || (!reducedMotion.matches && glowing())) paint(now / 1000);
  // A line shown once is spent when a frame has it on screen.
  if (unsaid && screen === unsaid.on) { tell(unsaid.id); unsaid = null; }
  requestAnimationFrame(frame);
}
// Recording can be switched off at the notice or on the pause card.
rec.notice(document.querySelector('.instrument'));
rec.toggle(document.querySelector('#paused .card'));
texts();
// ?labPlate=N&labRunSource=agent (docs/agent-play.md) opens plate N, for a tester going back to one plate.
const asked = new URLSearchParams(location.search), labPlate = asked.get('labRunSource') === 'agent' ? Number(asked.get('labPlate')) : 0;
open(Number.isInteger(labPlate) && labPlate >= 1 && labPlate <= COUNT ? labPlate : high, asked.has('free') ? 'free' : asked.has('daily') ? 'daily' : 'plates', today);
paint(0);
window.splitlightState = () => ({
  level: state.id, mode, day: mode === 'daily' ? benchDay : null, position: here(), free: mode === 'free' ? { items: free.items(), selected: free.index(), film: exposure.count(), fading: fading() } : undefined, values: state.values.slice(), selected: state.selected,
  elapsed: state.elapsed, started: state.started, won: state.won, screen, sound: audible, turns: state.turns, par: parInfo.par, charge: state.charge,
  hinted: aid.hinted, plates: set.get('plates'), look, sweeps: fx.sweeps.length,
  targets: state.targets.map(target => ({ ...target })),
});
// For checks and the bots' page runs: the answer the receivers were placed from.
if (agentRun()) window.splitlightAnswer = () => level.answer.slice(); // only in an agent run (kit/lab.js agentRun)
// For checks: spend play time on this plate without waiting for it (the hint comes at 60 s, the skip at 120 s).
if (agentRun()) window.splitlightAid = { tick: seconds => aid.tick(seconds), seconds: () => aid.seconds };
window.splitlightShareLine = () => shareLine();
requestAnimationFrame(frame);
// The bench clock also runs without frames (a covered or throttled page gives few): a plate held at its answer still
// charges and the count still follows, and the next frame draws it.
setInterval(() => { if (!document.hidden) advance(performance.now()); }, 250);
