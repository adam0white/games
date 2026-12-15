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
  secret(_a, b) {
    return [
      {
        helped: 'you kept what I had told you in confidence.',
        sore: `you told ${b} what I had told you in confidence.`,
        missed: 'you never answered my note, and I had to explain myself in front of everyone.',
      },
      {
        helped: 'you told me what was holding up the payment, and I kept the repairer.',
        sore: 'you would not tell me what was holding up the payment, and I had to cancel the repairer.',
        missed: 'you never answered my note, and I had to cancel the repairer.',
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
