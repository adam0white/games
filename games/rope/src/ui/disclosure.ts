/**
 * Progressive disclosure: the leader's verbs appear when the mountain makes them matter, and a margin note teaches
 * each one as it appears (a hands-on tutorial on the first climb). Kept per season in the save. Reads the climb
 * state; never changes it.
 */

import { type ClimbState, canHear, forkOf, MOUNTAINS } from '../sim/climb.ts';
import { memberOf } from '../sim/party.ts';

export type Feature = 'insist' | 'tell' | 'promise' | 'rope' | 'fix' | 'pack' | 'share';

export interface Disclosure {
  unlocked: Feature[];
  /** Notes already shown. */
  seen: string[];
  /** Lines of the story this climb has shown on the page. The results recall these and no others. */
  told?: string[];
}

export interface Note {
  id: string;
  /** Margin note in the narrator's voice; **x** marks a control name. */
  text: string;
  /** Short instruction shown on the actual opening control. */
  cue?: string;
  /** Control to highlight. */
  lit?: string;
  /** Unlocks this feature when shown. */
  unlock?: Feature;
  /** About the place where the leader stands: it goes once something is decided there. */
  here?: true;
}

export const newDisclosure = (): Disclosure => ({ unlocked: [], seen: [] });

export const has = (d: Disclosure, f: Feature): boolean => d.unlocked.includes(f);

/** The next note due now, if any. `lastLines` are the lines since the climb began. */
export function nextNote(d: Disclosure, s: ClimbState): Note | null {
  const m = MOUNTAINS[s.mountain];
  if (!m) return null;
  const seen = (id: string) => d.seen.includes(id);
  const mod = s.minute - s.day * 1440;
  const leaderInputs = s.inputs.filter((i) => i.t === 'lead').length;
  const leadUpInputs = s.inputs.filter((i) => i.t === 'lead' && i.dir === 'up').length;
  const climbInputs = s.inputs.filter((i) => i.t === 'say' && i.act === 'climb').length;
  const refusal = s.lines.find(
    (l) => l.verdict === 'refused' || l.verdict === 'deferred' || l.verdict === 'modified',
  );
  if (!has(d, 'insist') && refusal)
    return {
      id: 'insist',
      unlock: 'insist',
      text: 'Someone refused or delayed your request, or offered another action. You can wait, offer rest, change your plan, or **insist**. Insisting can turn “not now” into an unwilling yes. It cannot change a firm refusal. It can damage their trust in you.',
    };
  if (s.climbNo === 1) {
    if (!seen('intro-skip') && leadUpInputs === 0 && climbInputs === 0)
      return {
        id: 'lead',
        lit: 'lead',
        text: 'Tap **Lead on** to walk up the path yourself. It does not move anyone else. Each person decides whether to follow, so ask them with **Climb on**. You stop and wait when half or more of the people still climbing are far behind. At the end of a stretch of path, you stop if nobody still out can hear you. Wind makes hearing distance shorter.',
        cue: 'You walk; they choose whether to follow.',
      };
    if (
      !seen('intro-skip') &&
      leadUpInputs > 0 &&
      climbInputs === 0 &&
      // Somebody wants to go down: that is the lesson now.
      !s.members.some((x) => x.homeAt === null && x.asks) &&
      s.members.some((x) => x.homeAt === null && canHear(s, x.id))
    ) {
      const climbing = s.members.every((x) => x.homeAt !== null || x.move?.dir === 'up');
      return {
        id: 'ask',
        lit: 'climb',
        text: climbing
          ? 'They have set off by themselves, and can stop by themselves. You have selected everyone. To ask them to keep climbing, tap climb on, then ask.'
          : 'Ask them to join you. You have selected everyone. Tap climb on, then ask.',
        cue: climbing ? 'Ask them to keep climbing.' : 'Ask them to climb on.',
      };
    }
    const apart =
      leaderInputs > 0 &&
      s.members.some((x) => x.homeAt === null) &&
      !s.members.some((x) => x.homeAt === null && canHear(s, x.id));
    if (!seen('with') && apart)
      return {
        id: 'with',
        lit: 'with',
        text: 'Nobody can hear you from here. **Stay with them** moves you toward the person in the middle by height. It does not make anyone follow you. Or pick someone first and tap **walk to** them.',
      };
    if (!seen('watch') && s.lines.length > 0)
      return {
        id: 'watch',
        text: 'Each person answers for themselves. Their words tell you what they choose.',
      };
  }
  // Only while you stand below the stretch is there something to decide, so this one comes first.
  const fixable = s.leader.pos.place ? m.legs.some((l) => l.from === s.leader.pos.place && l.fixable) : false;
  if (!has(d, 'fix') && fixable)
    return {
      id: 'fix',
      unlock: 'fix',
      here: true,
      lit: 'fix',
      text: 'To **secure a rope** takes 25 minutes. People slip less on that stretch, and a fall there cannot hurt anyone badly.',
    };
  const fork = forkOf(m);
  const choosing = fork !== null && s.leader.pos.place === fork && s.leader.route === null;
  if (!has(d, 'tell') && (choosing || s.known.length > 1))
    return {
      id: 'tell',
      unlock: 'tell',
      ...(choosing ? { here: true as const } : {}),
      lit: 'tell',
      text:
        fork === null || s.leader.route !== null
          ? '**Tell**, under **more moves**, shares what you have learned about the way and the weather.'
          : `${choosing ? 'Two ways lead up from here. People wait here until you choose one.' : 'There are two ways up this mountain.'} Tap **scout** where they part to look at a path before you choose. Or pick someone, open **more requests** and ask for a **scout crossing**. **Tell**, under **more moves**, shares what you learned.`,
    };
  if (!has(d, 'promise') && mod >= 10 * 60 + 30)
    return {
      id: 'promise',
      unlock: 'promise',
      lit: 'promise',
      text: 'The weather changes in the afternoon. Open **more moves**, then **promise** a time to turn back. They expect you to keep your promise.',
    };
  const exposed = s.members.some((x) => {
    const leg = x.pos.leg ? m.legs.find((l) => l.id === x.pos.leg) : null;
    return leg && (leg.kind === 'snow' || leg.kind === 'ridge' || leg.kind === 'gully');
  });
  if (!has(d, 'rope') && (exposed || s.members.some((x) => x.injuries.length > 0)))
    return {
      id: 'rope',
      unlock: 'rope',
      lit: 'rope',
      text: 'The ground is steeper now. Two people tied together can hold each other if one slips, so a fall does less harm. Pick one of them, open **more requests**, then **rope up**. You do not tie in yourself.',
    };
  const available =
    s.members.find((x) => x.homeAt === null && x.rations === 0) ??
    (leaderInputs > 0 ? s.members.find((x) => x.homeAt === null) : undefined);
  if (!has(d, 'pack') && available)
    return {
      id: 'pack',
      unlock: 'pack',
      text: `${available.rations === 0 ? `${memberOf(available.id).name} has no food left. ` : ''}Pick ${memberOf(available.id).name}, then open **more requests** to **take their pack** or **share food** from yours. They can refuse.`,
    };
  return null;
}

export function markSeen(d: Disclosure, n: Note): void {
  if (!d.seen.includes(n.id)) d.seen.push(n.id);
  if (n.unlock && !d.unlocked.includes(n.unlock)) d.unlocked.push(n.unlock);
  if (n.unlock === 'pack' && !d.unlocked.includes('share')) d.unlocked.push('share');
}
