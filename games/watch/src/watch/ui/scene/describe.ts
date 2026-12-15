/** Pure: the scene in plain sentences for a screen reader, one per wall and one for the village. */
import { isNight, type ScenePerson, type SceneState, type SceneWall } from './types.ts';

function list(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

const DOING: Record<ScenePerson['condition'], string> = {
  awake: 'keeps watch',
  tired: 'keeps watch but looks tired',
  asleep: 'is asleep at the post',
  afraid: 'keeps watch but looks afraid',
  frozen: 'is frozen with fear',
  hurt: 'is hurt',
  down: 'is down and cannot stand',
  praying: 'is praying',
  resting: 'is sitting down',
  unseen: 'stands in the dark',
};

function whereWords(p: ScenePerson, s: SceneState): string {
  if (p.at.kind === 'home') return 'has gone home';
  if (p.at.kind === 'hall') return 'is in the hall';
  if (p.at.kind === 'away') return 'is away';
  if (p.at.kind === 'post')
    return `stands at ${s.walls.find((w) => w.id === (p.at.kind === 'post' ? p.at.wall : ''))?.name ?? 'another wall'} instead`;
  return 'is in the village';
}

function wallSentence(s: SceneState, wall: SceneWall): string {
  if (wall.fallen) return `${wall.name}: this stretch has fallen and cannot be stood.`;
  const parts: string[] = [];
  const here = s.people.filter((p) => p.at.kind === 'post' && p.at.wall === wall.id);
  const missing = s.people.filter(
    (p) => p.assigned?.wall === wall.id && !(p.at.kind === 'post' && p.at.wall === wall.id),
  );
  for (const p of here) parts.push(`${p.name} ${DOING[p.condition]}`);
  for (const p of missing) parts.push(`${p.name} is posted here but ${whereWords(p, s)}`);
  if (parts.length === 0) parts.push('nobody is posted');
  if (s.lantern.lit === wall.id) parts.push('the lantern lights this wall');
  const near = s.threats.filter((t) => t.wall === wall.id && t.state !== 'fled');
  for (const kind of ['wolf', 'thief', 'unknown'] as const) {
    const mine = near.filter((t) => t.kind === kind);
    if (mine.length === 0) continue;
    const name =
      kind === 'unknown'
        ? 'something'
        : mine.length > 1
          ? `${kind === 'wolf' ? 'wolves' : 'thieves'}`
          : `a ${kind}`;
    const over = mine.some((t) => t.state === 'over');
    const at = mine.some((t) => t.state === 'at-wall');
    const close = Math.min(...mine.map((t) => t.distance));
    const plural = kind !== 'unknown' && mine.length > 1;
    parts.push(
      over
        ? `${name} ${plural ? 'are' : 'is'} over the wall`
        : at
          ? `${name} ${plural ? 'are' : 'is'} at the foot of the wall`
          : kind === 'unknown'
            ? `something moves in the dark ${close < 0.5 ? 'close by' : 'far off'}`
            : `${name} ${plural ? 'are' : 'is'} ${close < 0.5 ? 'close' : 'coming from the trees'}`,
    );
  }
  if (near.length === 0 && s.tracks.includes(wall.id)) parts.push('there are tracks in the snow beyond it');
  if (wall.breached && !near.some((t) => t.state === 'over')) parts.push('this wall was crossed tonight');
  const text = list(parts);
  return `${wall.name}: ${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

function villageSentence(s: SceneState): string {
  const g = s.grain;
  const lost = Math.max(0, g.atDusk - g.sacks);
  const store =
    g.sacks <= 0
      ? 'The store is empty'
      : g.sacks < g.food
        ? 'The store holds less than the food the village needs'
        : g.sacks < g.seed
          ? 'The store holds the food the village needs, but not the seed'
          : 'The store holds the food and the seed';
  const taken = lost > 0 ? `, and ${lost === 1 ? 'a sack has' : 'sacks have'} been taken tonight` : '';
  const b = s.bell;
  const rope = b.snapped
    ? 'The bell rope has snapped'
    : b.strands >= b.of
      ? 'The bell rope is sound'
      : b.strands <= 2
        ? 'The bell rope hangs by a few strands'
        : 'The bell rope is fraying';
  const lit = s.houses.filter((h) => h.lit && !h.ruin).length;
  const windows = !isNight(s.phase)
    ? ''
    : lit === 0
      ? ' Every window is dark.'
      : ` ${lit === 1 ? 'One window is' : 'Some windows are'} still lit.`;
  return `Village: ${store}${taken}. ${rope}.${windows}`;
}

/** One sentence per wall, west to east, then one for the village (store, bell rope, windows). */
export function describe(s: SceneState): string[] {
  return [...s.walls.map((w) => wallSentence(s, w)), villageSentence(s)];
}
