/** The fixed drawing and the things that change on it: doors, stations, the pass, the slips. No people. */
import type { Station } from '../../sim/cooks.ts';
import { FEW_PLATES } from '../../sim/kitchen.ts';
import { COUNTER, PASS, RAIL, slipAt, stationsAt, W, WALL } from './layout.ts';
import { colorOf, INK } from './people.ts';
import type { Food, SceneSlip, SceneView } from './view.ts';

const PAPER = '#f3ecdd';
const WARM = '#eee0c4';
const WOOD = '#c9a873';
const STEEL = '#cfcabd';
const RED = '#c2412d';

/** A line drawn by hand: it leaves the ruler a little. */
function ink(points: number[], key: number, amp = 0.9): string {
  let d = `M${points[0]},${points[1]}`;
  for (let i = 2; i < points.length; i += 2) {
    const [x1, y1, x2, y2] = points.slice(i - 2, i + 2) as [number, number, number, number];
    for (let k = 1; k <= 3; k++) {
      const j = k === 3 ? 0 : Math.sin((key + i) * 12.9898 + k * 78.233) * amp;
      d += `L${(x1 + ((x2 - x1) * k) / 3 + j * 0.5).toFixed(1)},${(y1 + ((y2 - y1) * k) / 3 + j).toFixed(1)}`;
    }
  }
  return d;
}
const path = (d: string, fill = 'none', line = 1.1, stroke = INK) =>
  `<path d="${d}" fill="${fill}"${line ? ` stroke="${stroke}" stroke-width="${line}"` : ''}/>`;
const box = (x: number, y: number, w: number, h: number, fill: string, key = 1, line = 1.1) =>
  path(`${ink([x, y, x + w, y, x + w, y + h, x, y + h, x, y], key)}Z`, fill, line);
const oval = (x: number, y: number, rx: number, ry: number, fill: string, line = 0.9) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="${line}"` : ''}/>`;
const words = (x: number, y: number, text: string, cls = 'sign') =>
  `<text class="${cls}" x="${x}" y="${y}">${text}</text>`;

/** One finished portion, or one on the fire. */
const food = (kind: Food, x: number, y: number, s = 1) =>
  `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${s})">${
    kind === 'grill'
      ? path('M-6,0Q-6,-4.500 0,-4.500T6,0Q3,1.500 0,1.500T-6,0Z', '#8a4b2c', 0.9) +
        path('M-3,-3.500l1.500,3.500M.5,-4l1.500,4', 'none', 0.8)
      : kind === 'cold'
        ? path('M-6,0Q-7,-4 -3,-4.500Q-1,-7 2,-5Q6,-5 6,0Q0,2 -6,0Z', '#7d9c55', 0.9) +
          `<circle cx="1.800" cy="-2.200" r="1.500" fill="${RED}"/>`
        : path('M-7,-.5Q-6,-4 0,-4T7,-.5Q0,2.500 -7,-.5Z', '#dda64e', 0.9) +
          path('M-3,-2.500l1,1.500M1,-3l1,1.500', 'none', 0.8)
  }</g>`;

/** The room behind the counters. It never changes during a night. */
export function wallSvg(): string {
  const wide = 700;
  return [
    `<rect x="${-wide / 2}" y="-200" width="${W + wide}" height="${200 + WALL}" fill="${PAPER}"/>`,
    `<rect x="${-wide / 2}" y="${WALL}" width="${W + wide}" height="400" fill="#dccfb4"/>`,
    path(
      [-340, -270, -200, -130, -60, 10, 80, 150, 220, 290, 360, 430, 500, 570, 640]
        .map((x) => `M${180 + (x - 180) * 0.8},${WALL}L${x},${PASS}`)
        .join(''),
      'none',
      0.5,
      '#b9aa8b',
    ),
    path(ink([-340, WALL, 700, WALL], 3, 1.2)),
    // The dining room, seen through its opening.
    box(6, 84, 84, WALL - 84, '#f0c983', 5, 1.3),
    path('M16,84v5M48,84v3M80,84v5', 'none', 0.8),
    path('M12,94l4,-5l4,5zM44,92l4,-5l4,5zM76,94l4,-5l4,5z', RED, 0.7),
    words(48, 79.5, 'dining room'),
    // The small table by the kitchen door.
    path(ink([103, 138, 131, 138], 8), 'none', 2.2),
    path('M117,138v15M111,153h12', 'none', 1.3),
    path('M94,154v-12M94,146h9M102,146v8M141,154v-12M141,146h-9M133,146v8', 'none', 1.1),
    // The storeroom: an open door and shelves.
    box(145, 84, 42, WALL - 84, '#5b4d3c', 9, 1.3),
    path('M149,98h34M149,110h14', 'none', 1.4, WOOD),
    path('M152,98v-7h6v7zM161,98v-5h5v5zM171,98v-8h7v8zM152,110v-6h8v6z', WARM, 0.7),
    words(165, 79.5, 'storeroom'),
    // The bathroom.
    box(210, 84, 32, WALL - 84, WOOD, 11, 1.3),
    path('M214,90h24v24h-24zM214,120h24v26h-24z', 'none', 0.7),
    words(227, 79.5, 'bathroom'),
    // The shelf between the doors.
    path(ink([246, 128, 278, 128], 12), 'none', 2),
    // The back door and the yard.
    `<rect class="sky" x="286" y="84" width="66" height="${WALL - 84}"/>`,
    path('M286,130q14,-4 30,-1t36,-2V152H286Z', '#a99c84', 0.8),
    path(ink([286, WALL, 286, 84, 352, 84, 352, WALL], 13), 'none', 1.3),
    words(319, 79.5, 'back door'),
  ].join('');
}

/** Guests in the dining room, as heads and plates behind small tables. Tables after the ninth appear when used. */
export function guestsSvg(view: SceneView): string {
  return Array.from({ length: 12 }, (_, i) => i + 1)
    .map((table) => {
      const guest =
        view.guests.find((g) => g.table === table && !g.eating) ?? view.guests.find((g) => g.table === table);
      if (!guest && table > 9) return '';
      const row = Math.floor((table - 1) / 4);
      const x = 17 + ((table - 1) % 4) * 21;
      const person = guest
        ? path('M-4,1Q-4,-5 0,-5T4,1Z', table % 2 ? '#6b5a66' : '#4f6672', 0.8) +
          `<circle cy="-8" r="3" fill="${table % 3 ? '#d9ab86' : '#b98260'}" stroke="${INK}" stroke-width=".8"/>`
        : '';
      const plate = guest?.eating ? oval(0, 1.2, 4, 1.3, '#fbf7ec', 0.7) : '';
      return `<g transform="translate(${x},${112 + row * 15.5}) scale(${0.8 + row * 0.1})">${person}${path('M-9,2.500H9M0,2.500V9', 'none', 1.6)}${plate}</g>`;
    })
    .join('');
}

const flame = (x: number, y: number, n: number) =>
  `<path class="flame f${n % 3}" d="M${x - 3},${y}Q${x - 4},${y - 5} ${x},${y - 10}Q${x + 4},${y - 5} ${x + 3},${y}Z"/>`;

/** What there was no room to draw, as a number. */
const more = (all: number, shown: number, x: number, y: number) =>
  all > shown ? words(x, y, `+${all - shown}`, 'sign count') : '';

const NAMES: Record<Station, string> = { grill: 'grill', cold: 'cold side', dish: 'dishes', oven: 'oven' };

/** One counter, with the work that waits there. The cook stands behind it. */
export function stationSvg(view: SceneView, id: Station): string {
  const st = view.stations.find((one) => one.id === id);
  const at = stationsAt(view.stations.map((one) => one.id)).get(id);
  if (!st || !at) return '';
  const { x, half } = at;
  const key = id.length * 7 + 20;
  const here = st.cooks.length > 0;
  const out: string[] = [
    box(
      x - half,
      COUNTER,
      half * 2,
      46,
      id === 'cold' ? '#d5dcd6' : id === 'oven' ? '#cb9c79' : id === 'dish' ? '#cdd6d8' : '#bdb4a4',
      key,
      1.5,
    ),
    box(x - half - 2, COUNTER - 3, half * 2 + 4, 6, STEEL, key + 4, 1.2),
  ];
  const fit = (n: number, size: number) => Math.min(n, Math.floor((half * 2 - 10) / size));
  if (id === 'grill') {
    // Coals glow while a cook tends them. An empty grill is grey, and without gas it stays dark.
    const lit = here && !st.off;
    out.push(
      box(x - half + 4, COUNTER + 5, half * 2 - 8, 9, lit ? '#d9542b' : '#57504a', key + 1, 0.9),
      path(
        Array.from(
          { length: Math.floor((half * 2 - 12) / 6) },
          (_, i) => `M${x - half + 8 + i * 6},${COUNTER + 5}v9`,
        ).join(''),
        'none',
        0.8,
        lit ? '#f6b04a' : '#8b847a',
      ),
    );
    const shown = fit(st.waiting, 15);
    const from = x - ((shown - 1) * 15) / 2;
    for (let i = 0; i < shown; i++) {
      const fx = from + i * 15;
      if (lit) out.push(flame(fx - 4, COUNTER - 2, i), flame(fx + 3, COUNTER - 2, i + 1));
      // Raw on the counter, or on the fire.
      out.push(lit ? food('grill', fx, COUNTER - 3) : `<g class="raw">${food('grill', fx, COUNTER - 3)}</g>`);
    }
    out.push(more(st.waiting, shown, x + half - 8, COUNTER - 12));
    if (st.left) out.push(forgotten(x, COUNTER - 4));
  } else if (id === 'cold') {
    out.push(
      path(`M${x - half + 8},${COUNTER - 3}v-5h16v5M${x + half - 24},${COUNTER - 3}v-5h16v5`, '#e9e2d0', 0.9),
    );
    out.push(
      path(`M${x - half + 10},${COUNTER - 8}q6,-5 12,0`, '#7d9c55', 0.7),
      path(`M${x + half - 22},${COUNTER - 8}q6,-5 12,0`, RED, 0.7),
    );
    const shown = Math.min(st.waiting, Math.max(1, Math.floor((half * 2 - 50) / 13)));
    for (let i = 0; i < shown; i++)
      out.push(oval(x - ((shown - 1) * 13) / 2 + i * 13, COUNTER - 4, 6, 2, PAPER));
    out.push(more(st.waiting, shown, x + half - 8, COUNTER - 16));
  } else if (id === 'dish') {
    out.push(
      path(`M${x - half + 8},${COUNTER - 2}h${half * 2 - 16}l-4,9h${-(half * 2 - 24)}z`, '#9db4bb', 1),
    );
    out.push(path(`M${x + half - 14},${COUNTER - 3}v-14q0,-5 -6,-5t-6,4`, 'none', 2, '#8b847a'));
    const shown = Math.min(12, st.waiting);
    for (let i = 0; i < shown; i++)
      out.push(oval(x - half + 18 + Math.floor(i / 6) * 17, COUNTER - 4 - (i % 6) * 3.4, 8, 2.2, '#e9dfcb'));
    out.push(more(st.waiting, shown, x - half + 18, COUNTER - 28));
  } else {
    const hot = st.off ? 0 : view.oven;
    out.push(
      path(
        `M${x - half + 8},${COUNTER - 3}Q${x - half + 8},${COUNTER - 22} ${x},${COUNTER - 22}T${x + half - 8},${COUNTER - 3}Z`,
        '#b97a55',
        1.3,
      ),
      `<path d="M${x - 14},${COUNTER - 3}q0,-12 14,-12t14,12z" fill="#2b231c" stroke="${INK}" stroke-width="1"/>`,
      `<path class="ember" d="M${x - 11},${COUNTER - 3}q0,-8 11,-8t11,8z" fill="#ee8b32" opacity="${(hot * 0.95).toFixed(2)}"/>`,
    );
    const shown = fit(st.waiting, 16);
    for (let i = 0; i < shown; i++)
      out.push(`<g class="raw">${food('oven', x - ((shown - 1) * 16) / 2 + i * 16, COUNTER + 1, 0.9)}</g>`);
    out.push(more(st.waiting, shown, x + half - 8, COUNTER - 26));
    if (st.left) out.push(forgotten(x, COUNTER - 20));
  }
  // An empty place: the outline of nobody.
  if (!here)
    out.push(
      `<path class="nobody${st.waiting ? ' wanted' : ''}" d="M${x - 9},${COUNTER - 5}v-12q0,-7 9,-7t9,7v12M${x - 5.5},${COUNTER - 30.5}a5.5,5.5 0 1 0 11,0a5.5,5.5 0 1 0 -11,0"/>`,
    );
  // Two names at one station need the place of the sign.
  if (st.cooks.length < 2) out.push(words(x, COUNTER + 40, NAMES[id]));
  if (st.off) out.push(words(x, COUNTER + 25, 'no gas', 'sign alarm'));
  return out.join('');
}
/** Smoke from food that was started and left. */
const forgotten = (x: number, y: number) =>
  `<g class="smoke">${[-9, 0, 8].map((dx, i) => `<path class="wisp w${i}" d="M${x + dx},${y - 4}q-5,-6 0,-11t-1,-10t2,-8"/>`).join('')}</g>`;

/** How far the top of the pass reaches towards the chef. */
const DEEP = 35;
const STACK = 330;
/** Where the plate of an order stands: under its slip, and left of the clean plates. */
export function plateAt(view: SceneView, id: number): { x: number; rx: number } {
  const n = view.slips.length;
  const i = view.slips.findIndex((slip) => slip.id === id);
  const gap = Math.min(54, 300 / Math.max(1, n));
  return { x: 4 + gap * (i + 0.5), rx: Math.min(22, gap / 2 - 1.5) };
}
/** The pass: clean plates at one end, and each order's finished portions under its slip. */
export function passSvg(view: SceneView): string {
  const out = [
    `<rect x="-350" y="${PASS}" width="1060" height="300" fill="${WOOD}"/>`,
    `<rect x="-350" y="${PASS}" width="1060" height="${DEEP}" fill="#dfc393"/>`,
    path(ink([-340, PASS, 700, PASS], 31, 1.2), 'none', 1.8),
    path(ink([-340, PASS + DEEP, 700, PASS + DEEP], 35, 1.2)),
  ];
  for (const slip of view.slips) {
    const done = slip.dishes.flatMap((dish) => Array.from({ length: dish.done }, () => dish.food));
    if (!done.length) continue;
    const { x, rx } = plateAt(view, slip.id);
    const s = rx / 18;
    const shown = done.slice(0, rx > 16 ? 4 : 2);
    out.push(
      `<g class="ready" data-slip="${slip.id}">${oval(x, PASS + 19, rx, rx * 0.36, PAPER, 1.2)}${shown
        .map((kind, k) => food(kind, x - ((shown.length - 1) * 8 * s) / 2 + k * 8 * s, PASS + 18, s))
        .join('')}${more(done.length, shown.length, x, PASS + 34)}</g>`,
    );
  }
  const clean = Math.min(12, view.plates.clean);
  for (let i = 0; i < clean; i++) out.push(oval(STACK, PASS + 24 - i * 2.6, 21, 6, '#fbf7ec', 1));
  const short = view.plates.clean <= FEW_PLATES;
  const sink = stationsAt(view.stations.map((one) => one.id)).get('dish');
  // Few plates left, and dirty ones at the sink: an arrow from the sink to the stack.
  if (short && view.plates.pile && sink) {
    const from = Math.min(STACK - 26, sink.x - 6);
    out.push(`<path class="to-wash" d="M${from},${PASS - 9}q2,17 ${STACK - 27 - from},21m-6,-5l6,5l-6,4"/>`);
  }
  if (!view.plates.clean)
    out.push(`<ellipse class="none-left" cx="${STACK}" cy="${PASS + 22}" rx="21" ry="6"/>`);
  out.push(
    words(
      STACK - 3,
      PASS + 46,
      short && view.plates.pile
        ? 'wash plates'
        : view.plates.clean
          ? short
            ? `${view.plates.clean} clean`
            : 'clean plates'
          : 'no plates',
      `sign${short ? ' alarm' : ''}`,
    ),
  );
  if (view.accounts)
    out.push(box(262, PASS + 37, 19, 11, '#7a4a3a', 37, 1), path(`M266,${PASS + 41}h11`, 'none', 0.8, PAPER));
  if (view.jar) {
    const [x, y] = view.jar.pass ? [300, PASS + 14] : [254, 127];
    out.push(path(`M${x - 6},${y}v-13h12v13z`, '#e4ecea', 1));
    for (let i = 0; i < view.jar.coins; i++)
      out.push(
        `<circle cx="${x - 3.5 + (i % 3) * 3.5}" cy="${y - 2 - Math.floor(i / 3) * 3.5}" r="1.600" fill="#c98a2b"/>`,
      );
  }
  return out.join('');
}

/** A slip for each open order: the table, each food with its portions, and how much patience is left. */
export function slipsSvg(slips: readonly SceneSlip[]): string {
  const out = [path(ink([-340, RAIL, 700, RAIL], 41, 0.7), 'none', 3.4, '#6d6a66')];
  slips.forEach((slip, i) => {
    const { x, w } = slipAt(i, slips.length);
    const left = x - w / 2;
    const dishes = slip.dishes
      .map(({ food: kind, done, of }, row) => {
        const y = RAIL + 25 + row * 10;
        const all = done >= of;
        // One box for each portion, ticked when it is made. Without room for boxes: the number still to come.
        const dots = of <= 4 && w >= 46;
        const count = dots
          ? Array.from(
              { length: of },
              (_, k) =>
                `<rect class="${k < done ? 'made' : 'owed'}" x="${left + 17.5 + k * 8}" y="${y - 5.5}" width="6.400" height="6.400" rx="1"/>${k < done ? `<path class="made-tick" d="M${left + 19 + k * 8},${y - 2.2}l1.400,1.500l2.300,-3"/>` : ''}`,
            ).join('')
          : all
            ? `<path class="tick" d="M${left + 17},${y - 3}l3,3l5,-6"/>`
            : `<text class="owes" x="${left + 16}" y="${y + 2}">${of - done}</text>`;
        return `<g class="${all ? 'done' : 'todo'}">${food(kind, left + 9, y, 0.85)}${count}</g>`;
      })
      .join('');
    const end = left + w;
    const star = slip.promised
      ? `<path d="M${end - 9},${RAIL + 2}l2.200,4.400l4.800,.7l-3.500,3.400l.8,4.800l-4.300,-2.300l-4.300,2.300l.8,-4.800l-3.500,-3.400l4.800,-.7z" fill="${RED}"/>`
      : '';
    out.push(
      `<g class="slip-drawn${slip.left < 0.35 ? ' low' : ''}${slip.leaving ? ' leaving' : ''}" data-slip="${slip.id}">${path(`${ink([left, RAIL - 3, end, RAIL - 3, end, RAIL + 55.5, left, RAIL + 55.5], 50 + slip.id, 0.7)}Z`, slip.promised ? '#f8dfa8' : '#fffaf0', 1.1)}<text class="table" x="${left + 5}" y="${RAIL + 14}">${slip.trays ? 'trays' : slip.table}</text>${star}${dishes}<path d="M${left + 4},${RAIL + 51.5}h${w - 8}" class="wait-all"/><path d="M${left + 4},${RAIL + 51.5}h${((w - 8) * slip.left).toFixed(1)}" class="wait-left"/></g>`,
    );
  });
  return out.join('');
}

/** A closed door with a name on it, the aprons of those who left, and Murat's evening. */
export function tagsSvg(view: SceneView): string {
  const gone = view.cooks.filter((cook) => cook.spot === 'gone');
  return [
    ...gone.map((cook, i) => {
      const x = 250 + i * 11;
      return `<g class="left-apron">${path(`M${x},86v3M${x - 4},91q4,-5 8,0l2,16h-12z`, colorOf(cook.id), 0.9)}</g>`;
    }),
    gone.length ? path('M244,86h38', 'none', 1.6) : '',
  ].join('');
}
