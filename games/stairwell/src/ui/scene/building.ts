/** The fixed drawing: the house cut open, the furniture, the street. Light and people are laid over it by scene.ts. */
import { RESIDENTS, RIDS, type Rid } from '../../sim/building-cast.ts';
import { DECK, floorY, H, ROOM_H, SHAFT, SIDE, STREET, W } from './layout.ts';

export const INK = '#23201b';
const PAPER = '#f3ecdd';
const AMBER = '#eeb04e';
const WOOD = '#a5804f';
const DOOR = '#b83d2b';

const path = (d: string, fill = 'none', line = 0.9) =>
  `<path d="${d}" fill="${fill}"${line ? ` stroke="${INK}" stroke-width="${line}"` : ''}/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, line = 0.9) =>
  path(`M${x},${y}h${w}v${h}h${-w}z`, fill, line);
const disc = (x: number, y: number, r: number, fill: string, line = 0.9) =>
  path(`M${x - r},${y}a${r},${r} 0 1 0 ${r * 2},0a${r},${r} 0 1 0 ${-r * 2},0z`, fill, line);
const steam = (x: number, y: number, cls: string) =>
  `<g class="steam ${cls}">${path(`M${x},${y}q-2.500,-3 0,-5.500t0,-5.500`, 'none', 0.8)}${path(`M${x + 3.5},${y - 1}q-2.500,-3 0,-5.500t0,-5`, 'none', 0.8)}</g>`;
const pane = (x: number, y: number, w: number, h: number) =>
  `<rect class="pane" x="${x}" y="${y}" width="${w}" height="${h}"/>${path(`M${x},${y}h${w}v${h}h${-w}zM${x + w / 2},${y}v${h}`, 'none', 1)}`;
const pendant = (u: number) => `${path(`M${u},-41v5`)}<path class="shade" d="M${u - 2},-36h4l3,4.500h-10z"/>`;
const plant = (u: number, y: number, s = 1) =>
  `<g transform="translate(${u},${y}) scale(${s})">${path('M0,-4C-5,-6 -6,-10 -5,-12C-2,-11 -1,-8 0,-4C-1,-9 0,-13 2,-14C4,-11 2,-7 0,-4C3,-8 6,-9 7,-8C6,-5 3,-4 0,-4', '#5f7d48', 0.6)}${path('M-3,-4h6l-1,4h-4z', '#b5714a', 0.7)}</g>`;

/** Wall colours: the paper, tinted a little for each home. */
const WALL: Record<Rid, string> = {
  hacer: '#eed9b4',
  sevim: '#dbe0c6',
  burak: '#e3d9c8',
  derya: '#d9dde0',
  tarik: '#cfdddc',
};

/**
 * Each flat, with `u` from the door and the floor at 0. Only what anyone at the door could know: the trade in the
 * resident's one-line description and the jobs on the board. Their private projects must not appear here.
 */
const ROOMS: Record<Rid, string> = {
  hacer:
    pendant(38) +
    pane(44, -35, 18, 17) +
    path('M62,-34q-8,1 -11,7M56,-32l-5,-1l1,4zM53,-29l-5,1l3,3z', '#c99a3d', 0.6) +
    path('M58,0v-9q0,-11 8,-11h6q6,0 6,9V0z', '#b5714a') +
    path('M58,-9h16v5h-16z', '#c98560') +
    path('M18,0l1.500,-8h6L27,0M17.500,-8h9', 'none', 1.1) +
    path('M86,0v-9h14V0M84,-9h18', WOOD) +
    path('M90,-9.500q-1,-5 3,-5q4,0 3,5zM96,-13l3,-1M93,-14.500v-1.500', '#c9c2b2', 0.7) +
    steam(93, -17, 'tea') +
    path('M112,0l-1.500,-7h15l-1.500,7zM113,-7q5,-7 10,0', '#d3ab63'),
  sevim:
    pendant(28) +
    rect(61, -36, 18, 36, WOOD) +
    path('M61,-27h18M61,-18h18M61,-9h18', 'none', 0.8) +
    path(
      'M63,-27v-7h2.500v7M67,-27v-6h2v6M63,-18v-7h3v7M71,-18v-6h2.500v6M63,-9v-6.500h2v6.500M72,-9v-7h3v7',
      '#3d5a73',
      0.5,
    ) +
    path('M70,-27v-7h3v7M67.500,-18v-7h2v7M66.500,-9v-7h3v7', '#b5714a', 0.5) +
    path('M41,0v-12M57,0v-12M39,-12h20v-2h-20z', WOOD) +
    disc(52, -19, 3.6, '#7ea0ae', 0.8) +
    path('M52,-15.400v1.400M49,-19q3,2 6,0', 'none', 0.8) +
    path('M41,-14.500h5M41.500,-16h4.500', 'none', 1.2) +
    path('M27,0v-9h8V0M27,-9v-11', 'none', 1.3) +
    rect(40, -37, 16, 10, '#4b5a4b', 1.4) +
    path('M43,-34h8M43,-31h5', 'none', 0) +
    '<path d="M43,-34h9M43,-31h6" stroke="#f3ecdd" stroke-width=".8" fill="none"/>' +
    rect(88, -10, 46, 10, WOOD) +
    path('M103,-10v10M119,-10v10', 'none', 0.8),
  burak:
    pendant(26) +
    path('M8,-31h14M11,-31v2M18,-31v2', 'none', 1.2) +
    path('M16.500,-29h3l1,9l-2.500,3l-2.500,-3z', '#68864f', 0.7) +
    path('M56,0v-13M80,0v-13M54,-13h28v-2h-28z', WOOD) +
    path('M57,-15l1.500,-6h7l1.500,6z', '#8b8f8c', 0.8) +
    path('M60,-21v-5h4v5M60,-17.500h4.500M59.500,-19.500h5', PAPER, 0.6) +
    path('M69,-15v-2.500h9v2.500M70,-17.500v-2.500h7v2.500M69,-20v-2.500h9v2.500', '#c98560', 0.6) +
    path('M41,0v-9h9V0M41,-9v-11', 'none', 1.3) +
    rect(34, -36, 13, 13, PAPER) +
    path(
      'M34,-32.500h13M37,-29.500h1.500M40,-29.500h1.500M43,-29.500h1.500M37,-26.500h1.500M40,-26.500h1.500',
      'none',
      1,
    ) +
    path('M62,-38h16v9h-16zM62,-33.500h16', WOOD, 0.8) +
    path('M64,-33.500v-3.500h2v3.500M67,-33.500v-3.500h2v3.500M71,-29v-3.500h4v3.500', '#4f6b3a', 0.5) +
    path('M88,0v-11h12V0zM102,0v-11h12V0zM91,-7h6M105,-7h6', '#b7a68a', 0.8),
  derya:
    pendant(44) +
    pane(50, -35, 20, 18) +
    '<g class="curtains"><path d="M48,-37h11.500v22h-11.500z" fill="#6b5a76"/><path d="M60.500,-37h11.500v22h-11.500z" fill="#6b5a76"/></g>' +
    path('M46,-37.500h28', 'none', 1.5) +
    path('M18,-34h14M25,-34v2', 'none', 1.1) +
    path('M19,-27l3.500,-5h5l3.500,5l-2.500,1.500v10.500h-7v-10.500z', '#b9d2d0', 0.8) +
    path('M26,-26h2.600M27.300,-27.300v2.600', 'none', 0.9) +
    path('M62,0v-9h9V0zM62,-5h9', WOOD, 0.8) +
    disc(66.5, -12, 2.8, PAPER, 0.8) +
    path('M66.500,-12v-1.800M66.500,-12h1.300M64.500,-15l-1,-1M68.500,-15l1,-1', 'none', 0.7) +
    '<g class="made-bed">' +
    path('M74,0v-6h38V0M74,-6v-5M112,-6v-8', '#8a7a63') +
    path('M76,-6q0,-4 3,-4h33v4z', '#8d7a98', 0.8) +
    path('M102,-9.500h9v-2.500q-5,-1 -9,0z', PAPER, 0.7) +
    '</g>',
  tarik:
    pendant(34) +
    disc(22, -27, 6, 'none', 1.5) +
    disc(22, -27, 2, WOOD, 0.8) +
    path('M22,-36v18M13,-27h18M15.600,-33.400l12.800,12.800M28.400,-33.400l-12.800,12.800', 'none', 1) +
    pane(56, -36, 22, 15) +
    path('M54,-20.500h26', 'none', 1.6) +
    plant(61, -21, 0.75) +
    plant(73, -21, 0.75) +
    disc(44, -30, 3.6, '#d6b15c', 0.9) +
    path('M44,-30l2,-2', 'none', 0.9) +
    path('M59,-8h14M72,-8l3,-14M60,-8v6M71,-8v6M56,-3q10,5 21,0', 'none', 1.5) +
    plant(92, 0, 0.9) +
    plant(106, 0, 0.75) +
    plant(120, 0, 0.85),
};

/** Where each pendant lamp hangs, as a distance from the door. */
const LAMP: Record<Rid, number> = { hacer: 38, sevim: 28, burak: 26, derya: 44, tarik: 34 };
const glowIn = (id: Rid) => {
  const b = roomBox(SIDE[id], floorY(RESIDENTS[id].floor));
  const x = SIDE[id] === 'left' ? SHAFT.left - 2 - LAMP[id] : SHAFT.right + 2 + LAMP[id];
  return `<svg x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><rect class="lamp wash" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#f2c067"/><ellipse class="lamp" cx="${x}" cy="${b.y + 11}" rx="62" ry="42" fill="url(#sw-glow)"/></svg>`;
};

/** The two empty flats: covered furniture, no curtains. */
const EMPTY =
  path('M30,0q-1,-13 6,-14q12,-2 18,0q6,1 5,14z', PAPER, 0.8) +
  path('M36,-14q2,7 0,14M50,-14q-2,7 0,14', 'none', 0.6) +
  path('M78,0v-18q8,-3 16,0V0z', PAPER, 0.8) +
  path('M84,-18.500q2,9 0,18.500', 'none', 0.6);

const roomBox = (side: 'left' | 'right', y: number) => ({
  x: side === 'left' ? 6 : SHAFT.right + 2,
  y: y - ROOM_H,
  w: 139,
  h: ROOM_H,
});
const place = (side: 'left' | 'right', y: number, inner: string) =>
  `<g transform="translate(${side === 'left' ? SHAFT.left - 2 : SHAFT.right + 2},${y})${side === 'left' ? ' scale(-1,1)' : ''}">${inner}</g>`;
const cell = (side: 'left' | 'right', y: number, cls: string, fill: string, inner: string, glow = '') => {
  const b = roomBox(side, y);
  return `<g class="cell ${cls}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${fill}"/><rect x="${b.x}" y="${y - 12}" width="${b.w}" height="12" fill="${INK}" opacity=".06"/>${glow}${place(side, y, inner)}</g>`;
};

function stairs(): string {
  let out = '';
  for (let f = 0; f < 4; f++) {
    const y = floorY(f);
    const dir = f % 2 ? -1 : 1;
    const x = f % 2 ? 196 : 160;
    let tread = `M${x},${y}`;
    let posts = '';
    for (let i = 0; i < 9; i++) {
      tread += `v-4.890h${dir * 4}`;
      if (i % 2) posts += `M${x + dir * (i * 4 + 2)},${(y - (i + 1) * 4.89).toFixed(1)}v-11`;
    }
    out += path(`${tread}v5L${x + dir * 5},${y}z`, '#b9a27c', 1);
    out += path(posts, 'none', 0.6);
    out += `<path d="M${x + dir * 2},${y - 14}L${x + dir * 34},${y - 53}" fill="none" stroke="${DOOR}" stroke-width="1.300"/>`;
  }
  return out;
}

/** Everything that never moves. */
export function buildingSvg(): string {
  const g = floorY(0);
  const roofTop = floorY(4) - ROOM_H - 3;
  let out = `<defs><linearGradient id="sw-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky-top"/><stop offset="1" class="sky-low"/></linearGradient><radialGradient id="sw-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".85"/><stop offset="1" stop-color="#f3b04a" stop-opacity="0"/></radialGradient></defs>`;
  out += `<rect width="${W}" height="${H}" fill="url(#sw-sky)"/>`;
  out += '<g class="sun"><circle r="7"/></g>';
  // Neighbouring roofs behind the terrace.
  out += `<path class="far" d="M0,62V36h14v-8h16v10h20v-6l9,-6l9,6v8h18v-12h15v10h22v-6h24v40z"/>`;
  // The house: one dark shape, with the rooms cut out of it.
  out += `<path d="M2,${DECK + 1}H${SHAFT.left - 3}V${roofTop}H358V${STREET + 2}H2z" fill="${INK}"/>`;
  out += path(`M140,${roofTop}L152,${roofTop - 6}H352L360,${roofTop}z`, INK);
  out += path(`M300,${roofTop - 5}v-9h9v9M298,${roofTop - 14}h13`, '#8b6b52', 1.2);
  out += path(`M232,${roofTop - 6}v-8M226,${roofTop - 12}q6,4 12,0`, 'none', 1.1);
  // The terrace: the roof the caretaker and the residents can use.
  out += `<rect x="2" y="${DECK}" width="144" height="3" fill="${WOOD}"/>`;
  out += path(
    `M3,${DECK}v-11M50,${DECK}v-11M3,${DECK - 10}H50M15,${DECK}v-10M27,${DECK}v-10M39,${DECK}v-10`,
    'none',
    0.8,
  );
  out += `${path(`M54,${DECK}v-26M98,${DECK}v-26`, 'none', 1.2)}<g class="washing">${path('M54,32q22,4 44,0', 'none', 0.7)}${path('M60,33.200h11v12h-11z', PAPER, 0.7)}${path('M75,34h9v9h-9z', '#7f99a8', 0.7)}${path('M88,33.500l8,-.5l-1,11h-6z', '#d1952f', 0.7)}</g>`;
  out += plant(106, DECK, 0.8);
  // The shaft.
  out += `<rect class="shaft" x="${SHAFT.left}" y="23" width="${SHAFT.right - SHAFT.left}" height="${g - 23}"/>`;
  for (let f = 1; f <= 4; f++)
    out += `<rect x="${SHAFT.left}" y="${floorY(f)}" width="62" height="2" fill="${INK}" opacity=".55"/>`;
  out += stairs();
  // The way out to the terrace.
  out += `<rect x="143" y="${DECK - 29}" width="5" height="29" fill="#8fa5ad" stroke="${INK}" stroke-width=".8"/>`;
  out += path(`M147,${floorY(4)}v-7h5v3.500h5v3.500z`, '#b9a27c', 1);
  // The flats.
  for (const id of RIDS)
    out += cell(SIDE[id], floorY(RESIDENTS[id].floor), `flat ${id}`, WALL[id], ROOMS[id], glowIn(id));
  out += cell('right', floorY(2), 'empty', '#c9c0ae', EMPTY);
  out += cell('left', floorY(3), 'empty', '#c9c0ae', EMPTY);
  out += cell(
    'right',
    floorY(3),
    'empty',
    '#c9c0ae',
    // Not a flat: the building's store. The block has seven flats, and two of them are empty.
    path('M18,0l8,-30l8,30M21,-10h10', 'none', 1.2) +
      path('M50,0v-34M96,0v-34M50,-30h46M50,-16h46', 'none', 1.2) +
      path('M55,-30v-5h9v5zM70,-30v-7h7v7zM58,-16v-8h14v8zM80,-16v-5h10v5zM54,0v-9h15V0z', '#b7a68a', 0.8) +
      path('M78,0l2,-10h8l2,10zM79,-10q5,-6 10,0', '#8f9a8d', 0.8),
  );
  // The entrance hall: letter boxes, the notice board, a bicycle.
  out += cell(
    'left',
    g,
    'hall',
    '#e6dcc6',
    rect(16, -30, 22, 14, '#8f9a8d') +
      path('M16,-23h22M23.300,-30v14M30.600,-30v14', 'none', 0.8) +
      rect(48, -34, 24, 17, WOOD) +
      rect(51, -31, 8, 9, PAPER, 0.5) +
      rect(62, -32, 7, 6, PAPER, 0.5) +
      disc(88, -7, 6.5, 'none', 1.2) +
      disc(110, -7, 6.5, 'none', 1.2) +
      path('M88,-7l8,-9h10l4,9M96,-16l6,9l5,-12h4M88,-7h14M94,-18h5', 'none', 1.2),
  );
  // Doors to the landings, edge on.
  const door = (x: number, f: number, cls: string, color = DOOR) =>
    `<rect class="door-leaf ${cls}" x="${x}" y="${floorY(f) - 29}" width="4" height="29" fill="${color}" stroke="${INK}" stroke-width=".8"/>`;
  for (const id of RIDS)
    out += door(SIDE[id] === 'left' ? SHAFT.left - 4 : SHAFT.right, RESIDENTS[id].floor, id);
  out += door(SHAFT.right, 2, 'shut', '#7b6f60') + door(SHAFT.left - 4, 3, 'shut', '#7b6f60');
  // Below: the caretaker's room, the front step, the corner shop, the bakery.
  out += `<rect x="0" y="${STREET}" width="${W}" height="${H - STREET}" class="pavement"/>`;
  out += `<g class="cell mine"><rect x="4" y="243" width="90" height="33" fill="#e9dcc0"/>${path('M8,276v-9h32v9M8,267v-5', '#8a7a63')}${path('M11,267q0,-4 4,-4h25v4z', '#b5523f', 0.8)}${path('M48,276v-3M58,276v-3M46,273v-12h14v12zM49,264h8v5h-8zM53,261V243', '#6b655c', 1)}${path('M66,256h14M69,256v4M73,256v3M77,256v5', 'none', 1.1)}</g>`;
  out += `<rect class="front" x="96" y="243" width="132" height="33"/>`;
  out += path('M154,243v4l5,0v4.500h6v4.500h6v5h6v5h6v5h6v5h-45v-33z', '#b9ac95', 1);
  out += path('M204,276v-20M199,256h10l-1.500,-7h-7z', '#5d574c', 1);
  out += '<circle class="street-lamp" cx="204" cy="253" r="22" fill="url(#sw-glow)"/>';
  const shop = (x: number, w: number, awning: string, inner: string) => {
    let stripes = '';
    for (let i = 0; i < 4; i++)
      stripes += path(
        `M${x + (i * w) / 4},254h${w / 4}v5q${-w / 8},3 ${-w / 4},0z`,
        i % 2 ? PAPER : awning,
        0.7,
      );
    return `<g class="cell trade"><rect x="${x}" y="243" width="${w}" height="33" fill="#ecd3a0"/>${inner}${stripes}</g>`;
  };
  out += shop(
    231,
    61,
    '#4f6b3a',
    path('M234,276v-8h20v8M234,268l2,-3h16l2,3', WOOD, 0.8) +
      path('M237,266a2,2 0 1 0 .1,0M242,266a2,2 0 1 0 .1,0M247,266a2,2 0 1 0 .1,0', '#c98560', 0.5),
  );
  out += shop(
    295,
    61,
    AMBER,
    path('M298,276v-8h30v8z', WOOD, 0.8) +
      path('M300,268q3,-5 6,0zM308,268q3,-5 6,0zM316,268q3,-5 6,0z', '#e3a547', 0.7),
  );
  out += steam(311, 264, 'oven');
  return out;
}

/** A cover over each room that the light darkens or warms. */
export function roomShades(): string {
  let out = '';
  for (const id of RIDS) {
    const y = floorY(RESIDENTS[id].floor);
    const b = roomBox(SIDE[id], y);
    const size = `x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"`;
    out += `<g class="over ${id}"><rect class="dusk" ${size}/></g>`;
  }
  for (const [side, f] of [
    ['right', 2],
    ['left', 3],
    ['right', 3],
  ] as const) {
    const b = roomBox(side, floorY(f));
    out += `<g class="over bare"><rect class="dusk" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/></g>`;
  }
  return out;
}

/** The stairs and the street in the evening. Under the people, so the caretaker is never hard to find. */
export function hallShades(): string {
  const hall = roomBox('left', floorY(0));
  return `<rect class="dim" x="${hall.x}" y="${hall.y}" width="${hall.w}" height="${hall.h}"/><rect class="dim" x="${SHAFT.left}" y="23" width="62" height="217"/><rect class="outside" x="96" y="243" width="132" height="33"/><rect class="outside" y="${STREET}" width="${W}" height="12"/><rect class="my-dusk" x="4" y="243" width="90" height="33"/>`;
}
