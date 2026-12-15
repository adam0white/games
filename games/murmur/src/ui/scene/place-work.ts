/** The canteen at lunchtime and the loading dock outside. */
import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { clock, FG_WORK, parcel } from './place-depot.ts';
import { FG, motes } from './place-flat.ts';
import type { Resolved } from './render.ts';

function glass(k: Kit, x: number, y: number): string {
  return k.path(`M${x},${y - 12}c0,3 1.2,3 1.2,6s-1.2,2 -1.2,6h8c0,-4 -1.2,-3 -1.2,-6s1.2,-3 1.2,-6z`, 'tea');
}
function tray(k: Kit, x: number, y: number): string {
  return k.rect(x, y - 3, 44, 3, 'o3', 1.5) + k.ell(x + 15, y - 4.5, 10, 2.2, 'hl') + glass(k, x + 31, y - 3);
}
function fan(k: Kit, x: number): string {
  return `<g transform="translate(${x},30)">${k.line(0, -30, 0, 0, 'ln thick')}<g class="fan">${k.ell(-32, 2, 32, 4, 'o3')}${k.ell(32, 2, 32, 4, 'o3')}</g>${k.circ(0, 2, 5, 'dk')}</g>`;
}

export function drawCanteen(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const murat = s.people.includes('murat');
  const ece = s.people.includes('ece');

  let back = k.room(true, '#c2b27c');
  k.wash(800, 280, 780, 16, '#9a8c6a', 0.22);
  // half-height tiles round the room
  let tiles = '';
  for (let x = 0; x <= 1600; x += 40) tiles += `M${x},176V250`;
  back += k.path(`${tiles}M0,176H1600M0,213H1600`, 'ln tile') + k.line(0, 176, 1600, 176, 'ln');
  back += k.window(360, 58, 190, 100, { seed: 9, panes: 3 });
  // noticeboard, clock, menu board
  back +=
    k.rect(596, 72, 88, 60, 'ab', 2) +
    k.rect(604, 80, 22, 28, 'hl') +
    k.rect(632, 84, 20, 18, 'ay') +
    k.rect(656, 78, 20, 30, 'hl') +
    k.rect(612, 112, 30, 14, 'as') +
    clock(k, 742, 84, 15, s.minute);
  back +=
    k.rect(1336, 64, 96, 70, 'dk', 3) + k.path('M1348,80h60M1348,92h44M1348,104h66M1348,116h38', 'ln chalk');
  // the serving hatch with the tea urn
  back +=
    k.rect(1000, 66, 300, 96, 'dk', 3) +
    k.rect(1008, 74, 284, 80, 'o1') +
    k.rect(992, 162, 316, 9, 'hl', 2) +
    k.rect(1000, 171, 300, 79, 'o2');
  back +=
    k.rect(1028, 106, 44, 56, 'hl', 6) +
    k.rect(1034, 98, 32, 10, 'o3', 3) +
    k.path('M1050,150v8h10', 'ln thick') +
    k.circ(1050, 148, 2.5, 'dk') +
    k.rect(1022, 160, 56, 4, 'o3', 1);
  for (let i = 0; i < 6; i++) back += glass(k, 1104 + i * 13, 162);
  back +=
    k.rect(1196, 150, 70, 4, 'o3', 1) + k.rect(1200, 145, 62, 4, 'o3', 1) + k.rect(1198, 140, 66, 4, 'o3', 1);
  k.spot('on', 1150, 110, 200, 90, '#ffdca0', 0.75);
  // a far table under the window
  back += k.rect(330, 204, 250, 5, 'o1', 2) + k.path('M350,209V250M560,209V250', 'ln');
  if (p.crowd)
    back +=
      k.bystander(392, 204, 1, 1) +
      k.bystander(452, 204, 0.95, -1) +
      k.bystander(528, 204, 1.02, -1) +
      k.bystander(1392, 206, 1, 1) +
      k.bystander(1462, 206, 0.96, -1);
  back +=
    k.rect(1350, 206, 170, 5, 'o1', 2) +
    k.path('M1366,211V250M1504,211V250', 'ln') +
    tray(k, 420, 204) +
    tray(k, 1400, 206);
  for (const x of [520, 860, 1200]) {
    back += k.path(`M${x - 40},10V20M${x + 40},10V20`, 'ln') + k.rect(x - 56, 20, 112, 6, 'gl strip', 3);
    k.spot('on', x, 120, 280, 180, '#ffedc4', 0.62 + 0.2 * (1 - k.light.daylight));
  }
  const liveA = fan(k, 690) + fan(k, 1030);

  // her table: she sits at the near end
  let mid = k.rect(716, 214, 46, 6, 'o3', 2) + k.path('M722,220V250M756,220V250', 'ln thick');
  let front =
    k.hatch('M770,240H990V250H770z') +
    k.rect(760, 196, 240, 7, 'hl', 2) +
    k.path('M774,203V250M986,203V250', 'ln thick') +
    k.line(774, 232, 986, 232);
  front +=
    tray(k, 782, 196) +
    k.rect(862, 190, 12, 6, 'ay', 1) +
    k.rect(858, 193, 20, 3, 'o3', 1) +
    glass(k, 900, 196);
  if (ece) mid += k.rect(1002, 214, 46, 6, 'o3', 2) + k.path('M1008,220V250M1042,220V250', 'ln thick');
  let liveB = motes(k, 820);
  if (p.steam) liveB += k.steam(1050, 96, 1.1);

  const figures: FigureSpec[] = [];
  if (murat)
    figures.push({
      who: 'murat',
      x: 948,
      flip: -1,
      loop: 'wave',
      pose: { sF: 74, eF: 66, sB: -30, eB: 70, lean: -4, head: -8 },
    });
  if (ece)
    figures.push({
      who: 'ece',
      x: 1030,
      flip: -1,
      stance: 'sit',
      seat: 36,
      loop: 'wave',
      pose: { sF: 96, eF: 70 },
    });
  figures.push({ who: 'dilan', x: 734, stance: 'sit', seat: 36, mood: s.mood, pose: { sF: 34, eF: 70 } });

  return {
    palette: { wallTop: '#8d8a62', wallLow: '#a08a5c', floor: '#5b4f40' },
    back,
    liveA,
    mid,
    liveB,
    figures,
    front,
    pencil: k.scribble(804, 190, 150, 7),
    you: { x: 752, y: 96 },
    focus: 850,
    rim: 1,
    fgLeft: k.ink ? '' : FG.chair,
    fgRight: '',
  };
}

/** A box van from the side, nose to the left. */
function vanSide(k: Kit, x: number, base: number): string {
  return (
    k.path(`M${x},${base - 18}v-34c0,-8 6,-12 12,-14l18,-24c3,-4 7,-6 12,-6h34v78z`, 'hl') +
    k.path(`M${x + 34},${base - 68}l12,-16h24v16z`, 'gls') +
    k.rect(x + 76, base - 104, 196, 86, 'hl', 4) +
    k.rect(x + 76, base - 60, 196, 10, 'ar') +
    k.line(x + 76, base - 96, x + 76, base - 22) +
    k.rect(x - 4, base - 22, 280, 6, 'o3', 2) +
    k.circ(x + 46, base - 14, 14, 'dk') +
    k.circ(x + 46, base - 14, 5, 'o1') +
    k.circ(x + 222, base - 14, 14, 'dk') +
    k.circ(x + 222, base - 14, 5, 'o1') +
    k.rect(x + 2, base - 44, 6, 8, 'ay', 2)
  );
}

export function drawYard(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const L = k.light;
  // open air: sky, the city, a strip of sea
  let back =
    k.sky(0, 0, 1600, 200) +
    k.skyline(0, 920, 198, 6, 1.15) +
    k.rect(0, 198, 940, 12, 'sea') +
    k.path('M150,200h34l-5,6h-24zM160,200v-6h14v6', 'o1') +
    k.rect(0, 208, 1600, 42, 'o1 road');
  k.wash(500, 110, 520, 100, L.skyLow, 0.35 + 0.2 * (1 - L.daylight));
  k.wash(800, 280, 780, 16, '#8d9088', 0.25);
  k.spot('day', 640, 120, 1100, 280, '#ffffff', 1, 0.22);
  k.spot('day', 760, 262, 760, 40, '#fff6dc', 0.7, 0.4);
  k.spot('on', 500, 150, 520, 120, L.skyLow, 0.45 * (1 - L.daylight));
  // fence on the left, lamp post
  let fence = '';
  for (let x = 0; x <= 300; x += 15) fence += `M${x},168L${x + 30},250M${x + 30},168L${x},250`;
  back +=
    k.path(fence, 'ln cage') + k.path('M0,166H300M0,250H300M100,160V250M200,160V250M300,160V250', 'ln thick');
  back +=
    k.line(286, 250, 286, 70, 'ln thick') +
    k.path('M286,70q0,-10 22,-10', 'ln thick') +
    k.lampShade(312, 66, 22, { rx: 170, ry: 150, dy: 90 });
  // the depot wall with its door, and the dock in front of it
  back +=
    k.rect(900, 20, 700, 190, 'o2') +
    k.rect(900, 64, 700, 10, 'ar') +
    k.rect(1010, 104, 190, 106, 'o3', 2) +
    k.hatch('M1010,104h190v106h-190z', true) +
    k.path('M1010,112H1200M1010,120H1200', 'ln') +
    k.rect(1290, 110, 70, 100, 'o3', 1) +
    k.circ(1350, 162, 2.5, 'dk');
  back += k.rect(1250, 84, 16, 8, 'gl', 2);
  k.spot('lamp', 1105, 170, 190, 120, '#ffc98a', 0.8);
  k.spot('lamp', 1258, 130, 120, 110, '#ffc98a', 0.7);
  let mid =
    k.rect(640, 210, 960, 40, 'o2') +
    k.rect(636, 204, 968, 7, 'hl', 1) +
    k.hatch('M640,212H1600V250H640z') +
    k.rect(700, 218, 10, 26, 'dk', 2) +
    k.rect(960, 218, 10, 26, 'dk', 2) +
    k.rect(1240, 218, 10, 26, 'dk', 2);
  mid +=
    parcel(k, 1380, 160, 60, 44, 'o2', true) +
    parcel(k, 1444, 172, 48, 32, 'o2') +
    parcel(k, 1392, 128, 44, 32, 'o2');

  if (p.van) mid += vanSide(k, 340, 250);
  // lunch beside her
  mid +=
    k.rect(828, 194, 26, 10, 'ay', 2) +
    k.line(828, 198, 854, 198) +
    k.rect(862, 184, 8, 20, 'as', 3) +
    k.rect(864, 180, 4, 4, 'dk');
  let liveA = '';
  if (p.gulls) {
    liveA += `<g class="gull-fly"><path class="gull" d="M420,70q6,-7 12,0q6,-7 12,0"/></g><g class="gull-fly" style="animation-delay:-11s"><path class="gull" d="M300,104q5,-6 10,0q5,-6 10,0"/></g>`;
    mid +=
      k.path('M664,198c-2,-8 2,-12 8,-12c5,0 8,3 7,7l5,3l-6,0c-2,3 -6,4 -14,2z', 'hl') +
      k.line(672, 198, 672, 204);
  }
  const figures: FigureSpec[] = [
    {
      who: 'dilan',
      x: 796,
      flip: -1,
      stance: 'sit',
      seat: 32,
      mood: s.mood,
      hold: p.phoneLit ? 'phone-lit' : 'phone',
      pose: { sF: 40, eF: 92, head: 12, hF: 84, kF: 78, hB: 80, kB: 70 },
    },
  ];
  if (p.phoneLit) k.spot('on', 770, 150, 50, 46, '#bcd4ff', 0.6);

  return {
    palette: { wallTop: '#7c858c', wallLow: '#8b8a84', floor: '#4e4d4b' },
    back,
    liveA,
    mid,
    figures,
    pencil: k.scribble(430, 172, 170, 9),
    you: { x: 780, y: 98 },
    focus: 700,
    rim: -1,
    fgLeft: k.ink ? '' : FG_WORK.crates,
    fgRight: '',
  };
}
