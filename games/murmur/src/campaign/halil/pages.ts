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
        'Halil is sixty-one. It is his first Ramadan since Nuran, his wife, died.',
        'The alarm goes at five so he can eat before dawn. In Ramadan he goes without food or water from dawn to sunset. Other years Nuran woke him.',
      ];
    case 2:
      return did(s, 'hl-1-plain')
        ? ['He has learned to say “one” to the baker. It takes him the whole queue.']
        : ['The second loaf is still on the counter. It has gone hard enough to knock on.'];
    case 3:
      return [
        'Every evening the sunset call comes a minute or so later, and the bread with it.',
        freely(s, 'hl-2-door')
          ? 'Hacer’s radio works. She has come over twice to say so, and stood in the kitchen both times.'
          : did(s, 'hl-2-door')
            ? 'Hacer’s radio works. He hears it through the wall. She has not been in since.'
            : 'Hacer’s radio is still on the news, turned down low, the way he left it on her mat.',
      ];
    case 4:
      return [
        'He has been back to the doctor twice. The second time, his blood pressure was down.',
        'DOCTOR: Then you can fast. The tablet every evening, with your water. Two glasses before dawn. If you get dizzy you drink, whatever the hour, and you come to me.',
        'He was allowed to stop fasting while he was ill. He has written down the days he’ll fast later to make up for it.',
        'The tablet box is by his tea glass. The lid still says MORNING. He put it there himself.',
        did(s, 'hl-3-plain')
          ? 'Osman walks past the workshop without looking in. He has a date for the rent, and it has not come yet.'
          : 'Osman looks in at the workshop window every morning. “Soon” was eleven days ago.',
      ];
    case 5:
      return [
        'Tomorrow is Eid, the holiday that ends Ramadan. People here visit each other after the morning prayer. The street has been washing its steps since yesterday.',
        freely(s, 'hl-4-door')
          ? 'Hacer’s plate has been across the landing and back since the güllaç. Nobody knocks for it now.'
          : did(s, 'hl-4-door')
            ? 'Hacer’s plate is back on his counter with walnuts on it. She knocked once and did not wait.'
            : 'Hacer’s plate is back on his counter, washed. She left it on his mat and did not knock.',
      ];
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
