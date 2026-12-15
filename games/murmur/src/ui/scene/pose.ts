/** Pure posture data: how a body stands, sits or lies, how tiredness and tension change it, and the frames
 * of each answer. Angles are degrees. Arm and thigh angles are "forward" from hanging; knees and elbows flex. */
import { clamp } from './data.ts';
import type { ActKind, Mood } from './types.ts';

export interface Pose {
  /** Steps forward (in the direction she faces), in scene units. */
  dx: number;
  /** Hips lowered from standing. */
  py: number;
  /** Torso forward lean. */
  lean: number;
  /** Head nod (down is positive). */
  head: number;
  /** 1 looks ahead, -1 looks behind; values between squash the head, which reads as turning it. */
  turn: number;
  /** Front arm: shoulder, elbow. */
  sF: number;
  eF: number;
  /** Back arm. */
  sB: number;
  eB: number;
  /** Front leg: hip, knee. */
  hF: number;
  kF: number;
  /** Back leg. */
  hB: number;
  kB: number;
  /** 1 faces the way she was placed; -1 has turned round. */
  face: number;
}

export type Stance = 'stand' | 'sit' | 'bed' | 'lie';

const STAND: Pose = {
  dx: 0,
  py: 0,
  lean: 2,
  head: 0,
  turn: 1,
  sF: 5,
  eF: 10,
  sB: -7,
  eB: 8,
  hF: 4,
  kF: 3,
  hB: -5,
  kB: 5,
  face: 1,
};

/** Her resting posture. Tiredness slumps her; tension lifts the shoulders and bends the arms. */
export function basePose(stance: Stance, mood: Mood, seat = 38): Pose {
  const tired = clamp(mood.tired, 0, 1);
  const tense = clamp(mood.tense, 0, 1);
  const p: Pose = { ...STAND };
  if (stance === 'sit')
    Object.assign(p, { py: seat, hF: 86, kF: 84, hB: 80, kB: 80, lean: 3, sF: 28, eF: 62, sB: 16, eB: 50 });
  if (stance === 'bed')
    Object.assign(p, {
      py: seat,
      hF: 84,
      kF: 4,
      hB: 80,
      kB: 8,
      lean: -30,
      head: 12,
      sF: 34,
      eF: 74,
      sB: 10,
      eB: 30,
    });
  if (stance === 'lie')
    Object.assign(p, {
      py: seat,
      hF: 86,
      kF: 3,
      hB: 82,
      kB: 6,
      lean: -74,
      head: 6,
      sF: 12,
      eF: 20,
      sB: 4,
      eB: 10,
    });
  p.lean += tired * (stance === 'stand' ? 9 : 7) - tense * 2;
  p.head += tired * 15 - tense * 5;
  p.py += stance === 'stand' ? tired * 2 : 0;
  p.sF += tired * 5 - tense * 4;
  p.eF += tense * (stance === 'stand' ? 30 : 12);
  p.eB += tense * (stance === 'stand' ? 26 : 10);
  return p;
}

/** How much longer everything takes when she is tired, and how much quicker when tense. */
export function pace(mood: Mood): number {
  return clamp(1 + clamp(mood.tired, 0, 1) * 0.6 - clamp(mood.tense, 0, 1) * 0.18, 0.75, 1.7);
}

export interface ActFrame {
  /** 0..1 through the act. */
  at: number;
  pose: Pose;
}
export interface ActPlan {
  /** Milliseconds at an untired pace. */
  duration: number;
  frames: ActFrame[];
}

type Patch = Partial<Pose>;

/**
 * The frames of an answer, from her resting pose. Each kind ends in a different silhouette, so a still
 * (reduced motion) reads as well as the movement:
 * agree: nods, steps toward it, hand out.   own: turns round and walks her own way.
 * refuse: leans back, hands on hips, shakes her head.   insisted: head drops, rubs her face, trudges forward.
 * timeout: looks up for a voice, looks behind, shrugs with both palms out.   later: a flat palm, weight back, looks away.
 */
export function actPlan(kind: ActKind, base: Pose, stance: Stance): ActPlan {
  const b = base;
  const standing = stance === 'stand';
  const inBed = stance === 'bed' || stance === 'lie';
  const step = (n: number) => (standing ? b.dx + n : b.dx);
  // In bed "toward it" is sitting up and "away" is sinking back.
  const up = (n: number) => (inBed ? Math.max(b.lean, -8 + n) : b.lean + n);
  const back = (n: number) => (inBed ? Math.min(b.lean, -62) - n : b.lean - n);
  const stride = (lead: number): Patch =>
    standing ? { hF: lead, kF: 6, hB: -lead * 0.7, kB: lead * 0.8 } : {};
  const plant: Patch = standing ? { hF: 6, kF: 2, hB: -8, kB: 8 } : {};
  // Hands on hips, elbows out behind: the plainest "no" a profile can make.
  const HIPS: Patch = { sF: -40, eF: 84, sB: -30, eB: 74 };
  let duration = 900;
  let steps: [number, Patch][] = [];
  switch (kind) {
    case 'agree':
      duration = 900;
      steps = [
        [0.18, { head: b.head + 17, lean: up(3) }],
        [0.36, { head: b.head - 3, lean: up(4) }],
        [0.66, { dx: step(15), lean: up(8), sF: 52, eF: 30, ...stride(22) }],
        [1, { dx: step(27), lean: up(6), head: b.head + 2, sF: 64, eF: 20, sB: -14, eB: 12, ...plant }],
      ];
      break;
    case 'own':
      duration = 1050;
      steps = standing
        ? [
            [0.2, { turn: -1, head: b.head - 4 }],
            [0.44, { face: -1, turn: 1, lean: b.lean + 2, sF: 30, eF: 70 }],
            [0.72, { face: -1, dx: 13, lean: b.lean + 4, sF: -16, eF: 14, sB: 18, eB: 16, ...stride(22) }],
            [
              1,
              {
                face: -1,
                dx: 27,
                lean: b.lean + 3,
                head: b.head - 4,
                sF: 10,
                eF: 12,
                sB: -8,
                eB: 10,
                ...plant,
              },
            ],
          ]
        : [
            [0.25, { turn: -1, head: b.head - 4 }],
            [0.6, { turn: -1, lean: back(6), sF: 44, eF: 96 }],
            [1, { turn: -1, lean: back(8), head: b.head + 10, sF: 48, eF: 104, sB: 20, eB: 60 }],
          ];
      break;
    case 'refuse':
      duration = 900;
      steps = [
        [0.2, { lean: back(5), head: b.head - 6, dx: step(-4) }],
        [0.46, { lean: back(9), dx: step(-10), ...HIPS, ...(standing ? { hB: -11, kB: 5 } : {}) }],
        [0.58, { lean: back(9), dx: step(-11), ...HIPS, turn: 0.45 }],
        [0.7, { lean: back(9), dx: step(-12), ...HIPS, turn: 1 }],
        [0.82, { lean: back(9), dx: step(-12), ...HIPS, turn: 0.5 }],
        [
          1,
          {
            lean: back(10),
            dx: step(-12),
            head: b.head - 8,
            ...HIPS,
            turn: 1,
            ...(standing ? { hB: -11, kB: 5 } : {}),
          },
        ],
      ];
      break;
    case 'insisted':
      duration = 1500;
      steps = [
        [0.12, { head: b.head + 20, lean: b.lean + 7 }],
        [0.3, { head: b.head + 24, lean: b.lean + 8, sF: 62, eF: 144 }],
        [0.5, { head: b.head + 24, lean: b.lean + 9, sF: 62, eF: 144, py: b.py + (standing ? 2 : 0) }],
        [0.62, { head: b.head - 12, lean: b.lean + 2, sF: 22, eF: 30 }],
        [0.82, { dx: step(10), lean: up(11), head: b.head + 16, sF: 10, eF: 8, sB: 2, eB: 6, ...stride(17) }],
        [
          1,
          {
            dx: step(20),
            lean: up(12),
            head: b.head + 19,
            sF: 12,
            eF: 6,
            sB: 6,
            eB: 4,
            ...(standing ? { hF: 4, kF: 2, hB: -6, kB: 6 } : {}),
          },
        ],
      ];
      break;
    case 'timeout':
      duration = 1300;
      steps = [
        [0.16, { head: b.head - 22 }],
        [0.3, { head: b.head - 20, turn: 0.4 }],
        [0.42, { head: b.head - 18, turn: -1 }],
        [0.58, { head: b.head - 8, turn: 1 }],
        [0.76, { head: b.head + 9, lean: b.lean - 2, sF: 30, eF: 104, sB: 10, eB: 104, py: b.py - 2.5 }],
        [1, { head: b.head + 10, lean: b.lean - 1, sF: 26, eF: 96, sB: 8, eB: 98, py: b.py - 1 }],
      ];
      break;
    case 'later':
      duration = 1000;
      steps = [
        [0.26, { sF: 80, eF: 38, lean: back(3) }],
        [0.5, { sF: 78, eF: 44, lean: back(4), turn: -1, dx: step(-4) }],
        [0.76, { sF: 74, eF: 50, lean: back(5), turn: -1, dx: step(-7) }],
        [
          1,
          {
            sF: 70,
            eF: 54,
            lean: back(5),
            head: b.head + 3,
            turn: -1,
            dx: step(-8),
            ...(standing ? { hB: -10, kB: 4 } : {}),
          },
        ],
      ];
      break;
  }
  // Lying down at the alarm there is no stepping or turning round: the same six answers, from the pillow.
  if (stance === 'lie') {
    // Rolls to face the wall, hand tucked under her head.
    if (kind === 'own')
      steps = [
        [0.3, { turn: 0.4, head: b.head + 4 }],
        [0.6, { turn: -1, lean: -70, sF: 150, eF: 120 }],
        [1, { turn: -1, lean: -68, head: b.head + 10, sF: 158, eF: 150, sB: 30, eB: 50 }],
      ];
    // Sinks into the pillow with a forearm over her eyes.
    if (kind === 'refuse')
      steps = [
        [0.3, { lean: -78, turn: 0.5 }],
        [0.6, { lean: -80, turn: 1, sF: 150, eF: 120 }],
        [0.8, { lean: -80, turn: 0.5, sF: 162, eF: 138 }],
        [1, { lean: -81, turn: 1, head: b.head + 8, sF: 164, eF: 140, sB: 6, eB: 14 }],
      ];
    if (kind === 'timeout')
      steps = [
        [0.2, { lean: -62, head: b.head - 16 }],
        [0.45, { lean: -60, head: b.head - 14, turn: -1 }],
        [0.7, { lean: -64, head: b.head - 4, turn: 1, sF: 34, eF: 70 }],
        [1, { lean: -70, head: b.head + 2, sF: 26, eF: 50, sB: 14, eB: 40 }],
      ];
    if (kind === 'later')
      steps = [
        [0.3, { sF: 84, eF: 8 }],
        [0.6, { sF: 80, eF: 14, turn: -1 }],
        [1, { lean: -77, sF: 78, eF: 16, turn: -1 }],
      ];
  }
  const frames: ActFrame[] = [{ at: 0, pose: { ...b } }];
  let held: Pose = { ...b };
  for (const [at, patch] of steps) {
    // Unlisted joints return to rest, except where she now stands and which way she faces.
    held = { ...b, dx: held.dx, face: held.face, ...patch };
    frames.push({ at, pose: held });
  }
  return { duration, frames };
}

/** The CSS transform of each joint for a pose. Keys are the `data-j` names in the figure markup. */
export function jointTransforms(p: Pose): Record<string, string> {
  const r = (deg: number) => `rotate(${deg.toFixed(1)}deg)`;
  return {
    flip: `scaleX(${p.face.toFixed(2)})`,
    move: `translate(${p.dx.toFixed(1)}px,0px)`,
    pelvis: `translate(0px,${p.py.toFixed(1)}px)`,
    torso: r(p.lean),
    head: `${r(p.head)} scaleX(${p.turn.toFixed(2)})`,
    armF: r(-p.sF),
    elbF: r(-p.eF),
    armB: r(-p.sB),
    elbB: r(-p.eB),
    legF: r(-p.hF),
    kneeF: r(p.kF),
    legB: r(-p.hB),
    kneeB: r(p.kB),
  };
}
