/**
 * What raiders do when the granary is empty: they go to the nearest home with someone in it. A grown person at home
 * meets them at the door and is hurt; where only children are home, a child is. So a bare granary still leaves the
 * wall something to guard, and the dusk page names who sleeps behind which wall.
 */
import { injure } from './actor-effects.ts';
import { SECTION_IDS, type SectionId, theSection, WATCH_AGE, type WatcherId } from './config.ts';
import { alert, tell } from './night.ts';
import { ageAt, isHere, isPost, nameOf, villager } from './people.ts';
import { type HomeRaid, nextRandom, type Token, type WatchState } from './state.ts';

/** How badly someone is hurt at their own door, at least and at most. */
const HOME_HURT = [0.2, 0.4] as const;

/** Who will sleep behind each wall tonight: everyone here whom the Keeper has not posted. */
export function homesBehind(s: WatchState): Record<SectionId, WatcherId[]> {
  const out: Record<SectionId, WatcherId[]> = { west: [], gate: [], mill: [], east: [] };
  for (const p of s.community.people)
    if (isHere(s, p) && !s.posts[p.id]) out[villager(s, p.id).home].push(p.id);
  return out;
}

/** The raider `t` has crossed a wall and found no grain. Returns whom it hurt, if anyone was at home. */
export function raidHome(s: WatchState, t: Token): WatcherId | null {
  const from = SECTION_IDS.indexOf(t.section);
  const hurt = new Set(s.tally.homes.map((h) => h.who));
  const home = s.community.people
    .filter((p) => {
      const at = s.place[p.id];
      return isHere(s, p) && !isPost(at) && at !== 'hall' && at !== 'away' && !hurt.has(p.id);
    })
    .map((p) => ({
      p,
      far: Math.abs(SECTION_IDS.indexOf(villager(s, p.id).home) - from),
      grown: ageAt(p, s.minute) >= WATCH_AGE,
    }))
    .sort(
      (a, b) =>
        a.far - b.far ||
        SECTION_IDS.indexOf(villager(s, a.p.id).home) - SECTION_IDS.indexOf(villager(s, b.p.id).home) ||
        Number(b.grown) - Number(a.grown) ||
        a.p.life.bornAt - b.p.life.bornAt,
    )[0];
  if (!home) return null;
  const who = home.p.id as WatcherId;
  const section = villager(s, who).home;
  const [least, most] = HOME_HURT;
  injure(home.p, {
    part: t.kind === 'wolf' ? 'leg' : 'head',
    severity: least + (most - least) * nextRandom(s),
    healRatePerDay: 0.035,
  });
  const raid: HomeRaid = { who, section, over: t.section, kind: t.kind };
  s.tally.homes.push(raid);
  if (!s.yearGrain.hurtAtHome?.includes(who))
    s.yearGrain.hurtAtHome = [...(s.yearGrain.hurtAtHome ?? []), who];
  tell(
    s,
    who,
    {
      at: s.minute,
      channel: 'felt',
      kind: 'hurt',
      placeId: 'home',
      salience: 0.95,
      valence: -0.8,
      summary:
        t.kind === 'wolf'
          ? 'a wolf came into my home and bit me'
          : 'a thief broke into my home and struck me',
      threat: { severity: 0.7, sourceId: section },
      near: true,
    },
    true,
  );
  s.homeThreat[section] = s.minute;
  alert(s, {
    section: t.section,
    kind: 'in',
    who,
    text: homeRaidLine(s, raid),
    slowed: true,
  });
  return who;
}

/** "The granary was empty, so a wolf that crossed the mill wall got into a home behind the east wall and bit Lena." */
export function homeRaidLine(s: WatchState, h: HomeRaid, why = true): string {
  const [came, hurt] = h.kind === 'wolf' ? ['a wolf that crossed', 'bit'] : ['a thief who crossed', 'struck'];
  const where = h.over === h.section ? 'the home behind it' : `a home behind ${theSection(h.section)}`;
  const act = `${came} ${theSection(h.over)} got into ${where} and ${hurt} ${nameOf(s, h.who)}.`;
  return why ? `The granary was empty, so ${act}` : `${act.charAt(0).toUpperCase()}${act.slice(1)}`;
}
