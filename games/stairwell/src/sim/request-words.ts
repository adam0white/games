/** How each resident remembers a contested request. Kept beside the scenes in hf-situations.ts. */
import type { Rid } from './building-cast.ts';
import type { ContestedSituation } from './building-types.ts';
import { nameOf } from './building-words.ts';

/** For each person in the request: what they say when helped, let down, and when you never answered. */
type Telling = { helped: string; sore: string; missed: string };
const tellings: Record<
  ContestedSituation['kind'],
  (a: string, b: string, variant: 0 | 1) => [Telling, Telling]
> = {
  favour(a, b, variant) {
    const cart = variant === 0 ? 'the handcart' : 'the trolley';
    return [
      {
        helped: `you used ${cart} to bring my heavy order.`,
        sore: `you gave ${b} the only trip with ${cart}, and my order went back into storage.`,
        missed: `you never answered about ${cart}, and my order went back into storage.`,
      },
      {
        helped: 'you helped me unload the van.',
        sore: `you gave ${a} the only trip with ${cart}, and the van left before I could unload.`,
        missed: `you never answered about ${cart}, and my boxes stayed on the van.`,
      },
    ];
  },
  blame(a, b, variant) {
    const broken = variant === 0 ? 'the landing lamp' : 'the hall mirror';
    return [
      {
        helped: `you wrote down that ${broken} had a loose bracket.`,
        sore: `you took ${b}’s word about ${broken}, and I had to pay.`,
        missed: `you left the record about ${broken} blank, and I got half the bill.`,
      },
      {
        helped: `you wrote down what I saw happen to ${broken}.`,
        sore: `you took ${a}’s word about ${broken}, and it went on the shared bill.`,
        missed: `you left the record about ${broken} blank, and I got half the bill.`,
      },
    ];
  },
  loan(a, b, variant) {
    const ladder = variant === 0 ? 'the ladder' : 'the stepladder';
    return [
      {
        helped: `you brought ${ladder} back to me.`,
        sore: `you let ${b} keep ${ladder}, and my shutter rattled all night.`,
        missed: `you never settled who had ${ladder}, and my shutter stayed open.`,
      },
      {
        helped: `you gave me more time with ${ladder}.`,
        sore: `you took ${ladder} back to ${a} before I had emptied the cupboard.`,
        missed: `you never settled who had ${ladder}, and I missed the collection.`,
      },
    ];
  },
  line(a, b, variant) {
    const wash = variant === 0 ? 'a wet rug' : 'two wet blankets';
    return [
      {
        helped: 'you hung my sheets on the free line.',
        sore: `you gave the free line to ${b}, and my guest had damp sheets.`,
        missed: 'you never answered about the washing line, and my sheets stayed wet.',
      },
      {
        helped: `you hung ${wash} on the free line for me.`,
        sore: `you gave the free line to ${a}, and I had ${wash} in the bath.`,
        missed: `you never answered about the washing line, and I had ${wash} in the bath.`,
      },
    ];
  },
  noise(a, b, variant) {
    const job = variant === 0 ? 'the shelf' : 'the curtain rail';
    return [
      {
        helped: 'you kept the stairwell quiet when I had a headache.',
        sore: `you drilled for ${b} while I had a headache.`,
        missed: 'you never answered about the noise, and I heard all of it.',
      },
      {
        helped: `you put up ${job} for me.`,
        sore: `you kept the hour quiet for ${a}, and the drill went back before ${job} was up.`,
        missed: `you never answered about the drill, and I spoiled ${job} alone.`,
      },
    ];
  },
  table(a, b) {
    return [
      {
        helped: 'you carried the folding table up for my guests.',
        sore: `you gave the folding table to ${b}, and my guests ate off their knees.`,
        missed: 'you never answered about the folding table, and my guests ate standing.',
      },
      {
        helped: 'you carried the folding table up for my papers.',
        sore: `you gave the folding table to ${a}, and I missed the post.`,
        missed: 'you never answered about the folding table, and I missed the post.',
      },
    ];
  },
  notice(hacer, sevim) {
    return [
      {
        helped: 'you put up my notice in my own words.',
        sore: `you put up ${sevim}’s version of my notice, with the red pencil in it.`,
        missed: 'you left the frame by the street door empty.',
      },
      {
        helped: 'you put up the notice as I had corrected it.',
        sore: `you put up ${hacer}’s notice without my correction.`,
        missed: 'you left the frame by the street door empty.',
      },
    ];
  },
  door() {
    return [
      {
        helped: 'you bolted the street door when I asked.',
        sore: 'you left the street door on the latch for a stranger. My vote rested on that.',
        missed: 'you never answered about the street door, and I had to see to it myself.',
      },
      {
        helped: 'you left the street door on the latch when I asked.',
        sore: 'you chose to bolt the street door. My vote rested on that.',
        missed: 'you never answered about the street door, and my visitor had no way in.',
      },
    ];
  },
  pump() {
    return [
      {
        helped: 'you kept my name off the board.',
        sore: 'you let them put my flat on the board. My vote rested on that.',
        missed: 'you never answered my note about the pump money.',
      },
      {
        helped: 'you named the flat, and I paid for the pump.',
        sore: 'you would not tell me whose debt I was paying. My vote rested on that.',
        missed: 'you never answered about the pump money, so I kept mine.',
      },
    ];
  },
};

export function requestMemory(request: ContestedSituation, who: Rid): string {
  const [a, b] = request.people;
  const side = who === a ? 0 : who === b ? 1 : undefined;
  if (side === undefined || request.result === undefined)
    throw Error('This resident had no part in a settled request.');
  const telling = tellings[request.kind](nameOf(a), nameOf(b), request.variant)[side];
  return request.result === 'expired'
    ? telling.missed
    : request.result === side
      ? telling.helped
      : telling.sore;
}
