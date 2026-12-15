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
      // Said first and plainly, for a reader in fresh grief who came here by a link and not the title page.
      return [
        'Halil is sixty-one. It is his first Ramadan since his wife died.',
        'The alarm goes at five. Other years somebody woke him.',
      ];
    case 2:
      return did(s, 'hl-1-plain')
        ? ['Three days of it. He has learned to say “one” to the baker. It takes him the whole queue.']
        : ['Three days of it. The second pide is still on the counter. It has gone hard enough to knock on.'];
    case 3:
      return ['Every evening the sunset call comes a minute or so later, and the bread with it.'];
    case 4:
      return [
        'He has been back to the doctor twice. The second time, his blood pressure was down.',
        'DOCTOR: Then you can fast. The tablet every evening, with your water. Two glasses before dawn. If you get dizzy you drink, whatever the hour, and you come to me.',
        'He will make up the days he missed after the holiday. He has written them on the calendar.',
        'The tablet box is by his tea glass. The lid still says MORNING. He put it there himself.',
      ];
    case 5:
      return ['Tomorrow is the holiday. The street has been washing its steps since yesterday.'];
    default:
      return [
        'Nobody drums. He wakes at three anyway.',
        'There is a clean shirt over the chair. He ironed it himself, and you can tell.',
      ];
  }
}

/** What he would say about the day, in one sentence. */
export function evening(s: Story, part: number): string {
  switch (part) {
    case 1:
      if (did(s, 'hl-1-call')) return 'I told her about the bread. I didn’t do it well.';
      if (did(s, 'hl-1-table-b')) return 'I sat down for it. That’s a day.';
      return 'It’s a day. It went.';
    case 2:
      if (freely(s, 'hl-2-walk'))
        return 'I went as far as the tree. It’s further than it looks from the window.';
      if (did(s, 'hl-2-walk')) return 'I went as far as the tree. I didn’t stop.';
      if (freely(s, 'hl-2-call'))
        return s.did['hl-2-call']?.outcome === 'said' && s.did['hl-2-call'].wording === 0
          ? 'I told her about the oven and she laughed. I’d have told her in January, if I’d known.'
          : 'She eats over the sink too. I don’t know where she gets it from.';
      if (freely(s, 'hl-2-door')) return 'It was a loose wire. I took an hour over it.';
      return 'A Friday. They’re all the same length. That’s the trouble with them.';
    case 3:
      if (freely(s, 'hl-3-call')) return 'She knows. She’s coming anyway. I expect those are the same thing.';
      if (did(s, 'hl-3-call')) return 'She knows. I could have said it better.';
      if (did(s, 'hl-3-walk')) return 'They’ve painted the corridor. Nobody told me.';
      return 'I was seen today, on a step, by the whole street. It wasn’t the worst part.';
    case 4:
      if (freely(s, 'hl-4-walk')) return 'We stood in the way, the two of us. Nobody minded.';
      return did(s, 'hl-4-walk')
        ? 'Nine people. I counted them so as not to look at the tree.'
        : 'She never said rest. Thirty-five years, and I’ve been quoting a woman I made up.';
    case 5:
      if (freely(s, 'hl-5-call')) return 'Neither of us knows how to do tomorrow. That’s two of us, then.';
      if (freely(s, 'hl-5-walk')) return 'The stone is clean. Somebody lent me a cloth.';
      if (did(s, 'hl-5-walk')) return 'The stone is clean. I was quick about it.';
      return 'I went when it was empty. It’s very empty, when it’s empty.';
    default:
      return '';
  }
}
