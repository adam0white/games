/** The building's existing authored door dialogue. */
import type { Rid } from './building-cast.ts';
export const THANKS: Record<Rid, string[]> = {
  hacer: [
    'Ah, there you are. Will you sit for a minute? No? You are always busy.',
    'You are quick. At home Rıza brings my bread now, by bicycle, and he is still late.',
    'Leave it on the stool. Be careful around the cat, if there is a cat.',
  ],
  sevim: [
    'Thank you. You got it exactly right, for once.',
    'Put it there, please. Be careful of the mat.',
    'You arrived on time. I noticed.',
  ],
  burak: ['Thanks, my friend. I mean it.', 'That is perfect. Thank you.', 'You have helped me so much.'],
  derya: ['You’re kind. Thank you.', 'Oh, thank you. I am very tired.', 'Thank you. I mean it.'],
  tarik: [
    'Thank you, son. These stairs are hard for me.',
    'May your legs stay strong. Thank you for coming up here.',
    'Thank you. Sit a minute, if you can.',
  ],
};
export const JOB_THANKS: Record<Rid, string[]> = {
  hacer: [
    'Look at that, done already. Rıza says he complained through every job here.',
    'Good. I do not have to worry about that job now.',
  ],
  sevim: ['You did it properly. Thank you.', 'That’s been bothering me for a week.'],
  burak: ['You have helped me so much, honestly.', 'I owe you a coffee.'],
  derya: ['Thank you. That is one less thing to do.', 'You didn’t have to do that so well.'],
  tarik: [
    'I used to be able to do that with my own hands. Thank you, son.',
    'Sit and have a tea for five minutes.',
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
    'You read the notice board before you pin something to it. Not everybody does.',
    'I have a red pencil in every room. I am trying to use them less.',
  ],
  burak: [
    'You can tell when an account is complete. In a conversation, you rarely know when you have said enough.',
    'Could you hold this fold a moment? No, let us do it another evening. It is not quite ready.',
    'I like accounting. I also like making something that does not have to be useful.',
    'They gave me the building’s book because I am young and I can add. Nobody asked if I like meetings.',
    'On Sunday I have to find ten good glasses. I have six.',
    'It is nice when somebody sits down and has no receipt to show me.',
  ],
  derya: [
    'People are honest at four in the morning. Everybody says what they mean at four.',
    'I sleep with the pillow over my head. I still hear your bell through it.',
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
    'Ece, the courier, left a parcel for Mr Burak in your room. “I’m not lost,” she said. “I’m early for the next one.”',
  sits: 'Ece called up to ask if anyone minds her sitting on the step for the length of a tea. You said nobody does. She is writing something down.',
} as const;

/** Thursday morning, when the pump has broken. */
export const PUMP_NOTE =
  'Mr Burak left a note under your door: “The pump costs ₺2,400 and the fund has ₺1,800. One flat is behind. If that flat sent me word that it will pay a little every week, I could order the pump and nobody would be named. I can’t ask. People tell you things when you sit with them.”';

/** Wednesday morning, under the caretaker's door. */
export const VOTE_NOTE =
  'Mr Burak left a note under your door: “About your raise on Sunday. I vote yes only if you ask me, or if you have settled something for me. The others are the same. From Thursday, ask each of us at the door.”';
