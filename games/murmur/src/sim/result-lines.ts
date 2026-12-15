/**
 * Other ways to tell an outcome that can happen on several days of one week. Editions with facts use them, so a result
 * is not printed word for word twice. The first telling is the authored line; older editions always keep it.
 */
const RETELLINGS: Readonly<Record<string, readonly string[]>> = {
  'She was up before the second alarm.': [
    'She turned the alarm off and stood up. The floor was cold.',
    'She was in the kitchen when the second alarm rang.',
    'She got up at the first ring and opened the curtains.',
    'She sat up, then stood. The kettle was on by seven.',
  ],
  'She slept through the second alarm, and the third.': [
    'She turned over. When she looked again, it was after seven.',
    'She put the phone under the pillow. It rang there twice.',
    'She slept until the bus she usually takes had gone past.',
    'Five minutes became half an hour.',
  ],
  'She walked around the yard. She came back and fell asleep in front of the delivery board. Murat saw her.':
    [
      'She drank the water and walked past the vans. Back at the board, her head dropped twice. Murat put the radio on.',
      'She walked around the yard until her hands were cold. She was still tired, and she sent one van to the wrong street.',
      'She drank two cups of water and walked to the gate and back. She read the last labels standing up.',
    ],
  '“It was the ring road again.” Murat didn’t look up. “It’s very unlucky, that road.”': [
    '“The ring road,” she said. Murat wrote nothing down. He put the cap back on his pen.',
    '“The ring road.” Murat said he drives that road too. He said it was clear this morning.',
    'She said it was the ring road. Murat had already turned back to the board.',
  ],
  'She kept scrolling and missed her stop by two stops.': [
    'She looked up two stops too late and walked back in the dark.',
    'She scrolled past her stop again. The driver called out the last one.',
    'She watched other people’s kitchens until the bus was nearly empty. Then she walked home.',
  ],
  'She lay awake past midnight because of the coffee.': [
    'The coffee kept her awake. She heard the last bus go by.',
    'She was still awake at half past twelve. It was the coffee.',
    'The coffee kept her up again. She turned the pillow over four times.',
  ],
};

/** The first telling not yet used in this run, or the authored line once every telling has been used. */
export function freshResult(used: string[] | undefined, line: string): string {
  const retellings = RETELLINGS[line];
  if (!used || !retellings) return line;
  const next = [line, ...retellings].find((candidate) => !used.includes(candidate)) ?? line;
  if (!used.includes(next)) used.push(next);
  return next;
}
