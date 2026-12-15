/** The pages between cards: how each day opens, and the one thing he would say about it at night. */
import { done, type Story } from './view.ts';

const did = (s: Story, id: string) => done(s, id) === true;
const freely = (s: Story, id: string) => {
  const o = s.did[id]?.outcome;
  return o === 'said' || o === 'alone';
};

/** One or two lines for the top of a day. Days that were skipped get one line and never a list. */
export function opening(s: Story, part: number): string[] {
  switch (part) {
    case 1:
      return ['The alarm goes at five. Other years somebody woke him.'];
    case 2:
      return did(s, 'hl-1-plain')
        ? ['Three days. He has learned to say “one” to the baker. It takes him the whole queue.']
        : ['Three days. The second pide is still on the counter. It has gone hard enough to knock on.'];
    case 3:
      return ['Ten days. The bread got later by a minute each evening.'];
    case 4:
      return [
        'Ten days. He has been back to the doctor twice.',
        'The tablet is by his tea glass this morning. He put it there himself.',
      ];
    case 5:
      return ['Three days. Tomorrow is the holiday. The street has been washing its steps since yesterday.'];
    default:
      return [];
  }
}

/** What he would say about the day, in one sentence. */
export function evening(s: Story, part: number): string {
  switch (part) {
    case 1:
      if (freely(s, 'hl-1-call'))
        return 'I told her about the bread. I don’t know why that was the hard part.';
      if (did(s, 'hl-1-table-b')) return 'I sat down for it. That’s a day.';
      return 'It’s a day. It went.';
    case 2:
      if (freely(s, 'hl-2-walk'))
        return 'I went as far as the tree. It’s further than it looks from the window.';
      if (freely(s, 'hl-2-door')) return 'Her radio works. It turns out mine has all along.';
      return 'A Friday. They’re all the same length. That’s the trouble with them.';
    case 3:
      if (freely(s, 'hl-3-call')) return 'She knows. She’s coming anyway. I expect those are the same thing.';
      if (did(s, 'hl-3-walk')) return 'They’ve painted the corridor. Nobody told me.';
      return 'I was seen today, on a step, by the whole street. It wasn’t the worst part.';
    case 4:
      return did(s, 'hl-4-walk')
        ? 'I stood under the tree and they all came out round me, like water round a post.'
        : 'She never said rest. Thirty-five years, and I’ve been quoting a woman I made up.';
    case 5:
      if (freely(s, 'hl-5-call')) return 'Neither of us knows how to do tomorrow. That’s two of us, then.';
      if (did(s, 'hl-5-walk')) return 'The stone is clean. Somebody lent me a cloth.';
      return 'One more sleep. That’s what we used to tell the girl.';
    default:
      return '';
  }
}
