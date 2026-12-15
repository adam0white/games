/** The depot floor: the delivery board, her desk, the roller door with a van outside, and the clock Murat
 * looks at. */

import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { num as n } from './kit.ts';
import { motes } from './place-flat.ts';
import type { Resolved } from './render.ts';

export const FG_WORK = {
  crates:
    '<path class="fg" d="M-20,300V214c0,-4 3,-7 7,-7H-10V168c0,-4 3,-7 7,-7H24c4,0 7,3 7,7v39h8c4,0 7,3 7,7V300z"/><path class="fg-line" d="M-20,254H46M10,207V300"/>',
  rack: '<path class="fg" d="M-64,300V226c0,-4 3,-7 7,-7h22v-34c0,-4 3,-7 7,-7H30V300z"/><path class="fg-line" d="M-64,262H30M-20,219V300"/>',
};

/** A box van seen from behind. */
export function vanRear(k: Kit, x: number, base: number, s = 1): string {
  const w = 150 * s;
  const h = 96 * s;
  const y = base - h - 8 * s;
  return (
    k.rect(x + 14 * s, base - 22 * s, 20 * s, 22 * s, 'dk', 4) +
    k.rect(x + w - 34 * s, base - 22 * s, 20 * s, 22 * s, 'dk', 4) +
    k.rect(x, y, w, h, 'hl', 6 * s) +
    k.line(x + w / 2, y + 4, x + w / 2, y + h - 2) +
    k.rect(x + 12 * s, y + 12 * s, w / 2 - 22 * s, 26 * s, 'gls', 3) +
    k.rect(x + w / 2 + 10 * s, y + 12 * s, w / 2 - 22 * s, 26 * s, 'gls', 3) +
    k.rect(x, y + 52 * s, w, 9 * s, 'ar') +
    k.rect(x - 3 * s, base - 16 * s, w + 6 * s, 9 * s, 'o3', 3) +
    k.rect(x + 8 * s, base - 30 * s, 12 * s, 7 * s, 'ar', 2) +
    k.rect(x + w - 20 * s, base - 30 * s, 12 * s, 7 * s, 'ar', 2) +
    k.line(x + w / 2 - 6 * s, y + 66 * s, x + w / 2 - 6 * s, y + 78 * s, 'ln thick') +
    k.line(x + w / 2 + 6 * s, y + 66 * s, x + w / 2 + 6 * s, y + 78 * s, 'ln thick')
  );
}

export function parcel(
  k: Kit,
  x: number,
  y: number,
  w: number,
  h: number,
  cls = 'o2',
  label = false,
): string {
  return (
    k.rect(x, y, w, h, cls, 1) +
    k.line(x + w * 0.46, y, x + w * 0.46, y + h, 'ln tape') +
    (label ? k.rect(x + w * 0.58, y + h * 0.3, w * 0.28, h * 0.34, 'hl') : '')
  );
}

export function clock(k: Kit, cx: number, cy: number, r: number, minute: number): string {
  const ha = ((minute % 720) / 720) * Math.PI * 2;
  const ma = ((minute % 60) / 60) * Math.PI * 2;
  let ticks = '';
  for (let i = 0; i < 12; i += 3) {
    const a = (i / 12) * Math.PI * 2;
    ticks += `M${n(cx + Math.sin(a) * r * 0.78)},${n(cy - Math.cos(a) * r * 0.78)}L${n(cx + Math.sin(a) * r * 0.92)},${n(cy - Math.cos(a) * r * 0.92)}`;
  }
  return (
    k.circ(cx, cy, r, 'hl clockface') +
    k.path(ticks, 'ln') +
    k.path(
      `M${n(cx)},${n(cy)}L${n(cx + Math.sin(ha) * r * 0.5)},${n(cy - Math.cos(ha) * r * 0.5)}`,
      'ln hand',
    ) +
    k.path(
      `M${n(cx)},${n(cy)}L${n(cx + Math.sin(ma) * r * 0.78)},${n(cy - Math.cos(ma) * r * 0.78)}`,
      'ln hand thin',
    )
  );
}

export function kettle(k: Kit, x: number, y: number): string {
  return (
    k.path(`M${x - 12},${y}c-3,-10 -2,-21 5,-23h14c7,2 8,13 5,23z`, 'o3') +
    k.path(`M${x - 10},${y - 14}l-9,-5M${x + 12},${y - 18}c9,-2 11,10 2,13`, 'ln thick') +
    k.ell(x, y - 23, 6, 1.6, 'dk')
  );
}

export function drawDepot(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const ece = s.people.includes('ece');
  const murat = s.people.includes('murat');

  let back = k.room();
  back +=
    k.wash(800, 120, 420, 100, '#9fb0a8', 0.16) +
    k.wash(1340, 150, 240, 90, '#b8a888', 0.14) +
    k.wash(800, 278, 780, 18, '#8d9590', 0.22);
  back += k.line(0, 40, 1600, 40, 'ln beam') + k.line(0, 46, 1600, 46, 'ln beam');
  // the roller door and the yard outside
  const clip = k.next('door');
  back += `<clipPath id="${clip}"><rect x="252" y="84" width="286" height="166"/></clipPath><g clip-path="url(#${clip})">${k.sky(252, 84, 286, 150)}${k.skyline(240, 320, 226, 4, 0.8)}${k.rect(252, 226, 286, 24, 'o1 road')}${p.van ? vanRear(k, 318, 250, 0.96) : ''}</g>`;
  back +=
    k.rect(246, 58, 298, 26, 'o2', 2) +
    k.path('M250,65H540M250,72H540M250,79H540', 'ln') +
    k.rect(244, 58, 8, 192, 'o3') +
    k.rect(538, 58, 8, 192, 'o3');
  k.spot('day', 395, 165, 190, 130, '#f4f6ea', 0.95);
  k.spot('day', 450, 268, 240, 30, '#fff3d6', 0.7);
  k.spot('on', 395, 160, 120, 90, k.light.skyLow, 0.3 * (1 - k.light.daylight));
  // parcel cage on the far left
  let cage = '';
  for (let x = 96; x <= 226; x += 13) cage += `M${x},150V250`;
  back +=
    parcel(k, 110, 214, 50, 36, 'o1', true) +
    parcel(k, 164, 222, 44, 28, 'o1') +
    parcel(k, 120, 186, 40, 28, 'o1') +
    k.path(`${cage}M96,150H226M96,200H226`, 'ln cage');
  // the delivery board
  back += k.rect(650, 48, 202, 124, 'o3', 2) + k.rect(656, 54, 190, 112, 'hl board');
  const red = Math.round(Number(p.boardRed) * 24);
  for (let i = 0; i < 24; i++) {
    const x = 665 + (i % 6) * 29.5;
    const y = 70 + Math.floor(i / 6) * 23;
    const late = (i * 7 + 3) % 24 < red;
    back +=
      k.rect(
        x,
        y,
        24,
        16,
        late ? 'ar slip' : i % 5 === 0 ? 'am slip' : i % 7 === 3 ? 'ay slip' : 'o1 slip',
        1,
      ) +
      k.line(x + 4, y + 6, x + 18, y + 6, 'ln faint') +
      k.line(x + 4, y + 10, x + 13, y + 10, 'ln faint');
  }
  back += k.path('M665,62H694M724,62H754M784,62H814', 'ln thick');
  back += clock(k, 962, 66, 16, s.minute);
  // racks on the right
  let rack = '';
  for (const x of [1170, 1290, 1410, 1530]) rack += `M${x},62V250`;
  back += k.path(`${rack}M1170,110H1530M1170,160H1530M1170,206H1530`, 'ln thick rack');
  back +=
    parcel(k, 1182, 84, 46, 26, 'o1', true) +
    parcel(k, 1236, 76, 40, 34, 'o1') +
    parcel(k, 1302, 88, 60, 22, 'o1') +
    parcel(k, 1424, 80, 44, 30, 'o1', true) +
    parcel(k, 1184, 132, 56, 28, 'o1') +
    parcel(k, 1300, 126, 36, 34, 'o1', true) +
    parcel(k, 1346, 138, 48, 22, 'o1') +
    parcel(k, 1420, 130, 70, 30, 'o1') +
    parcel(k, 1190, 176, 40, 30, 'o1') +
    parcel(k, 1304, 180, 70, 26, 'o1', true) +
    parcel(k, 1430, 172, 50, 34, 'o1') +
    parcel(k, 1186, 220, 70, 30, 'o1') +
    parcel(k, 1306, 214, 44, 36, 'o1') +
    parcel(k, 1420, 222, 80, 28, 'o1', true);
  // strip lights
  let liveA = '';
  for (const x of [430, 800, 1170]) {
    back += k.path(`M${x - 44},10V22M${x + 44},10V22`, 'ln') + k.rect(x - 60, 22, 120, 6, 'gl strip', 3);
    k.spot('on', x, 112, 250, 170, '#f1f4dc', 0.5 + 0.25 * (1 - k.light.daylight));
  }
  liveA += `<g transform="translate(620,30)">${k.line(0, -20, 0, 0, 'ln thick')}<g class="fan">${k.ell(-30, 2, 30, 4, 'o3')}${k.ell(30, 2, 30, 4, 'o3')}</g>${k.circ(0, 2, 5, 'dk')}</g>`;

  let mid = '';
  // parcels waiting by the door
  mid +=
    k.hatch('M556,240H650V250H556z') +
    parcel(k, 558, 208, 52, 42, 'o2', true) +
    parcel(k, 612, 222, 40, 28, 'o2') +
    parcel(k, 566, 180, 40, 28, 'o2') +
    parcel(k, 614, 200, 32, 22, 'o2', true);
  // the cabinet with the kettle
  mid +=
    k.rect(1104, 196, 52, 54, 'o2', 2) +
    k.line(1108, 222, 1152, 222) +
    kettle(k, 1128, 196) +
    k.path('M1144,186c0,3 1,3 1,5s-1,2 -1,5h7c0,-3 -1,-3 -1,-5s1,-2 1,-5z', 'tea');
  let liveB = k.steam(1120, 172, 0.9) + motes(k, 850);

  // her desk, in front of whoever stands behind it
  let front =
    k.hatch('M926,240H1072V250H926z') +
    k.rect(922, 210, 152, 40, 'o3', 1) +
    k.rect(914, 203, 168, 8, 'hl', 2) +
    k.line(998, 214, 998, 246);
  front +=
    k.rect(1034, 168, 44, 29, 'dk', 3) +
    k.rect(1037, 171, 38, 23, 'gl gl-screen', 1) +
    k.path('M1056,197v6M1046,203h20', 'ln thick') +
    k.rect(922, 196, 26, 7, 'hl', 1) +
    k.rect(925, 192, 22, 5, 'ay', 1);
  if (p.tea)
    front +=
      k.path('M956,188c0,4 1.5,4 1.5,7s-1.5,3 -1.5,7h10c0,-4 -1.5,-4 -1.5,-7s1.5,-3 1.5,-7z', 'tea') +
      k.line(952, 203, 970, 203);
  let liveC = '';
  if (p.scanner) {
    front += k.path('M978,203l3,-10h14l5,-7h7v6h-4l-4,11z', 'dk');
    liveC += k.circ(1004, 189, 1.8, 'gl blink') + k.circ(1004, 189, 5, 'halo-red blink');
  }
  k.spot('on', 1056, 180, 46, 40, '#cfe6ff', 0.5);

  const figures: FigureSpec[] = [];
  const faceLeft = ece || !murat;
  if (murat)
    figures.push({
      who: 'murat',
      x: 1022,
      flip: -1,
      hold: p.tea ? 'pen' : 'tea',
      loop: p.tea ? undefined : 'sip',
      pose: { sF: 34, eF: 88, head: -4 },
    });
  if (ece)
    figures.push({
      who: 'ece',
      x: 738,
      hold: p.sheet ? 'sheet' : undefined,
      pose: p.sheet ? { sF: 36, eF: 80, head: 8 } : { sF: 14, eF: 30 },
    });
  figures.push({
    who: 'dilan',
    x: ece ? 872 : 880,
    flip: faceLeft ? -1 : 1,
    mood: s.mood,
    hold: !ece && !murat && p.scanner ? 'scanner' : undefined,
    pose: !ece && !murat ? { head: -10 } : undefined,
  });
  liveB += '';
  if (!p.scanner) liveC += '';

  return {
    palette: { wallTop: '#4c626e', wallLow: '#5d6a66', floor: '#3b4448' },
    back,
    liveA,
    mid,
    liveB,
    figures,
    front,
    liveC,
    pencil: k.scribble(666, 120, 170, 10),
    you: { x: faceLeft ? 860 : 896, y: 62 },
    focus: ece && murat ? 880 : ece ? 800 : murat ? 940 : 830,
    rim: -1,
    fgLeft: k.ink ? '' : FG_WORK.crates,
    fgRight: k.ink ? '' : FG_WORK.rack,
  };
}
