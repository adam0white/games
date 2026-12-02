// Thumb Duel: the solo ladder and the options. Pure: the page and bots.mjs read the same tables.
//
// The ladder is the bots, one rank after another (brain.js rankSkill reads kit/curve.js for each rank's skill). A won
// match opens the next rank. Rank FINAL is the final: always best of 7. After it the ranks go on as crowns, each a
// little harder, with no last one. Climbing also opens duels: a new player meets six clear duels first, and one more
// joins at each of the next ranks (UNLOCKS). Two players on one phone get every duel the Duels option allows.
import { KINDS } from './sim.js';

export const RANKS = 8;              // ranks 0..7 have names; 7 is the final
export const FINAL = 7;
export const FIRST = ['tug', 'draw', 'catch', 'memory', 'swipe', 'pump'];
export const UNLOCKS = { 1: 'snap', 2: 'sumo', 3: 'launch', 4: 'potato', 5: 'hockey' }; // open at that top rank
export const RETIRED = ['balance']; // least clear in play (NOTES.md 2026-11-29); only "Every duel" deals it

// The Duels option. Each is a list of kinds; on the ladder it is crossed with what is open.
export const ROTATION = {
  mixed: KINDS.filter(k => !RETIRED.includes(k)),
  taps: ['tug', 'draw', 'catch', 'memory', 'pump', 'snap', 'potato'],
  calm: ['draw', 'catch', 'memory', 'launch', 'snap'], // no Balloon (2026-12-02): equal sizes go to the faster tapper
  all: KINDS.slice(),
};
// The options a player can change (kit/settings.js); the first value listed is not necessarily the default.
export const OPTIONS = {
  bot: { values: ['gentle', 'fair', 'fierce'], def: 'fair' },
  series: { values: ['3', '5', '7'], def: '5' },
  rotation: { values: ['mixed', 'taps', 'calm', 'all'], def: 'mixed' },
  look: { values: ['dusk', 'day', 'ink'], def: 'dusk' },
};

// A retired duel opens with the last unlock, for a player who asks for every duel.
const LAST = Math.max(...Object.keys(UNLOCKS).map(Number));
export const unlockedAt = top => KINDS.filter(k => FIRST.includes(k) || Object.entries(UNLOCKS).some(([r, kind]) => kind === k && top >= Number(r)) || (RETIRED.includes(k) && top >= LAST));
// The deck for a match. rank: a ladder rank, or null for two players on one phone. top: the highest rank open.
// Never fewer than three kinds: if the option leaves too few open on the ladder, the open ones are dealt.
export function deckFor(rotation, rank = null, top = 0) {
  const want = ROTATION[rotation] ?? ROTATION.mixed;
  if (rank === null) return want.slice();
  const open = unlockedAt(Math.max(top, rank)), both = want.filter(k => open.includes(k));
  return both.length >= 3 ? both : open.filter(k => !RETIRED.includes(k));
}
// Duels to win: 2, 3 or 4 from the Match length option; the final is always first to 4.
export const winFor = (rank, series = '5') => rank === FINAL ? 4 : ({ 3: 2, 5: 3, 7: 4 })[series] ?? 3;
// t: words.js t
export const rankName = (r, t) => r <= FINAL ? t(`r-${r}`) : t('crown', { n: r - FINAL });
// Where a save from the first version (easy, medium, hard) starts: the first rank past what that player beat. By
// reaction time the old easy bot is about rank 0.35 on the ladder, the old medium 1.2 and the old hard 2.6 (brain.js).
export function topFromOld(solo) {
  const won = l => (solo?.[l]?.won ?? 0) > 0;
  return won('hard') ? 3 : won('medium') ? 2 : won('easy') ? 1 : 0;
}
