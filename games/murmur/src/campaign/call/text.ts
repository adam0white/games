/** Three scripts for the same four choices. All read the two stories' records. */
import { type Call, type CallId, type CallVariant, did, OFTEN, over } from './rules.ts';

type Raw = readonly (string | false)[];
export interface CallText {
  clock(c: Call): string;
  scene(c: Call): Raw;
  pencil: string;
  yours: string;
  ready: string;
  waiting: string;
  said(c: Call): Raw;
  alone(c: Call): Raw;
  undone(c: Call): Raw;
}

const voices = 'Dilan and Halil have never met. You can speak twice between them.';
const sender = 'Halil sent it to his daughter, Selin. His wife Nuran died last winter.';
const pickup = 'She takes the box out of the returns cage.';
const chair = (c: Call) =>
  c.before.table
    ? 'Halil pulls out a chair. He sits before he picks up the phone.'
    : 'Halil carries the phone to the counter. The chair stays pulled out.';
const telephone = (c: Call) =>
  did(c, 'ring')
    ? 'The phone turns a little on Halil’s kitchen table with each ring.'
    : 'Halil dials from the number on his receipt. It takes him two tries.';
const clipboard = (c: Call) =>
  c.before.owned
    ? 'DILAN: I ticked it before I checked. That was me.'
    : c.before.spokeUp
      ? 'DILAN: Leave it with me, Ece. If they ask, you brought it back like you should.'
      : c.before.blamed
        ? 'ECE: Read it off the box this time, will you?'
        : 'Dilan turns the box round and checks the label against the sheet.';
const back = 'DILAN: I’m here till six. Ask for me.';
const ringsMum = (c: Call) =>
  c.before.calls >= OFTEN
    ? 'On the way home Dilan rings Mum. She has nothing to report. She rings anyway.'
    : 'On the way home Dilan takes her phone out at Mum’s stop. She keeps it in her hand when the bus moves off.';
const nextShift = (variant: CallVariant, c: Call) =>
  c.before.owned
    ? 'At work she puts her initials beside her own corrections.'
    : c.before.spokeUp
      ? 'At work she tells the supervisor why Ece had to bring the box back.'
      : c.before.blamed
        ? variant !== 'delivery' && c.did.ring === 'said'
          ? 'At work she puts the signed correction beside Ece’s sheet.'
          : 'At work she leaves the scanner beside Ece’s sheet. Her own correction is still unsigned.'
        : 'At work she reads the address back before the van leaves.';
const nextMorning = (c: Call) =>
  c.before.table
    ? 'In the morning Halil takes his tea to the table.'
    : c.before.door
      ? 'In the morning Halil leaves the door open for Hacer from across the landing.'
      : 'In the morning Halil eats at the counter. He leaves the chair pulled out.';
const selinLater = (variant: CallVariant, c: Call) =>
  variant === 'combined' && did(c, 'true')
    ? 'When Selin rings, he hears the radio in her kitchen. A man says it’ll rain after four.'
    : c.before.call || did(c, 'true')
      ? 'When Selin rings, he tells her what he’s doing before she asks how he is.'
      : c.before.plain
        ? 'When Rıza drops by, Halil tells him what happened before he’s asked.'
        : 'When Selin rings, he answers. He says he’s fine, then asks if she has time.';

const DELIVERY: Record<CallId, CallText> = {
  ring: {
    clock: () => '16:50',
    scene: (c) => [
      'Ece sets a box beside the returns cage. It says SELIN (HOME), a street, and no door number.',
      'Dilan ticked the box for a complete address. Ece turns the label towards her without saying anything.',
      clipboard(c),
    ],
    pencil: 'There’s a space on the label. Leave it a space.',
    yours: 'Ring him before the van goes.',
    ready: 'She has the sender’s number in front of her.',
    waiting: 'She has the box halfway into the cage.',
    said: () => ['She pulls the box back. The number rings for a long time.'],
    alone: () => ['She has dialled by the time Ece looks round. It rings for a long time.'],
    undone: () => ['She leaves the box in the cage. Half an hour later Halil calls the depot.', pickup],
  },
  plain: {
    clock: (c) => (did(c, 'ring') ? '16:55' : '17:20'),
    scene: (c) => [
      telephone(c),
      chair(c),
      'DILAN, on the phone: I need the number for Selin’s door.',
      'Selin is his daughter. Nuran used to write the labels.',
    ],
    pencil: 'They must have rubbed it off. Make them look again.',
    yours: 'Tell her who used to write it.',
    ready: 'He has stopped rubbing at the blank on the receipt.',
    waiting: 'He is looking for a mark in the blank space.',
    said: (c) => [
      over(c, 'plain') && 'He had it ready. It comes out with his eyes on the receipt.',
      'HALIL: I left it blank. My wife wrote that bit. She died.',
      'DILAN: Oh. Then we’ll start with what you’ve got.',
      back,
    ],
    alone: () => [
      'HALIL: Before you ask. I left it blank. My wife would have known it. She died.',
      'DILAN: Oh. Then we’ll start with what you’ve got.',
      back,
    ],
    undone: () => ['HALIL: It was on there.', 'DILAN: There’s a space. Can you ask Selin?', back],
  },
  true: {
    clock: () => '17:40',
    scene: () => [
      'Halil calls Selin. The box has Nuran’s kitchen radio in it. He fixed the hum last week.',
      'SELIN, on the phone: Dad? What’s happened?',
    ],
    pencil: 'Just get the number. It can be a surprise.',
    yours: 'Tell her what’s in the box.',
    ready: 'He has put the receipt down.',
    waiting: 'He has his pen over the space.',
    said: () => [
      'HALIL: I sent you Mum’s radio. I wasn’t sure you wanted it.',
      'SELIN: I do. I thought you did too.',
      'HALIL: Some days.',
      'She gives him the number. He writes seventeen on the receipt.',
    ],
    alone: () => [
      'HALIL: I’ve sent Mum’s radio. I fixed it. I keep coming in and thinking I can hear it.',
      'SELIN: I can ring you while it’s on.',
      'She gives him the number. He writes seventeen on the receipt.',
    ],
    undone: () => [
      'HALIL: Nothing. I need your door number.',
      'SELIN: Seventeen. Dad, you can just ring.',
      'He writes it down. He says he will.',
    ],
  },
  stay: {
    clock: () => '17:55',
    scene: () => [
      'Halil rings back. Dilan reads seventeen back to him. She puts the parcel on Ece’s sheet for the next run.',
      'HALIL, on the phone: I can write it myself now.',
    ],
    pencil: 'That’s the address. Hang up.',
    yours: 'Wait. Ask if he needs a minute.',
    ready: 'The sheet is finished. The phone is still at her ear.',
    waiting: 'She puts a finger on the button to hang up.',
    said: (c) => [
      'DILAN: Do you need a minute? I’ve got one.',
      'HALIL: I don’t know. I wanted her to have the radio. Now I keep looking at where it was.',
      c.before.calls >= OFTEN
        ? 'DILAN: I’ve been ringing Mum. I don’t always have anything to say.'
        : 'DILAN: I keep thinking I’ll ring Mum. Then I can’t think what to say.',
      'HALIL: She might have something to say.',
      'Dilan lets the returns van go without looking up.',
    ],
    alone: () => [
      'DILAN: I’ve got a minute, if you do.',
      'HALIL: I wanted her to have the radio. I keep looking at where it was.',
      'DILAN: I didn’t know what to say a minute ago. I still don’t.',
      'HALIL: You can stay a minute anyway.',
      'She does.',
    ],
    undone: () => [
      'DILAN: I should let you go.',
      'HALIL: Yes. I’m still looking at the shelf it came off.',
      'DILAN: I can give you a second. The van’s gone.',
      'HALIL: Right. Thanks for picking up.',
      'She leaves his number on the desk till she goes home.',
    ],
  },
};

const COLLECTION: Record<CallId, CallText> = {
  ring: {
    ...DELIVERY.ring,
    scene: (c) => [
      'Ece brings a parcel back to Dilan’s desk. At the depot they take ID for collections. The label only says “Selin, from Dad.”',
      'Dilan ticked the box that said the label was complete.',
      c.before.spokeUp
        ? 'DILAN: I’ll tell them you brought it back. Leave it here.'
        : c.before.blamed && 'Ece has already checked her scanner twice.',
    ],
    pencil: 'Send it back. Nobody will have to say who checked it.',
    yours: 'Get him on the phone. Put your name on it.',
    ready: 'She turns her own sheet over and starts writing.',
    waiting: 'She is reaching for the returns slip.',
    said: () => ['She signs the correction and dials the sender.'],
    alone: () => ['DILAN: That tick is mine. I’ll ring him.', 'She dials in front of Ece.'],
    undone: () => [
      'She puts it in returns. Half an hour later Halil calls. He wants to know who will be there when Selin comes.',
      pickup,
    ],
  },
  plain: {
    ...DELIVERY.plain,
    scene: (c) => [
      telephone(c),
      chair(c),
      'DILAN, on the phone: I need her full name. Will she know to come?',
      'He knows his daughter’s full name. He does not know if she’ll come. He hasn’t told her.',
    ],
    pencil: 'Say yes. You can tell her later.',
    yours: 'Say what you haven’t done yet.',
    ready: 'He takes a breath before he gives her the name.',
    waiting: 'He starts to say that Selin knows.',
    said: () => [
      'HALIL: I haven’t told her. It was her mother’s. I thought if I sent it I’d have told her without saying it.',
      'DILAN: I know what you mean. You’ll have to ring her anyway.',
      back,
    ],
    alone: () => [
      'HALIL: Before I give you the name. She doesn’t know. It was her mother’s. I should have asked.',
      'DILAN: You can still ask. It’s still here.',
      back,
    ],
    undone: () => ['HALIL: She’ll know when she sees it.', 'DILAN: She has to know to come in first.', back],
  },
  true: {
    ...DELIVERY.true,
    scene: () => [
      'Halil calls Selin. On the kitchen shelf there is a clean square where Nuran’s radio was.',
      'SELIN, on the phone: Dad? What’s happened?',
      'HALIL: Did you want that radio? I’ve sent it to your depot.',
    ],
    pencil: 'Tell her you’re busy. Let her work out what you meant.',
    yours: 'Ask her to come and listen with you.',
    ready: 'He has set his other hand flat on the table.',
    waiting: 'He taps the pen against the receipt.',
    said: () => [
      'HALIL: I think I want it back. Would you bring it and listen with me for a bit?',
      'SELIN: I can take the Friday bus.',
      'HALIL: You don’t have to bring anything else.',
    ],
    alone: () => [
      'HALIL: I thought of coming up to listen with you. Then I thought I’d like it back in its place.',
      'SELIN: Then I’ll bring it Friday. Will you wait to turn it on?',
      'HALIL: Yes.',
    ],
    undone: () => [
      'HALIL: You can have it.',
      'SELIN: I’ll pick it up. Dad, do you want me to ring when I do?',
      'HALIL: If you like.',
    ],
  },
  stay: {
    ...DELIVERY.stay,
    scene: (c) => [
      'Dilan makes out the collection slip while Halil reads her Selin’s name.',
      did(c, 'true') && 'HALIL, on the phone: She’s bringing it back to me.',
      'DILAN: That’s enough for the slip.',
    ],
    pencil: 'Get off the phone. Somebody else needs the line.',
    yours: 'Tell him you can wait while he sits.',
    said: () => [
      'DILAN: I can wait while you get a chair.',
      'The phone scrapes. It goes quiet long enough for her to check the light.',
      'HALIL: I’m here.',
      'DILAN: I know. I’m still here too.',
    ],
    alone: (c) => [
      c.before.calls >= OFTEN
        ? 'DILAN: I do this with Mum sometimes. We just leave the phone on.'
        : 'DILAN: Mum sometimes rings and leaves the phone on. I don’t know what she wants me to do.',
      'HALIL: What does she do?',
      'DILAN: Finishes her tea, usually.',
      'He asks her to wait while he gets the cup.',
    ],
    undone: () => [
      'HALIL: I thought sending it would be the hard part.',
      'DILAN: I heard you.',
      'She puts her hand flat on the desk. Then she says goodbye.',
    ],
  },
};

// Delivery and Collection keep their original choices and consequences for returning players.
const firstListen: Raw = [
  'HALIL: Will you ring me the first time you turn it on? I want to hear it in your kitchen.',
  'SELIN: Yes.',
  'She gives him the number. He writes seventeen on the receipt.',
];

const COMBINED: Record<CallId, CallText> = {
  ring: {
    ...DELIVERY.ring,
    scene: (c) => [
      'Ece sets a box beside the returns cage. It says SELIN (HOME), a street, and no door number.',
      'Dilan ticked “Address complete”. Ece turns the label towards her without saying anything.',
      clipboard(c),
    ],
    pencil: 'Leave it for the returns van. Nobody has to say who ticked it.',
    yours: 'Ring him. Put your name beside the tick.',
    said: () => ['She signs the correction and dials the sender. It rings for a long time.'],
    alone: () => ['DILAN: That tick is mine. I’ll ring him.', 'She dials the sender.'],
  },
  plain: DELIVERY.plain,
  true: {
    ...DELIVERY.true,
    yours: 'Ask her to ring you when she turns it on.',
    said: () => [
      'HALIL: I sent you Mum’s radio. I wasn’t sure you wanted it.',
      'SELIN: I do. I thought you did too.',
      'HALIL: Some days.',
      ...firstListen,
    ],
    alone: () => [
      'HALIL: I’ve sent Mum’s radio. I wasn’t sure you wanted it.',
      'SELIN: I do.',
      'HALIL: I keep coming in and thinking I can hear it.',
      ...firstListen,
    ],
  },
  stay: {
    ...COLLECTION.stay,
    scene: () => [
      'Halil rings back with the number. Dilan puts the parcel on Ece’s sheet for the next run.',
      'HALIL, on the phone: Stay a minute, will you? It’s quiet in here without the radio. I’ll sit down.',
    ],
    pencil: DELIVERY.stay.pencil,
    said: () => [
      'DILAN: I can wait while you get a chair.',
      'A chair scrapes across the floor.',
      'DILAN: Seventeen.',
      'HALIL: Yes. That’s what I’ve got.',
      'DILAN: I’ve written it on the box now.',
      'HALIL: In pen?',
      'DILAN: Yes.',
    ],
  },
};

const cards = { delivery: DELIVERY, collection: COLLECTION, combined: COMBINED };

export const callScript = (variant: CallVariant) => ({
  cards: cards[variant],
  open: [
    'October. Ten to five, at the city depot.',
    variant === 'combined'
      ? 'Dilan’s colleague Ece delivers to Lale Apartmanı (Lale Apartments) on Tuesdays before noon. The street door sticks.'
      : 'Dilan’s colleague Ece delivers to Lale Apartmanı on Tuesdays before noon. It’s the block where Halil’s friend Rıza used to be caretaker. The street door sticks.',
    variant !== 'collection'
      ? 'There’s a parcel at the depot with half an address. At six it goes back to the man who sent it.'
      : 'A parcel is waiting to be collected at the depot. The man who sent it hasn’t told the person it’s for.',
    sender,
    voices,
  ] satisfies Raw,
});

export const lastLines = (variant: CallVariant, c: Call): Raw => [
  ringsMum(c),
  nextShift(variant, c),
  nextMorning(c),
  selinLater(variant, c),
];
