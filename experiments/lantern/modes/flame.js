// Pass the Flame, a mode of Lantern. The link is the flame: a friend hands it to you, you carry it down one stretch of river, and
// you pass it on by link. It is the lab's two trial pages made one (archive/lab/flame-a and flame-b; why and how is in ../NOTES.md,
// "Pass the Flame is a mode inside Lantern"). The leg's rules are ./flame-sim.js (flame-a's, with pace as a parameter), the link is
// ./flame-link.js (one new format; both old formats are still read), and the two looks are ./flame-top.js (flame-b's river from
// above) and ./flame-horizon.js (flame-a's river toward the horizon). This file is the page side: the arrival, the take, steering,
// the handoff and the drop, the pass card, the settings and what is recorded. How a mode plugs in is in ../NOTES.md.
//
// Everything read from a link reaches the page as text only (textContent, canvas fillText, an input's value); nothing from it is
// ever parsed as HTML or put in an attribute that is run.
import { create, GOAL, DT } from '../sim.js?v=26';
import { drag } from '../../kit/drag.js?v=2';
import { hint } from '../../kit/hint.js?v=4';
import { read, write } from '../../kit/save.js';
import { settings } from '../../kit/settings.js';
import { shareLink } from '../../kit/room.js';
import { withSrc } from '../../kit/friend.js';
import { langLabel } from '../../kit/lang.js';
import { t, lang } from '../words.js?v=30';
import * as link from './flame-link.js';
import { createRun, step, newChain, followEmbers, PACES, DIFFICULTIES } from './flame-sim.js';
import { createView } from './flame-top.js';
import { river as horizonView } from './flame-horizon.js';

// Save. Everything this mode writes is under lantern-mode-flame:. The lab pages' keys (flame:name, flame:played, flame:set:*)
// are read once so a name and the settings carry over; they are never written or removed.
const SLUG = 'lantern-mode-flame', NAME_KEY = `${SLUG}:name`, PLAYED_KEY = `${SLUG}:played`, HINT_KEY = `${SLUG}:hint`, CARRIED_KEY = `${SLUG}:carried`;
// The options. Each default is one word here. `old` is the lab pages' option of the same meaning.
const DEFS = {
  flameView: { values: ['horizon', 'top'], def: 'horizon' }, // flame-a's river toward the horizon (the owner's pick for looks), or flame-b's from above
  flameLook: { values: ['paper', 'thermal', 'storm'], def: 'paper', old: 'look' },
  flamePace: { values: PACES, def: 'calm' }, // calm is flame-b's pace (the owner's pick for speed); brisk is flame-a's leg
  flameDifficulty: { values: DIFFICULTIES, def: 'steady', old: 'difficulty' },
  flameMilestone: { values: ['on', 'off'], def: 'on', old: 'milestone' },
  flameDrop: { values: ['dims', 'ends'], def: 'dims', old: 'drop' },
  flameRetry: { values: ['allow', 'once', 'always'], def: 'allow', old: 'retryRule' }, // always is flame-b's "Try again"
  flameBrighter: { values: ['on', 'off'], def: 'on' }, // the wildcard: hand it on brighter than you got it
};
function carryOver() {
  if (read(CARRIED_KEY) !== null) return;
  for (const [id, d] of Object.entries(DEFS)) {
    const had = d.old ? read(`flame:set:${d.old}`) : null;
    if (had !== null && d.values.includes(had) && read(`${SLUG}:set:${id}`) === null) write(`${SLUG}:set:${id}`, had);
  }
  const name = read('flame:name', '');
  if (name && link.validName(name) && read(NAME_KEY) === null) write(NAME_KEY, name);
  write(CARRIED_KEY, '1');
}

const TAKE = 0.8; // seconds from the touch to a boat that steers: the flame crosses to your lantern
const HAND = 1.25; // seconds from the buoy to the pass card
const EMBER_LEVEL = 18; // what a dropped flame passes on when a drop dims (flame-a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const seed32 = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Math.random() * 2 ** 32) >>> 0; } };
const midi = m => 440 * 2 ** ((m - 69) / 12);
// flame-b's river, for the view from above only: the centre line and half width at any distance. The rules do not know it.
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; }
function riverFor(seed) {
  const r = rng(seed ^ 0x51f15e), w = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const amp = [18 + r() * 10, 7 + r() * 6, 2 + r() * 3], len = [210 + r() * 90, 95 + r() * 40, 41 + r() * 14];
  const start = d => ease((d - 130) / 560);
  const center = d => start(d) * (amp[0] * Math.sin(d / len[0] + w[0]) + amp[1] * Math.sin(d / len[1] + w[1]) + amp[2] * Math.sin(d / len[2] + w[2]));
  const half = d => { const base = 23 + 5 * Math.sin(d / 170 + w[3]) + 3 * Math.sin(d / 63 + w[4]); return d < 200 ? base + (200 - Math.max(0, d)) * 0.03 : base; };
  return { center, half };
}

const STYLE = `
body.flame-on #hearts, body.flame-on #big { visibility: hidden; }
body.flame-on #mode { background: linear-gradient(#05080fd0, #05080f55 34%, #05080f00 56%, #05080f00 74%, #05080fb0); place-items: start center; }
body.flame-on #mode > div { pointer-events: none; max-width: 24em; padding-top: calc(2.6em + env(safe-area-inset-top)); }
body.flame-on #mode > div button, body.flame-on #mode > div a, body.flame-on #mode > div label { pointer-events: auto; }
body.flame-on #mode > div > p:last-child { position: fixed; left: calc(10px + env(safe-area-inset-left)); bottom: calc(8px + env(safe-area-inset-bottom)); margin: 0; }
body.flame-on #mode > div > p:last-child button, #flameBar button { min-width: 0; min-height: 44px; margin: 0; padding: .3em 1.1em; font-size: .85em; }
#modePanel h2.flame { margin: 0 0 .25em; font-size: clamp(22px, 7vw, 32px); text-shadow: 0 1px 10px #000; }
#modePanel p.flame { margin: .2em 0; text-shadow: 0 1px 8px #000; }
#modePanel p.flameAsk { color: #ffd9a0; }
#flameCue { margin: .7em 0 0; font-size: 1.1em; color: #fff3dc; text-shadow: 0 1px 8px #000; animation: flameCue 1.6s ease-in-out infinite; pointer-events: none; }
@keyframes flameCue { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { #flameCue { animation: none; } }
#flameBar { position: fixed; right: calc(10px + env(safe-area-inset-right)); bottom: calc(8px + env(safe-area-inset-bottom)); margin: 0; display: flex; gap: 6px; }
#flameNotice { position: fixed; left: 0; right: 0; bottom: calc(60px + env(safe-area-inset-bottom)); padding: 0 14px; text-align: center; text-shadow: 0 1px 6px #000; }
#flameNotice .lab-notice { margin: 0 auto !important; max-width: 30em; font-size: 11px !important; }
#flameBig { position: fixed; top: calc(6px + env(safe-area-inset-top)); left: 0; right: 0; display: none; text-align: center; line-height: 1.05; color: #fff3dc; pointer-events: none; text-shadow: 0 1px 8px #000; font-variant-numeric: tabular-nums; }
#flameBig.on { display: block; }
#flameBig b { display: block; font-weight: normal; font-size: clamp(22px, 7vw, 36px); }
#flameBig b.dim { color: #ffb07a; }
#flameBig small { font-size: 12px; opacity: .85; }
body.flame-result #card { display: none !important; }
#flameSheet, #flameSet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 6; display: none; box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain; text-align: center; color: #f4ead8; }
#flameSheet { max-height: 80%; padding: 14px 16px calc(12px + env(safe-area-inset-bottom)); background: #0a101af2; border-top: 1px solid #ffd9a055; border-radius: 18px 18px 0 0; box-shadow: 0 -8px 30px #000a; }
#flameSet { top: 0; padding: calc(14px + env(safe-area-inset-top)) 16px calc(14px + env(safe-area-inset-bottom)); background: #05080f; }
#flameSheet.on, #flameSet.on { display: block; animation: flameUp .28s ease-out; }
@keyframes flameUp { from { transform: translateY(24px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { #flameSheet.on, #flameSet.on { animation: none; } }
#flameSheet > div, #flameSet > div { max-width: 24em; margin: 0 auto; }
#flameSheet h2 { margin: 0 0 .2em; font-size: 1.3em; outline: none; }
#flameSheet p { margin: .3em 0; }
#flameSheet .level { font-size: clamp(30px, 10vw, 44px); line-height: 1; color: #ffd9a0; font-variant-numeric: tabular-nums; }
#flameSheet .level small { font-size: 13px; color: #f4ead8; display: block; margin-top: 4px; }
#flameSheet .gain { color: #ffd9a0; } #flameSheet .gain.less { color: #ffb07a; }
#flameSheet ol { list-style: none; margin: .4em auto; padding: 0; max-width: 18em; font-size: .9em; text-align: left; }
#flameSheet li { display: flex; justify-content: space-between; gap: 1em; padding: 1px 0; opacity: .8; }
#flameSheet li.me { opacity: 1; color: #ffd9a0; }
#flameSheet li span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#flameSheet li small { opacity: .7; }
#flameSheet input, #flameSheet textarea { box-sizing: border-box; width: 100%; max-width: 18em; min-height: 44px; padding: .5em .7em; font: inherit; font-size: 16px; color: #fff3dc; background: #131b2a; border: 1px solid #ffd9a066; border-radius: 12px; text-align: center; }
#flameSheet textarea { min-height: 5.2em; font-size: 13px; text-align: left; resize: none; }
#flameSheet label { display: block; font-size: .85em; opacity: .9; }
#flameSheet button.main { min-width: 12em; }
#flameSheet .quiet button { min-width: 0; min-height: 44px; margin: .15em; padding: .3em .9em; font-size: .85em; }
#flameSet h2 { margin: 0 0 .4em; }
#flameSet .setting { margin: .55em 0; font-size: .92em; }
#flameSet .setting button { min-width: 0; min-height: 44px; margin: .15em; padding: .3em .8em; font-size: .9em; }
#flameSet .setting button[aria-pressed="true"], #flameSet .setting button.on { color: #2a1606; background: #ffb45a; border-color: #ffb45a; }
#flameSet .setting small { display: block; opacity: .75; }
@media (orientation: landscape) and (max-height: 520px) { body.flame-on #mode > div { padding-top: calc(1em + env(safe-area-inset-top)); } }
@media (min-aspect-ratio: 23/20) {
  #flameSheet { left: auto; width: min(52%, 26em); max-height: 100%; top: 0; border-radius: 18px 0 0 18px; border-top: 0; border-left: 1px solid #ffd9a055; }
}
`;

// page: what index.html lends a mode. See ../NOTES.md for each name.
export function mode(page) {
  carryOver();
  const prefs = settings(SLUG, DEFS, { rec: page.rec });
  const num = n => Math.round(n).toLocaleString(lang() === 'tr' ? 'tr-TR' : 'en-US');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  if (!document.getElementById('flameStyle')) { const css = el('style'); css.id = 'flameStyle'; css.textContent = STYLE; document.head.append(css); }

  // ------------------------------------------------------------ the flame that arrived
  // A link is read once, here. arrived.chain is null for no link and for a link refused whole (arrived.refused says which).
  const arrived = link.read({ hash: location.hash, search: location.search });
  addEventListener('hashchange', () => { if (location.hash.startsWith('#f=')) location.reload(); }); // another flame's link opened in this tab
  let chain = arrived.chain, refused = Boolean(arrived.refused), fresh = null; // chain: the flame a link brought; fresh: one nobody has carried
  let opt = prefs.snapshot(), run = null, preview = null, s = null, active = false;
  let phase = 'arrive', source = chain ? 'link' : 'new', relit = false, relights = 0; // phase: arrive, take, leg, handoff, drop
  let age = 0, T = 0, target = 0, keyDir = 0, hits = 0, bumps = 0, nextSeed = 0, dropRule = 'dims', notes = 0, vis = 0;
  let made = null, madeUrl = '', lastHow = null, setOpen = false, sheetOn = false;
  const base = () => chain ?? (fresh ??= newChain(seed32(), opt.flamePace));
  const received = () => chain ? chain.flame : null; // the light the link brought, for "brighter than you got it"
  const relightLevel = () => opt.flameRetry === 'always' ? clamp(base().flame, 12, 25) : 25;
  const startFlame = () => relit ? relightLevel() : base().flame;
  const mayPass = () => phase === 'handoff' || (phase === 'drop' && dropRule === 'dims' && !relit);
  const passLevel = () => phase === 'drop' ? EMBER_LEVEL : Math.max(1, Math.round(run.flame));
  const mayRetry = () => phase === 'drop' && (opt.flameRetry === 'always' || (opt.flameRetry === 'allow' && !relit));
  const nextKm = metres => Math.floor(metres / 1000) + 1;
  const nameOf = c => c.name || t('flameAnon');
  const result = () => phase === 'handoff' || phase === 'drop';
  // The lights a drop puts out, and how fast (flame-a's timing): the card comes when the last one is dark.
  const lightsOut = () => view() === 'top' ? Math.max(1, dropLights.length) : Math.min(64, base().count + 1);
  const outGap = () => Math.min(0.32, 2.6 / lightsOut());
  const dropTime = () => 0.8 + lightsOut() * outGap();

  // ------------------------------------------------------------ the two looks
  const view = () => opt.flameView;
  let topV = null, horizonV = null;
  const top = () => topV ??= createView(page.canvas), horizon = () => horizonV ??= horizonView(page.canvas);
  // From above (flame-b). The lane rules know a place across the river from -1 to 1 and a time; here they become metres on a river
  // that bends. The bends are only looks: a boat, a rock and an ember at the same place across stay in line round every bend.
  const cam = { d: 0, x: 0, z: 1 }, boat = { d: 0, x: 0, ang: 0, flame: 0, vo: 0 };
  let world = null, sam = null, dock = null, lights = [], dropLights = [], buoy = null, jump = null, fade = 0, homeCam = null, farCam = null, dropCam = null, outIndex = -1, endSpeed = 0, lastO = 0, sized = '';
  function makeWorld(r) {
    const rv = riverFor(base().seed), look = rng(base().seed ^ 0x2f6e2b1), room = d => rv.half(d) - 1.5, rocks = [], embers = [];
    for (const item of r.items) {
      const d = item.at * r.speed;
      if (item.kind === 'rock') rocks.push({ d, o: item.x * room(d), r: 1.5 + look() * 0.9, spin: look() * 6.28, hit: 0, item });
      else embers.push({ d, o: item.x * room(d), taken: false, item });
    }
    return { river: rv, rocks, embers, t: 0, L: r.legSeconds * r.speed, speed: r.speed, room };
  }
  const land = () => top().size.W >= top().size.H * 1.15; // as the pass card's own rule (min-aspect-ratio 23/20): the card is then at the side
  // A camera that puts metre dTop at screen height yTop and metre dBot at yBot (shares of the height); never closer than zMax.
  function fit(dTop, yTop, dBot, yBot, zMax = 1) {
    const v = top(), H = v.size.H, kk = Math.min(v.k * zMax, (yBot - yTop) * H / (dTop - dBot));
    return { d: dTop - (v.ay - yTop * H) / kk, z: kk / v.k };
  }
  function topCams() {
    const v = top(), boatY = land() ? 0.6 : 0.5;
    let hw = 0; for (let d = -60; d <= 30; d += 5) hw = Math.max(hw, world.river.half(d));
    const zFit = Math.min(0.92, v.size.W / (2 * (hw + 3)) / v.k);
    homeCam = fit(0, boatY, -60, boatY + 0.5, zFit);
    const far = lights.length ? lights[lights.length - 1].d - 10 : null, yTop = land() ? 0.5 : 0.46;
    farCam = far === null ? homeCam : fit(0, yTop, far, land() ? 0.74 : 0.7, zFit); // the last name stays above the cue and the buttons
    const kMin = 36 / 22; // never so far out that two names (22 m apart) come closer than 36 px
    if (farCam.z * v.k < kMin) farCam = { d: 0 - (v.ay - yTop * v.size.H) / kMin, z: kMin / v.k };
    // a name that would sit under the notice and the buttons is a small light without a name (the pass card lists them all)
    const kFar = farCam.z * v.k, low = (land() ? 0.8 : 0.74) * v.size.H;
    for (const c of lights) if (c.label && yTop * v.size.H - c.d * kFar > low) { c.label = null; c.small = true; c.lit = Math.min(c.lit, 0.45); }
    sized = `${v.size.W}x${v.size.H}`;
  }
  function topSetup() {
    const b = base(), cs = b.carriers, n = cs.length;
    world = makeWorld(preview); lights = []; dropLights = []; sam = null; dock = null; jump = null; outIndex = -1;
    const glide = world.speed * world.speed / 44 - 1.5; // where a boat slowing at 22 m/s² comes to rest
    buoy = { d: world.L + glide, x: world.river.center(world.L + glide) + 6, lit: 0 };
    Object.assign(boat, { d: 0, x: 0, ang: 0, flame: source === 'coals' ? 0.02 : 0, vo: 0 }); vis = boat.flame; lastO = 0;
    if (source === 'link') {
      const last = cs[n - 1];
      sam = { d: -26, x: 11, ang: 0, flame: Math.max(0.2, b.flame / 100), label: nameOf(last), sub: `${num(last.distance)} m`, labelA: 1 };
      for (let j = 0; j < n - 1; j++) { const c = cs[n - 2 - j]; lights.push({ d: -48 - j * 22, x: Math.sin(j * 1.7) * 6, lit: 1, label: nameOf(c), sub: `${num(c.distance)} m` }); }
      for (let j = 0; j < Math.min(6, b.count - n); j++) lights.push({ d: -48 - (n - 1) * 22 - j * 11, x: Math.sin((n + j) * 1.7) * 6, lit: 0.45 - j * 0.06, small: true });
    } else if (source === 'new') dock = { d: -4, x: -(world.river.half(0) - 3.5), lit: 1 };
    topCams();
    Object.assign(cam, { d: homeCam.d, z: homeCam.z, x: 0 }); fade = 0.5;
    top().event('reset');
  }
  function lanternAt(d, x, h, boatish = true) {
    const v = top();
    if (boatish) { const [lx, ly] = v.lantern(cam, d, x); return { x: lx, y: ly }; }
    const p = v.project(cam, d, x), k = v.k * cam.z; return { x: p.x + 0.34 * h * k, y: p.y - 0.62 * h * k };
  }
  function topFrame(dt) {
    const v = top();
    if (phase === 'arrive') {
      if (sized !== `${v.size.W}x${v.size.H}`) topCams(); // the phone was turned
      fade = Math.max(0, fade - dt * 2.5);
      const u = ease((age - 1.2) / 2.6); // first the two boats, then back down the line of lights
      cam.d = homeCam.d + (farCam.d - homeCam.d) * u; cam.z = homeCam.z + (farCam.z - homeCam.z) * u; cam.x = 0;
      if (sam) { const su = ease(age / 1.2); sam.d = -26 + 24.5 * su; sam.ang = (1 - su) * -0.05; }
    } else if (phase === 'take') {
      fade = Math.max(0, fade - dt * 2.5);
      cam.d += (6 - cam.d) * Math.min(1, dt * 6); cam.z += (1 - cam.z) * Math.min(1, dt * 6);
      if (sam) sam.d += (-1.5 - sam.d) * Math.min(1, dt * 7);
      const from = source === 'link' && sam ? lanternAt(sam.d, sam.x, 3.2) : source === 'new' && dock ? lanternAt(dock.d, dock.x, 3, false) : lanternAt(boat.d, boat.x, 2.75);
      const to = lanternAt(boat.d, boat.x, 2.75), u = clamp((age - 0.1) / (TAKE - 0.15), 0, 1);
      jump = source === 'coals' || u >= 1 ? null : { ax: from.x, ay: from.y, bx: to.x, by: to.y, u, x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u };
      if (source === 'coals') { boat.flame = run.flame / 100 * u; vis = boat.flame; }
    } else if (phase === 'leg') {
      const d = run.elapsed * world.speed, o = run.x * world.room(d);
      const vo = dt > 0 ? clamp((o - lastO) / dt, -40, 40) : boat.vo; lastO = o;
      boat.vo += (vo - boat.vo) * Math.min(1, dt * 12);
      boat.d = d; boat.x = world.river.center(d) + o; boat.ang = Math.atan2(boat.vo, world.speed) * 0.9;
      vis += (run.flame / 100 - vis) * Math.min(1, dt * 6); boat.flame = vis; world.t = run.elapsed;
      // the camera follows the river's line ahead more than the boat, so both banks and the next bend stay in view
      cam.d = d + 6; cam.x += ((boat.x * 0.3 + world.river.center(d + 45) * 0.7) - cam.x) * Math.min(1, dt * 2.5); cam.z += (1 - cam.z) * Math.min(1, dt * 2);
      if (sam) { sam.d += 4 * dt; sam.flame = Math.max(0, sam.flame - dt * 0.03); sam.labelA = Math.max(0, sam.labelA - dt * 0.4); if (d - sam.d > 160) sam = null; }
      if (dock && d > 160) dock = null;
      lights = lights.filter(c => d - c.d < 200);
    } else if (phase === 'handoff') {
      endSpeed = Math.max(0, endSpeed - dt * 22);
      boat.d += endSpeed * dt; boat.x += ((buoy.x - 5.5) - boat.x) * Math.min(1, dt * 1.5); boat.ang *= 0.95;
      // as the card comes, boat and buoy rise into the top of the screen above it (portrait), or to the left half beside it (landscape)
      const kk = v.k * 0.85, side = land(), yAt = side ? 0.5 : age > HAND - 0.35 ? 0.2 : 0.55;
      const goalD = buoy.d - (v.ay - yAt * v.size.H) / kk, goalX = (boat.x + buoy.x) / 2 + (side && age > HAND - 0.35 ? 0.23 * v.size.W / kk : 0);
      cam.d += (goalD - cam.d) * Math.min(1, dt * 2.4); cam.x += (goalX - cam.x) * Math.min(1, dt * 2.4); cam.z += (0.85 - cam.z) * Math.min(1, dt * 1.8);
      const from = lanternAt(boat.d, boat.x, 2.75), to = lanternAt(buoy.d, buoy.x, 3.4, false), u = clamp((age - 0.45) / 0.5, 0, 1);
      jump = u > 0 && u < 1 ? { ax: from.x, ay: from.y, bx: to.x, by: to.y, u, x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u } : null;
      if (u >= 1) buoy.lit = Math.min(1, buoy.lit + dt * 2.5);
    } else if (phase === 'drop') {
      endSpeed = Math.max(0, endSpeed - dt * 40); boat.d += endSpeed * dt;
      vis = Math.max(0, vis - dt * 2); boat.flame = vis;
      const n = dropLights.length, gap = outGap();
      for (let j = 0; j < n; j++) if (j > outIndex) dropLights[j].lit = Math.min(1, age * 2.5);
      const i = Math.floor((age - 0.22) / gap);
      if (age >= 0.22 && i > outIndex && i < n) { outIndex = i; v.event('out', { d: dropLights[i].d, x: dropLights[i].x }); }
      for (let j = 0; j <= outIndex && j < n; j++) dropLights[j].lit = Math.max(0, dropLights[j].lit - dt * 2.6);
      cam.d += (dropCam.d - cam.d) * Math.min(1, dt * 4); cam.z += (dropCam.z - cam.z) * Math.min(1, dt * 4);
      const kk = v.k * cam.z, goalX = world.river.center(cam.d) + (land() ? 0.23 * v.size.W / kk : 0);
      cam.x += (goalX - cam.x) * Math.min(1, dt * 3);
    }
  }
  function topEnd() {
    const v = top(), d = run.elapsed * world.speed;
    boat.d = d; endSpeed = world.speed; jump = null;
    if (phase === 'handoff') { cam.d = d + 6; return; }
    v.event('drop', { d: boat.d, x: boat.x });
    // The lights of the chain line up behind the boat and go dark one by one, newest first. A flame you lit yourself has one
    // light behind it: the dock lamp it came from. Spacing is in screen px, so names never sit on each other.
    const b = base(), cs = chain ? b.carriers : [], at = x => world.river.center(x), small = Math.min(6, b.count - cs.length), need = 34 * cs.length + 14 * small + 40;
    const squeeze = Math.min(1, (land() ? 0.8 : 0.5) * v.size.H / need), kk = v.k * (land() ? 0.6 : 0.55);
    const gapN = 34 * Math.max(squeeze, 0.7) / kk, gapS = 14 * squeeze / kk;
    dropLights = [];
    let x = d - 30 / kk;
    for (let j = 0; j < cs.length; j++, x -= gapN) { const c = cs[cs.length - 1 - j]; dropLights.push({ d: x, x: at(x) + Math.sin(j * 1.7) * 5, lit: 0, label: nameOf(c), sub: `${num(c.distance)} m` }); }
    for (let j = 0; j < small; j++, x -= gapS) dropLights.push({ d: x, x: at(x) + Math.sin((cs.length + j) * 1.7) * 5, lit: 0, small: true });
    if (!chain) dropLights.push({ d: x, x: at(x) - (world.river.half(x) - 4), lit: 0 });
    lights = dropLights; sam = null; dock = null; outIndex = -1;
    dropCam = { d: boat.d + 8 - (v.ay - (land() ? 0.1 : 0.12) * v.size.H) / kk, z: kk / v.k };
  }
  function topDraw(dt) {
    top().draw({
      look: opt.flameLook, t: T, dt, sim: world, cam, boat, sam, dock, chain: lights, buoy, jump, top: 0,
      wake: phase === 'leg', threats: phase === 'leg', ambient: phase === 'arrive' || phase === 'take' ? 0.55 : phase === 'drop' ? 0.2 : phase === 'handoff' ? 0.3 : 0,
      cue: phase === 'arrive' && age > 0.4 ? 1 : 0, progress: null, flameNow: vis, fade,
    });
  }
  // Toward the horizon (flame-a): its drawing reads one plain object a frame.
  function horizonDraw() {
    const r = run ?? preview, k = r.legSeconds / 60, done = result();
    const labels = base().carriers.map(c => ({ ...c, name: nameOf(c) }));
    if (done) labels.push({ name: (mayPass() && nameNow()) || t('flameYou'), distance: Math.round(r.distance), difficulty: r.difficulty });
    const objects = phase !== 'leg' ? [] : r.items.filter(item => !item.used && (item.kind !== 'rock' || r.elapsed >= 8 * k) && item.at - r.elapsed < 8 && item.at - r.elapsed > -1)
      .map(item => ({ kind: item.kind, x: item.x, ahead: item.at - r.elapsed }));
    const legAge = phase === 'take' ? age : TAKE + r.elapsed;
    horizon()({
      screen: phase === 'arrive' ? 'arrival' : phase === 'take' ? 'leg' : phase, difficulty: r.difficulty, look: opt.flameLook, time: T,
      age: phase === 'take' || phase === 'leg' ? legAge : age, x: r.x, flame: (phase === 'arrive' ? startFlame() : r.flame) / 100, objects, history: labels,
      chain: base().count + Number(done), progress: r.progress, legSeconds: r.legSeconds, emberAge: r.elapsed - r.lastEmber, hitAge: r.elapsed - r.lastHit,
      transferAge: (phase === 'take' || phase === 'leg') && !relit ? legAge : Infinity,
    });
  }
  function scene() { // the river as it waits for the touch
    preview = createRun({ ...base(), flame: startFlame() }, opt.flameDifficulty, opt.flamePace);
    if (view() === 'top') topSetup();
  }

  // ------------------------------------------------------------ steering
  // The mode steers by its own drag on the page's canvas (kit/drag.js, the page's own way): a finger steers by how far it has slid
  // since it touched down. The touch that takes the flame is the first touch of the leg, so the same finger steers.
  // 2.65 lanes-widths of travel per shorter screen side is flame-a's feel.
  const steer = drag(page.canvas, {
    playing: () => active && page.live() && (phase === 'take' || phase === 'leg'), paused: () => active && page.paused(), resume: () => page.resume(),
    from: () => target,
    travel: dx => { if (Math.abs(dx) > 10) help.done(); return dx * 2.65 / Math.min(innerWidth, innerHeight); },
    aim: x => { target = clamp(x, -1, 1); },
    mouse: e => {
      if (!active || phase !== 'leg') return;
      if (view() === 'top') { const d = run.elapsed * world.speed, c = top().project(cam, d, world.river.center(d)); target = clamp((e.clientX - c.x) / (top().k * cam.z * world.room(d)), -1, 1); }
      else target = horizon().aim(e.clientX);
    },
    settle: 12,
  });
  const help = hint(page.canvas, { kind: 'drag', key: HINT_KEY, manual: true, delay: 2500, bottom: 90, label: t('flameHint'),
    when: () => active && page.live() && phase === 'leg', played: read(PLAYED_KEY) === '1' || read('flame:played') === '1' || read('flame:hint') === '1' });
  const typing = e => e.target instanceof Element && e.target.closest('input,textarea,select,button,a');
  page.canvas.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) take(); }, { capture: true }); // before drag.js sees the touch
  // Round thirteen (a11y F8): after Tab reached a relay button, the arrows stopped steering. A focused button or link now lets the
  // steering keys through; text fields still keep them, and Enter or Space on a button still presses that button.
  const field = e => e.target instanceof Element && e.target.closest('input,textarea,select');
  addEventListener('keydown', e => {
    if (!active || setOpen || field(e)) return;
    const k = e.key.toLowerCase(), side = k === 'arrowleft' || k === 'a' ? -1 : k === 'arrowright' || k === 'd' ? 1 : 0;
    if (typing(e) && !(side && (phase === 'take' || phase === 'leg'))) return;
    if (phase === 'arrive' && page.screen() === 'mode' && (side || k === 'enter' || k === ' ')) { e.preventDefault(); take(); }
    if (side && (phase === 'take' || phase === 'leg')) { keyDir = side; help.done(); }
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) keyDir = 0; });
  function take() { if (active && phase === 'arrive' && page.screen() === 'mode' && !setOpen) page.play(); }

  // ------------------------------------------------------------ the run
  // Lantern's page reads Lantern's own fields off the run's state (the flame bar, the embers, the music, the end). The relay's rules
  // are its own (./flame-sim.js), so the state it hands the page is a plain night-1 river with nothing on it, which Lantern's
  // step() never touches; each tick the relay writes its own flame, place and count onto it.
  function begin() {
    opt = prefs.snapshot();
    if (!chain && fresh && !relit) fresh = newChain(fresh.seed, opt.flamePace); // a flame nobody has carried starts at the pace's level
    if (phase !== 'arrive') { phase = 'arrive'; scene(); } // from the card (a relight): the river is laid again
    run = createRun({ ...base(), flame: startFlame() }, opt.flameDifficulty, opt.flamePace);
    if (view() === 'top') world = makeWorld(run);
    s = create(1, 1, false, []);
    Object.assign(s, { embers: [], rocks: [], powers: [], hearts: 1, light: run.flame / 100 });
    phase = 'take'; age = 0; target = 0; keyDir = 0; hits = 0; bumps = 0; notes = 0; made = null; madeUrl = ''; lastHow = null;
    steer.reset();
    page.noise(0.5, 0.06, 2600); [62, 69, 74, 78].forEach((m, i) => setTimeout(() => page.tone(midi(m), 1.4, 0.05, 'triangle'), i * 80));
    page.haptic(18);
    sync();
    return s;
  }
  function sync() { s.t = run.elapsed; s.y = run.progress * GOAL * 0.999; s.light = clamp(run.flame / 100, 0, 1); }
  function onEvent(e) {
    const flame = Math.round(run.flame), at = { t: T, d: boat.d, x: boat.x };
    if (e.type === 'ember') {
      s.taken++;
      if (view() === 'top') { top().event('ember', { ...at, d: boat.d + 3 }); const m = world.embers.find(q => q.item.used && !q.taken); if (m) m.taken = true; }
      page.haptic(8); page.rec.event('flame_ember', { flame });
    } else {
      if (e.kind === 'rock') { hits++; page.noise(0.22, 0.28, 520); page.tone(98, 0.35, 0.13, 'sine', -50); page.haptic(40); } else { bumps++; page.noise(0.14, 0.14, 1300); page.haptic(15); }
      if (view() === 'top') { top().event('hit', { ...at, what: e.kind }); const q = world.rocks.find(k => k.item.used && !k.hit); if (q) q.hit = run.elapsed; }
      page.rec.event('flame_hit', { kind: e.kind, flame });
    }
  }
  function stepRun() {
    if (phase === 'take') {
      age += DT;
      if (age >= TAKE) {
        phase = 'leg'; age = 0;
        if (view() === 'top') { boat.flame = vis = run.flame / 100; top().event('lit', { d: boat.d + 1, x: boat.x }); if (sam) sam.flame = Math.max(0.12, sam.flame * 0.35); if (dock) dock.lit = 0.4; jump = null; }
        page.tone(739.99, 0.64, 0.07, 'triangle'); page.tone(1108.73, 0.85, 0.032, 'sine');
      }
      return [];
    }
    if (phase !== 'leg') return [];
    if (keyDir) target = clamp(target + keyDir * DT * 1.6, -1, 1);
    const out = [];
    for (const e of step(run, DT, target)) { onEvent(e); if (e.type === 'ember') out.push('ember'); }
    sync();
    if (run.outcome) end();
    return out;
  }
  function end() {
    phase = run.outcome; age = 0; dropRule = opt.flameDrop; nextSeed = seed32(); keyDir = 0; steer.drop();
    s.over = phase === 'handoff' ? 'dawn' : 'dark'; // the page ends the run on this tick: it banks the embers and closes the recording
    write(PLAYED_KEY, '1');
    if (view() === 'top') topEnd();
    if (phase === 'drop') { page.noise(1.2, 0.12, 400); page.tone(midi(50), 1.6, 0.09, 'sine', -40); page.haptic([30, 60, 30]); }
    page.rec.event('flame_end', { outcome: phase, distance: Math.round(run.distance), flame: Math.round(run.flame) });
  }
  function frame(dt) {
    if (!active) return;
    const still = page.paused();
    if (!still) { T += dt; if (phase !== 'take' && phase !== 'leg') age += dt; }
    const step = still ? 0 : dt;
    if (phase === 'handoff' && age >= 0.45 && age - step < 0.45) { page.noise(0.6, 0.06, 3000); [74, 78, 81, 86].forEach((m, i) => setTimeout(() => page.tone(midi(m), 2, 0.06, 'sine'), i * 110)); page.haptic([20, 40, 20]); }
    if (phase === 'drop') { const n = lightsOut(); while (notes < n && age >= 0.22 + notes * outGap()) { page.tone(440 * 2 ** (-2 * notes / n), 0.52, 0.065, 'sine', -35); notes++; } }
    if (view() === 'top' && world) topFrame(step);
    hudShow();
  }
  function draw() {
    const g = page.g();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (!preview) { const { W, H } = page.size(); g.fillStyle = '#02040a'; g.fillRect(0, 0, W, H); return; }
    if (view() === 'top') topDraw(page.paused() ? 0 : 1 / 60); else horizonDraw();
  }

  // ------------------------------------------------------------ the flame, large, where Lantern shows the way to dawn
  const big = el('div'); big.id = 'flameBig'; big.setAttribute('aria-hidden', 'true');
  const bigN = el('b'), bigSub = el('small'); big.append(bigN, bigSub);
  document.getElementById('hud').after(big);
  let bigText = '';
  function hudShow() {
    const on = active && page.screen() === 'play' && run !== null && (phase === 'take' || phase === 'leg');
    big.classList.toggle('on', on);
    if (!on) return;
    const p = Math.ceil(Math.max(0, run.flame)), got = received(), compare = opt.flameBrighter === 'on' && got !== null;
    const text = `${p}|${Math.floor(run.distance / 10)}|${compare}|${lang()}`;
    if (text === bigText) return; bigText = text;
    bigN.textContent = t('flamePct', { p }); bigN.classList.toggle('dim', compare && p < got);
    bigSub.textContent = compare ? t('flameHudGot', { m: num(Math.floor(run.distance / 10) * 10), p: got }) : t('flameMeters', { m: num(Math.floor(run.distance / 10) * 10) });
  }

  // ------------------------------------------------------------ the arrival: the mode's card
  const noticeBox = el('div'); noticeBox.id = 'flameNotice';
  let noticed = false, noticeWords = null, recordWords = null;
  function story() {
    const b = base(), prev = chain ? b.carriers.at(-1) : null;
    if (relit) return t('flameRelitStory', { p: relightLevel() });
    if (!prev) return t(refused ? 'flameBrokenStory' : 'flameVirginStory');
    let text = t(prev.difficulty ? 'flameMarkedStory' : 'flameLinkedStory', { name: nameOf(prev), m: num(prev.distance), next: num(b.count + 1), difficulty: prev.difficulty ? t(`flameDifficulty_${prev.difficulty}`) : '' });
    if (opt.flameMilestone === 'on') text += ' ' + t('flameReachMark', { km: num(nextKm(b.total)) });
    return text;
  }
  function card(box) {
    box.textContent = '';
    const b = base();
    const h = el('h2', 'flame', chain ? t('flameLinkedTitle', { n: num(b.count) }) : t('modeFlame')); h.id = 'flameTitle';
    const line = el('p', 'flame', story()); line.id = 'flameStory';
    box.append(h, line);
    if (chain && !relit && opt.flameBrighter === 'on') { const ask = el('p', 'flame flameAsk', t(b.flame >= 100 ? 'flameArrivesFull' : 'flameArrives', { p: b.flame })); ask.id = 'flameAsk'; box.append(ask); }
    const cue = el('p', '', t(relit ? 'flameTouchRetry' : chain ? 'flameTouch' : 'flameTouchNew')); cue.id = 'flameCue';
    const bar = el('p'); bar.id = 'flameBar';
    const gear = el('button', '', t('settings')); gear.id = 'flameGear'; gear.addEventListener('click', () => openSet(gear));
    const tongue = el('button'); tongue.id = 'flameLang'; langLabel(tongue, lang()); tongue.addEventListener('click', swapLang);
    bar.append(gear, tongue);
    box.append(cue, bar, noticeBox);
    if (!noticed) { noticed = true; const p = page.notice(noticeBox), a = p?.querySelector('a'); if (a) { noticeWords = [el('span'), a]; p.replaceChildren(noticeWords[0], ' ', a); } }
    if (noticeWords) { noticeWords[0].textContent = t('notice'); noticeWords[1].textContent = t('privacy'); } // the kit's notice, in the page's language (as index.html does for its own) // a link lands here, not on Lantern's menu, so the recording notice is here too. The box is on the page first: kit/lab.js records only while its notice is
  }
  // Round thirteen (review F24): the relay's language buttons asked for words that are not in words.js, so they read langCode and
  // switchLanguage; they now use the page's own kit/lang.js label, drawn again after each switch.
  const swapLang = () => { document.getElementById('menuLanguage').click(); for (const id of ['flameLang', 'flameLang2']) { const b = document.getElementById(id); if (b) langLabel(b, lang()); } if (sheetOn) sheetDraw(); if (setOpen) setDraw(); }; // the page's own switch: every word at once

  // ------------------------------------------------------------ the pass card and the drop card
  const sheet = el('div'); sheet.id = 'flameSheet'; sheet.setAttribute('role', 'dialog');
  const sheetIn = el('div'); sheet.append(sheetIn);
  const nameIn = el('input'); nameIn.id = 'flameName'; nameIn.type = 'text'; nameIn.maxLength = 32; nameIn.autocomplete = 'nickname'; nameIn.enterKeyHint = 'done';
  const urlOut = el('textarea'); urlOut.id = 'flameUrl'; urlOut.readOnly = true; urlOut.hidden = true;
  const status = el('p'); status.id = 'flameStatus'; status.setAttribute('role', 'status');
  const names = el('ol'); names.id = 'flameNames';
  document.body.append(sheet);
  const nameNow = () => link.cleanName(nameIn.value).trim();
  function namesDraw() {
    names.textContent = ''; names.setAttribute('aria-label', t('flameCarriers'));
    const b = base(), cs = chain ? b.carriers : [];
    const row = (who, metres, difficulty, me) => {
      const li = el('li', me ? 'me' : ''), a = el('span', '', who), m = el('span', '', t('flameMeters', { m: num(metres) }));
      if (difficulty) a.append(' ', el('small', '', t(`flameDifficulty_${difficulty}`)));
      li.append(a, m); names.append(li);
    };
    const keep = innerHeight < 620 ? 2 : mayPass() ? 5 : 6, shown = cs.slice(-keep); // a short screen keeps the pass button in view
    if (chain && b.count > shown.length) row(t('flameOlder', { n: num(b.count - shown.length) }), b.total - shown.reduce((sum, c) => sum + c.distance, 0));
    for (const c of shown) row(nameOf(c), c.distance, c.difficulty, false);
    if (mayPass()) row(nameNow() || t('flameYou'), run.distance, run.difficulty, true);
  }
  function sheetDraw() {
    const b = base(), count = (chain ? b.count : 0) + 1, total = (chain ? b.total : 0) + Math.round(run.distance), got = received();
    sheetIn.textContent = '';
    const h = el('h2', '', t(phase === 'handoff' ? 'flameHandoffTitle' : mayPass() ? 'flameDimTitle' : 'flameDropTitle')); h.id = 'flameResult'; h.tabIndex = -1;
    sheetIn.append(h);
    if (mayPass()) {
      const level = el('p', 'level', t('flamePct', { p: passLevel() })); level.id = 'flameLevel'; level.append(el('small', '', t(phase === 'handoff' ? 'flameHandOn' : 'flameEmberOn')));
      sheetIn.append(level);
      if (got !== null && opt.flameBrighter === 'on') {
        const gain = passLevel() - got, p = el('p', gain < 0 ? 'gain less' : 'gain', t(gain > 0 ? 'flameGainMore' : gain < 0 ? 'flameGainLess' : 'flameGainSame', { from: got, to: passLevel() })); p.id = 'flameGain';
        sheetIn.append(p);
      }
    } else {
      const prev = chain ? b.carriers.at(-1) : null;
      sheetIn.append(el('p', '', !chain ? t('flameOutSelf') : b.count === 1 ? t('flameOutOne', { name: nameOf(prev), m: num(prev.distance) }) : t('flameOutMany', { n: num(b.count), total: num(b.total), name: nameOf(prev) })));
    }
    let stats = t('flameStats', { m: num(run.distance) }) + ' · ' + (count === 1 ? t('flameTotalOne') : t('flameTotal', { m: num(total), n: num(count) }));
    if (opt.flameMilestone === 'on' && mayPass() && Math.floor(total / 1000) >= nextKm(chain ? b.total : 0)) stats += ' · ' + t('flameReachedMark', { km: num(Math.floor(total / 1000)) });
    const statLine = el('p', '', stats); statLine.id = 'flameStats';
    namesDraw();
    sheetIn.append(statLine, names);
    const pass = el('button', '', t(phase === 'drop' ? 'flamePassEmber' : lastHow ? 'flamePassAgain' : 'flamePass')); pass.id = 'flamePass'; pass.addEventListener('click', send);
    const again = el('button', '', t('flameRetryGo', { p: relightLevel() })); again.id = 'flameRetry'; again.addEventListener('click', relight);
    const anew = el('button', '', t('flameNew')); anew.id = 'flameNew'; anew.addEventListener('click', newFlame);
    if (mayPass()) {
      const label = el('label', '', t('flameName')); nameIn.placeholder = t('flameNamePh'); label.append(nameIn);
      sheetIn.append(label);
    }
    const main = mayRetry() ? again : mayPass() ? pass : anew; main.className = 'main';
    sheetIn.append(el('p')); sheetIn.lastChild.append(main);
    if (mayPass()) { status.textContent = lastHow ? t(lastHow === 'shared' ? 'flameShared' : lastHow === 'copied' ? 'flameCopied' : 'flameShown') : ''; sheetIn.append(status, urlOut); }
    const quiet = el('p', 'quiet');
    if (mayPass() && main !== pass) quiet.append(pass);
    if (main !== anew) quiet.append(anew);
    const gear = el('button', '', t('settings')); gear.id = 'flameGear2'; gear.addEventListener('click', () => openSet(gear));
    const menu = el('button', '', t('flameMenu')); menu.id = 'flameMenu'; menu.addEventListener('click', () => document.querySelector('#mode .back').click());
    const tongue = el('button'); tongue.id = 'flameLang2'; langLabel(tongue, lang()); tongue.addEventListener('click', swapLang);
    quiet.append(gear, menu, tongue);
    sheetIn.append(quiet);
    if (!mayPass() && !mayRetry()) sheetIn.insertBefore(el('p', '', t(dropRule === 'ends' ? 'flameOutEnds' : 'flameOutSpent')), statLine);
  }
  function sheetShow() {
    if (sheetOn) return;
    for (const c of dropLights) c.label = null; // the card lists the names; names on the river would show through it
    nameIn.value = link.cleanName(read(NAME_KEY, '') ?? ''); urlOut.hidden = true; lastHow = null;
    sheetOn = true; document.body.classList.add('flame-result'); sheetDraw(); sheet.classList.add('on'); sheet.scrollTop = 0;
    sheetIn.querySelector('h2').focus({ preventScroll: true });
    countUp();
  }
  // The card opens on the level this carrier was handed and counts to the level they hand on: the leg, once more, in a second.
  let counting = 0;
  function countUp() {
    const to = passLevel(), from = opt.flameBrighter === 'on' ? received() ?? Math.round(startFlame()) : 0, node = document.getElementById('flameLevel')?.firstChild;
    cancelAnimationFrame(counting);
    if (!node || phase !== 'handoff' || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const began = performance.now(); let last = from;
    node.textContent = t('flamePct', { p: from });
    const tick = now => {
      const v = Math.min(1, (now - began - 250) / 650);
      if (!sheetOn || !node.isConnected) return; // a redraw (language, settings) shows the final number
      if (v > 0) {
        const p = Math.round(from + (to - from) * (1 - (1 - v) ** 3));
        if (p !== last) { if (Math.abs(p - last) >= 1 && p % 4 === 0) page.tone(midi(62 + (p - Math.min(from, to)) / 4), 0.09, 0.035, 'sine'); last = p; node.textContent = t('flamePct', { p }); }
      }
      if (v < 1) counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  }
  function sheetHide() { sheetOn = false; sheet.classList.remove('on'); document.body.classList.remove('flame-result'); }
  function nameTyped() {
    const clean = link.cleanName(nameIn.value);
    if (nameIn.value !== clean) { const caret = link.cleanName(nameIn.value.slice(0, nameIn.selectionStart ?? 0)).length; nameIn.value = clean; try { nameIn.setSelectionRange(caret, caret); } catch { /* not a text field in this browser */ } }
    if (lastHow) { lastHow = null; urlOut.hidden = true; status.textContent = ''; const b = document.getElementById('flamePass'); if (b && phase === 'handoff') b.textContent = t('flamePass'); } // a new name is a new link
    namesDraw();
  }
  nameIn.addEventListener('input', e => { if (!e.isComposing) nameTyped(); });
  nameIn.addEventListener('compositionend', nameTyped);
  nameIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') nameIn.blur(); });
  function send() {
    if (!mayPass()) return;
    const name = nameNow(); nameIn.value = name; write(NAME_KEY, name);
    made = link.addCarrier(chain, name, run.distance, passLevel(), nextSeed, run.difficulty);
    madeUrl = withSrc(link.linkFor(made, location.href)); // src=friend for the visit count
    let words = made.count === 1 ? t('flameShareOne', { m: num(run.distance) }) : t('flameShare', { n: num(made.count), m: num(run.distance) });
    if (opt.flameMilestone === 'on') words += ' ' + t('flameInviteMark', { km: num(nextKm(made.total)) });
    const got = received(), sent = passLevel(), sending = shareLink(madeUrl, words); // no await before it: the share sheet needs the tap
    urlOut.value = madeUrl;
    sending.then(how => {
      lastHow = how;
      page.rec.event('pass_send', { how, count: made.count, flame: sent, ember: phase === 'drop', milestone: opt.flameMilestone, brighter: opt.flameBrighter, ...(got !== null ? { gain: sent - got } : {}), named: Boolean(name) });
      if (!sheetOn) return;
      status.textContent = t(how === 'shared' ? 'flameShared' : how === 'copied' ? 'flameCopied' : 'flameShown');
      urlOut.hidden = how === 'shared';
      if (how === 'shown') { urlOut.focus(); urlOut.select(); }
      const b = document.getElementById('flamePass'); if (b && phase === 'handoff') b.textContent = t('flamePassAgain');
    });
  }
  function relight() { if (!mayRetry()) return; relit = true; relights++; source = 'coals'; page.play(); }
  function newFlame() {
    chain = null; fresh = null; refused = false; relit = false; relights = 0; source = 'new';
    try { const u = new URL(location.href); u.hash = ''; u.searchParams.delete('flame'); history.replaceState(history.state, '', u); } catch { /* the address stays; the flame is new all the same */ }
    page.card();
  }

  // ------------------------------------------------------------ settings
  const setBox = el('div'); setBox.id = 'flameSet'; setBox.setAttribute('role', 'dialog'); setBox.setAttribute('aria-modal', 'true');
  const setIn = el('div'), setHead = el('h2'), setNote = el('p', 'hint'), setRows = el('div'), setRec = el('div'), setClose = el('button', 'main');
  setClose.id = 'flameSetClose'; setHead.id = 'flameSetHead'; setBox.setAttribute('aria-labelledby', 'flameSetHead'); setIn.append(setHead, setNote, setRows, setRec, el('p')); setIn.lastChild.append(setClose); setBox.append(setIn); document.body.append(setBox);
  const WHAT = new Set(['flameView_top', 'flameView_horizon', 'flamePace_brisk', 'flamePace_short', 'flamePace_calm', 'flameDifficulty_gentle', 'flameDifficulty_steady', 'flameDifficulty_fierce',
    'flameDrop_dims', 'flameDrop_ends', 'flameRetry_allow', 'flameRetry_once', 'flameRetry_always', 'flameBrighter_on', 'flameBrighter_off', 'flameMilestone_on', 'flameMilestone_off']);
  const rowsDraw = prefs.panel(setRows, {
    label: id => t(id), name: (id, v) => t(`${id}_${v}`), what: (id, v) => WHAT.has(`${id}_${v}`) ? t(`${id}_${v}_what`) : null,
    onChange() {
      // view, pace and difficulty belong to the leg: off the arrival they wait for the next one (the scene is built for one view)
      const next = prefs.snapshot();
      opt = phase === 'arrive' ? next : { ...next, flameView: opt.flameView, flamePace: opt.flamePace, flameDifficulty: opt.flameDifficulty };
      if (phase === 'arrive' && active) { if (!chain && fresh) fresh = newChain(fresh.seed, opt.flamePace); age = 0; scene(); card(document.getElementById('modePanel')); }
    },
  });
  let recorded = false;
  function setDraw() { setHead.textContent = t('modeFlame') + ' · ' + t('settings'); setNote.textContent = t('flameNextLeg'); setClose.textContent = t('flameClose'); if (recordWords) recordWords.textContent = t('record'); rowsDraw(); }
  function openSet(from) { setOpen = true; if (!recorded) { recorded = true; const l = page.toggle(setRec), input = l?.querySelector('input'); if (input) { recordWords = el('span'); l.replaceChildren(input, ' ', recordWords); } } setDraw(); setOpener = from ?? document.activeElement; setBox.classList.add('on'); setBox.scrollTop = 0; setClose.focus({ preventScroll: true }); }
  function closeSet() { const was = setOpen; setOpen = false; setBox.classList.remove('on'); if (sheetOn) sheetDraw(); if (was && setOpener?.isConnected) setOpener.focus({ preventScroll: true }); setOpener = null; }
  // Round thirteen (review F22): the settings sheet is a modal dialog. Focus starts on Close and comes back to the button that opened
  // it; Escape closes the sheet only (the page's own Escape handler does not see it), and Tab stays inside the sheet.
  let setOpener = null;
  addEventListener('keydown', e => {
    if (!setOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSet(); return; }
    if (e.key !== 'Tab') return;
    const all = [...setBox.querySelectorAll('button,input,select,textarea,a[href]')].filter(x => !x.disabled && x.getClientRects().length);
    if (!all.length) return;
    const first = all[0], last = all[all.length - 1];
    const inside = setBox.contains(document.activeElement);
    if (!inside || (e.shiftKey && document.activeElement === first)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, true);
  setClose.addEventListener('click', closeSet);

  // ------------------------------------------------------------ screens
  function shown(name) {
    if (name === 'menu') { active = false; document.body.classList.remove('flame-on'); sheetHide(); closeSet(); steer.drop(); keyDir = 0; hudShow(); return; }
    active = true; document.body.classList.add('flame-on');
    if (name === 'mode') { // the arrival: also after Menu on the pause card, and after "Light a new flame"
      sheetHide(); steer.drop(); keyDir = 0;
      if (phase !== 'arrive' || !preview) { relit = false; source = chain ? 'link' : 'new'; }
      phase = 'arrive'; age = 0; run = null; opt = prefs.snapshot(); scene();
    } else if (name === 'card' && !page.paused() && result()) sheetShow();
    else if (name === 'play') sheetHide();
    hudShow();
  }

  // The browser checks steer and hurry a leg with these, as the lab pages' flameAim and flameWarp did.
  window.lanternFlame = {
    aim: v => { target = clamp(Number(v) || 0, -1, 1); },
    // run the leg on without waiting, steering for embers (or idle); it stops short of the end so the page's own tick ends the run
    warp(seconds, how = 'steer') {
      if (!active || phase !== 'leg' || page.paused()) return false;
      for (let i = 0; i < seconds / DT && run.elapsed < run.legSeconds - 0.4 && run.flame > 3 && !run.outcome; i++) {
        if (how === 'steer') target = followEmbers(run, { rocks: true }); else if (how === 'idle') target = run.x;
        for (const e of step(run, DT, target)) onEvent(e);
      }
      sync(); return true;
    },
  };

  return {
    id: 'flame',
    own: true, // the run's state is the relay's own: the page takes a fresh river of its own on the way back to the menu
    steers: true,
    card,
    start: () => begin(),
    step: () => stepRun(), // the page's own target is not used: the relay steers across its own river
    react() {},
    reach: () => run ? run.progress : 0,
    night: () => 0,
    hello: () => t(relit ? 'flameHelloRelit' : 'flameHello'),
    pauseLine: () => t('flamePause', { m: num(run.distance), p: Math.ceil(run.flame) }),
    end: () => ({ title: t(phase === 'handoff' ? 'flameHandoffTitle' : 'flameDropTitle'), line: t('flameStats', { m: num(run.distance) }), go: t('flameNew') }),
    endDelay: () => Math.round((phase === 'handoff' ? HAND : dropTime()) * 1000), // ms from the end of the leg to the card
    go() { if (result()) { if (mayRetry()) relight(); else newFlame(); } return true; }, // the page's own end card stays under the relay's
    // What the recording holds for a leg (the page spreads these into rec.start and rec.end).
    record: () => ({ ...opt, carrier: base().count + 1, byLink: Boolean(chain), linkFormat: arrived.from, linkRefused: Boolean(arrived.refused), relit, relights, arrived: startFlame() }),
    summary: () => ({ relay: phase, distance: Math.round(run.distance), light: Math.round(run.flame), rocks: hits, banks: bumps, passable: mayPass(), ...(received() !== null && mayPass() ? { gain: passLevel() - received() } : {}) }),
    frame,
    draw,
    screen(name) { shown(name); if (name === 'mode') card(document.getElementById('modePanel')); },
    state: () => ({ phase, playing: active && page.live() && phase === 'leg', taking: phase === 'take', flame: run ? run.flame : startFlame(), progress: run ? run.progress : 0, distance: run ? run.distance : 0,
      x: run ? run.x : 0, target, count: chain ? chain.count : 0, carrier: base().count + 1, byLink: Boolean(chain), from: arrived.from, refused, relit, received: received(), view: opt.flameView, look: opt.flameLook,
      pace: opt.flamePace, difficulty: opt.flameDifficulty, mayPass: result() && mayPass(), mayRetry: result() && mayRetry(), sheet: sheetOn, settings: setOpen, link: madeUrl, how: lastHow, seed: base().seed, embers: s ? s.taken : 0 }),
    game: () => run,
  };
}
