/** Six people as cut paper, told apart by outline first and one colour second. Feet at 0,0; facing right. */
import type { Rid } from '../../sim/building-cast.ts';
import type { Pose } from './layout.ts';

const INK = '#23201b';
const SKIN = '#dcae8a';

/** A filled shape, or a limb when it has a width. */
type Part = [d: string, color: string, width?: number];
interface Body {
  legs: string;
  /** A skirt hides the legs to this length; trousers have none. */
  skirt?: string;
  lean?: number;
  size?: number;
  /** Around the hip at 0,0; the neck is at 0,-12. */
  top: Part[];
  head: Part[];
  /** Hand position for the near arm. */
  arm: string;
  sleeve: string;
  hold?: Part[];
}

const disc = (x: number, y: number, r: number) =>
  `M${x - r},${y}a${r},${r} 0 1 0 ${r * 2},0a${r},${r} 0 1 0 ${-r * 2},0z`;
const FACE: Part = [`${disc(0.8, -16, 3.3)}M3.6,-16.8l1.6,1.5l-1.6,.8z`, SKIN];

const BODIES: Record<Rid | 'me' | 'ece', Body> = {
  // Broad, with a shawl and a bun.
  hacer: {
    legs: INK,
    skirt: '#5b4a3c',
    size: 0.93,
    top: [
      ['M-5,1L-4,-10Q0,-14 4,-10L5,1Z', '#5b4a3c'],
      ['M-6.6,-2Q-6,-12.500 0,-13Q6,-12.500 6.600,-2L0,1.500Z', '#d1952f'],
    ],
    head: [
      FACE,
      [
        `${disc(-3.6, -19.2, 2.3)}M-2.8,-14.500C-4,-21 2,-21.500 4,-18C1,-18.500 -.5,-17 -1.200,-13.500Z`,
        '#7d756a',
      ],
    ],
    arm: 'M0,-9L4,-4L7,-5',
    sleeve: '#d1952f',
  },
  // Thin and upright, white bob and glasses, a book held up.
  sevim: {
    legs: INK,
    skirt: '#3d5a73',
    top: [['M-3.200,1L-3.400,-10Q0,-13.500 3.400,-10L3.200,1Z', '#3d5a73']],
    head: [
      FACE,
      [
        'M-2.6,-13.6C-5,-15 -5,-20.4 -1.5,-21.3C1,-22.2 4.2,-21 4.5,-18.4C2.5,-18.8 .6,-18.4 -.2,-16.6C-.4,-15.2 -1.2,-13.8 -2.6,-13.6Z',
        '#cfcabf',
      ],
      ['M1.200,-16.400h3.300', INK, 1.1],
    ],
    arm: 'M0,-9L3.500,-5L6.500,-8',
    sleeve: '#3d5a73',
    hold: [
      ['M5,-13.500h5v6.500h-5z', '#f3ecdd'],
      ['M7.500,-13.500v6.500', INK, 0.6],
    ],
  },
  // Tall, bearded, shirt and tie.
  burak: {
    legs: INK,
    size: 1.05,
    top: [
      ['M-4,1L-4.600,-10.500Q0,-14 4.600,-10.500L4,1Z', '#68864f'],
      ['M1.800,-11.500L3,-4L1.600,-2.500L.8,-4Z', INK],
    ],
    head: [
      FACE,
      [
        'M-2.4,-15.4C-3.8,-21.6 3,-22 4.6,-18.4C2.4,-18.9 .4,-18.6 -.3,-17.2L-1,-15.2zM-1.2,-14Q1.2,-13.2 4.4,-14.2C4.8,-10.8 .2,-10.6 -1.2,-14Z',
        INK,
      ],
    ],
    arm: 'M0,-9.500L2.500,-4L6,-3',
    sleeve: '#68864f',
  },
  // Ponytail, a pale nurse's tunic over trousers.
  derya: {
    legs: '#6d7f88',
    top: [
      ['M-4.600,5L-3.600,-10Q0,-13.500 3.600,-10L4.600,5Z', '#b9d2d0'],
      ['M1,-7.500h2.600M2.300,-8.800v2.600', INK, 0.8],
    ],
    head: [
      FACE,
      [
        'M4.200,-18.300C1,-22 -4,-20.500 -3,-16C-7,-17 -8.500,-11 -6.500,-7.500C-5.500,-11 -4,-12.500 -2,-13.500C-1.500,-16.500 1,-18.500 4.200,-18.300Z',
        '#4a2f22',
      ],
    ],
    arm: 'M0,-9L2,-4L4,.5',
    sleeve: '#b9d2d0',
  },
  // Bent over a stick, white beard, a captain's cap.
  tarik: {
    legs: INK,
    lean: 17,
    size: 0.97,
    top: [['M-4.600,3L-4.400,-10.500Q0,-13.500 4.400,-10L4.600,3Z', '#2c3c55']],
    head: [
      FACE,
      ['M-.8,-14.500L4.700,-15C5,-10.500 1.500,-9.500 -.8,-14.500Z', '#fbf7ec'],
      ['M-3.400,-18L4.600,-18.500L5.200,-21.800Q0,-24 -4,-20.800Z', '#fbf7ec'],
      ['M-3.200,-17.800L7,-18.500', INK, 1.7],
    ],
    arm: 'M0,-9L4,-5L8,-4.500',
    sleeve: '#2c3c55',
  },
  // The courier, at rest: cropped hair, a violet jacket, the bag strap across it and a glass of tea.
  ece: {
    legs: INK,
    size: 0.95,
    top: [
      ['M-4,1L-4,-10Q0,-13.500 4,-10L4,1Z', '#7a5c8e'],
      ['M-3.600,-10L3.800,-1', INK, 1.3],
    ],
    head: [FACE, ['M-2.600,-14.500C-4.500,-20.500 1,-22.500 4.600,-18.800C2,-19 0,-18 -.4,-16.200Z', INK]],
    arm: 'M0,-9L3.500,-5L6.500,-7',
    sleeve: '#7a5c8e',
  },
  // The caretaker: the only red in the building besides the doors, and a flat cap.
  me: {
    legs: INK,
    top: [['M-4.600,1.500L-4.700,-10.500Q0,-14 4.700,-10.500L4.600,1.500Z', '#c2412d']],
    head: [
      FACE,
      ['M1.800,-14.200h3.200', INK, 1.5],
      ['M-3.600,-17.500Q-3,-22 2,-20.800L8,-17.800L3,-17.400Z', '#8f2c1d'],
    ],
    arm: 'M0,-9.500L3,-5L7,-6',
    sleeve: '#c2412d',
  },
};

const LOAF: Part[] = [
  ['M3,-2L10,-15', INK, 5.4],
  ['M3,-2L10,-15', '#e3a547', 4],
];
const BAG: Part[] = [
  ['M3.500,-4h8v8.500h-8z', '#a88a5c'],
  ['M5.500,-4q2,-4 4,0', INK, 0.9],
];

const paint = (parts: Part[], edge: boolean) =>
  parts
    .map(([d, color, width]) =>
      edge
        ? `<path d="${d}" stroke-width="${(width ?? 0) + 2.4}"${width ? ' class="limb"' : ''}/>`
        : width
          ? `<path d="${d}" class="limb" stroke="${color}" stroke-width="${width}"/>`
          : `<path d="${d}" fill="${color}"/>`,
    )
    .join('');

export function figure(
  id: Rid | 'me' | 'ece',
  pose: Pose,
  carry: { bread?: boolean; bag?: boolean } = {},
): string {
  const b = BODIES[id];
  if (pose === 'lie') {
    // Head on the pillow, a blanket with a person under it.
    const hair = b.head.slice(1).find((part) => !part[2]);
    return `<path d="M-19,0v-6h38v6" fill="#8a7a63"/><path d="M-19,-6h38" class="limb" stroke="${INK}" stroke-width="1"/><path d="M-18,-6q1,-5 9,-4l1,4z" fill="#fbf7ec"/><path d="${disc(-11, -10, 3.2)}" fill="${SKIN}"/><path d="M-14.500,-9q0,-5 5,-4.500q-1,2 -3,5.500z" fill="${hair?.[1] ?? INK}"/><path class="breath" d="M-8,-6q1,-7 8,-7q5,0 8,2.500q6,-1 10,4.500z" fill="${b.skirt ?? b.sleeve}"/>`;
  }
  const sit = pose === 'sit';
  const hip = sit ? -10 : b.skirt ? -14 : -15;
  const leg = (dx: number): Part[] => [
    sit
      ? [`M0,${hip}L6,${hip + 0.5}L${6 + dx / 2},-1h2.200`, b.legs, 3.2]
      : [`M0,${hip}L${dx},-1h2.200`, b.legs, 3.2],
  ];
  const skirt: Part[] = b.skirt
    ? [
        [
          sit
            ? `M-4.500,${hip - 1}L7.500,${hip - 1.5}L9,-4H4L3.500,${hip + 4}H-4.500Z`
            : `M-3.400,${hip - 1}h6.800L6,-4H-6Z`,
          b.skirt,
        ],
      ]
    : [];
  const arm = pose === 'raise' ? 'M0,-9.500L5.500,-15L6,-25' : b.arm;
  const held = carry.bag ? BAG : carry.bread ? LOAF : sit || !b.hold ? [] : b.hold;
  const upper: Part[] = [...b.top, ...b.head, [arm, INK, 3.4], [arm, b.sleeve, 2.4], ...held];
  const both = carry.bag && carry.bread ? LOAF : [];
  const lean = (b.lean ?? 0) + (pose === 'work' ? 34 : 0) + (pose === 'walk' ? 5 : 0);
  const stick = id === 'tarik' && !sit ? ([['M10.500,-17.500V-.5', '#6b4a2b', 1.5]] as Part[]) : [];
  const pass = (edge: boolean) =>
    `<g${edge ? ' class="edge"' : ''}><g class="leg-b">${paint(leg(-2.6), edge)}</g><g class="leg-f">${paint(leg(2), edge)}</g>${paint([...skirt, ...stick], edge)}<g transform="translate(0,${hip}) rotate(${lean})">${paint([...both, ...upper], edge)}</g></g>`;
  const size = b.size ?? 1;
  return `<g transform="scale(${size})">${pass(true)}${pass(false)}</g>`;
}
