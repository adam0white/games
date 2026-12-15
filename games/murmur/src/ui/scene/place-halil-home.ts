/** Halil's kitchen, the landing outside his flat, and the clinic corridor. The kitchen's objects are the month:
 * the chair that stays out, her glass, the coin jar, the tablet that moves from the shelf to the table. */
import { chair, front, reach, rear } from './halil-kit.ts';
import type { FigureSpec, Kit, PlaceOut } from './kit.ts';
import { FLOOR } from './kit.ts';
import { FG, motes } from './place-flat.ts';
import type { Pose } from './pose.ts';
import type { Resolved } from './render.ts';

const FG_HOME = {
  jars: '<path class="fg" d="M-20,300V226h34v-8h22v8c10,4 12,10 12,20v54z"/>',
  rail: '<path class="fg" d="M10,300V120h8V300zM-30,300V150h8V300zM-70,300V180h8V300zM40,104L-90,170v10L40,114z"/>',
};

/** The forearm folded up beside the jaw. */
const AT_EAR: Partial<Pose> = { sF: 62, eF: 142 };
const COUNTER = 190;
const TABLE = 196;
const HELD = ['none', 'plate', 'cloth', 'jacket', 'sheet', 'sheet'] as const;
const holding = (value: unknown): FigureSpec['hold'] => {
  const h = HELD[Math.round(Number(value))];
  return h === undefined || h === 'none' ? undefined : h;
};

/** Anything to eat or drink. The mark lets a test see that none of it is drawn while he fasts. */
const food = (svg: string) => `<g class="food">${svg}</g>`;

export function drawKitchen(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const spot = Math.round(Number(p.spot));
  const phone = Math.round(Number(p.phone));
  const places = Math.round(Number(p.places));
  const pide = Math.round(Number(p.pide));
  const seated = spot === 2;
  const out = !!p.chairOut || seated;
  const lit = !p.dark;

  // ---- back ----
  let back = k.room(true, '#c9b48c');
  k.wash(800, 280, 780, 16, '#a58a63', 0.22);
  k.wash(905, 150, 170, 80, '#d9b45e', 0.16);
  // the window over the sink: the gate and the bare plane tree are out there
  back += k.window(578, 60, 108, 84, { seed: 6, town: true });
  back += k.path(
    'M640,143v-22c-2,-8 -10,-10 -13,-18M640,124c3,-9 9,-11 13,-20M640,128c-5,-4 -9,-4 -12,-9',
    'ln',
  );
  const open = 'M566,54h20c-3,32 5,64 -3,98h-17c3,-32 -4,-66 0,-98z';
  back +=
    k.line(556, 54, 708, 54, 'ln thick') +
    (p.curtain
      ? k.path('M570,54h62c-2,32 3,66 0,98h-62c3,-32 -2,-66 0,-98zM632,54h62c2,32 -3,66 0,98h-62z', 'o1')
      : k.path(open, 'o1') + k.path('M698,54h-20c3,32 -5,64 3,98h17c-3,-32 4,-66 0,-98z', 'o1'));
  // the shelf: tea, sugar, the tablet box, sometimes the radio
  back += k.line(716, 128, 812, 128, 'ln thick') + k.path('M724,128v8M804,128v8', 'ln thick');
  back += k.rect(722, 106, 16, 22, 'ar', 2) + k.line(722, 112, 738, 112) + k.rect(742, 112, 13, 16, 'hl', 2);
  if (Number(p.tablet) >= 1) {
    const x = Number(p.tablet) === 1 ? 764 : 790;
    back += k.rect(x, 117, 22, 11, 'as', 1) + k.path(`M${x + 7},117v11M${x + 14},117v11`, 'ln');
  }
  // a calendar, the door to the landing, a dresser further along
  back +=
    k.rect(1066, 84, 30, 40, 'hl', 1) +
    k.rect(1066, 84, 30, 9, 'ar', 1) +
    k.path('M1072,100h18M1072,107h18M1072,114h12', 'ln');
  back +=
    k.rect(1122, 92, 76, 158, 'o1', 1) +
    k.rect(1128, 98, 64, 152, 'o2') +
    k.rect(1136, 108, 48, 54, 'ln panel', 1) +
    k.rect(1136, 174, 48, 64, 'ln panel', 1) +
    k.circ(1135, 170, 2.6, 'dk');
  back +=
    k.rect(1270, 76, 150, 174, 'o1', 2) +
    k.path('M1270,124H1420M1270,174H1420M1345,174V250', 'ln') +
    [1290, 1316, 1342, 1368, 1394].map((x) => k.ell(x, 112, 10, 11, 'hl')).join('') +
    [1288, 1318, 1350, 1382].map((x) => k.rect(x, 150, 18, 22, 'am', 3)).join('');
  // fridge, left of the cooker
  back +=
    k.rect(398, 96, 62, 154, 'hl', 4) +
    k.line(398, 150, 460, 150) +
    k.line(452, 110, 452, 138, 'ln thick') +
    k.line(452, 160, 452, 196, 'ln thick') +
    k.rect(414, 112, 15, 18, 'ay');
  back +=
    k.rect(220, 130, 110, 120, 'o1', 2) +
    k.path('M220,174H330M220,214H330', 'ln') +
    k.path('M240,130c-6,-22 8,-34 14,-20c6,-18 22,-8 14,20z', 'am');

  // ---- mid ----
  let mid =
    k.rect(556, 196, 178, 54, 'o2') +
    k.rect(552, COUNTER, 186, 7, 'hl', 2) +
    k.path('M616,200V248M676,200V248', 'ln') +
    [608, 624, 668, 684].map((x) => k.circ(x, 214, 1.6, 'dk')).join('');
  // sink and tap
  mid += k.rect(604, 190, 56, 5, 'dk', 2) + k.path('M632,190v-22c0,-10 16,-10 16,0v4', 'ln thick');
  // the cooker, its clock, and the tea towel through the handle
  mid +=
    k.rect(476, 190, 78, 60, 'hl', 2) +
    k.line(480, 203, 550, 203) +
    k.rect(504, 193, 22, 8, 'dk', 1) +
    k.path('M508,197h3M514,197h3M520,197h3', 'gl') +
    [486, 494, 536, 544].map((x) => k.circ(x, 197, 2.2, 'dk')).join('');
  if (p.oven) {
    mid +=
      k.rect(486, 210, 58, 30, 'gl', 2) +
      k.path('M482,242l-8,8h82l-6,-8z', 'o3') +
      k.path('M490,220h50M490,230h50', 'ln');
    k.spot('on', 515, 226, 110, 60, '#ff9a4a', 0.8);
  } else
    mid +=
      k.rect(486, 210, 58, 32, 'dk', 3) +
      k.line(488, 207, 542, 207, 'ln thick') +
      k.path('M506,207h18v22h-18z', 'ar') +
      k.path('M511,207v22M519,207v22', 'ln');
  mid += k.path('M488,190c-2,-18 26,-18 24,0z', 'o3') + k.path('M512,180l9,-7M496,173h8', 'ln thick');
  // what stands on the counter
  if (!seated && p.bread) mid += food(k.path('M690,190c0,-8 26,-8 26,0z', 'ab'));
  if (p.dish) mid += food(k.ell(708, 188, 15, 3, 'hl') + k.ell(708, 187, 9, 1.8, 'as'));
  mid += k.path('M566,190v-9h9v9z', 'hl') + k.path('M568,181l-2,-12M571,181l2,-13', 'ln');
  // the coin jar
  const jar = Math.round(Number(p.jar));
  if (jar === 1 && !p.curtain)
    mid +=
      k.path('M666,143v-14c0,-2 2,-2 2,-4h9c0,2 2,2 2,4v14z', 'gls') +
      k.rect(667.5, 135, 10, 7, 'ay', 1) +
      k.rect(667, 122, 11, 3.5, 'dk', 1);
  // chairs
  const back1 = p.aside ? 752 : out ? 776 : 800;
  mid += chair(k, back1) + chair(k, 1036, -1);
  mid += k.path('M1001,211h33v-4q-17,-5 -33,0z', 'ar') + k.path('M1003,212l-3,7M1032,212l3,7', 'ln');
  if (spot !== 2 && !p.places && s.day === 1 && s.minute < 400)
    mid += k.path(
      `M${back1 - 4},170c4,-5 10,-4 12,2c2,14 0,24 1,36c-6,2 -12,1 -16,-1c2,-12 1,-24 3,-37z`,
      'am',
    );

  if (p.shirt)
    mid +=
      k.path(`M${back1 - 8},172q8,-8 17,0l3,44h-9v-30v30h-12z`, 'hl') +
      k.path(`M${back1 - 1},172l3,6l4,-6M${back1 + 2},180v30`, 'ln');
  // the third place: a chair behind the table, seen from the front
  if (places >= 3)
    mid += k.rect(884, 146, 40, 50, 'o3', 3) + k.path('M894,152v42M904,152v42M914,152v42', 'ln');

  // ---- front: the table and what is on it ----
  let table = k.hatch('M846,238H976V250H846z');
  table += k.path('M848,202V250M974,202V250', 'ln thick');
  if (p.cloth)
    table +=
      k.path('M834,195H988V222q-19,8 -38,0t-39,0t-39,0t-38,0z', 'as cloth') +
      k.path('M850,202v16M972,202v16', 'ln');
  table += k.rect(832, TABLE - 2, 158, 6, p.cloth ? 'as' : 'hl', 2);
  if (p.newspaper)
    table +=
      k.path('M868,195l6,-3h66l8,3z', 'hl') +
      k.path('M880,193h20M906,193h24', 'ln') +
      k.path('M896,191c0,-8 10,-8 10,-2h8v3h-18z', 'dk');
  const glass = (x: number) => k.path(`M${x},180c0,4 1,4 1,7s-1,3 -1,7h8c0,-4 -1,-4 -1,-7s1,-3 1,-7z`, 'tea');
  const plain = (x: number, full = false) =>
    k.path(`M${x},178l1,16h7l1,-16z`, 'gls') +
    (full ? k.path(`M${x + 0.5},185l0.500,9h7l0.500,-9z`, 'as') : '');
  const setting = (x: number) => food(k.ell(x, 193, 14, 2.8, 'hl') + k.ell(x, 192.5, 8, 1.6, 'ab'));
  if (places >= 1) table += setting(856);
  if (places >= 2) table += setting(places >= 3 ? 972 : 964);
  if (places >= 3) table += setting(904);
  const tea = p.tea && (seated || places >= 1);
  if (tea) table += food(glass(876) + (places >= 3 ? glass(916) + glass(962) : ''));
  if (p.glass2) table += plain(938) + (seated ? '' : plain(872));
  if (p.water) table += food(plain(892, true));
  if (Number(p.tablet) === 2)
    table += k.rect(846, 182, 22, 11, 'o2', 2) + k.path('M852,182v11M857,182v11M862,182v11', 'ln');
  for (let i = 0; i < pide; i++)
    table += food(
      k.ell(914, 190 - i * 6, 22, 4, 'ab') +
        k.path(`M${898},${189 - i * 6}l8,-2M${908},${189 - i * 6}l8,-2M${918},${189 - i * 6}l8,-2`, 'ln'),
    );
  if (p.notebook)
    table +=
      k.path('M896,194l4,-5q10,-4 18,0q8,-4 18,0l4,5q-12,-3 -22,0q-10,-3 -22,0z', 'hl') +
      k.path('M918,189v5M903,190.500q6,-2 12,0M922,190.500q6,-2 12,0', 'ln');
  if (p.radio)
    table +=
      k.rect(902, 172, 36, 22, 'ay', 2) +
      k.circ(914, 183, 6.5, 'dk') +
      k.path('M925,178h9M925,183h9M925,188h9M934,172l10,-16', 'ln');
  if (p.gullac)
    table += food(
      `<g transform="translate(${places >= 3 ? 20 : 0},0)">${
        k.path('M902,194l-4,-8h42l-4,8z', 'gls') +
        k.rect(900, 184, 38, 3, 'hl', 1) +
        k.path('M908,184l3,-3M918,184l3,-3M928,184l3,-3', 'ln')
      }</g>`,
    );
  if (phone === 3 && !seated) table += k.rect(850, 190, 16, 3, 'dk', 1);

  if (lit) mid += k.line(910, 0, 910, 78, 'ln') + k.lampShade(910, 92, 42, { rx: 190, ry: 135, dy: 74 });
  else mid += k.line(910, 0, 910, 78, 'ln') + k.path('M896,78h28l10,18h-48z', 'o3');
  // before dawn somebody has put the lamp on, whatever the hour says
  if (lit && k.light.lamp < 0.5 && s.minute < 400) {
    k.spot('on', 910, 166, 200, 140, '#ffb561', 0.95);
    k.spot('on', 680, 140, 170, 110, '#ffc27a', 0.5);
  } else if (lit) k.spot('lamp', 680, 140, 170, 110, '#ffc27a', 0.45);
  let liveB = motes(k, 800);
  if (tea) liveB += k.steam(880, 178, 0.6);

  // ---- people ----
  const figures: FigureSpec[] = [];
  // when his daughter is here too, the neighbour has gone to the stove
  if (s.people.includes('hacer'))
    figures.push(
      s.people.includes('selin')
        ? { who: 'hacer', x: 690, flip: -1, pose: { lean: 8, head: 12, sF: 30, eF: 50, sB: 24, eB: 50 } }
        : {
            who: 'hacer',
            x: 1076,
            flip: -1,
            hold: p.brought ? 'plate' : undefined,
            pose: { lean: 4, sF: 22, eF: 78, sB: 16, eB: 66 },
          },
    );
  if (s.people.includes('selin') && seated && places >= 2)
    figures.push({
      who: 'selin',
      x: 1010,
      flip: -1,
      stance: 'sit',
      seat: 36,
      pose: { lean: 3, hB: 82, ...front(reach({ x: 1010, flip: -1, seat: 36, lean: 3 }, 966, 188)) },
    });
  else if (s.people.includes('selin'))
    figures.push({
      who: 'selin',
      x: 1072,
      flip: -1,
      hold: p.bag === true ? 'bag' : undefined,
      pose: { sF: 20, eF: 40 },
    });
  let you = { x: 700, y: 60 };
  let focus = s.people.length ? 868 : 805;
  if (spot !== 5) {
    const lean = 3;
    const carrying = holding(p.hold);
    if (seated) {
      const at = { x: 800, seat: 36, lean };
      const arm: Partial<Pose> =
        phone === 1 ? AT_EAR : phone === 2 ? front(reach(at, 816, 170)) : front(reach(at, 852, 188));
      figures.push({
        who: 'halil',
        x: 800,
        stance: 'sit',
        seat: 36,
        mood: s.mood,
        hold: phone === 1 || phone === 2 ? 'phone-ear' : carrying,
        loop: phone || carrying || !tea ? undefined : 'sip',
        pose: { lean, hB: 82, ...arm, ...rear(reach(at, 846, 193)) },
      });
      you = { x: 806, y: 92 };
    } else if (spot === 1) {
      const x = back1 - 30;
      const at = { x, lean: 5 };
      figures.push({
        who: 'halil',
        x,
        mood: s.mood,
        pose: {
          lean: 5,
          head: 8,
          ...front(reach(at, back1, 168)),
          ...(phone ? rear(reach(at, x + 14, 140)) : {}),
        },
      });
      you = { x, y: 60 };
    } else if (spot === 3) {
      const x = 720;
      const at = { x, flip: -1 as const, lean: 4 };
      figures.push({
        who: 'halil',
        x,
        flip: -1,
        mood: s.mood,
        hold: p.ready ? 'jacket' : undefined,
        pose: p.ready
          ? { lean: 2, head: -4, sF: 20, eF: 74 }
          : { lean: 4, head: 2, ...front(reach(at, 690, 100)) },
      });
      you = { x: 716, y: 60 };
      focus = 780;
    } else if (spot === 4) {
      // standing at the table, facing into the room
      const x = 770;
      const at = { x, lean: 4 };
      const arm =
        phone === 1
          ? AT_EAR
          : phone === 2
            ? front(reach(at, x + 16, 138))
            : p.ready
              ? { sF: -4, eF: 12 }
              : { sF: 14, eF: 30 };
      // at his ear he looks back at the cooker clock; held to his chest he looks ahead
      figures.push({
        who: 'halil',
        x,
        flip: phone === 1 ? -1 : 1,
        mood: s.mood,
        hold: phone === 1 || phone === 2 ? 'phone-ear' : carrying,
        pose: phone === 1 ? { lean: 4, head: 8, ...AT_EAR } : { lean: 4, head: phone === 2 ? 10 : 4, ...arm },
      });
      you = { x, y: 60 };
    } else {
      const x = 704;
      const at = { x, flip: -1 as const, lean: 8 };
      figures.push({
        who: 'halil',
        x,
        flip: -1,
        mood: s.mood,
        hold: carrying,
        pose: carrying
          ? { lean: 8, head: 14, sF: 26, eF: 72, ...rear(reach(at, 676, 186)) }
          : { lean: 8, head: 16, ...front(reach(at, 672, 186)) },
      });
      you = { x: 698, y: 62 };
    }
  }

  return {
    palette: { wallTop: '#57604f', wallLow: '#6f6a50', floor: '#4a3d2e' },
    back,
    mid,
    liveB,
    figures,
    front: table,
    pencil: k.scribble(560, 222, 168, 6),
    you,
    focus,
    rim: 1,
    fgLeft: k.ink ? '' : FG_HOME.jars,
    fgRight: k.ink ? '' : FG.chair,
  };
}

/** Two flat doors and the stairs between them. His is on the left; the light of his hall shows when it opens. */
export function drawLanding(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  const open = Math.round(Number(p.open));
  const mat = Math.round(Number(p.mat));
  const carry = Math.round(Number(p.carry));
  let back = k.room(true, '#a9b3a4');
  k.wash(1000, 180, 260, 70, '#9fb0b8', 0.16);
  back += k.path('M0,168H706M796,168H1126M1216,168H1600', 'ln faint');
  // the stairs down to the street door, seen through the banister
  back += k.rect(924, 60, 150, 190, 'o1', 1);
  back += k.window(962, 74, 74, 62, { seed: 9, town: true, panes: 2 });
  back += k.path('M924,250v-12h24v12h24v12h24v12', 'ln');
  back += k.path('M924,186L1074,226M924,192L1074,232', 'ln thick');
  let rails = '';
  for (let x = 934; x < 1074; x += 16) rails += `M${x},${189 + (x - 924) * 0.27}V250`;
  back += k.path(rails, 'ln');
  // her door, across the landing
  back +=
    k.rect(1126, 88, 90, 162, 'o1', 1) +
    k.rect(1133, 95, 76, 155, 'o3') +
    k.rect(1143, 106, 56, 54, 'ln panel', 1) +
    k.rect(1143, 172, 56, 66, 'ln panel', 1) +
    k.circ(1142, 170, 2.6, 'ay') +
    k.rect(1136, 252, 70, 6, 'am', 2);
  back +=
    k.path('M1240,250v-20h26v20z', 'ar') +
    k.path('M1252,230c-8,-20 -18,-22 -22,-30M1254,230c0,-22 4,-32 12,-40M1253,230c6,-14 14,-18 22,-20', 'am');
  // meters and a notice, further left
  back +=
    k.rect(560, 110, 60, 44, 'hl', 2) + k.path('M570,122h14v10h-14zM594,122h14v10h-14zM570,142h38', 'ln');
  // his doorway
  back += k.rect(700, 86, 102, 164, 'o1', 1);
  back += open > 0 ? k.rect(708, 94, 86, 156, 'ay') : '';
  if (open > 0) {
    back +=
      k.rect(708, 94, 86, 156, 'o1') + k.path('M740,94v60h40v-60', 'ln') + k.rect(744, 112, 24, 26, 'hl', 1);
    k.spot('on', 752, 170, open > 1 ? 110 : 56, 110, '#ffc27a', k.light.daylight > 0.8 ? 0.3 : 0.85);
  }
  let mid = k.rect(716, 252, 76, 6, 'ar', 2);
  mid += k.lampShade(880, 40, 26, { rx: 180, ry: 150, dy: 120 }) + k.line(880, 0, 880, 26, 'ln');
  k.spot('lamp', 860, 180, 240, 120, '#ffd9a0', 0.5);
  // wide open, the leaf stands back against his hall wall
  if (open === 2) mid += k.path('M708,94l14,8v146l-14,2z', 'o3') + k.circ(718, 172, 2, 'ay');

  let liveB = '';
  let on = '';
  if (mat === 1)
    on =
      k.rect(734, 230, 36, 22, 'ay', 2) +
      k.circ(746, 241, 6.5, 'dk') +
      k.path('M757,236h9M757,241h9M757,246h9M766,230l10,-14', 'ln');
  if (mat === 2) on = k.ell(754, 250, 15, 3, 'hl') + k.ell(754, 249, 9, 2, 'as');
  if (mat === 3)
    on = [812, 830, 850, 868, 890]
      .map((x, i) => k.path(`M${x},256c0,-7 5,-8 8,-5l6,2c3,1 3,3 3,4z`, i % 2 ? 'dk' : 'ab'))
      .join('');

  // the door itself, in front of him when it is not wide
  let doorLeaf = '';
  const gap = open === 1 ? (p.ready ? 50 : 34) : 0;
  if (open < 2) {
    const w = 86 - gap;
    doorLeaf =
      k.rect(708, 94, w, 156, 'o3') +
      k.rect(716, 106, w - 18, 54, 'ln panel', 1) +
      k.rect(716, 172, w - 18, 66, 'ln panel', 1) +
      (open === 1 ? '' : k.circ(786, 172, 2.6, 'ay'));
    if (p.ready && open === 1)
      for (let i = 0; i < 4; i++) doorLeaf += k.rect(708 + w - 5, 142 + i * 5, 9, 5, 'hl', 2.4);
  }
  if (open === 1) liveB += '';

  const figures: FigureSpec[] = [];
  if (p.home && open > 0) {
    const x = open === 2 ? 758 : 774;
    const at = { x, lean: 2 };
    figures.push({
      who: 'halil',
      x,
      mood: s.mood,
      hold: holding(p.hold),
      pose:
        open === 2
          ? { lean: 2, head: 2, ...(p.hold ? { sF: 24, eF: 72 } : rear(reach(at, 724, 150))) }
          : p.ready
            ? { lean: 3, head: -2, ...front(reach(at, 752, 150)) }
            : { lean: -2, head: 16, sF: 8, eF: 16 },
    });
  }
  if (s.people.includes('hacer'))
    figures.push({
      who: 'hacer',
      x: 872,
      flip: -1,
      hold: carry === 1 ? 'plate' : carry === 2 ? 'radio' : undefined,
      pose: carry ? { lean: 4, sF: 22, eF: 74, sB: 16, eB: 66 } : { lean: 2, sF: 12, eF: 60, sB: 10, eB: 54 },
    });
  if (s.people.includes('selin'))
    figures.push({ who: 'selin', x: 868, flip: -1, hold: 'bag', pose: { sF: 6, eF: 10, head: -2 } });
  if (s.people.includes('riza')) figures.push({ who: 'riza', x: 930, flip: -1 });

  return {
    palette: { wallTop: '#4c5a5e', wallLow: '#5d6a62', floor: '#3d3b38' },
    back,
    mid: mid + (mat === 1 || mat === 2 ? '' : ''),
    liveB,
    figures,
    front: doorLeaf + on,
    pencil: k.scribble(570, 196, 120, 7),
    you: { x: open === 2 ? 758 : 774, y: 58 },
    focus: 850,
    rim: 1,
    fgLeft: '',
    fgRight: k.ink ? '' : FG_HOME.rail,
  };
}

/** The clinic corridor: strip lights, two chairs, a door. The walls are cream now. */
export function drawClinic(k: Kit, s: Resolved): PlaceOut {
  const p = s.props;
  let back = k.room(true, '#d9c79a');
  k.wash(800, 90, 700, 50, '#e8d6a0', 0.25);
  back += k.path('M0,160H1600M0,166H1600', 'ln');
  for (const x of [380, 800, 1220]) {
    back += k.rect(x - 70, 24, 140, 8, 'gl', 2);
    k.spot('on', x, 120, 260, 170, '#f4f6ee', 0.75, 0.5);
  }
  back += k.circ(690, 76, 18, 'hl') + k.path('M690,76l-3,-7M690,76h13', 'ln thick');
  back +=
    k.rect(560, 64, 56, 70, 'hl', 1) + k.path('M568,76h40M568,86h40M568,96h30M568,112h40M568,120h24', 'ln');
  // the door where his friend stands
  back +=
    k.rect(1000, 78, 92, 172, 'o1', 1) +
    k.rect(1008, 86, 76, 164, 'o2') +
    k.rect(1024, 104, 34, 30, 'gls', 1) +
    k.circ(1016, 172, 2.4, 'dk');
  if (p.doorway) back += k.rect(1008, 86, 76, 164, 'o1') + k.rect(1020, 104, 34, 30, 'gls', 1);
  back +=
    k.rect(1200, 86, 80, 164, 'o2', 1) + k.rect(1216, 104, 34, 30, 'gls', 1) + k.circ(1208, 172, 2.4, 'dk');
  back +=
    k.rect(300, 86, 80, 164, 'o2', 1) + k.rect(330, 104, 34, 30, 'gls', 1) + k.circ(370, 172, 2.4, 'dk');
  let mid = chair(k, 742) + chair(k, 912, -1);
  // the doctor, seated, with the cuff's machine on a trolley between them
  mid +=
    `<g transform="translate(892,214)">${k.path('M-14,0c-3,-22 2,-40 13,-42c12,1 18,20 14,42z', 'hl')}<g class="cr"><ellipse cx="-2" cy="-55" rx="9.500" ry="11.500"/><path class="cr-hair" d="M9,-54c4,-14 -10,-18 -19,-9c6,-2 12,-1 14,4z"/></g>${k.path('M-12,0h-22v36M4,0h-20v36', 'ln thick')}${k.path('M-10,-30l-18,10l-12,-2', 'ln thick')}</g>` +
    k.rect(822, 196, 34, 5, 'o3', 1) +
    k.path('M828,201V250M850,201V250M828,226h22', 'ln thick') +
    k.rect(830, 176, 18, 20, 'hl', 2) +
    k.circ(839, 184, 5.5, 'gl') +
    k.path('M839,184l3,-3', 'ln');
  const figures: FigureSpec[] = [];
  if (s.people.includes('riza') && p.doorway)
    figures.push({ who: 'riza', x: 1046, flip: -1, pose: { sF: 12, eF: 24, head: 4 } });
  const at = { x: 764, seat: 36, lean: -2 };
  figures.push({
    who: 'halil',
    x: 764,
    stance: 'sit',
    seat: 36,
    mood: s.mood,
    pose: { lean: -2, head: 6, ...front(reach(at, 818, 190)), sB: 12, eB: 70 },
  });
  let over = '';
  if (p.cuff)
    over = k.path('M776,160l16,9l-5,13l-17,-8z', 'as') + k.path('M788,172c16,14 26,2 42,14', 'ln thick');
  return {
    palette: { wallTop: '#8a8468', wallLow: '#97907a', floor: '#57564e' },
    back,
    mid,
    figures,
    front: over,
    pencil: k.scribble(640, 146, 150, 7),
    you: { x: 770, y: 92 },
    focus: 850,
    rim: 1,
    fgLeft: '',
    fgRight: '',
  };
}
