import { BUFFER_CAP, TANK_CAP, DISTRICTS, LATERALS, capacities, currentShift, incident, operation, order, prescribe, shiftBrief, split, zeroGates } from './sim.js';
import { t } from './text.js';

const W = 360;
const H = 346;
export const gatePoints = [[101, 187], [259, 187]];
export const gateRun = 89;
export const networkValves = {
  main: { at: [275, 72], run: 100 },
  mill: { at: [64, 246], run: 60 },
  baths: { at: [180, 246], run: 60 },
  orchard: { at: [296, 246], run: 60 },
};
export const priorityLabels = { main: [239, 128], local: [312, 128] };
export function storageAt(key, kind, stage) {
  const [x, y] = mapNodes(stage)[key];
  const side = key === 'ridge' ? -1 : 1;
  return stage === 'district' ? [x + 37, y - 1] : [x + (kind === 'reserve' ? 34 : 63) * side, y - 2];
}
let labelScale = 1;
let labelY = 1;
const labels = [];
const trackBounds = [];
const labelOffsets = [[0, 0], [0, -10], [0, 10], [-12, 0], [12, 0], [0, -20], [0, 20],
  [-12, -12], [12, -12], [-12, 12], [12, 12], [-24, 0], [24, 0]];
const amber = '#e9bd7b';
const pale = '#f4ead6';
const foam = '#9cf2dd';
const warning = '#ff986d';
const slate = '#173b39';

const hill = [
  [0, 132, 67, 101, 123, 123, 214, 76, 295, 114, 360, 91],
  [0, 173, 84, 128, 145, 164, 214, 102, 287, 148, 360, 124],
  [0, 197, 70, 165, 132, 184, 220, 150, 289, 183, 360, 151],
  [0, 239, 77, 193, 141, 228, 213, 186, 276, 219, 360, 182],
  [0, 272, 83, 228, 148, 260, 214, 217, 295, 258, 360, 224],
  [0, 308, 67, 271, 144, 310, 215, 260, 295, 300, 360, 273],
];

export function layout(width, height) {
  const scale = Math.min(width / W, height / H);
  const sy = Math.min(height / H, scale * 1.75);
  return { scale, sy, x: (width - W * scale) / 2, y: (height - H * sy) / 2 };
}

export function mapNodes(stage) {
  if (stage === 'district' || stage === 'title') return { station: [81, 94], hub: [180, 150], ridge: [88, 247], terrace: [272, 247] };
  return { station: [69, 79], hub: [177, 79], ridge: [87, 173], terrace: [273, 173], token: [180, 161],
    mill: [64, 291], baths: [180, 291], orchard: [296, 291] };
}

function path(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
}

function line(ctx, points, color, size = 1, dash = [], offset = 0) {
  path(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(dash);
  ctx.lineDashOffset = offset;
  ctx.stroke();
  ctx.setLineDash([]);
}

function rect(ctx, x, y, w, h, r, fill, stroke = null) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function circle(ctx, x, y, r, fill, stroke = null) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function queueLabel(ctx, value, x, y, size, color, priority, boxed) {
  if (labelScale <= 0) return;
  const sizePx = Math.max(size, 12 / labelScale);
  const font = `700 ${sizePx}px system-ui, sans-serif`;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const m = ctx.measureText(value);
  const halfWidth = Math.max(m.width / 2, m.actualBoundingBoxLeft || 0, m.actualBoundingBoxRight || 0) + (boxed ? 6 : 1);
  const halfHeight = (Math.max(sizePx * .63, m.actualBoundingBoxAscent || 0, m.actualBoundingBoxDescent || 0) + (boxed ? 3 : 1)) * labelY;
  labels.push({ value, x, y, font, color, boxed, priority, halfWidth, halfHeight });
}

function text(ctx, value, x, y, size = 12, color = pale, priority = 1) {
  queueLabel(ctx, value, x, y, size, color, priority, false);
}

function card(ctx, value, x, y, color = pale, priority = 1) {
  queueLabel(ctx, value, x, y, 12, color, priority, true);
}

function paintLabels(ctx, frame, obstacles) {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const controls = obstacles.map(({ left, top, right, bottom }) => ({
    x: (left + right - 2 * frame.x) / (2 * frame.scale),
    y: (top + bottom - 2 * frame.y) / (2 * frame.sy),
    halfWidth: (right - left) / (2 * frame.scale),
    halfHeight: (bottom - top) / (2 * frame.sy),
  }));
  const occupied = [...trackBounds, ...controls];
  const gapX = 2 / frame.scale, gapY = 2 / frame.sy;
  labels.sort((a, b) => b.priority - a.priority);
  for (const { value, x, y, font, color, boxed, halfWidth, halfHeight } of labels) {
    const minX = halfWidth + gapX, minY = halfHeight + gapY;
    if (minX * 2 > W || minY * 2 > H) continue;
    for (const [dx, dy] of labelOffsets) {
      const atX = clamp(x + dx / frame.scale, minX, W - minX);
      const atY = clamp(y + dy / frame.sy, minY, H - minY);
      const overlaps = occupied.some(box => Math.abs(atX - box.x) < halfWidth + box.halfWidth + gapX &&
        Math.abs(atY - box.y) < halfHeight + box.halfHeight + gapY);
      if (overlaps) continue;
      occupied.push({ x: atX, y: atY, halfWidth, halfHeight });
      if (boxed) rect(ctx, atX - halfWidth, atY - halfHeight, 2 * halfWidth, 2 * halfHeight, 4, '#102827', '#73a69a7d');
      ctx.save();
      ctx.translate(atX, atY);
      ctx.scale(1, labelY);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = font;
      ctx.fillText(value, 0, 0);
      ctx.restore();
      break;
    }
  }
}

function terrain(ctx, orbit) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, orbit ? '#102036' : '#143e3e');
  sky.addColorStop(.66, orbit ? '#17384e' : '#24504b');
  sky.addColorStop(1, '#132c2b');
  ctx.fillStyle = sky;
  ctx.fillRect(-W, -H, W * 3, H * 3);
  if (orbit) {
    for (let i = 0; i < 6; i++) rect(ctx, i * 52 - 13, 67 + i % 2 * 22, 46, 185, 15, '#13807a21', '#91e0d333');
    circle(ctx, 258, 53, 30, '#91dbdf47', '#c7e9dd69');
  } else {
    circle(ctx, 278, 67, 35, '#e5c68650');
    circle(ctx, 278, 67, 29, '#d0b08179');
    for (let i = 0; i < hill.length; i++) {
      const edge = hill[i];
      path(ctx, [...edge, 360, H, 0, H]);
      ctx.fillStyle = ['#47715d', '#376652', '#305c4c', '#294f43', '#1d4339', '#193934'][i];
      ctx.fill();
      line(ctx, edge, '#99b68a48', 1);
      const contour = edge.map((v, n) => v + (n % 2 ? 9 : 0));
      line(ctx, contour, '#92c2a335', 1);
    }
  }
  for (let i = 0; i < 136; i++) {
    const x = (i * 139.75) % W;
    const y = (i * 41.24 + 6) % H;
    circle(ctx, x, y, i % 4 ? .62 : 1.2, i % 3 ? '#c6e3c52a' : '#081c214f');
  }
}

function pipe(ctx, coords, amount, seconds, { closed = false, ghost = false, brass = false, reverse = false, preview = false } = {}) {
  line(ctx, coords, '#0b2627', ghost ? 3 : 11, ghost ? [2, 5] : []);
  if (ghost) {
    line(ctx, coords, closed ? warning : '#bcd2b881', 1.4, [2, 5]);
    return;
  }
  line(ctx, coords, brass ? '#9b8058' : '#5a8174', 7);
  if (closed) {
    line(ctx, coords, warning, 2.1, [3, 5]);
    return;
  }
  if (amount > 0) {
    if (preview) {
      line(ctx, coords, '#d3baff', 2.8, [2, 6]);
      return;
    }
    line(ctx, coords, '#419488', 1.7 + amount * .67);
    line(ctx, coords, foam, 1.15 + amount * .22, [3, 9], seconds * (reverse ? 24 : -24));
  }
}

function reservoir(ctx, x, y, width, height, value, cap) {
  rect(ctx, x, y, width, height, 4, '#0e2b2b', '#a9bba9bc');
  const fill = (height - 4) * Math.min(1, value / cap);
  if (fill > 0) {
    rect(ctx, x + 2, y + height - 2 - fill, width - 4, fill, 2, '#3f9a8a');
    line(ctx, [x + 3, y + height - 2 - fill, x + width - 3, y + height - 2 - fill], foam, 1.4);
  }
  for (let i = 1; i < cap; i++) {
    const yAt = y + 2 + i * (height - 4) / cap;
    line(ctx, [x + width - 8, yAt, x + width - 3, yAt], '#e2e8be95');
  }
}

function building(ctx, x, y, fill, accent, orbit, plus = false) {
  rect(ctx, x - 22, y - 12, 44, 30, orbit ? 8 : 3, '#0d292b');
  rect(ctx, x - 21, y - 14, 42, 27, orbit ? 8 : 3, fill, '#d7d7ba9c');
  if (!orbit) line(ctx, [x - 23, y - 12, x, y - 24, x + 23, y - 12], '#ddc99d', 2);
  rect(ctx, x - 4, y + 1, 8, 12, 1, '#142c2a');
  rect(ctx, x - 15, y - 7, 7, 8, 1, accent);
  rect(ctx, x + 9, y - 7, 7, 8, 1, accent);
  if (plus) line(ctx, [x - 3, y - 7, x + 3, y - 7], accent, 2);
}

function track(ctx, [x, y], run, fraction, units = 0) {
  const start = x - run / 2;
  rect(ctx, start - 8, y - 14, run + 16, units ? 32 : 28, 5, '#142f2d', '#a5b8a389');
  if (labelScale > 0) trackBounds.push({ x, y: y + (units ? 2 : 0), halfWidth: run / 2 + 8, halfHeight: units ? 16 : 14 });
  line(ctx, [start, y, start + run, y], '#a4beabbc', 3);
  for (let i = 0; units && i <= units; i++) {
    const tick = start + i * run / units;
    line(ctx, [tick, y + 12, tick, y + 16], pale, 1.2);
  }
  const at = start + fraction * run;
  rect(ctx, at - 7, y - 12, 14, 24, 4, amber, '#a47a41');
  line(ctx, [at - 2, y - 7, at - 2, y + 7], '#fff0be8a', 1.5);
}

function gateScene(ctx, state, seconds, orbit, auditionAge, draft, rewardAge) {
  const job = order(state);
  const audition = state.stage === 'audition';
  const lesson = state.stage === 'lesson';
  const gates = audition ? prescribe(state.lesson, job) : lesson ? state.samples.at(-1) : draft ?? state.gates ?? zeroGates();
  const flow = split(job, gates);
  const rush = audition ? Math.min(1, Math.max(0, auditionAge) / .65) : 1;
  const progress = state.notice === 'dispatchPass';
  terrain(ctx, orbit);
  card(ctx, t(audition ? 'auditionRead' : 'order', { n: audition ? state.audition.turn + 1 : state.job + 1, max: 3 }), 180, 22, amber);
  text(ctx, t('feed', { n: job.supply }), 180, 52, 13, foam);
  rect(ctx, 140, 74, 80, 53, 9, '#163331', '#96b3a6');
  rect(ctx, 149, 82, 62, 34, 4, '#398d81');
  for (let i = 0; i < 3; i++) line(ctx, [153, 89 + i * 9, 207, 89 + i * 9], '#99ddcd85', 1.5, [4, 5], seconds * (i + 1) * -9);
  pipe(ctx, [180, 118, 180, 148, 101, 148, 101, 265], flow.clinic * rush, seconds);
  pipe(ctx, [180, 118, 180, 148, 259, 148, 259, 265], flow.tank * rush, seconds);
  if (flow.spill) {
    pipe(ctx, [180, 154, 180, 284], flow.spill, seconds, { brass: true });
    for (let i = 0; i < 14; i++) {
      const life = (seconds * .75 + (i * .179) % 1) % 1;
      const x = 180 + ((i * 7 % 25) - 12) * life;
      circle(ctx, x, 270 + life * 22, 1.4, `rgba(147, 241, 213, ${1 - life})`);
    }
    if (flow.spill >= 1) text(ctx, t('spilling', { n: Math.floor(flow.spill) }), 180, 306, 12, warning);
  }
  if (!draft && flow.over) card(ctx, t('inletOver', { n: flow.over }), 180, 225, warning);
  if (flow.ok) text(ctx, t('goodSplit'), 180, 223, 12, foam);
  for (const [i, at] of gatePoints.entries()) track(ctx, at, gateRun, Math.min(1, gates[i] / job.supply));
  const delivered = rewardAge < 1.6 || progress;
  if (delivered) circle(ctx, 101, 263, 33 + (rewardAge < 1.6 ? 8 * (1.6 - rewardAge) : 0), '#ffd37638', '#f5cc7b');
  building(ctx, 101, 266, delivered || flow.clinic >= flow.need ? '#487b66' : '#756b50', delivered ? '#fff6b2' : '#f5d78c', orbit, true);
  if (delivered) {
    circle(ctx, 133, 259, 4, '#ffe6b5');
    line(ctx, [133, 265, 133, 277], '#ffe6b5', 3);
    line(ctx, [126, 262, 133, 269, 140, 262], '#ffe6b5', 2);
  }
  reservoir(ctx, 234, 243, 50, 38, flow.tank * rush, job.cap);
  text(ctx, t('clinic'), 101, 302, 13);
  text(ctx, t('cistern'), 259, 302, 13);
  const show = value => Number.isInteger(value) ? value : value.toFixed(1);
  text(ctx, t('clinicRead', { given: show(flow.clinicGate), need: flow.need }), 101, 322, 15, flow.clinic >= flow.need ? foam : warning);
  text(ctx, t('cisternRead', { given: show(flow.bankGate), cap: job.cap }), 259, 322, 15, flow.over || flow.bankGate > job.cap ? warning : foam);
  if (delivered && !flow.over && !flow.ok) card(ctx, t('orderLit'), 101, 226, foam);
  if (progress) circle(ctx, 319, 22, 4, foam);
}

function buildingDistrict(ctx, key, at, state, row, orbit) {
  const [x, y] = at;
  const i = DISTRICTS.indexOf(key);
  const unknown = key === 'terrace' && !state.traced && state.stage === 'district';
  building(ctx, x, y, unknown ? '#657064' : '#568476', unknown ? '#779787' : '#f4cd83', orbit);
  if (state.buffer === key) reservoir(ctx, x + 28, y - 17, 18, 32, row ? 1 : BUFFER_CAP, BUFFER_CAP);
  card(ctx, t(unknown ? 'unknown' : key), x, y + 30, unknown ? amber : pale);
  if (row) text(ctx, t(state.buffer === key ? 'districtAtBuffer' : 'districtAtMain'), x, y + 52, 12, foam);
  else if (state.buffer === key) text(ctx, t('reserve', { n: BUFFER_CAP }), x, y + 51, 12, foam);
}

function junction(ctx, x, y) {
  rect(ctx, x - 19, y - 16, 38, 33, 6, '#255552', '#bfcdb2');
  circle(ctx, x, y, 10, '#102928', amber);
  circle(ctx, x, y, 4, amber);
}

function nera(ctx, state, [x, y], crew, seconds, orbit, small) {
  ctx.save();
  ctx.translate(x, y);
  if (small) ctx.scale(.76, .76);
  building(ctx, 0, 0, '#826c49', '#fff1ad', orbit, true);
  const beat = seconds ? (seconds % 1.8) / 1.8 : 0;
  circle(ctx, 21, -15, 4 + beat * 5, `rgba(158, 242, 220, ${.62 - beat * .44})`);
  circle(ctx, 21, -15, 3, foam);
  reservoir(ctx, 28, -10, 13, 24, crew?.tank ?? 1, 5);
  ctx.restore();
  card(ctx, t('stationShort'), x, y + 23, foam);
  if (!small && state.neraChecked && crew) {
    card(ctx, t('stationOrder', { clinic: crew.clinic, tank: crew.tank }), x, y + 47, foam);
    text(ctx, t(state.lesson.kind + 'Name'), x, y + 67, 12, pale);
  }
}

function districtScene(ctx, state, seconds, orbit, drag) {
  terrain(ctx, orbit);
  const { station, hub, ridge, terrace } = mapNodes('district');
  const [hx, hy] = hub;
  const title = state.stage === 'title';
  const crew = operation(state);
  const row = state.district;
  if (!title) card(ctx, t(orbit ? 'orbitTitle' : 'zoomTitle'), 180, 24, amber);
  pipe(ctx, [...station, station[0] + 35, station[1], ...hub], crew?.clinic ?? 3, seconds, { brass: true });
  pipe(ctx, [hx, 65, ...hub], row ? 5 : 4, seconds);
  DISTRICTS.forEach((key, i) => {
    const [x, y] = i ? terrace : ridge;
    const unlisted = key === 'terrace' && !state.traced;
    const active = title || state.links.includes(key);
    pipe(ctx, [hx, hy, hx, 205, x, 205, x, y], row?.direct[i] ?? (active || unlisted ? 2 : 0), seconds, { ghost: !active && !unlisted });
  });
  if (drag?.active) line(ctx, [...hub, drag.x, drag.y], amber, 4, [7, 5]);
  junction(ctx, hx, hy);
  if (!title) card(ctx, t('hub'), hx, hy + 28);
  if (title) building(ctx, ...station, '#826c49', '#fff1ad', orbit);
  else nera(ctx, state, station, crew, seconds, orbit, false);
  buildingDistrict(ctx, 'ridge', ridge, state, row, orbit);
  buildingDistrict(ctx, 'terrace', terrace, state, row, orbit);
}

function waterMark(ctx, given, need, x, y, ghost) {
  const color = ghost ? '#e0c5ff' : given === need ? foam : warning;
  card(ctx, (ghost ? '≈ ' : '') + t('level', { given, need }), x, y, color);
}

function networkScene(ctx, state, seconds, orbit, view) {
  terrain(ctx, orbit);
  const { steward, result } = state;
  const done = Boolean(result);
  const turn = done ? 2 : steward.committed.length;
  const brief = shiftBrief(state, turn);
  const nodes = mapNodes('steward');
  const { station, hub, token } = nodes;
  const crew = operation(state);
  const ghost = Boolean(state.ghost && !view.networkDraft);
  const draft = view.networkDraft ?? steward.draft;
  const preview = view.valvePreview;
  const row = done ? result.live.turns[2] : ghost ? state.ghost : currentShift(state, draft);
  const last = steward.committed.at(-1)?.row;
  const cap = capacities(state.buffer, steward.permit, steward.site);
  const locked = steward.committed.length > 0;
  const highlight = done || ghost;
  const [hx, hy] = hub;
  const [sx, sy] = station;
  const crossPath = [nodes.ridge[0], 173, 116, 160, 240, 160, nodes.terrace[0], 173];
  const cross = steward.permit === 'cross';

  const draw = (coords, units, options) => pipe(ctx, coords, units, seconds, { ...options, preview: ghost });
  card(ctx, done ? t('closureReport') : t('networkShift', { n: turn + 1, name: t(['shiftFirst', 'shiftSecond', 'shiftThird'][turn]) }), 79, 22, amber);
  if (!done) {
    const left = brief.moves - steward.draft.moves;
    card(ctx, t('movesLeft', { n: left, max: brief.moves }), 241, 22, amber);
    for (let i = 0; i < brief.moves; i++) circle(ctx, 298 + i * 14, 22, 4, i < left ? amber : '#142f2d', amber);
    const sheet = incident(state.seed);
    card(ctx, !steward.permit ? 'Main ' + sheet.supply.join(' · ') :
      t(ghost ? 'ghostLabel' : 'mainInlet', { n: brief.main }), steward.permit ? 116 : 83, 48, ghost ? '#e0c5ff' : foam);
    if (!steward.permit) card(ctx, t('aheadClose', { site: t(DISTRICTS[sheet.closed]) }), 262, 48, pale);
  }
  if (row.closed >= 0) card(ctx, t('closedMain', { site: t(DISTRICTS[row.closed]) }), 269, 48, warning);
  draw([hx, 64, ...hub], brief.main);
  draw([...station, sx + 25, sy, hx - 22, hy], crew?.clinic ?? 0, { brass: true });
  if (row.relief[0]) draw([sx, sy, 24, 111, 24, 145, ...nodes.ridge], row.relief[0], { brass: true });
  if (state.backline) draw([sx, sy, 16, 118, 16, 216, 344, 216, ...nodes.terrace], row.relief[1], { brass: true });
  else if (view.backlineOffer) pipe(ctx, [sx, sy, 16, 118, 16, 216, 344, 216, ...nodes.terrace], 0, seconds, { ghost: true });
  DISTRICTS.forEach((key, i) => {
    const [x, y] = nodes[key];
    const corner = i ? 171 : 116;
    draw([hx, hy, hx, corner, x, corner, x, y], row.closed === i ? 0 : row.direct[i] + row.shared[i], { closed: row.closed === i });
  });
  if (cross) draw(crossPath, row.crossed, { brass: true, reverse: brief.closed === 0 });
  else if (!locked) pipe(ctx, crossPath, 0, seconds, { ghost: true });
  if (row.extra && !done) draw([sx + 22, sy - 7, 125, 58, hx, 62], row.extra, { brass: true });
  junction(ctx, hx, hy);
  if (cap[2]) {
    const kept = highlight ? row.stock[2] : last?.stock[2] ?? 0;
    reservoir(ctx, hx - 9, hy + 14, 18, 21, kept, cap[2]);
    card(ctx, t('level', { given: kept, need: cap[2] }), hx + 31, hy + 23, ghost ? '#e0c5ff' : foam);
  }
  nera(ctx, state, station, crew, seconds, orbit, true);
  const neraLine = done && result.neraHeld ? 'heldNera' : row.extra ? 'neraBank' : row.relief[0] ? 'neraRelief' : 'neraRunning';
  card(ctx, t(neraLine), sx + 4, sy + 50, foam, 0);
  if (!done && view.priorityVisible) {
    const sliding = preview?.valve === 'main' && preview;
    track(ctx, networkValves.main.at, networkValves.main.run, sliding ? sliding.fraction : Number(draft.policy === 'local'), 1);
    if (sliding) {
      const name = units => t(units ? 'localShort' : 'mainShort');
      card(ctx, t('priorityPreview', { from: name(sliding.initial), to: name(sliding.units) }), 147, 135, amber, 2);
    }
  }
  if (!locked && steward.permit !== 'tank') {
    const [x, y] = view.drag?.kind === 'token' && view.drag.active ? [view.drag.x, view.drag.y] : token;
    reservoir(ctx, x - 11, y - 13, 22, 22, 0, 4);
    card(ctx, t('token'), x, y + 21, amber, steward.permit ? 0 : 1);
  }
  if (view.drag?.active && DISTRICTS.includes(view.drag.kind)) {
    line(ctx, [...nodes[view.drag.kind], view.drag.x, view.drag.y], amber, 4, [7, 5]);
  }
  DISTRICTS.forEach((key, i) => {
    const [x, y] = nodes[key];
    const full = highlight && row.given[i] === 3;
    if (highlight) circle(ctx, x, y - 2, 28, full ? '#9cf2dd38' : '#ff986d33', full ? foam : warning);
    building(ctx, x, y, row.closed === i && !full ? '#865444' : '#568476', full ? '#fff1ad' : '#ddbd79', orbit);
    let kept = highlight ? row.stock[i] : last?.stock[i] ?? 0;
    for (const [kind, capacity] of [['reserve', state.buffer === key ? BUFFER_CAP : 0],
      ['token', steward.permit === 'tank' && steward.site === key ? TANK_CAP : 0]]) {
      if (!capacity) continue;
      const [tx, ty] = storageAt(key, kind, 'steward');
      const water = Math.min(capacity, kept);
      reservoir(ctx, tx - 8, ty - 15, 16, 28, water, capacity);
      const pairedReserve = kind === 'reserve' && steward.permit === 'tank' && steward.site === key;
      card(ctx, t('level', { given: water, need: capacity }), tx, ty + (pairedReserve ? -26 : 24), ghost ? '#e0c5ff' : foam, 0);
      kept -= water;
    }
    const labelX = x + (i === 0 ? (done ? 20 : -14) : (done ? -20 : 14));
    card(ctx, t(key) + (done ? ' ' + row.given[i] + '/3' : ''), labelX, y + 15, pale);
    if (done) card(ctx, row.given[i] < 3 ? t('closureShort', { n: 3 - row.given[i] }) : t(result.held[i]), labelX, y + 48, full ? foam : warning);
    else if (ghost) waterMark(ctx, row.given[i], 3, labelX + (i === 0 ? -8 : 8), y + 43, true);
  });
  if (!done && turn === 0 && steward.permit) {
    const stock = row.stock.reduce((sum, units) => sum + units, 0);
    card(ctx, t('stocks', { given: stock, need: cap.reduce((sum, units) => sum + units, 0) }), 180, 144, foam, 0);
  }
  const sideY = 229;
  if (!done) draw([64, sideY, 296, sideY], row.sideGiven.reduce((a, b) => a + b, 0));
  LATERALS.forEach((key, i) => {
    const [x, y] = nodes[key];
    const sliding = preview?.valve === key && preview;
    if (!done) {
      draw([x, sideY, x, y], row.sideGiven[i]);
      track(ctx, networkValves[key].at, networkValves[key].run, sliding ? sliding.fraction : draft.valves[i] / brief.needs[i], brief.needs[i]);
    }
    const full = highlight && row.sideGiven[i] === brief.needs[i];
    if (highlight) circle(ctx, x, y - 1, 27, full ? '#9cf2dd38' : '#ff986d33', full ? foam : warning);
    building(ctx, x, y, full || !highlight ? '#568476' : '#865444', full ? '#fff1ad' : '#d6ae71', orbit);
    const name = t(key) + (brief.priority === i ? ' ★' : '');
    const label = sliding ? t('valvePreview', { name, from: sliding.initial, to: sliding.units }) : name;
    card(ctx, label, x, y + 13, sliding || brief.priority === i ? amber : pale, sliding ? 2 : 1);
    if (done) {
      const level = t('level', { given: row.sideGiven[i], need: brief.needs[i] });
      card(ctx, level + ' · ' + t(full ? 'heldValve' : row.sideSpill ? 'valveUnder' : 'rationed'), x, y + 42, full ? foam : warning);
    }
    else if (ghost) waterMark(ctx, row.sideGiven[i], brief.needs[i], x, y + 42, true);
    else {
      text(ctx, t('level', { given: draft.valves[i], need: brief.needs[i] }), x, y + 42, 13, foam);
    }
  });
  if (!done) {
    const requested = draft.valves.reduce((a, b) => a + b, 0);
    card(ctx, t('sideInlet', { requested, n: brief.side }), 180, sideY - 13, row.sideOver ? warning : foam);
  }
}

function drawScene(ctx, state, seconds, view) {
  if (['tender', 'lesson', 'audition'].includes(state.stage)) {
    const rewardAge = view.reduced && view.rewardAge < 1.6 ? 1.59 : view.rewardAge;
    gateScene(ctx, state, seconds, view.orbit, view.reduced ? 1 : view.auditionAge, view.gateDraft, rewardAge);
  } else if (state.steward) {
    networkScene(ctx, state, seconds, view.orbit, view);
  } else {
    districtScene(ctx, state, seconds, view.orbit, view.drag);
  }
}

export function paint(ctx, size, state, view) {
  const { width, height, dpr } = size;
  const frame = layout(width, height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = view.orbit ? '#102036' : '#143e3e';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(frame.x, frame.y);
  ctx.scale(frame.scale, frame.sy);
  labelScale = frame.scale;
  labelY = frame.scale / frame.sy;
  labels.length = 0;
  trackBounds.length = 0;
  const seconds = view.reduced ? 0 : view.seconds;
  drawScene(ctx, state, seconds, view);
  if (view.promotion && !view.reduced && view.promotion.age < 1.22) {
    const progress = Math.min(1, view.promotion.age / 1.22);
    const zoom = 1 - .88 * (1 - (1 - progress) ** 2);
    const [x, y] = mapNodes(state.stage).station;
    ctx.save();
    ctx.globalAlpha = 1 - progress ** 2;
    ctx.translate(x * (1 - zoom), y * (1 - zoom));
    ctx.scale(zoom, zoom);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    labelScale = 0;
    drawScene(ctx, view.promotion.prior, seconds, view);
    ctx.restore();
  }
  labelScale = frame.scale;
  paintLabels(ctx, frame, view.labelObstacles ?? []);
  if (view.marker && view.marker.age < .42) {
    const age = view.marker.age;
    const radius = view.reduced ? 9 : 7 + age * 40;
    const color = view.marker.bad ? '255, 152, 109' : '180, 246, 219';
    circle(ctx, view.marker.x, view.marker.y, radius, '#0000', `rgba(${color}, ${view.reduced ? .85 : .85 - age})`);
  }
}
