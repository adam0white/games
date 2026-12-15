// Hillfall page: menus, input, the frame loop. Rules are in sim.js, the rival in ai.js, the picture in render.js.
import { Sim, HZ, C, UNITS, TRAINABLE, POWERS, OPENERS, MUTATORS } from './sim.js';
import { AI, PERSONA_IDS, LEVELS } from './ai.js';
import { makeMap, MAP_IDS, MAPS, CELL } from './maps.js';
import { View, TEAM_COLORS } from './render.js';
import { makeAudio } from './audio.js';
import { readJson, writeJson } from '../kit/save.js';
import { onLeave } from '../kit/pause.js';
import { lab } from '../kit/lab.js';
import { hubLink } from '../kit/home.js';
import { settings } from '../kit/settings.js';
import { musicSwitch } from '../kit/audio.js';
import { fnv1a } from '../kit/seed.js';

const $ = id => document.getElementById(id), canvas = $('c');
const SAVE = 'hillfall:save', agent = new URLSearchParams(location.search);
const save = { v: 1, xp: 0, wins: 0, games: 0, medals: {}, bestWave: 0, daily: {}, streak: 0, coach: 0, sound: true, mode: 'skirmish', map: 'garden', level: 'normal', ...(readJson(SAVE) ?? {}) };
const keep = () => writeJson(SAVE, save);

const NAMES = { worker: 'Worker', soldier: 'Soldier', spitter: 'Spitter', beetle: 'Beetle', wasp: 'Wasp' };
const MAP_NAMES = { garden: ['Back Garden', 'Open grass, a pond, rocks.'], creek: ['Mill Creek', 'A creek cuts the map. Three crossings.'], picnic: ['Picnic Blanket', 'A ring of sweets round a feast.'], dunes: ['Sandbox', 'Wide and poor. Seven stumps.'], frost: ['First Frost', 'An icy stream and snow.'] };
const MUT_NAMES = { feast: ['Feast', 'Double food in every pile'], brood: ['Fast brood', 'Ants hatch twice as fast'], giants: ['Giants', 'Huge beetles from the start'], skies: ['Open skies', 'Cheap wasps from the start'], storm: ['Storm', 'Powers recharge much faster'], sudden: ['Glass hills', 'Hills have half their health'] };
const PERSONA_NAMES = { rusher: 'the Rusher', hoarder: 'the Hoarder', skyward: 'the Sky Queen', warden: 'the Warden' };
const OPEN_NAMES = { raid: ['RAID', 'Three soldiers now. Strike before they are ready.', 'soldier'], harvest: ['HARVEST', 'Two more workers and 100 food. Out-grow them.', 'worker'], wings: ['WINGS', 'Two wasps now. Hunt their workers.', 'wasp'] };
const RANKS = [[0, 'LARVA'], [150, 'FORAGER'], [400, 'SOLDIER'], [800, 'CAPTAIN'], [1400, 'WARDEN'], [2200, 'REGENT'], [3400, 'QUEEN']];
const rankOf = xp => { let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++; const lo = RANKS[i][0], hi = RANKS[i + 1]?.[0] ?? lo + 1; return { name: RANKS[i][1], frac: Math.min(1, (xp - lo) / (hi - lo)) }; };

const rec = lab('hillfall');
const opts = settings('hillfall', { look: { values: ['rich', 'fast'], def: () => (navigator.hardwareConcurrency ?? 4) >= 6 ? 'rich' : 'fast' }, fog: { values: ['on', 'off'], def: 'on' }, pace: { values: ['1', '1.5'], def: '1' }, coach: { values: ['on', 'off'], def: 'on' } }, { rec });
const audio = makeAudio({ on: () => save.sound }), sfx = audio.sfx;
const mus = musicSwitch({ rec, buttons: ['musicBtn'], onChange: () => audio.volume() });
let view = new View(canvas, { rich: opts.get('look') === 'rich' });
let portraits = {}; try { portraits = view.portraits(); } catch {}

// ---- state
let sim = null, ai = null, demoAIs = null, state = 'menu', acc = 0, lastT = performance.now(), speed = 1, sel = new Set(), armed = null, cfg = null, heat = 0, coachStep = -1, coachT = 0, lastAlarm = 0, alarmAt = null, hudT = 0, usedPowers = 0, foodHist = [];
let mode = save.mode, mapId = save.map, level = save.level, muts = new Set(), watching = false;
const cards = ['menu', 'opener', 'paused', 'result', 'how'];
function show(name) { for (const id of cards) $(id).classList.toggle('on', id === name); $('hud').classList.toggle('on', !!cfg && state !== 'menu'); }

// ---- menu
const today = new Date().toISOString().slice(0, 10), daySeed = fnv1a('hillfall:' + today);
const daily = { seed: daySeed % 100000 + 7, map: MAP_IDS[daySeed % MAP_IDS.length], persona: PERSONA_IDS[(daySeed >>> 4) % PERSONA_IDS.length], mut: [MUTATORS[(daySeed >>> 8) % MUTATORS.length], MUTATORS[(daySeed >>> 12) % MUTATORS.length]].filter((m, i, a) => a.indexOf(m) === i), level: 'normal' };
function drawThumb(cv, id, seed = 1) {
  const m = makeMap(id, seed), g = cv.getContext('2d'), sx = cv.width / m.gw, sy = cv.height / m.gh;
  const base = { meadow: '#6fb24a', creek: '#4f9a52', picnic: '#f0e2d8', dunes: '#e3c58a', frost: '#e6eef7' }[m.biome];
  g.fillStyle = base; g.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < m.gh; y++) for (let x = 0; x < m.gw; x++) {
    const b = m.block[y * m.gw + x];
    if (m.biome === 'picnic' && !b && ((x >> 1) + (y >> 1)) % 2) { g.fillStyle = '#e8837c'; g.fillRect(x * sx, y * sy, sx + 0.5, sy + 0.5); }
    if (b) { g.fillStyle = b === 2 ? '#3f8fd0' : m.biome === 'picnic' ? '#ffc9de' : '#7c7f86'; g.fillRect(x * sx, y * sy, sx + 0.5, sy + 0.5); }
  }
  const dot = (p, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(p.x / CELL * sx, p.y / CELL * sy, r, 0, 7); g.fill(); };
  m.piles.forEach(p => dot(p, '#ffd166', 2.5)); m.stumps.forEach(p => { dot(p, '#3b2a1a', 4.5); dot(p, '#d9b98a', 3); }); dot(m.hills[0], TEAM_COLORS[0], 6); dot(m.hills[1], TEAM_COLORS[1], 6);
}
function seg(id, get, set) { const el = $(id); const draw = () => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === get()))); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.click(); set(b.dataset.v); draw(); drawMenu(); }); draw(); return draw; }
function drawMenu() {
  const r = rankOf(save.xp); $('rankName').textContent = r.name; $('xpBar').style.width = (r.frac * 100).toFixed(0) + '%'; $('medalCount').textContent = '🏅 ' + Object.keys(save.medals).length;
  $('dailyDay').textContent = today.slice(5) + (save.streak > 1 ? ` · 🔥 ${save.streak}` : ''); $('dailyName').textContent = `${MAP_NAMES[daily.map][0]} vs ${PERSONA_NAMES[daily.persona]}`;
  $('dailyChips').innerHTML = daily.mut.map(m => `<span class="chip">${MUT_NAMES[m][0]}</span>`).join('') + (save.daily[today] ? `<span class="chip">${save.daily[today] === 'win' ? '✓ Won today' : 'Played today'}</span>` : '');
  document.querySelectorAll('.map').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === mapId)));
  $('mapLine').textContent = mode === 'laststand' ? `Last Stand: raids come from the far edge, each one bigger. Best: wave ${save.bestWave}.` : MAP_NAMES[mapId]?.[1] ?? 'A map made fresh each time.';
  $('levelSeg').style.display = mode === 'laststand' ? 'none' : ''; $('mutN').textContent = muts.size ? `${muts.size} on` : 'Off';
  document.querySelectorAll('#muts button').forEach(b => b.setAttribute('aria-pressed', String(muts.has(b.dataset.v))));
}
for (const id of [...MAP_IDS, 'random']) {
  const b = document.createElement('button'); b.className = 'map'; b.dataset.v = id;
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128; if (id === 'random') { const g = cv.getContext('2d'); g.fillStyle = '#2b3d55'; g.fillRect(0, 0, 96, 128); g.fillStyle = '#ffd166'; g.font = '700 54px system-ui'; g.textAlign = 'center'; g.fillText('?', 48, 84); } else drawThumb(cv, id);
  b.append(cv); b.insertAdjacentHTML('beforeend', `<b>${id === 'random' ? 'Surprise' : MAP_NAMES[id][0]}</b><small>${id === 'random' ? 'new each time' : `${MAPS[id].W}×${MAPS[id].H}`}</small>`);
  b.addEventListener('click', () => { sfx.click(); mapId = id; drawMenu(); }); $('maps').append(b);
}
for (const m of MUTATORS) { const b = document.createElement('button'); b.dataset.v = m; b.innerHTML = `<b>${MUT_NAMES[m][0]}</b><small>${MUT_NAMES[m][1]}</small>`; b.addEventListener('click', () => { sfx.click(); muts.has(m) ? muts.delete(m) : muts.add(m); drawMenu(); }); $('muts').append(b); }
seg('modeSeg', () => mode, v => { mode = v; }); seg('levelSeg', () => level, v => { level = v; });
$('mutBtn').addEventListener('click', () => { const on = $('muts').classList.toggle('on'); $('mutBtn').setAttribute('aria-expanded', String(on)); });
$('play').addEventListener('click', () => { save.mode = mode; save.map = mapId; save.level = level; keep(); begin({ mode, map: mapId, level, mut: [...muts], seed: 1 + Math.floor(Math.random() * 99999), persona: PERSONA_IDS[Math.floor(Math.random() * PERSONA_IDS.length)] }); });
$('dailyGo').addEventListener('click', () => begin({ mode: 'skirmish', ...daily, daily: today }));
$('howBtn').addEventListener('click', () => { $('how').classList.add('on'); }); $('howOk').addEventListener('click', () => { $('how').classList.remove('on'); });
$('setBtn').addEventListener('click', () => { state = 'paused'; $('paused').classList.add('on'); $('resume').textContent = 'Done'; $('restart').parentElement.style.display = 'none'; });
$('watch').addEventListener('click', () => { watching = !watching; $('menu').classList.toggle('on', !watching); if (watching) { view.orbit = false; toast('Tap anywhere to go back', 'good'); } });
rec.notice($('labNotice')); rec.toggle($('labToggle')); hubLink('#hub');
opts.panel($('settings'), { label: id => ({ look: 'Picture', fog: 'Fog of war', pace: 'Pace', coach: 'Tips' }[id]), name: (id, v) => ({ rich: 'Rich', fast: 'Fast', on: 'On', off: 'Off', 1: 'Normal', 1.5: 'Quick' }[v] ?? v), onChange: id => { if (id === 'look') { toast('Picture changes on the next battle', 'good'); } if (id === 'fog' && view.sim) { view.fogOn = opts.get('fog') === 'on'; view.fogMesh.visible = view.fogOn; view.updateFog(true); } } });
const drawSound = () => { $('soundBtn').textContent = save.sound ? 'Sound: on' : 'Sound: off'; };
$('soundBtn').addEventListener('click', () => { save.sound = !save.sound; keep(); drawSound(); audio.volume(); }); drawSound();

// ---- the demo battle behind the menu
function demo() {
  const seed = 1 + Math.floor(Math.random() * 9999), map = MAP_IDS[seed % MAP_IDS.length];
  sim = new Sim({ seed, map }); demoAIs = [new AI(sim, 0, PERSONA_IDS[seed % 4], 'normal'), new AI(sim, 1, PERSONA_IDS[(seed >> 2) % 4], 'normal')]; ai = null;
  for (let i = 0; i < 70 * HZ; i++) { demoAIs[0].step(); demoAIs[1].step(); sim.step(); sim.events.length = 0; if (sim.over) break; }
  view.setMap(sim, { fog: false }); view.orbit = true; view.target.set(sim.W / 2, 0, sim.H / 2); view.dist = 70; sel.clear(); speed = 1;
}

// ---- a battle
function begin(c) {
  cfg = c; watching = false; demoAIs = null;
  const rich = opts.get('look') === 'rich'; if (rich !== view.rich) { view.dispose(); view.renderer.dispose(); view = new View(canvas, { rich }); }
  const lv = LEVELS[c.level] ?? LEVELS.normal, map = c.map === 'random' ? MAP_IDS[c.seed % MAP_IDS.length] : c.map;
  sim = new Sim({ seed: c.seed, map, mode: c.mode, mut: c.mut, income: [1, lv.income] }); cfg.mapUsed = map;
  ai = c.mode === 'laststand' ? null : new AI(sim, 1, c.persona, c.level);
  view.orbit = false; view.setMap(sim, { fog: opts.get('fog') === 'on' }); sel = view.selected = new Set(); armed = null; acc = 0; heat = 0; usedPowers = 0; foodHist = [];
  speed = +opts.get('pace'); $('speedBtn').textContent = speed + '×'; $('night').classList.remove('on'); $('toasts').innerHTML = '';
  coachStep = (opts.get('coach') === 'on' && save.coach < 2 && c.mode !== 'laststand') ? 0 : -1; coachT = 0; $('coach').classList.remove('on');
  buildBar(); state = 'opener'; show('opener');
  $('openSub').textContent = c.mode === 'laststand' ? 'Raids come from the far edge. Hold as long as you can.' : `${MAP_NAMES[map][0]} · against ${PERSONA_NAMES[c.persona]} (${c.level}). The clock starts when you choose.`;
  $('openList').innerHTML = ''; for (const k of Object.keys(OPENERS)) { const [n, d, pic] = OPEN_NAMES[k], b = document.createElement('button'); b.innerHTML = `<img alt="" src="${portraits[pic] ?? ''}"><span><b>${n}</b><small>${d}</small></span>`; b.addEventListener('click', () => pickOpener(k)); $('openList').append(b); }
  audio.start(c.seed); audio.heat(0);
}
function pickOpener(k) {
  sim.cmd({ t: 'opener', team: 0, kind: k }); state = 'play'; show('play'); sfx.horn(); lastT = performance.now();
  rec.start({ ...opts.snapshot(), ...mus.snapshot(), mode: cfg.mode, map: cfg.mapUsed, level: cfg.level, persona: cfg.persona, mut: cfg.mut.join(','), opener: k, daily: !!cfg.daily });
  if (agent.get('auto')) { /* a check can let an AI play our side */ demoAIs = [new AI(sim, 0, 'warden', 'normal')]; }
}

function buildBar() {
  const bar = $('bar'); bar.innerHTML = '';
  TRAINABLE.forEach((k, i) => { const s = sim.stat(k), b = document.createElement('button'); b.className = 'unit'; b.id = 'u-' + k; b.setAttribute('aria-label', `${NAMES[k]}, ${s.cost} food`); b.innerHTML = `<span class="key">${i + 1}</span><img alt="" src="${portraits[k] ?? ''}"><b>${s.cost}</b><span class="q"></span><span class="prog"></span>`; b.addEventListener('click', () => train(k)); bar.append(b); });
  const t = document.createElement('button'); t.className = 'unit'; t.id = 'tierBtn'; t.setAttribute('aria-label', `Evolve the hill, ${C.tierCost} food`); t.innerHTML = `<span class="key">T</span><div style="font-size:26px;height:40px;line-height:40px">⬆</div><b>${C.tierCost}</b><span class="prog"></span>`; t.addEventListener('click', () => { sim.cmd({ t: 'tier', team: 0 }); sfx.click(); }); bar.append(t);
}
function train(k) { if (state !== 'play') return; sim.cmd({ t: 'train', team: 0, kind: k }); sfx.click(); }

// ---- toasts and the coach
function toast(text, cls = '', at = null) { const el = document.createElement('button'); el.className = 'toast ' + cls; el.textContent = text; if (at) el.addEventListener('click', () => view.focus(at.x, at.y)); $('toasts').append(el); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => el.remove(), 3600); }
const COACH = [
  { text: '<b>Your workers gather food on their own.</b> Tap the soldier picture below to hatch a fighter.', pulse: 'u-soldier', done: () => sim.teams[0].stats.trained > 0 || sim.teams[0].queue.includes('soldier') || sim.teams[0].building?.kind === 'soldier' },
  { text: '<b>Tap ⚔ Army, then tap a tree stump.</b> Stand there with no enemy near to take it. Stumps bring food and room for more ants.', pulse: 'armyBtn', done: () => sim.stumpsOf(0) > 0, max: 90 },
  { text: '<b>Hatch more.</b> Keep the food low and the hill busy. Spitters shoot wasps out of the sky.', done: () => sim.teams[0].stats.trained >= 5, max: 60 },
  { text: '<b>Powers on the right.</b> Tap one, then tap the ground near your ants.', pulse: 'pow-frenzy', done: () => usedPowers > 0, max: 50, when: () => sim.teams[0].power.frenzy <= 0 },
  { text: '<b>Tap ⬆ to evolve the hill.</b> Beetles crush soldiers and hills. Wasps sting beetles.', pulse: 'tierBtn', done: () => sim.teams[0].tier > 1 || sim.teams[0].tierLeft > 0, max: 70 },
  { text: '<b>Bring the red hill down.</b> Fruit falls in the middle now and then, and it is worth a fight.', done: () => false, max: 12 },
];
function coachTick(dt) {
  const box = $('coach'); if (coachStep < 0 || coachStep >= COACH.length) { box.classList.remove('on'); document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse')); return; }
  const c = COACH[coachStep]; if (c.when && !c.when()) { box.classList.remove('on'); return; }
  if (!box.classList.contains('on') || box.dataset.step !== String(coachStep)) { box.innerHTML = c.text; box.dataset.step = coachStep; box.classList.add('on'); coachT = 0; document.querySelectorAll('.pulse').forEach(e => e.classList.remove('pulse')); if (c.pulse) $(c.pulse)?.classList.add('pulse'); }
  coachT += dt; if (c.done() || (c.max && coachT > c.max)) { coachStep++; if (coachStep >= COACH.length) { save.coach++; keep(); } }
}

// ---- orders
const mine = u => u.team === 0;
function pickUnit(p, team, r = 1.6) { let best = null, bd = r * r; for (const u of sim.units) { if ((team === 0) !== mine(u)) continue; if (!mine(u) && !view.visibleAt(u.x, u.y)) continue; const d = (u.x - p.x) * (u.x - p.x) + (u.y - p.y - (u.fly ? -1.2 : 0)) * (u.y - p.y - (u.fly ? -1.2 : 0)); if (d < bd) { bd = d; best = u; } } return best; }
function selectArmy() { sel.clear(); for (const u of sim.units) if (mine(u) && u.kind !== 'worker') sel.add(u.id); sfx.select(); if (!sel.size) toast('No fighters yet. Hatch some below.'); }
function order(p) {
  const ids = [...sel].filter(id => sim.byId.has(id)); if (!ids.length) return;
  const foe = pickUnit(p, 1, 2), hill = sim.hills[1], pile = sim.piles.find(q => q.amount > 0 && (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) < 6);
  const workers = ids.filter(id => sim.byId.get(id).kind === 'worker'), fighters = ids.filter(id => sim.byId.get(id).kind !== 'worker');
  if (foe) { sim.cmd({ t: 'attack', team: 0, ids, target: foe.id }); view.marker(foe.x, foe.y, '#ff6b6b'); }
  else if (hill && (hill.x - p.x) * (hill.x - p.x) + (hill.y - p.y) * (hill.y - p.y) < 25) { sim.cmd({ t: 'amove', team: 0, ids, x: hill.x, y: hill.y }); view.marker(hill.x, hill.y, '#ff6b6b'); }
  else { if (pile && workers.length) { sim.cmd({ t: 'harvest', team: 0, ids: workers, pile: pile.i }); if (fighters.length) sim.cmd({ t: 'amove', team: 0, ids: fighters, x: p.x, y: p.y }); } else sim.cmd({ t: 'amove', team: 0, ids, x: p.x, y: p.y }); view.marker(p.x, p.y, '#ffffff'); }
  sfx.order();
}
function castAt(p) { const k = armed; armed = null; drawPowers(); if (sim.teams[0].power[k] > 0) return sfx.refuse(); sim.cmd({ t: 'power', team: 0, kind: k, x: p.x, y: p.y }); usedPowers++; rec.event('power', { kind: k, t: Math.round(sim.tick / HZ) }); }
function arm(k) { if (state !== 'play') return; if (sim.teams[0].power[k] > 0) { sfx.refuse(); return; } armed = armed === k ? null : k; sfx.click(); if (armed) toast('Tap the ground to use it', 'good'); drawPowers(); }
for (const k of Object.keys(POWERS)) $('pow-' + k).addEventListener('click', () => arm(k));
$('armyBtn').addEventListener('click', () => { if (state !== 'play') return; const all = sim.units.filter(u => mine(u) && u.kind !== 'worker'); if (all.length && all.every(u => sel.has(u.id))) { const cx = all.reduce((a, u) => a + u.x, 0) / all.length, cy = all.reduce((a, u) => a + u.y, 0) / all.length; view.focus(cx, cy); } else selectArmy(); });
$('backBtn').addEventListener('click', () => { const ids = [...sel]; if (!ids.length) return; const r = sim.teams[0].rally; sim.cmd({ t: 'move', team: 0, ids, x: r.x, y: r.y }); view.marker(r.x, r.y, '#8ecbff'); sfx.order(); });
$('clearBtn').addEventListener('click', () => { sel.clear(); });

// ---- pointers: touch drags the view and pinches; a mouse drags a box; a tap or click selects or orders
const pts = new Map(); let pinch = 0, boxFrom = null, lastTap = { t: 0, id: 0 }, moved = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (watching) { watching = false; $('menu').classList.add('on'); view.orbit = true; return; }
  if (state !== 'play') return; canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), button: e.button, type: e.pointerType }); moved = 0;
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); boxFrom = null; }
  else if (e.pointerType === 'mouse' && e.button === 0) boxFrom = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0) view.zoomBy(pinch / d); pinch = d; view.panPixels(dx / 2, dy / 2); }
  else if (boxFrom) { const el = $('box'), x = Math.min(boxFrom.x, e.clientX), y = Math.min(boxFrom.y, e.clientY), w = Math.abs(e.clientX - boxFrom.x), h = Math.abs(e.clientY - boxFrom.y); if (w + h > 10) { el.style.display = 'block'; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px'; } }
  else if (p.type !== 'mouse' || p.button === 1) view.panPixels(dx, dy);
});
function pointerEnd(e) {
  const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
  const el = $('box'), wasBox = el.style.display === 'block'; el.style.display = 'none';
  if (state !== 'play' || e.type === 'pointercancel') { boxFrom = null; return; }
  if (wasBox && boxFrom) {
    const x0 = Math.min(boxFrom.x, e.clientX), x1 = Math.max(boxFrom.x, e.clientX), y0 = Math.min(boxFrom.y, e.clientY), y1 = Math.max(boxFrom.y, e.clientY); boxFrom = null; sel.clear(); let fighters = false;
    const inside = []; for (const u of sim.units) { if (!mine(u)) continue; const s = view.screenOf(u.x, u.y, u.fly ? 2.5 : 0.3); if (s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1) { inside.push(u); if (u.kind !== 'worker') fighters = true; } }
    for (const u of inside) if (!fighters || u.kind !== 'worker') sel.add(u.id); if (sel.size) sfx.select(); return;
  }
  boxFrom = null; const dist = Math.hypot(e.clientX - p.x0, e.clientY - p.y0); if (dist > 12 || performance.now() - p.t > 500 || pts.size) return;
  const g = view.groundAt(e.clientX, e.clientY); if (!g) return;
  if (armed) return castAt(g);
  if (p.type === 'mouse' && p.button === 2) return order(g);
  const own = pickUnit(g, 0, p.type === 'mouse' ? 1.3 : 2);
  if (own) {
    const now = performance.now(); if (now - lastTap.t < 380 && lastTap.kind === own.kind) { sel.clear(); for (const u of sim.units) if (mine(u) && u.kind === own.kind) { const s = view.screenOf(u.x, u.y); if (s.x > -40 && s.y > -40 && s.x < innerWidth + 40 && s.y < innerHeight + 40) sel.add(u.id); } } else { if (!e.shiftKey) sel.clear(); sel.add(own.id); }
    lastTap = { t: now, kind: own.kind }; sfx.select(); return;
  }
  if (sel.size) order(g);
}
canvas.addEventListener('pointerup', pointerEnd); canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoomBy(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); keys.add(k);
  if (state === 'play') {
    if (k >= '1' && k <= '5') train(TRAINABLE[+k - 1]); else if (k === 'a' || k === ' ') { selectArmy(); e.preventDefault(); } else if (k === 'q') arm('frenzy'); else if (k === 'w' && !e.repeat && !keys.has('shift')) arm('mend'); else if (k === 'e') arm('gnats'); else if (k === 't') sim.cmd({ t: 'tier', team: 0 }); else if (k === 'f') $('backBtn').click(); else if (k === 'h') { const h = sim.hills[0]; view.focus(h.x, h.y - 6); } else if (k === 'p' || k === 'escape') { if (k === 'escape' && (armed || sel.size)) { armed = null; sel.clear(); drawPowers(); } else pause(); }
  } else if (state === 'paused' && (k === 'p' || k === 'escape')) resume();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// ---- pause, end
function pause() { if (state !== 'play') return; state = 'paused'; $('resume').textContent = '▶ Resume'; $('restart').parentElement.style.display = ''; show('paused'); audio.hold(); }
function resume() { if (state !== 'paused') return; if (!cfg) { state = 'menu'; $('paused').classList.remove('on'); return; } state = 'play'; show('play'); audio.release(); lastT = performance.now(); }
$('pauseBtn').addEventListener('click', pause); $('resume').addEventListener('click', resume);
$('restart').addEventListener('click', () => { rec.end('restart', summary()); audio.release(); begin({ ...cfg }); });
$('quit').addEventListener('click', () => { if (cfg && state === 'paused' && $('restart').parentElement.style.display !== 'none') rec.end('quit', summary()); audio.release(); toMenu(); });
$('speedBtn').addEventListener('click', () => { speed = speed >= 2 ? 1 : speed + 0.5; $('speedBtn').textContent = speed + '×'; });
onLeave(() => { if (state === 'play' && !agent.get('auto')) pause(); });
function toMenu() { state = 'menu'; cfg = null; audio.stop(); demo(); show('menu'); drawMenu(); }
const summary = () => { const s = sim.teams[0].stats; return { secs: Math.round(sim.tick / HZ), trained: s.trained, lost: s.lost, killed: s.killed, gathered: Math.round(s.gathered), stumps: sim.stumpsOf(0), hill: Math.round(100 * Math.max(0, sim.hills[0].hp) / sim.hills[0].maxHp), wave: sim.wave, powers: usedPowers }; };
function finish() {
  const won = sim.over.winner === 0, last = cfg.mode === 'laststand', s = summary(), medals = [];
  state = 'over'; audio.heat(0); setTimeout(() => (won ? sfx.win : sfx.defeat)(), 500);
  if (!last && won) { if (s.secs < 300) medals.push(['swift', '⚡ Swift: won inside five minutes']); if (s.hill >= 80) medals.push(['unbroken', '🛡 Unbroken: hill above 80%']); if (s.stumps === sim.stumps.length) medals.push(['landlord', '🌳 Landlord: every stump held']); if (cfg.level === 'hard') medals.push(['hard', '🔥 Beat a hard rival']); if (s.lost <= 5) medals.push(['careful', '🪶 Careful: five ants lost or fewer']); if (cfg.mut.length) medals.push(['twist', '🧪 Won with a twist']); medals.push(['map-' + cfg.mapUsed, `🗺 ${MAP_NAMES[cfg.mapUsed][0]}`]); medals.push(['vs-' + cfg.persona, `👑 Beat ${PERSONA_NAMES[cfg.persona]}`]); }
  if (last) { if (s.wave >= 5) medals.push(['wave5', '🛡 Held five raids']); if (s.wave >= 10) medals.push(['wave10', '🏰 Held ten raids']); if (s.wave > save.bestWave) save.bestWave = s.wave; }
  const fresh = medals.filter(([id]) => !save.medals[id]); for (const [id] of fresh) save.medals[id] = today;
  const gain = last ? 20 + s.wave * 12 : (won ? { easy: 60, normal: 100, hard: 160 }[cfg.level] : 25) + fresh.length * 20, before = rankOf(save.xp);
  save.xp += gain; save.games++; if (won) save.wins++;
  if (cfg.daily) { const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10); if (!save.daily[today]) save.streak = save.daily[y] ? save.streak + 1 : 1; if (save.daily[today] !== 'win') save.daily[today] = won ? 'win' : 'played'; }
  keep(); const after = rankOf(save.xp);
  rec.end(last ? 'fell' : won ? 'win' : 'loss', { ...s, medals: fresh.length });
  setTimeout(() => {
    $('resTitle').textContent = last ? `WAVE ${s.wave}` : won ? 'VICTORY' : 'THE HILL FELL'; $('resTitle').className = 'big ' + (won || last ? 'win' : 'lose');
    $('resSub').textContent = last ? (s.wave >= save.bestWave ? 'Your best yet.' : `Your best is wave ${save.bestWave}.`) : won ? `${PERSONA_NAMES[cfg.persona]} is beaten in ${fmt(s.secs)}.` : `${PERSONA_NAMES[cfg.persona]} wins this one. Take a stump early and keep hatching.`;
    $('resStats').innerHTML = [[fmt(s.secs), 'time'], [s.killed, 'beaten'], [s.lost, 'lost'], [s.trained, 'hatched'], [s.gathered, 'food'], [`${s.stumps}/${sim.stumps.length}`, 'stumps']].map(([a, b]) => `<div><b>${a}</b><small>${b}</small></div>`).join('');
    $('resMedals').innerHTML = medals.map(([id, t]) => `<span class="medal">${t}${fresh.some(f => f[0] === id) ? ' · new' : ''}</span>`).join('');
    $('resRank').textContent = after.name + (after.name !== before.name ? ' ▲' : ''); $('resXp').style.width = (after.frac * 100).toFixed(0) + '%'; $('resGain').textContent = `+${gain} xp`;
    $('harder').style.display = !last && won && cfg.level !== 'hard' && !cfg.daily ? '' : 'none'; show('result');
  }, 2300);
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
$('again').addEventListener('click', () => begin({ ...cfg, seed: cfg.daily ? cfg.seed : 1 + Math.floor(Math.random() * 99999) }));
$('harder').addEventListener('click', () => { level = save.level = cfg.level === 'easy' ? 'normal' : 'hard'; keep(); begin({ ...cfg, level, seed: 1 + Math.floor(Math.random() * 99999) }); });
$('toMenu').addEventListener('click', toMenu);

// ---- events from the sim
function onEvents(ev) {
  view.handle(ev);
  for (const e of ev) {
    const seen = e.x === undefined || view.visibleAt(e.x, e.y);
    if (e.type === 'hit') { heat += 0.035; if (e.team === 0 && sim.tick - lastAlarm > 12 * HZ) { const s = view.screenOf(e.x, e.y); if (s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight) { lastAlarm = sim.tick; alarmAt = { x: e.x, y: e.y, t: sim.tick }; sfx.alarm(); toast('⚠ Your ants are under attack. Tap to look.', 'bad', { x: e.x, y: e.y }); } } }
    else if (e.type === 'bite') { if (seen) sfx.bite(); }
    else if (e.type === 'shot') { if (seen) sfx.spit(); }
    else if (e.type === 'death') { if (seen && !e.quiet) (e.team === 0 ? sfx.lose : sfx.die)(); heat += 0.06; }
    else if (e.type === 'hillhit') { sfx.hill(); heat += 0.05; if (e.team === 0 && sim.tick - lastAlarm > 12 * HZ) { lastAlarm = sim.tick; alarmAt = { x: e.x, y: e.y, t: sim.tick }; sfx.alarm(); toast('⚠ Your hill is under attack!', 'bad', { x: e.x, y: e.y }); } }
    else if (e.type === 'spawn') { if (e.team === 0 && sim.tick > 5) sfx.spawn(); }
    else if (e.type === 'deposit') { if (e.team === 0) sfx.coin(); }
    else if (e.type === 'capture') { sfx.capture(e.team === 0); toast(e.team === 0 ? '🌳 Stump taken: more food, more room' : '🌳 The rival took a stump', e.team === 0 ? 'good' : 'bad', { x: e.x, y: e.y }); if (e.team === 0) rec.event('capture', { t: Math.round(sim.tick / HZ), n: sim.stumpsOf(0) }); }
    else if (e.type === 'power') { sfx.power(e.kind); }
    else if (e.type === 'windfall') { sfx.windfall(); toast('🍊 Fruit fell! Tap to look.', 'good', { x: e.x, y: e.y }); alarmAt = { x: e.x, y: e.y, t: sim.tick, good: true }; }
    else if (e.type === 'tier') { if (e.team === 0) { sfx.tier(); toast('⬆ The hill evolved: beetles and wasps unlocked', 'good'); rec.event('tier', { t: Math.round(sim.tick / HZ) }); } else toast('The rival hill evolved', 'bad'); }
    else if (e.type === 'refused') { if (e.team === 0 && !demoAIs) { sfx.refuse(); toast({ food: 'Not enough food', pop: 'No room. Take a stump for more.', tier: 'Evolve the hill first (⬆)', queue: 'The hill is busy', cooldown: 'Not ready yet' }[e.why] ?? 'Cannot do that'); } }
    else if (e.type === 'nightfall') { $('night').classList.add('on'); sfx.horn(); toast('🌙 Night falls. The side with fewer stumps crumbles.', 'bad'); }
    else if (e.type === 'wave') { sfx.horn(); toast(`⚔ Raid ${e.wave} is coming`, 'bad', { x: e.x, y: e.y }); alarmAt = { x: e.x, y: e.y, t: sim.tick }; }
    else if (e.type === 'over') { finish(); }
  }
}

// ---- HUD
function drawPowers() { for (const k of Object.keys(POWERS)) { const el = $('pow-' + k), left = sim.teams[0].power[k], total = POWERS[k].cd * HZ; el.querySelector('i').style.height = Math.min(100, left / total * 100) + '%'; el.classList.toggle('ready', left <= 0); el.classList.toggle('armed', armed === k); } }
function drawHud() {
  const t = sim.teams[0], pop = sim.popOf(0), cap = sim.popCap(0);
  $('food').textContent = Math.floor(t.food); foodHist.push(t.stats.gathered); if (foodHist.length > 25) foodHist.shift(); $('rate').textContent = foodHist.length > 5 ? `+${Math.round((foodHist.at(-1) - foodHist[0]) / (foodHist.length - 1) * 5 * 60 / 5)}/m` : '';
  $('pop').textContent = `${pop}/${cap}`; $('popP').style.borderColor = pop >= cap ? 'var(--red)' : '';
  const secs = sim.tick / HZ; $('clock').textContent = cfg?.mode === 'laststand' ? `W${sim.wave}` : fmt(secs); $('clock').style.color = secs > C.nightfall - 60 && cfg?.mode !== 'laststand' ? 'var(--gold)' : '';
  $('hpA').firstChild.style.width = Math.max(0, sim.hills[0].hp / sim.hills[0].maxHp * 100) + '%'; $('hpB').firstChild.style.width = sim.hills[1] ? Math.max(0, sim.hills[1].hp / sim.hills[1].maxHp * 100) + '%' : '0%';
  for (const k of TRAINABLE) { const el = $('u-' + k), s = sim.stat(k), locked = s.tier > t.tier, n = t.queue.filter(q => q === k).length + (t.building?.kind === k ? 1 : 0); el.classList.toggle('lock', locked); el.classList.toggle('no', locked || t.food < s.cost || pop + s.pop > cap); const q = el.querySelector('.q'); q.style.display = n ? 'block' : 'none'; q.textContent = n; el.querySelector('.prog').style.width = t.building?.kind === k ? (1 - t.building.left / t.building.total) * 100 + '%' : '0'; }
  const tb = $('tierBtn'); tb.style.display = t.tier > 1 ? 'none' : ''; tb.classList.toggle('no', t.food < C.tierCost || t.tierLeft > 0); tb.querySelector('.prog').style.width = t.tierLeft > 0 ? (1 - t.tierLeft / (C.tierTime * HZ)) * 100 + '%' : '0';
  let army = 0; for (const u of sim.units) if (mine(u) && u.kind !== 'worker' && u.kind !== 'gnat') army++; $('armyN').textContent = army || '';
  for (const id of [...sel]) if (!sim.byId.has(id)) sel.delete(id);
  $('backBtn').hidden = $('clearBtn').hidden = !sel.size; $('armyBtn').classList.toggle('hot', sel.size > 0);
  $('stumpTally').textContent = `${sim.stumpsOf(0)} 🌳 ${sim.stumpsOf(1)}`;
  drawPowers(); drawMini();
}
const mini = $('mini'), mg = mini.getContext('2d'); let miniBase = null, miniFor = null;
function drawMini() {
  const m = sim.map, sx = mini.width / m.W, sy = mini.height / m.H;
  if (miniFor !== sim) { miniFor = sim; miniBase = document.createElement('canvas'); miniBase.width = m.gw; miniBase.height = m.gh; drawThumbBase(miniBase, m); }
  mg.imageSmoothingEnabled = false; mg.drawImage(miniBase, 0, 0, mini.width, mini.height);
  if (view.fogOn) { for (let y = 0; y < m.gh; y++) for (let x = 0; x < m.gw; x++) { const i = y * m.gw + x; if (!view.vis[i]) { mg.fillStyle = view.seen[i] ? 'rgba(8,12,18,0.45)' : 'rgba(8,12,18,0.85)'; mg.fillRect(x * CELL * sx, y * CELL * sy, CELL * sx + 0.6, CELL * sy + 0.6); } } }
  for (const p of sim.piles) if (p.amount > 0) { mg.fillStyle = '#ffd166'; mg.fillRect(p.x * sx - 2, p.y * sy - 2, 4, 4); }
  for (const s of sim.stumps) { mg.fillStyle = s.owner < 0 ? '#e8e2d0' : TEAM_COLORS[s.owner]; mg.beginPath(); mg.arc(s.x * sx, s.y * sy, 5, 0, 7); mg.fill(); mg.strokeStyle = '#1b1b1b'; mg.lineWidth = 1.5; mg.stroke(); }
  for (const h of sim.hills) if (h) { mg.fillStyle = TEAM_COLORS[h.team]; mg.fillRect(h.x * sx - 6, h.y * sy - 6, 12, 12); mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; mg.strokeRect(h.x * sx - 6, h.y * sy - 6, 12, 12); }
  for (const u of sim.units) { if (!mine(u) && !view.visibleAt(u.x, u.y)) continue; mg.fillStyle = TEAM_COLORS[u.team]; const r = u.kind === 'beetle' ? 4 : 2.6; mg.fillRect(u.x * sx - r / 2, u.y * sy - r / 2, r, r); }
  if (alarmAt && sim.tick - alarmAt.t < 5 * HZ) { const f = ((sim.tick - alarmAt.t) % 20) / 20; mg.strokeStyle = alarmAt.good ? '#ffd166' : '#ff5a4d'; mg.lineWidth = 2.5; mg.beginPath(); mg.arc(alarmAt.x * sx, alarmAt.y * sy, 4 + f * 14, 0, 7); mg.stroke(); }
  // the part of the map on screen
  const a = view.groundAt(0, 0), b = view.groundAt(innerWidth, innerHeight); if (a && b) { mg.strokeStyle = 'rgba(255,255,255,0.9)'; mg.lineWidth = 1.5; mg.strokeRect(a.x * sx, a.y * sy, (b.x - a.x) * sx, (b.y - a.y) * sy); }
}
function drawThumbBase(cv, m) { const g = cv.getContext('2d'), base = { meadow: '#5c9a40', creek: '#458a4a', picnic: '#e9c9c0', dunes: '#d9bb82', frost: '#dfe9f3' }[m.biome]; g.fillStyle = base; g.fillRect(0, 0, m.gw, m.gh); for (let y = 0; y < m.gh; y++) for (let x = 0; x < m.gw; x++) { const b = m.block[y * m.gw + x]; if (b) { g.fillStyle = b === 2 ? '#3f8fd0' : '#6f7178'; g.fillRect(x, y, 1, 1); } } }
const miniGo = e => { if (state !== 'play') return; const r = mini.getBoundingClientRect(); view.focus((e.clientX - r.left) / r.width * sim.W, (e.clientY - r.top) / r.height * sim.H + 4); };
mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniGo(e); }); mini.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') miniGo(e); });

// ---- the loop
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (!sim) return;
  const running = state === 'play' || state === 'menu' || state === 'over';
  if (running) {
    acc += dt * (state === 'play' ? speed : 1); let n = 0;
    while (acc >= 1 / HZ && n++ < 6) {
      acc -= 1 / HZ;
      if (demoAIs) for (const a of demoAIs) a.step(); if (ai) ai.step();
      sim.step(); if (sim.events.length) { const ev = sim.events; sim.events = []; if (state === 'menu') view.handle(ev); else onEvents(ev); }
    }
    if (acc > 0.3) acc = 0;
    if (state === 'menu' && (sim.over || sim.tick > 14 * 60 * HZ)) demo();
  }
  if (state === 'play') {
    const pan = 60 * dt * view.dist / 50; if (keys.has('arrowleft')) view.panPixels(pan * 12, 0); if (keys.has('arrowright')) view.panPixels(-pan * 12, 0); if (keys.has('arrowup')) view.panPixels(0, pan * 12); if (keys.has('arrowdown')) view.panPixels(0, -pan * 12);
    heat = Math.max(0, heat - dt * 0.35); audio.heat(Math.min(1, heat)); coachTick(dt);
    hudT += dt; if (hudT > 0.2) { hudT = 0; drawHud(); }
  }
  view.frame(dt);
}
addEventListener('resize', () => view.resize()); addEventListener('orientationchange', () => setTimeout(() => view.resize(), 200));

// for checks: a small read-only look at the game
window.hillfallState = () => ({ state, tick: sim?.tick ?? 0, food: sim ? Math.floor(sim.teams[0].food) : 0, units: sim ? sim.units.filter(mine).length : 0, foes: sim ? sim.units.filter(u => !mine(u)).length : 0, stumps: sim?.stumpsOf(0) ?? 0, sel: sel.size, over: sim?.over ?? null, hill: sim?.hills[0]?.hp ?? 0, music: audio.state });
window.hillfall = { get sim() { return sim; }, get view() { return view; }, begin, pickOpener };

demo(); show('menu'); drawMenu(); requestAnimationFrame(frame);
