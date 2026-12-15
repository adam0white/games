/** The street with the bakery and his workshop, the mosque gate with the plane tree, and the cemetery.
 * The mosque is only ever seen from outside, and nobody is drawn praying. The stones show their backs. */
import { front, passer, reach, rear } from './halil-kit.ts';
import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { FLOOR } from './kit.ts';
import type { Resolved } from './render.ts';

const bicycle = (k: Kit, x: number): string =>
  k.circ(x, 232, 17, 'ln thick') +
  k.circ(x + 52, 232, 17, 'ln thick') +
  k.path(
    `M${x},232l16,-26h26l10,26M${x + 16},206l12,26l14,-26M${x + 28},232h-28M${x + 42},206l-3,-10h9M${x + 12},204h9`,
    'ln thick',
  ) +
  k.rect(x + 46, 190, 34, 15, 'ab', 1) +
  k.path(`M${x + 50},190v15M${x + 60},190v15M${x + 70},190v15M${x + 48},205l8,10`, 'ln');

/** A plane tree in March: bare, with a few of last year's seed balls. */
function plane(k: Kit, x: number): string {
  return (
    k.path(
      `M${x - 11},250C${x - 6},210 ${x - 9},170 ${x - 8},140L${x - 34},96l5,-3L${x - 4},122L${x - 12},62l5,-1L${x + 4},116L${x + 34},76l4,4L${x + 10},134C${x + 8},170 ${x + 8},212 ${x + 14},250z`,
      'o3',
    ) +
    k.path(
      `M${x - 32},95l-18,-16M${x - 32},95l-4,-24M${x - 10},62l-10,-26M${x - 9},62l8,-30M${x + 36},77l22,-10M${x + 36},77l6,-28M${x - 50},79l-14,-2M${x - 36},71l-10,-14M${x + 42},49l-8,-16M${x + 42},49l12,-12M${x + 18},96l-2,-30M${x - 20},40l-8,-12`,
      'ln thick',
    ) +
    [
      [-64, 80],
      [-46, 60],
      [58, 70],
      [54, 40],
      [-27, 30],
      [16, 68],
    ]
      .map(([dx, dy]) => k.circ(x + (dx as number), dy as number, 2.6, 'dk'))
      .join('') +
    k.path(`M${x - 4},236c2,-14 0,-30 1,-46M${x + 4},226c1,-16 -1,-28 0,-44`, 'ln')
  );
}

export function drawStreet(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const spot = Math.round(Number(p.spot));
  let back = k.sky(0, 0, 1600, FLOOR) + k.town(0, 1600, 120, 5, 1.5);
  k.wash(800, 60, 760, 60, k.light.skyLow, 0.3);
  k.wash(800, 280, 780, 18, '#a8977a', 0.25);
  back +=
    k.rect(0, FLOOR, 1600, 50, 'fl') +
    k.line(0, FLOOR, 1600, FLOOR, 'ln skirting') +
    k.path('M0,266H1600', 'ln faint');
  k.spot('day', 800, 150, 900, 170, '#ffffff', 0.95, 0.4);
  // houses along the street
  back +=
    k.rect(330, 62, 190, 188, 'o1') +
    k.path('M320,64L425,34L530,64z', 'o2') +
    [358, 452].map((x) => k.rect(x, 92, 36, 46, 'gls', 1) + k.line(x + 18, 92, x + 18, 138)).join('') +
    k.rect(400, 168, 44, 82, 'o3', 1);
  // the bakery: awning, lit window, trays of bread
  back += k.rect(530, 48, 240, 202, 'o1') + k.path('M522,50h256v-8h-256z', 'o2');
  back += [560, 640, 716].map((x) => k.rect(x, 64, 28, 34, 'gls', 1)).join('');
  back += k.rect(552, 130, 112, 78, 'gl', 1) + k.path('M552,156h112M552,182h112', 'ln thick');
  for (const y of [152, 178, 204]) for (const x of [568, 594, 620, 646]) back += k.ell(x, y, 11, 4, 'ab');
  back += k.rect(684, 132, 60, 118, 'dk', 1) + k.rect(690, 138, 48, 112, 'gl');
  back +=
    k.path('M540,112H756l12,18H528z', 'ar') +
    k.path('M568,112l-6,18M604,112l-4,18M640,112l-1,18M676,112l3,18M712,112l6,18', 'ln');
  k.spot('on', 610, 170, 150, 90, '#ffbf6a', 0.75);
  k.spot('on', 714, 190, 70, 80, '#ffbf6a', 0.65);
  // a gap with a wall and a fig tree, then his building: workshop below, flat above
  back +=
    k.rect(770, 176, 76, 74, 'o2') +
    k.path('M790,176c-10,-26 -4,-44 4,-56M796,176c4,-24 16,-34 24,-46M794,150l-14,-12', 'ln thick');
  back += k.rect(846, 40, 400, 210, 'o1') + k.path('M836,42h420v-9h-420z', 'o2');
  back += [880, 960, 1040, 1140]
    .map(
      (x) =>
        k.rect(x, 58, 40, 40, 'gls', 1) + k.line(x + 20, 58, x + 20, 98) + k.rect(x - 3, 98, 46, 4, 'o2'),
    )
    .join('');
  if (k.light.lamp > 0.3) k.spot('lamp', 900, 78, 40, 36, '#ffc27a', 0.8);
  // the workshop: shutter half up, bench and hooks inside
  back += k.rect(880, 122, 190, 128, 'dk') + k.rect(886, 128, 178, 122, 'o3');
  back += k.path('M886,128h178v12h-178zM886,132h178M886,136h178', 'o2');
  back += k.rect(892, 196, 120, 6, 'ab') + k.path('M900,202v48M1004,202v48', 'ln thick');
  back +=
    k.path('M900,150h104', 'ln thick') +
    k.path(
      'M910,150v14h6v-14M930,150v20M926,170h8M948,150l4,18M968,150v12c0,6 8,6 8,0v-12M990,150v18',
      'ln thick',
    );
  back += k.path('M942,196v-12h20v12z', 'as') + (p.kettle ? '' : k.path('M976,196c0,-12 16,-12 16,0z', 'ab'));
  if (p.kettle)
    back +=
      k.path('M974,196c-3,-18 25,-18 22,0z', 'hl') +
      k.path('M996,186l8,-7M978,181q7,-11 14,0', 'ln thick') +
      k.rect(978, 188, 9, 7, 'ay');
  back +=
    k.rect(900, 106, 150, 14, 'hl', 2) + k.path('M912,113c10,-5 16,5 26,0s16,5 26,0s18,4 30,0', 'ln thick');
  k.spot('on', 970, 190, 110, 70, '#ffcf8a', k.light.daylight > 0.8 ? 0.35 : 0.8);
  // the street door to the stairs
  back += k.rect(1120, 112, 76, 138, 'o2', 1);
  if (p.doorOpen)
    back += k.rect(1128, 120, 60, 130, 'dk') + k.path('M1140,250v-14h16v-14h16v-14h16', 'ln thick');
  else
    back +=
      k.rect(1128, 120, 60, 130, 'o3') +
      k.rect(1136, 130, 44, 46, 'gls', 1) +
      k.path('M1158,130v46M1136,153h44', 'ln') +
      k.circ(1134, 196, 2.4, 'ay');
  back +=
    k.rect(1270, 70, 200, 180, 'o1') +
    k.path('M1262,72L1370,40L1478,72z', 'o2') +
    [1300, 1390].map((x) => k.rect(x, 100, 36, 46, 'gls', 1)).join('') +
    k.rect(1344, 172, 42, 78, 'o3', 1);

  // ---- mid ----
  let mid = k.rect(862, 238, 226, 12, 'hl', 1) + k.line(862, 244, 1088, 244);
  if (p.doorOpen) mid += k.path('M1128,120l-22,10v124l22,-4z', 'o3') + k.circ(1111, 194, 2.2, 'ay');
  if (p.iron)
    mid += k.path('M1098,256c0,-12 8,-14 22,-13v13z', 'dk') + k.path('M1102,241q8,-8 16,0', 'ln thick');
  if (p.jar)
    mid +=
      k.path('M1204,256v-14c0,-2 2,-2 2,-4h9c0,2 2,2 2,4v14z', 'gls') +
      k.rect(1205.5, 247, 10, 8, 'ay', 1) +
      k.rect(1205, 235, 11, 3.5, 'dk', 1);
  if (p.queue)
    mid +=
      passer(800, 252, 0.98, -1, 'cap') +
      passer(830, 254, 0.94, -1, 'scarf') +
      passer(862, 252, 1.02, -1) +
      passer(892, 254, 0.96, -1, 'scarf') +
      passer(920, 253, 0.9, -1, 'child') +
      passer(948, 252, 1, -1, 'cap') +
      passer(980, 254, 0.97, -1);
  if (p.visitors)
    mid +=
      passer(1226, 254, 0.96, -1, 'scarf') +
      passer(1256, 254, 1, -1, 'cap') +
      passer(1280, 254, 1, -1, 'child');
  if (p.bike) mid += bicycle(k, spot === 0 ? 560 : 1094);
  // a nurse with her bag
  if (p.nurse)
    mid += `<g transform="translate(1034,252)">${k.path('M-6,-42L-8,0h-8M6,-42L6,0h-8', 'ln thick')}${k.path('M11,-100C17,-78 16,-60 15,-36Q0,-31 -14,-36C-15,-60 -15,-80 -10,-100Q0,-107 11,-100Z', 'hl')}<g class="cr"><ellipse cx="-1.500" cy="-115" rx="9.500" ry="11"/><path class="cr-hair" d="M8,-110c6,-18 -10,-24 -19,-13c6,-2 11,-1 13,4c1,6 0,12 6,9z"/></g>${k.path('M-8,-86l-22,16l-14,2', 'ln thick')}${k.rect(8, -44, 26, 18, 'ar', 2)}</g>`;

  const figures: FigureSpec[] = [];
  let you = { x: 740, y: 60 };
  let focus = 735;
  const pide = Math.round(Number(p.pide));
  if (spot === 0) {
    if (s.people.includes('riza'))
      figures.push({
        who: 'riza',
        x: 634,
        hold: pide === 9 ? undefined : 'tray',
        pose: { sF: 30, eF: 66, sB: 30, eB: 64 },
      });
    figures.push({
      who: 'halil',
      x: 744,
      flip: -1,
      mood: s.mood,
      hold: pide > 0 ? 'pide' : undefined,
      pose: p.ready ? { lean: 0, head: -6, sF: 8, eF: 78 } : { lean: 6, head: 24, sF: 14, eF: 84 },
    });
  } else {
    focus = spot === 2 ? 1130 : 965;
    if (s.people.includes('riza'))
      figures.push({
        who: 'riza',
        x: spot === 2 ? 1040 : 1058,
        flip: spot === 2 ? 1 : -1,
        pose: { lean: 6, head: 10, sF: 26, eF: 30 },
      });
    if (s.people.includes('osman') && !p.guest)
      figures.push({ who: 'osman', x: 1052, flip: -1, pose: { sF: 12, eF: 34, head: 2 } });
    if (p.guest)
      figures.push({
        who: 'osman',
        x: 1026,
        y: 250,
        flip: -1,
        stance: 'sit',
        seat: 52,
        pose: { lean: 10, hF: 98, kF: 60, hB: 92, kB: 54, sF: 34, eF: 40 },
      });
    if (p.seated) {
      figures.push({
        who: 'halil',
        x: 948,
        y: 250,
        stance: 'sit',
        seat: 52,
        mood: s.mood,
        hold: p.ready ? 'jacket' : undefined,
        pose: p.ready
          ? { lean: 6, head: -2, hF: 98, kF: 58, hB: 92, kB: 52, sF: 30, eF: 62 }
          : { lean: 20, head: 26, hF: 98, kF: 58, hB: 92, kB: 52, sF: 34, eF: 26, sB: 28, eB: 20 },
      });
      you = { x: 962, y: 108 };
    } else if (spot === 2) {
      figures.push({
        who: 'halil',
        x: 1088,
        mood: s.mood,
        pose: p.ready
          ? { head: -4, ...rear(reach({ x: 1088, lean: 2 }, 1070, 190)), sF: 46, eF: 14 }
          : { lean: 5, head: 16 },
      });
      you = { x: 1088, y: 60 };
      if (s.people.includes('hacer'))
        figures.push({ who: 'hacer', x: 1180, flip: -1, pose: { sF: 18, eF: 70, sB: 12, eB: 62 } });
    } else {
      const x = 940;
      figures.push({
        who: 'halil',
        x,
        flip: p.ready ? 1 : -1,
        mood: s.mood,
        hold: p.envelope ? 'envelope' : undefined,
        pose: p.ready
          ? { lean: 0, head: -6, sF: p.envelope ? 34 : 12, eF: p.envelope ? 56 : 30 }
          : { lean: 8, head: 18, ...front(reach({ x, flip: -1, lean: 8 }, 922, 184)) },
      });
      you = { x, y: 60 };
    }
  }
  return {
    palette: { wallTop: '#8d8671', wallLow: '#a08f72', floor: '#6b6355' },
    back,
    mid,
    figures,
    pencil:
      spot === 0
        ? k.scribble(560, 238, 110, 5)
        : p.seated
          ? k.scribble(732, 238, 120, 6)
          : k.scribble(896, 226, 130, 6),
    you,
    focus,
    rim: 1,
  };
}

export function drawGate(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const spot = Math.round(Number(p.spot));
  const crowd = Math.round(Number(p.crowd));
  const night = k.light.daylight < 0.3;
  let back = k.sky(0, 0, 1600, FLOOR) + k.town(0, 1600, 150, 8, 1.3);
  k.wash(800, 60, 760, 60, k.light.skyLow, 0.3);
  k.wash(800, 280, 780, 18, '#a8977a', 0.25);
  k.spot('day', 800, 150, 900, 170, '#ffffff', 0.95, 0.4);
  // the mosque behind its wall: one dome, one minaret
  back +=
    k.path('M560,150V120a88,74 0 0 1 176,0V150z', 'o2') +
    k.path('M648,46v-13M644,30a5,5 0 1 0 8,0a4,4 0 1 1 -8,0', 'ln') +
    k.path(
      'M584,150v-16a10,12 0 0 1 20,0v16M638,150v-16a10,12 0 0 1 20,0v16M692,150v-16a10,12 0 0 1 20,0v16',
      night ? 'gl' : 'gls',
    ) +
    k.path('M764,150V48h-4v-7h4L772,8l8,33h4v7h-4V150z', 'o1');
  if (night) {
    k.spot('on', 648, 120, 130, 70, '#ffd9a0', 0.7);
    k.spot('on', 772, 60, 40, 70, '#ffd9a0', 0.5);
    back += k.rect(758, 40, 28, 3, 'gl');
  }
  // the courtyard wall, the gate, the side gate
  back +=
    k.rect(0, 150, 700, 100, 'o1') +
    k.rect(806, 150, 794, 100, 'o1') +
    k.rect(0, 144, 700, 8, 'o2') +
    k.rect(806, 144, 794, 8, 'o2');
  back += k.path('M690,250V128h124V250h-18v-62a44,46 0 0 0 -88,0v62z', 'o2') + k.rect(684, 120, 136, 9, 'o3');
  back +=
    k.path('M708,250v-62a44,46 0 0 1 88,0v62z', night ? 'gl' : 'hl') +
    k.path('M752,142v108M708,206h88', 'ln faint');
  if (night) k.spot('on', 752, 210, 120, 90, '#ffd08a', 0.9);
  back += k.rect(508, 178, 46, 72, 'o3', 1) + k.path('M519,182v66M531,182v66M543,182v66', 'ln');
  back += k.rect(0, FLOOR, 1600, 50, 'fl') + k.line(0, FLOOR, 1600, FLOOR, 'ln skirting');
  // four lamps along the wall
  for (const x of [600, 668, 846, 1080]) {
    back +=
      k.path(`M${x},150v-22M${x - 5},128h10l-2,-11h-6z`, 'ln thick') +
      (night ? k.circ(x, 122, 4.5, 'gl') : k.circ(x, 122, 4.5, 'hl'));
    if (night) k.spot('on', x, 150, 80, 90, '#ffcf8a', 0.65);
  }
  back += k.rect(900, 222, 90, 6, 'ab', 1) + k.path('M912,228v22M978,228v22', 'ln thick');
  let mid = plane(k, 946);
  const people: [number, number, 1 | -1, 'cap' | 'scarf' | 'bare' | 'child'][] =
    crowd >= 2
      ? [
          [600, 0.94, -1, 'cap'],
          [628, 0.9, 1, 'scarf'],
          [662, 0.96, -1, 'bare'],
          [694, 0.92, 1, 'cap'],
          [726, 0.96, 1, 'scarf'],
          [752, 0.9, 1, 'child'],
          [782, 0.98, 1, 'cap'],
          [1010, 0.96, 1, 'scarf'],
          [1040, 0.94, 1, 'bare'],
          [1074, 0.98, -1, 'cap'],
          [1106, 0.9, 1, 'child'],
          [1136, 0.95, 1, 'scarf'],
          [548, 0.95, -1, 'scarf'],
          [516, 0.95, -1, 'bare'],
          [1170, 0.95, 1, 'cap'],
        ]
      : crowd === 1
        ? [
            [720, 0.95, 1, 'cap'],
            [748, 0.92, 1, 'scarf'],
            [626, 0.95, -1, 'bare'],
            [1066, 0.95, 1, 'cap'],
            [1098, 0.92, 1, 'scarf'],
          ]
        : [];
  for (const [x, size, flip, kind] of people)
    mid += passer(x, 252, size, flip, p.men && kind === 'scarf' ? 'cap' : kind);
  if (p.bike) mid += bicycle(k, 1030);

  const figures: FigureSpec[] = [];
  let x = 812;
  if (spot === 1) x = 898;
  if (spot === 2) x = 850;
  if (s.people.includes('osman'))
    figures.push({ who: 'osman', x: 886, flip: -1, pose: { sF: 34, eF: 50, head: 2 } });
  if (s.people.includes('riza'))
    figures.push(
      spot === 1
        ? { who: 'riza', x: 1016, flip: -1, pose: { sF: 60, eF: 70, head: -4 } }
        : { who: 'riza', x: 800, pose: { hF: 16, hB: -14, kB: 14 } },
    );
  figures.push({
    who: 'halil',
    x,
    flip: spot === 0 && !p.ready ? -1 : 1,
    mood: s.mood,
    pose:
      spot === 2
        ? { hF: 18, kF: 4, hB: -16, kB: 16, sF: -10, eF: 14, sB: 14, eB: 14, head: -2 }
        : spot === 1
          ? { lean: 0, head: -4, sF: -18, eF: 34, sB: -18, eB: 34 }
          : p.ready
            ? { lean: 0, head: -6, sF: 10, eF: 24 }
            : { lean: 5, head: 10, sF: 4, eF: 12 },
  });
  return {
    palette: { wallTop: '#7f7c72', wallLow: '#958871', floor: '#5f594e' },
    back,
    mid,
    figures,
    pencil: k.scribble(828, 204, 70, 6),
    you: { x, y: 60 },
    focus: spot === 1 ? 900 : 830,
    rim: -1,
  };
}

export function drawGrave(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  let back = k.sky(0, 0, 1600, FLOOR) + k.town(0, 1600, 168, 4, 1.1);
  k.wash(800, 60, 760, 70, k.light.skyLow, 0.35);
  k.wash(800, 230, 760, 40, '#8f9f62', 0.3);
  k.spot('day', 800, 150, 900, 170, '#ffffff', 0.95, 0.4);
  back += k.path('M0,190Q300,164 620,182T1200,172T1600,186V300H0z', 'am');
  // cypresses
  for (const [x, h] of [
    [420, 120],
    [452, 96],
    [1150, 130],
    [1188, 104],
    [1010, 84],
  ] as const)
    back += k.path(
      `M${x},186c-14,-12 -12,-${Math.round(h * 0.6)} 0,-${h}c12,${Math.round(h * 0.4)} 14,${h - 12} 0,${h}z`,
      'am',
    );
  const stone = (x: number, y: number, w: number, h: number) =>
    k.path(`M${x},${y}v-${h}q${w / 2},-${Math.round(w * 0.45)} ${w},0v${h}z`, 'hl') +
    k.hatch(`M${x},${y}v-${h}h${w * 0.35}v${h}z`);
  for (const [x, y, w, h] of [
    [560, 200, 16, 22],
    [604, 198, 15, 20],
    [650, 200, 16, 24],
    [980, 196, 15, 20],
    [1060, 198, 16, 24],
    [1100, 200, 15, 20],
    [700, 197, 14, 20],
  ] as const)
    back += stone(x, y, w, h);
  let mid = k.path('M0,232Q500,222 900,232T1600,230V300H0z', 'am');
  if (p.families)
    mid +=
      passer(586, 214, 0.56, 1, 'scarf') +
      passer(606, 214, 0.56, -1, 'cap') +
      passer(622, 214, 0.5, -1, 'child') +
      passer(1082, 212, 0.56, -1) +
      passer(1106, 212, 0.54, 1, 'scarf');
  if (p.boy)
    mid += passer(560, 256, 0.98, 1, 'child') + k.path('M572,256v-14h12v14zM586,256v-14h12v14z', 'as');
  // her stone, seen from behind, with its border of grass; the next one along
  mid +=
    k.path('M838,256v-72q22,-18 44,0v72z', 'hl') +
    k.hatch('M838,256v-72q8,-9 14,-11v83z', true) +
    k.path('M882,250h96v8h-96z', 'hl') +
    k.path(
      'M894,249c2,-8 4,-8 5,0M914,249c2,-10 5,-9 6,0M936,249c2,-8 4,-8 5,0M956,249c2,-10 5,-9 6,0',
      'ln',
    );
  mid += k.path('M1040,254v-62q20,-16 40,0v62z', 'hl');
  // the water can
  mid += k.path('M740,258v-26h22v26z', 'as') + k.path('M744,232q7,-10 14,0M762,240l13,-9', 'ln thick');
  const figures: FigureSpec[] = [];
  if (p.cloth) mid += `<g transform="translate(1014,256)">${passer(0, 0, 0.98, -1, 'scarf')}</g>`;
  const x = p.atStone ? 800 : 690;
  const at = { x, lean: 12 };
  figures.push({
    who: 'halil',
    x,
    y: 256,
    flip: p.atStone || p.ready ? 1 : -1,
    mood: s.mood,
    hold: p.atStone ? (p.wipe ? 'cloth' : undefined) : p.ready ? 'jacket' : undefined,
    pose: p.atStone
      ? { lean: 12, head: 16, ...front(reach(at, 838, 168)) }
      : p.ready
        ? { lean: 2, head: 2, sF: 18, eF: 70 }
        : { lean: 4, head: 18, sF: -14, eF: 30, sB: -14, eB: 30 },
  });
  return {
    palette: { wallTop: '#7c8a78', wallLow: '#8c9272', floor: '#5f6a48' },
    back,
    mid,
    figures,
    pencil: k.scribble(880, 270, 120, 5),
    you: { x, y: 64 },
    focus: 800,
    rim: 1,
  };
}
