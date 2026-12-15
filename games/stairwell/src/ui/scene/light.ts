/** The light for a minute of the day. Pure. */
export interface Light {
  skyTop: string;
  skyLow: string;
  /** 1 in full day, 0 at night. */
  day: number;
  /** Lamps are lit in homes where somebody is up. */
  lamps: boolean;
  /** Sun (or moon) over the terrace. */
  orb: { x: number; y: number; color: string };
}

type Key = [minute: number, top: string, low: string, day: number];
const KEYS: Key[] = [
  [330, '#1b2540', '#46506a', 0.06],
  [390, '#7390aa', '#c9c6bd', 0.45],
  [450, '#93aebd', '#ecd9b8', 0.66],
  [510, '#a9c2ca', '#eee2c6', 0.9],
  [570, '#b5cdd1', '#f0e8d4', 1],
  [990, '#b5cbcc', '#f2e3c0', 1],
  [1080, '#8f9fb0', '#eeb27a', 0.62],
  [1140, '#4d5f80', '#c98563', 0.25],
  [1200, '#27324c', '#55556b', 0.05],
  [1260, '#182034', '#2d3650', 0],
];

export function mix(a: string, b: string, k: number): string {
  const part = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(part(a, i) + (part(b, i) - part(a, i)) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

export function lightAt(clock: number): Light {
  const last = KEYS[KEYS.length - 1] as Key;
  const first = KEYS[0] as Key;
  const t = Math.max(first[0], Math.min(last[0], clock));
  const i = Math.max(
    1,
    KEYS.findIndex(([m]) => m >= t),
  );
  const a = KEYS[i - 1] as Key;
  const b = KEYS[i] as Key;
  const k = (t - a[0]) / (b[0] - a[0]);
  const day = a[3] + (b[3] - a[3]) * k;
  const late = clock >= 1185;
  const night = late || clock < 390;
  const across = late ? 0.25 + (clock - 1185) / 300 : night ? 0.3 : (t - 390) / 780;
  return {
    skyTop: mix(a[1], b[1], k),
    skyLow: mix(a[2], b[2], k),
    day,
    lamps: day < 0.7,
    orb: {
      x: 14 + across * 124,
      y: night ? 15 : 36 - Math.sin(Math.PI * Math.min(1, Math.max(0, across))) * 25,
      color: night ? '#f3ecdd' : day < 0.7 ? '#eba257' : '#f6d588',
    },
  };
}
