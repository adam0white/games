/** Edition0.6.1: dialling is not the whole promised call. A distraction tests whether she stays. */

import { is016Text } from './edition.ts';
import type { Moment } from './types.ts';

const CALLS: Readonly<Record<number, { interrupted: string; talked: string }>> = {
  8: {
    interrupted:
      'Mum wants to explain the tomato in her photo. A recipe video starts on the seat beside Dilan.',
    talked:
      'The tomato came from the plant on Mum’s balcony. Dilan had thought it was a photograph of a sunset.',
  },
  10: {
    interrupted:
      'Mum asks if Aylin kept the cake tin. The stop announcement drowns out the rest of her question.',
    talked: 'Aylin had put the cake tin inside a larger tin. They worked out which cupboard it must be in.',
  },
};
export const mumCall = (day: number): Moment => ({
  id: `mum-attention-${day}`,
  day,
  at: 18 * 60 + 14,
  place: 'phone',
  when: (c) => c.chosen[`bus-${day}`] === 'call',
  scene: (c) => {
    if (!is016Text(c)) return `${CALLS[day]?.interrupted} Dilan promised Mum twenty minutes.`;
    const interruption =
      day === 8
        ? '“It’s a tomato,” Mum says. A recipe video starts on Dilan’s phone.'
        : '“Has Aylin still got my tin? The one I brought the birthday cake in?” Mum asks. A stop announcement drowns out the rest.';
    return `${interruption} They’re three minutes into the twenty minutes Dilan promised.`;
  },
  pull: {
    to: 'scroll',
    line: 'Keep the line open. You can look at your phone while Mum talks.',
  },
  options: [
    {
      id: 'listen',
      ink: (c) =>
        is016Text(c) ? 'Put the phone to your ear. Listen to Mum.' : 'Put the screen away. Let Mum finish.',
      label: 'listen to Mum',
      action: 'listen-to-mum',
      duration: 17,
      effort: 0.2,
      focus: 0.5,
      advertises: { belonging: 0.15, esteem: -0.15 },
      gives: { belonging: 0.45, meaning: 0.2 },
      norms: [{ normId: 'kindness-to-parents', relation: 'fulfills' }],
      phrase: { id: 'mum-time', kind: 'redirect', text: 'Make time to talk' },
      done: (c) => {
        const conversation = CALLS[day]?.talked ?? '';
        return is016Text(c) ? `${conversation} They talked for the full twenty minutes.` : conversation;
      },
    },
    {
      id: 'later',
      ink: 'Say you have to go. Leave the rest for tomorrow.',
      label: 'end the call early',
      action: 'end-call',
      duration: 2,
      advertises: { rest: 0.2 },
      gives: { rest: 0.1 },
      done: '“Tomorrow, then,” Mum said. Today’s promised call was still unfinished.',
    },
    {
      id: 'scroll',
      ink: 'Keep the line open and look at your phone.',
      label: 'watch while Mum talks',
      action: 'scroll',
      duration: 17,
      advertises: { leisure: 0.3 },
      gives: { leisure: 0.05, meaning: -0.1 },
      tags: ['temptation'],
      norms: [{ normId: 'keep-promise', relation: 'violates' }],
      done: 'Mum asked if she was still there. Dilan asked her to start again, but the bus had reached her stop. The promised conversation was unfinished.',
    },
  ],
});
