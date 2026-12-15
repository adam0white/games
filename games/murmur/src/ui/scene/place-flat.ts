/** Dilan's flat: one room drawn once. `bed`, `home` and `phone` rest the view on different parts of it, so the
 * unfinished shelf is in the corner of every morning and the gym bag stays by the door. */
import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { FLOOR } from './kit.ts';
import type { Resolved } from './render.ts';

export const FG = {
  plant:
    '<path class="fg" d="M-10,300V236c14,-6 34,-6 46,2V300zM14,238C4,196 -6,170 -16,150C8,166 22,196 22,236zM20,238C30,190 46,166 70,152C56,182 40,206 30,238zM16,238C16,200 26,168 38,128C40,170 34,206 26,238z"/>',
  chair: '<path class="fg" d="M-24,300V170c0,-12 9,-20 21,-20h30c12,0 21,8 21,20V300h-11V232H-13V300z"/>',
};

export function drawFlat(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const lampOn = k.light.lamp > 0.3;
  const inBed = s.place === 'bed';
  const lying = inBed && (!!p.alarm || !!p.asleep);
  const shelf = Math.round(Number(p.shelf));

  // ---- back: wall, windows, what stands against the wall ----
  let back = k.room();
  back +=
    k.wash(470, 140, 330, 100, '#b9a57e', 0.14) +
    k.wash(1060, 150, 300, 90, '#c2a27c', 0.13) +
    k.wash(800, 276, 760, 20, '#a58a63', 0.2);
  if (!k.ink) for (let x = 40; x < 1600; x += 130) back += k.line(x, FLOOR + 2, x - 26, 300, 'ln board');
  // wardrobe and the chair
  back +=
    k.rect(40, 66, 150, 184, 'o1', 2) +
    k.line(115, 70, 115, 246) +
    k.circ(108, 160, 2, 'dk') +
    k.circ(122, 160, 2, 'dk') +
    k.rect(58, 46, 70, 20, 'o1', 2);
  back += k.path('M212,250V176M212,214H252V250M212,176q-4,-2 0,-6', 'ln thick');
  if (p.clothes)
    back += k.path('M206,172c10,-6 20,-4 22,4c2,14 -2,30 2,40c-10,4 -20,2 -26,-2c4,-14 0,-28 2,-42z', 'as');
  // window over the bed, with curtains
  back += k.window(392, 58, 120, 104, { seed: 5 });
  back += k.line(374, 50, 530, 50, 'ln thick');
  back +=
    k.path('M380,50h24c-5,42 7,84 -5,124h-17c4,-40 -6,-84 -2,-124z', 'o2 curtain') +
    k.path('M524,50h-24c5,42 -7,84 5,124h17c-4,-40 6,-84 2,-124z', 'o2 curtain');
  back += k.path(
    'M388,54c2,40 -3,80 0,116M396,54c2,40 -2,80 2,116M516,54c-2,40 3,80 0,116M508,54c-2,40 2,80 -2,116',
    'ln fold',
  );
  // the door, hooks, a jacket
  back +=
    k.rect(801, 92, 78, 158, 'o1', 1) +
    k.rect(807, 98, 66, 152, 'o2') +
    k.rect(815, 108, 50, 56, 'ln panel', 1) +
    k.rect(815, 176, 50, 62, 'ln panel', 1) +
    k.circ(866, 174, 2.6, 'dk');
  back +=
    k.line(890, 118, 944, 118, 'ln thick') +
    k.path('M902,119c-9,8 -11,34 -9,58h20c2,-24 0,-50 -9,-58z', 'o2') +
    k.path('M926,119c-3,10 -4,34 -2,48h9c2,-14 0,-38 -3,-48z', 'ar');
  // window over the sofa
  back += k.window(990, 62, 120, 98, { seed: 8 });
  // kitchen corner: wall cupboards, tiles
  back += k.rect(1232, 80, 164, 52, 'o1', 2) + k.line(1287, 84, 1287, 128) + k.line(1341, 84, 1341, 128);
  let tiles = '';
  for (let x = 1226; x <= 1400; x += 22) tiles += `M${x},142V188`;
  back += k.path(`${tiles}M1226,142H1400M1226,165H1400`, 'ln tile');
  back +=
    k.rect(1412, 110, 58, 140, 'hl', 4) +
    k.line(1412, 158, 1470, 158) +
    k.line(1420, 124, 1420, 148, 'ln thick') +
    k.line(1420, 168, 1420, 200, 'ln thick');
  back += k.rect(1440, 122, 12, 14, 'ay') + k.rect(1446, 172, 14, 11, 'as') + k.circ(1452, 120, 1.6, 'ar');
  // a plant at the far end
  back +=
    k.path('M1516,250l4,-26h30l4,26z', 'o2') +
    k.path(
      'M1534,224c-4,-30 -18,-44 -30,-52c18,2 30,22 32,50c2,-34 12,-56 30,-66c-10,22 -18,42 -24,68c8,-20 20,-30 34,-34c-14,10 -24,22 -30,36z',
      'am',
    );

  // ---- mid: furniture ----
  let mid = '';
  // bed
  mid +=
    k.hatch('M300,238H566V250H300z') +
    k.rect(290, 166, 13, 84, 'o3', 3) +
    k.rect(300, 222, 270, 13, 'o3', 2) +
    k.rect(560, 222, 9, 28, 'o3', 2) +
    k.rect(302, 205, 264, 19, 'hl', 6);
  mid += lying
    ? k.path('M306,206c-2,-14 8,-18 30,-17c22,0 30,5 29,17z', 'hl pillow')
    : k.path('M306,206c-6,-16 2,-44 16,-50c12,-2 20,6 22,18c2,12 0,24 -6,32z', 'hl pillow');
  // bedside table and its lamp
  mid +=
    k.rect(574, 206, 42, 44, 'o2', 2) +
    k.line(578, 226, 612, 226) +
    k.circ(595, 216, 1.6, 'dk') +
    k.line(600, 206, 600, 186, 'ln thick');
  mid += k.lampShade(600, 180, 26, { rx: 150, ry: 120, dy: 26 });
  // the shelf
  const wood = 'ab';
  if (shelf <= 0) {
    mid +=
      k.rect(662, 240, 84, 5, wood, 1) +
      k.rect(668, 234, 80, 5, wood, 1) +
      k.rect(660, 228, 82, 5, wood, 1) +
      k.rect(700, 222, 46, 5, wood, 1);
  } else {
    if (shelf === 1) {
      mid +=
        k.path('M664,250L676,118h7L672,250zM728,250L742,126h7L736,250z', wood) +
        k.rect(690, 240, 70, 5, wood, 1) +
        k.rect(696, 234, 66, 5, wood, 1);
    } else {
      mid +=
        k.rect(666, 122, 68, 128, 'o1') +
        k.hatch('M666,122h68v128h-68z') +
        k.rect(660, 118, 7, 132, wood, 1) +
        k.rect(733, 118, 7, 132, wood, 1);
      if (shelf >= 3)
        mid +=
          k.rect(658, 113, 84, 6, wood, 1) + k.rect(667, 214, 66, 4, wood) + k.rect(667, 182, 66, 4, wood);
      if (shelf >= 4) mid += k.rect(667, 150, 66, 4, wood);
      if (shelf < 4) mid += k.path('M748,250L756,150h6L756,250z', wood) + k.rect(744, 244, 30, 4, wood, 1);
      if (shelf >= 4 && p.books)
        mid +=
          k.rect(670, 192, 6, 22, 'ar') +
          k.rect(677, 188, 5, 26, 'as') +
          k.rect(683, 194, 7, 20, 'am') +
          k.rect(691, 190, 5, 24, 'ay') +
          k.rect(672, 162, 8, 20, 'as') +
          k.rect(681, 158, 5, 24, 'ar') +
          k.path('M690,182l6,-22l5,1l-6,22z', 'am') +
          k.rect(706, 222, 22, 5, 'ay') +
          k.rect(704, 227, 26, 5, 'ar');
    }
    if (shelf < 4) mid += k.path('M766,250c-2,-5 0,-9 4,-9s6,4 4,9z', 'hl') + k.line(768, 241, 772, 238);
  }
  if (p.books && shelf < 4)
    mid +=
      k.rect(624, 243, 30, 7, 'ar', 1) +
      k.rect(627, 236, 26, 7, 'as', 1) +
      k.rect(623, 229, 29, 7, 'ay', 1) +
      k.rect(628, 223, 22, 6, 'am', 1) +
      k.rect(625, 217, 26, 6, 'ar', 1);
  // by the door: shoes, the letter, the gym bag
  mid += k.path('M778,250c0,-6 4,-8 9,-7l8,4c3,1 4,2 4,3zM786,250c0,-5 4,-7 8,-6l7,3c3,1 4,2 4,3z', 'dk');
  if (p.letter) mid += k.path('M756,247l20,-6l3,7l-20,2z', 'hl') + k.line(762, 246, 771, 243.5);
  if (p.gymBag)
    mid +=
      k.path('M886,250c-4,-12 0,-24 10,-25h30c10,1 14,13 10,25z', 'ar') +
      k.path('M898,226c2,-12 24,-12 26,0', 'ln thick') +
      k.line(892, 236, 930, 236) +
      k.rect(905, 239, 12, 6, 'hl', 1);
  // sofa, rug and the standing lamp
  mid += k.ell(1060, 268, 130, 9, 'am rug');
  mid +=
    k.rect(962, 184, 176, 44, 'o2', 9) +
    k.rect(954, 204, 20, 40, 'o3', 7) +
    k.rect(1126, 204, 20, 40, 'o3', 7) +
    k.rect(968, 214, 164, 26, 'o3', 7) +
    k.line(1050, 216, 1050, 238) +
    k.rect(966, 240, 6, 10, 'dk') +
    k.rect(1128, 240, 6, 10, 'dk');
  mid +=
    k.path('M984,214c-3,-12 2,-22 14,-23c12,0 18,10 15,23z', 'am') +
    k.path('M1090,214c-2,-10 4,-18 14,-18c9,0 14,8 12,18z', 'ay');
  mid +=
    k.line(1166, 250, 1166, 130, 'ln thick') +
    k.ell(1166, 250, 13, 2.6, 'dk') +
    k.lampShade(1166, 122, 32, { rx: 170, ry: 135, dy: 62 });
  // kitchen counter, kettle, glass
  mid +=
    k.rect(1222, 196, 182, 54, 'o2') +
    k.rect(1217, 190, 192, 7, 'hl', 2) +
    k.line(1282, 200, 1282, 248) +
    k.line(1343, 200, 1343, 248) +
    k.circ(1274, 212, 1.6, 'dk') +
    k.circ(1351, 212, 1.6, 'dk');
  mid +=
    k.path('M1296,190c-3,-10 -2,-21 5,-23h14c7,2 8,13 5,23z', 'o3') +
    k.path('M1298,176l-9,-5M1320,172c9,-2 11,10 2,13', 'ln thick') +
    k.ell(1308, 167, 6, 1.6, 'dk');
  mid +=
    k.path('M1340,178c0,4 1.5,4 1.5,6s-1.5,3 -1.5,6h9c0,-3 -1.5,-4 -1.5,-6s1.5,-2 1.5,-6z', 'tea') +
    k.path('M1376,190v-14c0,-5 8,-5 8,0', 'ln thick');
  k.spot('lamp', 1310, 168, 90, 50, '#ffd9a0', 0.75);

  // ---- people ----
  const figures: FigureSpec[] = [];
  let you = { x: 0, y: 0 };
  let liveB = '';
  let front = '';
  let pencil = '';
  let focus = 800;
  if (inBed) {
    focus = p.asleep ? 530 : 470;
    figures.push({
      who: 'dilan',
      x: 396,
      stance: lying ? 'lie' : 'bed',
      seat: 30,
      mood: s.mood,
      bag: false,
      hold: !lying && p.phoneLit ? 'phone-lit' : undefined,
      loop: !lying && p.phoneLit && !p.notebook ? 'scroll' : undefined,
    });
    you = p.asleep ? { x: 338, y: 130 } : lying ? { x: 352, y: 160 } : { x: 392, y: 112 };
    if (!lying && p.phoneLit) k.spot('on', 434, 166, 58, 52, '#bcd4ff', 0.8);
    // duvet over her legs
    front += lying
      ? k.path('M352,224c-4,-22 8,-36 30,-36c30,-4 60,-6 96,-2c34,0 66,6 84,16l6,24z', 'hl duvet')
      : k.path('M384,224c-6,-20 2,-34 22,-36c26,-4 44,-2 72,0c34,0 66,6 84,16l6,24z', 'hl duvet');
    front +=
      k.path('M420,190c10,10 8,24 2,34M486,188c8,12 8,24 4,36M540,198c4,8 4,18 2,26', 'ln fold') +
      k.wash(470, 208, 90, 16, '#6f8fae', 0.3);
    if (p.notebook)
      front +=
        k.path('M452,190l22,-5l4,13l-22,5zM474,185l20,3l-2,13l-14,-3z', 'hl') +
        k.path('M458,193l12,-3M459,197l12,-3M479,191l10,1.5', 'ln') +
        k.path('M497,186l14,10', 'ln pencilstick');
    pencil = k.scribble(532, 104, 104, 8);
  } else if (s.place === 'home') {
    focus = 800;
    figures.push({
      who: 'dilan',
      x: 786,
      flip: -1,
      mood: s.mood,
      bag: false,
      hold: p.phoneLit ? 'phone-lit' : undefined,
      pose: p.phoneLit ? { sF: 46, eF: 96, head: 12 } : undefined,
    });
    if (s.people.includes('aylin'))
      figures.push({ who: 'aylin', x: 858, flip: -1, pose: { sF: 20, eF: 80, sB: 10, eB: 70 } });
    you = { x: 772, y: 62 };
    if (p.phoneLit) k.spot('on', 760, 140, 58, 56, '#bcd4ff', 0.75);
    pencil = shelf >= 2 ? k.scribble(670, 140, 60, 6) : k.scribble(652, 100, 96, 8);
  } else {
    focus = 1240;
    figures.push({
      who: 'dilan',
      x: 1246,
      mood: s.mood,
      bag: false,
      hold: p.phoneLit ? 'phone-lit' : 'phone',
      pose: { sF: 44, eF: 98, head: 13 },
    });
    you = { x: 1262, y: 62 };
    if (p.phoneLit) k.spot('on', 1272, 140, 62, 58, '#bcd4ff', 0.85);
    pencil = k.scribble(1300, 158, 96, 7);
  }
  // phone ringing on the bedside table
  if (lying && !p.alarm) front += k.rect(580, 201, 14, 5, 'dk', 1);
  else if (lying) {
    liveB +=
      `<g class="buzz">${k.rect(580, 201, 14, 5, 'dk', 1)}${k.rect(581, 200.5, 12, 1.6, 'gl gl-phone')}</g>` +
      k.halo(587, 198, 26) +
      `<path class="ring" d="M574,194a14,12 0 0 1 26,0"/><path class="ring" style="animation-delay:.5s" d="M568,190a20,17 0 0 1 38,0"/>`;
    k.spot('on', 587, 196, 70, 56, '#bcd4ff', 0.95);
  }
  if (p.steam) liveB += k.steam(1290, 168, 1);
  if (lampOn || k.light.daylight > 0.3) liveB += motes(k, focus);

  return {
    palette: { wallTop: '#5f5a78', wallLow: '#86685c', floor: '#57423a' },
    back,
    mid,
    liveB,
    figures,
    front,
    pencil,
    you,
    focus,
    rim: inBed ? 1 : s.place === 'home' ? -1 : 1,
    fgLeft: FG.plant,
    fgRight: '',
  };
}

/** Lamp look: a few specks of dust drifting where the light falls. */
export function motes(k: Kit, focus: number): string {
  if (k.ink) return '';
  let out = '';
  for (let i = 0; i < 9; i++) {
    const x = focus - 240 + ((i * 97) % 480);
    const y = 70 + ((i * 53) % 140);
    out += `<circle class="mote" cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.4}" style="animation-delay:${-i * 1.7}s;animation-duration:${9 + (i % 4) * 2}s"/>`;
  }
  return out;
}
