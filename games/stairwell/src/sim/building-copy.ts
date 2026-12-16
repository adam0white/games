/** The building's existing authored door dialogue. */
import type { Rid } from './building-cast.ts';
/** What has to be so before a resident says the line. `thanksFor` in hf-game.ts looks it up in the record. */
export type Needs = 'by the hour' | 'at their door' | 'not sat today' | 'never sat' | 'often helped';
export type Thanks = string | { text: string; if: Needs[] };
export const THANKS: Record<Rid, Thanks[]> = {
  hacer: [
    { text: 'Ah, there you are. You are always busy. One day you will sit down.', if: ['never sat'] },
    {
      text: 'You are quick. Back home Rıza brings the bread to my street now, by bicycle, and he is still late.',
      if: ['by the hour'],
    },
    'Leave it on the stool. Be careful around the cat, if there is a cat.',
    {
      text: 'I heard your feet on the stairs and put the kettle on. Sit for a minute.',
      if: ['at their door', 'not sat today'],
    },
  ],
  sevim: [
    'Thank you. You got it exactly right. That is rarer than you think.',
    { text: 'Put it there, please. Be careful of the mat.', if: ['at their door'] },
    { text: 'You came on time. I noticed.', if: ['by the hour'] },
  ],
  burak: [
    'Thanks, my friend. I mean it.',
    'That is perfect. Thank you.',
    { text: 'You have helped me so much.', if: ['often helped'] },
  ],
  derya: ['You’re kind. Thank you.', 'Oh, thank you. I am very tired.', 'Thank you. I mean it.'],
  tarik: [
    { text: 'Thank you, son. These stairs are hard for me.', if: ['at their door'] },
    { text: 'May your legs stay strong. Thank you for coming up here.', if: ['at their door'] },
    { text: 'Thank you. Sit a minute, if you can.', if: ['at their door', 'not sat today'] },
    'Thank you, son. That is one thing less for an old man to carry.',
  ],
};
export const JOB_THANKS: Record<Rid, Thanks[]> = {
  hacer: [
    'Look at that, done already. Rıza says he complained through every job here.',
    'Good. I do not have to worry about that job now.',
  ],
  sevim: ['You did it properly. Thank you.', 'Good. Now I can stop looking at it.'],
  burak: [{ text: 'You have helped me so much, honestly.', if: ['often helped'] }, 'I owe you a coffee.'],
  derya: ['Thank you. That is one less thing to do.', 'You didn’t have to do that so well.'],
  tarik: [
    'I used to be able to do that with my own hands. Thank you, son.',
    { text: 'Sit and have a tea for five minutes.', if: ['at their door', 'not sat today'] },
  ],
};
/**
 * The resident's own words for work the caretaker did while they were out (round-two editions).
 * The task labels are written for the caretaker ("beat her carpet"), so a resident must not read them aloud.
 */
const FOUND_WORK: Record<string, string> = {
  'change the bulb on her landing': 'changed the bulb on my landing',
  'sweep the entrance': 'swept the entrance',
  'beat her carpet on the balcony': 'beat my carpet on the balcony',
  'help carry a folding work table': 'moved the folding work table',
  'Water his plants. The key is under the mat.': 'watered my plants',
  'fix his dripping tap': 'fixed my dripping tap',
  'look at the boiler because there is no hot water': 'looked at the boiler',
};
export function foundWorkLine(label: string): string {
  const done = FOUND_WORK[label];
  return done ? `I noticed you ${done}. Thank you.` : 'I noticed the work you did. Thank you.';
}
export const LATE_LINES: Record<Rid, string[]> = {
  hacer: [
    'You are here at last. I nearly sent someone down for you.',
    'You are late. Rıza would have been late too, but he would have had a story.',
  ],
  sevim: ['It has gone cold. Do not worry.', 'I thought you were not coming.'],
  burak: [
    'That is all right. I managed without it. Thank you anyway.',
    'Ah, I had already managed without it. Thank you.',
  ],
  derya: ['It is all right. Everyone is late today.', 'Thanks. I nearly went myself.'],
  tarik: [
    'I waited. It doesn’t matter. Thank you.',
    'There you are. I thought you had forgotten the old man.',
  ],
};

export const SIT_LINES: Record<Rid, string[]> = {
  hacer: [
    'I used to work behind a shop counter. Now my niece has family paperwork for us in Istanbul.',
    'The plane tree outside this window drops leaves shaped like little boats. I keep some between catalogues.',
    'Sevim corrected my notice. She thought I wanted every visitor to explain themselves. I meant a quiet entrance.',
    'I can tell who is on the stairs by their feet. Yours I know already.',
    'In the shop I knew what people would buy when they came in. People are harder at home.',
    'Stay until the tea is gone. Then you can say you had to go.',
  ],
  sevim: [
    'I listened to children reading aloud for forty years. I still hear them in the evenings.',
    'Hacer heard a correction as a command. Perhaps I could have asked what she meant first.',
    'My child writes from abroad. I answer too formally, then wonder why the conversation feels distant.',
    'I still wake at six. There is no bell, and I get up for it.',
    'I read every notice twice. Once for what it says, and once for what it wants.',
    'I have a red pencil in every room. I am trying to use them less.',
  ],
  burak: [
    'You can tell when an account is complete. In a conversation, you rarely know when you have said enough.',
    'Could you hold this fold a moment? No, let us do it another evening. It is not quite ready.',
    'I like accounting. I also like making something that does not have to be useful.',
    'They gave me the building’s book because I am young and I can add. Nobody asked if I like meetings.',
    'On Sunday they all sit in this room. I clean for two days, and they look at the ceiling.',
    'It is nice when somebody sits down and has no receipt to show me.',
  ],
  derya: [
    'People are honest at four in the morning. Everybody says what they mean at four.',
    'I sleep with the pillow over my head. I hear every bell in this building through it.',
    'People on the step count my visitors. Let them count.',
    'When I come home, everybody else is buying bread. I say good morning and go to bed.',
    'Yesterday a patient asked me what day it was. I had to look.',
    'This is the only chair I have that nobody has slept in.',
  ],
  tarik: [
    'In 1974 the ferry froze in the harbour. Did I tell you? We walked to Karaköy on the ice. Nobody believes me.',
    'My family visits when they can. When they cancel a visit, I still notice the time I would have spent with them.',
    'I worked on the ferry route to Kadıköy for forty years. I knew the route without looking. Some mornings I did not look.',
    'You climb those stairs for me every day. You have saved my legs some work. I am grateful.',
  ],
};

/** Said the first time you sit with them on Thursday or later in the first week: what they will ask for soon. */
export const WISHES: Record<Rid, string> = {
  hacer:
    'I do not sleep well when I hear a stranger on the stairs at night. I would like that door bolted. Is that so much to want?',
  sevim:
    'If the fund is short, I could help. But I would want to know whose share I am paying. I do not give money to a secret.',
  burak:
    'The fund is ₺600 short. I know which flat it is. I would rather be cold than write it on the board.',
  derya:
    'If somebody comes to me late, that is my business. I have nobody here to open the door for him when I am at work.',
  tarik: 'A name on a board stays there longer than the paper does. I have seen it happen to other men.',
};

/** How each resident opens the answer to the raise request. Their reason follows from the week. */
const RAISE_ANSWERS: Record<Rid, { yes: string; no: string }> = {
  hacer: {
    yes: 'Of course I will speak for you on Sunday.',
    no: 'No, not this time. I do not like saying it.',
  },
  sevim: {
    yes: 'Yes. I will raise my hand, and you may write that down.',
    no: 'No. I will not promise that.',
  },
  burak: {
    yes: 'You have my vote, my friend.',
    no: 'I can’t promise you that. I’m sorry.',
  },
  derya: {
    yes: 'Yes. I’ll vote for you, even if I come straight from a shift.',
    no: 'No. I don’t want to promise that.',
  },
  tarik: {
    yes: 'Yes, son. I give you my word.',
    no: 'No, son. I will not give my word on that.',
  },
};
export const raiseOpening = (who: Rid, yes: boolean): string => RAISE_ANSWERS[who][yes ? 'yes' : 'no'];

/** Hacer says it once, with the first bread she takes from the caretaker's hand. */
export const THIRD_STEP = 'Mind the third step.';
/** Hacer, the first time the caretaker sits with her in the evening. */
export const RADIO_LINE =
  'Listen to that radio. It hummed for a year. A neighbour at home opened it up, and it was one wire.';

/** Tuesday's courier. She brings Burak's flat parcel and rests on the step for the length of a tea. */
export const ECE = {
  name: 'Ece',
  from: 1440 + 11 * 60 + 10,
  until: 1440 + 11 * 60 + 30,
  arrives:
    'Ece, the courier, left a parcel for Mr Burak in your room. “I’m not lost,” she said. “I’m early for the next one.” She is sitting on the front step until half past eleven, for the length of a tea.',
  /** Said once, if the caretaker comes to the step or to the room beside it while she is there. */
  meets:
    'Ece was on the step when you came for the parcel. “Hinges,” she said. “I can tell by the sound. Somebody up there is building something very small.”',
} as const;

/** Thursday morning, when the pump has broken. */
export const PUMP_NOTE =
  'Mr Burak left a note under your door: “The pump costs ₺2,400 and the fund has ₺1,800. One flat is behind. If that flat sent me word that it will pay a little every week, I could order the pump and nobody would be named. I can’t ask. People tell you things when you sit with them.”';

/** Monday morning, when he leaves for work. The rule of the week, and where it stands. */
export const VOTE_NOTE =
  'Mr Burak left you a note before work: “On Sunday we five vote about your raise. You need three. So far nobody has promised you a vote, and nobody has refused. I vote yes if you have settled something for me, or if you ask me and I have no complaint. The others are the same. From Thursday you can ask. Also, the water will be off on Wednesday from ten to twelve. Please tell people. Nobody reads my notices.”';

/** What each resident says when the caretaker tells them about the water in time. */
export const WATER_THANKS: Record<Rid, string> = {
  hacer: 'Wednesday, ten to twelve. I will fill the big pot. Thank you for telling me.',
  sevim: 'Ten to twelve. Thank you. I would have put the washing in at ten.',
  burak: 'I know. I wrote the notice. But thank you for reading it.',
  derya: 'On Wednesday? Then I will wash before I sleep. Thank you.',
  tarik: 'Good that you told me, son. I will fill the kettle and the basin.',
};

/** Hacer, when the caretaker tells her who the man is. */
export const BROTHER_HEARD = {
  before:
    'Her brother. Then why does he come at midnight? A brother can ring at six, like a person. I still want that door bolted.',
  bolted:
    'Her brother. Then he stood out there, and I slept. I did not need to know that today. But better from you than from the stairs.',
  after:
    'Her brother? And nobody told me. I sat up half the night for a boy with a bag. You should have said it sooner, but you said it. Thank you.',
} as const;
