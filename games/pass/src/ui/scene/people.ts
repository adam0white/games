/**
 * The cooks as cut paper, after the figures in Stairwell: told apart by outline first and one colour second.
 * Feet at 0,0; about 35 high; facing right.
 */
import type { Pose } from './layout.ts';

export const INK = '#23201b';
const PAPER = '#fbf7ec';
const HAIR = '#2f261f';
const GREY = '#8b847a';

/** A filled shape, or a limb when it has a width. */
type Part = [d: string, color: string, width?: number];
interface Body {
  /** The one colour that is this person's: the apron and the name tag. */
  color: string;
  shirt: string;
  skin: string;
  /** Half the width of the shoulders and of the hips. */
  wide: number;
  size: number;
  head: Part[];
  extra?: Part[];
}

const disc = (x: number, y: number, r: number) =>
  `M${x - r},${y}a${r},${r} 0 1 0 ${r * 2},0a${r},${r} 0 1 0 ${-r * 2},0z`;

const BODIES: Record<string, Body> = {
  // Broad, a grey moustache and a tall cook's hat.
  selim: {
    color: '#c98a2b',
    shirt: PAPER,
    skin: '#d9a77f',
    wide: 5.6,
    size: 1,
    head: [
      [
        'M-3.600,-18.600L-4.600,-25Q-5,-28.500 -1.500,-28Q1,-30 3.500,-28Q7,-28 5.500,-24.500L4.400,-18.800Z',
        PAPER,
      ],
      ['M-3.600,-18.800L4.400,-19', INK, 0.9],
      ['M1,-13.600Q3,-15.600 5.200,-13.400Q3,-12.600 1,-13.600Z', GREY],
      ['M-3.800,-18.500Q-4.800,-15 -2.800,-13.600L-2,-16.500L-1.500,-18.500Z', GREY],
    ],
  },
  // Slim and upright, a high bun and a blue apron.
  dilek: {
    color: '#3f6488',
    shirt: '#e7d3bd',
    skin: '#dcae8a',
    wide: 3.9,
    size: 1,
    head: [
      [
        `${disc(-2.2, -23.4, 2.9)}M4.600,-17.600C4,-22 -4,-22.500 -4,-16.500L-3,-13.500L-1.400,-16.400Z`,
        '#5a3524',
      ],
      ['M-4.600,-20.800L.4,-22', '#c2412d', 1.2],
    ],
  },
  // Young and narrow, a head of curls, sleeves rolled up.
  rafi: {
    color: '#5f8148',
    shirt: '#cdd8dd',
    skin: '#c48f68',
    wide: 4,
    size: 0.94,
    head: [
      [
        `${disc(-2.8, -18, 2.5)}${disc(-0.8, -20.6, 2.6)}${disc(2.4, -20.4, 2.4)}${disc(4, -18.6, 1.6)}${disc(-3.4, -15.4, 1.8)}`,
        HAIR,
      ],
    ],
  },
  // A cap turned backwards and a phone in his back pocket.
  murat: {
    color: '#7a5c8e',
    shirt: '#3d3a42',
    skin: '#d3a077',
    wide: 4.6,
    size: 1.03,
    head: [
      ['M-3.800,-17.600Q-3.600,-21.600 .8,-21.400Q4.400,-21.200 4.400,-18L-7.400,-16.600Z', '#7a5c8e'],
      ['M-1.500,-13.200Q1.500,-11.600 4.200,-13.400', HAIR, 1],
    ],
    extra: [['M-5.600,-1.500h2.400v4h-2.400z', INK]],
  },
  // Steady and broad, a short bob, a long apron.
  zeynep: {
    color: '#96506a',
    shirt: '#e6dcc8',
    skin: '#d8a883',
    wide: 5.4,
    size: 0.95,
    head: [
      [
        'M4.600,-17.800C3.800,-22.600 -5,-22.600 -5,-16C-5,-13 -4.800,-11.800 -3.800,-11.400L-1.600,-12L-1.200,-16.600Z',
        '#3b2a26',
      ],
    ],
  },
  // Too thin for his apron, cropped hair.
  can: {
    color: '#3f8580',
    shirt: PAPER,
    skin: '#c99670',
    wide: 3.2,
    size: 0.9,
    head: [['M-3.400,-16.400C-4,-21.400 3.600,-21.600 4.200,-18L-1.800,-18Z', HAIR]],
  },
  // Tall, a long tail of hair, bare forearms.
  hulya: {
    color: '#8f3a2b',
    shirt: '#57504a',
    skin: '#cf9a74',
    wide: 4.6,
    size: 1.08,
    head: [
      [
        'M4.400,-18.200C1.400,-22.400 -4.400,-21.200 -3.600,-16C-7.600,-16.500 -8.600,-10.500 -7.400,-5C-6,-8.500 -4,-12 -2,-13.600C-1.400,-16.600 1,-18.400 4.400,-18.200Z',
        HAIR,
      ],
    ],
  },
  // A hood, round glasses.
  sam: {
    color: '#64808e',
    shirt: '#9aa9ad',
    skin: '#e0b795',
    wide: 4.2,
    size: 0.98,
    head: [
      ['M4.200,-18.400C2,-22.600 -4.600,-21.600 -4,-15.600L-2,-15.800L-1,-18Z', '#a8733d'],
      [disc(2.6, -16.4, 1.5), PAPER],
      ['M-3,-16.600H1.100M4.100,-16.400h.8', INK, 0.7],
      ['M-5,-11.600Q-3,-13.600 0,-12.400', '#7f9196', 2],
    ],
  },
};
const OTHERS = ['#7d6a3f', '#4c6f7d', '#7b4d4d', '#556b45'];

/** People from other games can work here too. Each gets a colour of their own from their id. */
function bodyOf(id: string): Body {
  const known = BODIES[id];
  if (known) return known;
  const n = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return {
    color: OTHERS[n % OTHERS.length] as string,
    shirt: n % 3 ? '#ddd2bd' : '#55606a',
    skin: n % 2 ? '#dcae8a' : '#b98260',
    wide: 3.8 + (n % 4) * 0.5,
    size: 0.94 + (n % 5) * 0.03,
    head: [
      [
        'M4.200,-18.200C2,-22.600 -5,-21.600 -4.400,-14.600L-2.400,-14L-1.200,-17.600Z',
        n % 2 ? '#5a3524' : HAIR,
      ],
    ],
  };
}
export const colorOf = (id: string) => bodyOf(id).color;

const FACE = `${disc(0.8, -16, 3.5)}M4,-16.900l1.800,1.700l-1.800,.8z`;
/** The near and the far arm for each pose, from the shoulder. The near hand ends each line. */
const ARMS: Record<Pose, [near: string, far: string]> = {
  work: ['M-.5,-9.500L4,-5L9,-5.500', 'M1,-9.500L6,-6L11,-7.500'],
  ready: ['M-.5,-9.500L-2,-4L2.500,-1', 'M1,-9.500L4,-5L4,-1'],
  idle: ['M-.5,-9.500L-2.200,-4L-1,1', 'M1,-9.500L3.400,-4L3,1'],
  sit: ['M-.5,-9.500L3,-5L8,-7', 'M1,-9.500L5,-5L9,-5'],
  still: ['M-.5,-9.500L-1,-4L3.600,-3.500', 'M1,-9.500L3.500,-5L3.800,-3.800'],
  raise: ['M-.5,-9.500L4.500,-14L5.500,-23', 'M1,-9.500L3.400,-4L3,1'],
  folded: ['M-3.500,-9L-1,-4.500L5.500,-7', 'M3.500,-9L4.500,-5L-2,-6.500'],
  smoke: ['M-.5,-9.500L3,-6L6,-12.500', 'M1,-9.500L3.400,-4L3,1'],
  phone: ['M-.5,-9.500L5.500,-7.500L4.600,-14.500', 'M1,-9.500L3.400,-4L3,1'],
  rest: ['M-.5,-9.500L3.500,-5L8,-8.500', 'M1,-9.500L5,-4.500L6,-2'],
};
/** What the working hand holds at each station. */
const TOOLS: Record<string, Part[]> = {
  grill: [['M8,-6L16,-3.500M8,-6L16,-1.800', '#6d6a66', 0.9]],
  cold: [
    ['M8.500,-7L15.500,-2.500L14,-.6L8,-5Z', '#c9cfcf'],
    ['M6.800,-8L9,-5.600', '#5a3f28', 1.7],
  ],
  dish: [[disc(12, -5, 3.8), PAPER]],
  oven: [['M6,-9L18,-1', '#a5804f', 1.5]],
};

const paint = (parts: Part[], edge: boolean) =>
  parts
    .map(([d, color, width]) =>
      edge
        ? `<path d="${d}" stroke-width="${(width ?? 0) + 2.2}"${width ? ' class="limb"' : ''}/>`
        : width
          ? `<path d="${d}" class="limb" stroke="${color}" stroke-width="${width}"/>`
          : `<path d="${d}" fill="${color}"/>`,
    )
    .join('');

/** `slump` is 0 to 1: how far a tired back bends. */
export function figure(id: string, pose: Pose, slump = 0, station = '', nevinsApron = false): string {
  const b = bodyOf(id);
  const w = b.wide;
  const sit = pose === 'sit' || pose === 'rest';
  const hip = sit ? -10 : -15;
  const leg = (dx: number): Part[] => [
    sit
      ? [`M0,${hip}L6.500,${hip + 0.5}L${6.5 + dx / 2},-1h2.400`, INK, 3.3]
      : [`M0,${hip}L${dx},-1h2.400`, INK, 3.3],
  ];
  const trunk: Part[] = [
    [`M${-w},2L${-w},-9.500Q${-w + 1},-13 0,-13Q${w - 1},-13 ${w},-9.500L${w},2Z`, b.shirt],
    // The apron: a bib, a band and a skirt.
    [
      `M${-w * 0.45},-9.500H${w * 0.9}L${w + 0.3},-3.500V${sit ? 2 : 8.5}Q${w * 0.4},${sit ? 3 : 10} ${-w * 0.75},${sit ? 2 : 8.5}L${-w * 0.8},-3.500Z`,
      b.color,
    ],
    [`M${-w},-3.200H${w}`, INK, 0.8],
    ...(nevinsApron ? ([[`M${-w * 0.3},-7.500h${w}M${-w * 0.3},-5.800h${w}`, PAPER, 0.8]] as Part[]) : []),
    ...(b.extra ?? []),
  ];
  const head: Part[] = [[FACE, b.skin], ...b.head];
  const [near, far] = ARMS[pose];
  const arm = (d: string): Part[] => [
    [d, INK, 3.5],
    [d, b.shirt, 2.5],
    [`M${d.slice(d.lastIndexOf('L') + 1)}h.01`, b.skin, 3],
  ];
  const tool = pose === 'work' ? (TOOLS[station] ?? []) : [];
  const held: Part[] =
    pose === 'smoke'
      ? [
          ['M6.500,-13.500l5,-.7', PAPER, 1.5],
          ['M11.500,-14.200l.9,-.1', '#c2412d', 1.7],
        ]
      : pose === 'phone'
        ? [
            ['M4.200,-21l1.600,8', INK, 3.2],
            ['M4.500,-19.500l.9,4.500', '#9fc3d1', 1.5],
          ]
        : pose === 'rest'
          ? // A glass of tea.
            [
              ['M7,-13.500h4.600l-1,5.500h-2.600z', '#b5532a'],
              ['M6.500,-7.600h5.600', PAPER, 1],
            ]
          : pose === 'sit'
            ? [['M8,-8l3,-3', '#6d6a66', 0.9]]
            : [];
  const bow = pose === 'still' ? 10 : 0;
  const lean = slump * 20 + (pose === 'work' ? 7 : 0);
  const drop = slump * 1.6;
  const layer = (edge: boolean) =>
    `<g${edge ? ' class="edge"' : ''}><g class="leg-b">${paint(leg(-2.6), edge)}</g><g class="leg-f">${paint(leg(2), edge)}</g><g transform="translate(0,${hip + drop}) rotate(${lean})"><g class="hand-far">${paint(arm(far), edge)}</g>${paint(trunk, edge)}<g transform="rotate(${slump * 16 + bow} 0 -12)">${paint(head, edge)}</g><g class="hand-near">${paint([...arm(near), ...tool, ...held], edge)}</g></g></g>`;
  const smoke =
    pose === 'smoke'
      ? `<path class="wisp big" d="M13,-30q5,-4 0,-8t2,-9"/><path class="wisp big w1" d="M16,-31q4,-4 1,-7t3,-7"/>`
      : pose === 'phone'
        ? `<path class="ringing" d="M9.500,-35q3,3 1,7M12.500,-37.500q5,5 1.500,12"/>`
        : '';
  // A crate by the back door, for somebody who takes a break.
  const crate =
    pose === 'rest'
      ? `<path d="M-6,-8.500h11v8.500h-11zM-6,-4.500h11" fill="#a5804f" stroke="${INK}" stroke-width=".9"/>`
      : '';
  const sweat =
    slump > 0.55
      ? `<path class="sweat" d="M-8,-30q-2.200,3.400 0,4.200q2.200,-.8 0,-4.200zM-12,-25q-1.700,2.700 0,3.300q1.700,-.6 0,-3.300z"/>`
      : '';
  return `<g transform="scale(${b.size})">${crate}${layer(true)}${layer(false)}${smoke}${sweat}</g>`;
}
