/** Edition0.6.1: dialling is not the whole promised call. A distraction tests whether she stays. */

import { hasPlaytestCorrections, hasStoryCorrections } from './edition.ts';
import type { Moment } from './types.ts';

const interruptions = [
  'Mum wants to explain the tomato in her photo. A recipe video starts on the seat beside Dilan.',
  'Mum starts to tell Dilan what she was about to say yesterday. Someone stands up and knocks Dilan’s elbow.',
  'Mum asks if Aylin kept the cake tin. The stop announcement drowns out the rest of her question.',
  'Mum puts down the phone to find her glasses. Dilan’s screen lights up with a delivery alert.',
  'Mum asks what Dilan can see out the window. The window goes dark as they pass under the bridge.',
];
const conversations = [
  'The tomato came from the plant on Mum’s balcony. Dilan had thought it was a photograph of a sunset.',
  'Mum remembered what she’d meant to say yesterday. Then she forgot who had told her.',
  'Aylin had put the cake tin inside a larger tin. They worked out which cupboard it must be in.',
  'Mum found her glasses on the table. “I could have sworn I checked there,” she said from the next room.',
  'Mum asked what Dilan could see out the window. She described the bakery closing for the night.',
];
export const MUM_CALLS: Moment[] = [8, 9, 10, 11, 12].map((day) => ({
  id: `mum-attention-${day}`,
  day,
  at: (c) => (day === 12 && c.flags.w2?.earlyBus ? 17 * 60 + 29 : 18 * 60 + 14),
  place: 'phone',
  when: (c) => c.chosen[`bus-${day}`] === 'call',
  scene: (c) =>
    hasStoryCorrections(c.version)
      ? `${interruptions[day - 8]} Dilan promised Mum twenty minutes.`
      : 'Mum answers. A video starts playing on the seat beside Dilan. Mum pauses halfway through a sentence. Dilan promised her twenty minutes, not just a hello.',
  pull: {
    to: 'scroll',
    line: (c) =>
      hasStoryCorrections(c.version)
        ? 'Keep the line open. You can look at your phone while Mum talks.'
        : 'Keep the line open. You can listen and watch at the same time.',
  },
  options: (c) => [
    {
      id: 'listen',
      ink: 'Put the screen away. Let Mum finish.',
      label: 'listen to Mum',
      action: 'listen-to-mum',
      duration: 17,
      effort: 0.2,
      focus: 0.5,
      advertises: { belonging: 0.15, esteem: -0.15 },
      gives: { belonging: 0.45, meaning: 0.2 },
      norms: [{ normId: 'kindness-to-parents', relation: 'fulfills' }],
      phrase: hasPlaytestCorrections(c.version)
        ? { id: 'mum-time', kind: 'redirect', text: 'Make time to talk' }
        : { id: 'ten', kind: 'redirect', text: 'It’s ten minutes' },
      done: (c) =>
        hasStoryCorrections(c.version)
          ? conversations[day - 8]!
          : 'She put the screen away. Mum finished the story. They talked until Dilan’s stop.',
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
      ink: (c) =>
        hasStoryCorrections(c.version)
          ? 'Keep the line open and look at your phone.'
          : 'Keep the line open and watch the video.',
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
  after: (s, chosen) => {
    if (chosen === 'listen') s.flags.calls = (s.flags.calls ?? 0) + 1;
  },
}));
