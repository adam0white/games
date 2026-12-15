/** The building's existing authored door dialogue. */
import type { Rid } from './building-cast.ts';
export const THANKS: Record<Rid, string[]> = {
  hacer: [
    'Ah, there you are. Will you sit for a minute? No? You are always busy.',
    'You are a good boy. Rıza was never this quick.',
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
    'Look at that. It is like new. Rıza used to complain the whole time.',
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
  ],
  sevim: [
    'I listened to children reading aloud for forty years. I still hear them in the evenings.',
    'Hacer heard a correction as a command. Perhaps I could have asked what she meant first.',
    'My child writes from abroad. I answer too formally, then wonder why the conversation feels distant.',
  ],
  burak: [
    'You can tell when an account is complete. In a conversation, you rarely know when you have said enough.',
    'Could you hold this fold a moment? No, let us do it another evening. It is not quite ready.',
    'I like accounting. I also like making something that does not have to be useful.',
  ],
  derya: [
    'People are honest at four in the morning. Everybody says what they mean at four.',
    'I sleep with the pillow over my head. I still hear your bell through it.',
    'People on the step count my visitors. Let them count.',
  ],
  tarik: [
    'In 1974 the ferry froze in the harbour. Did I tell you? We walked to Karaköy on the ice. Nobody believes me.',
    'My family visits when they can. When they cancel a visit, I still notice the time I would have spent with them.',
    'I worked on the ferry route to Kadıköy for forty years. I knew the route without looking. Some mornings I did not look.',
    'You climb those stairs for me every day. You have saved my legs some work. I am grateful.',
  ],
};

type Week = 'caught' | 'let-down' | 'good' | 'new';
type Answer = { opening: string } & Record<Exclude<Week, 'new'>, string>;
const RAISE_ANSWERS: Record<Rid, { yes: Answer; no: Answer }> = {
  hacer: {
    yes: {
      opening: 'Of course I will speak for you on Sunday.',
      caught: 'You told a story that was not true. I forgive it once, the way I forgive the cat.',
      'let-down': 'You let me down this week, but I have seen how you run up and down for us.',
      good: 'Everything came when you said it would. I did not have to worry.',
    },
    no: {
      opening: 'No, not this time. I do not like saying it.',
      caught: 'You told a story that was not true. That hurt me.',
      'let-down': 'I was let down this week, and I have not forgotten it.',
      good: 'Your work is good. It is the tea money I cannot stretch.',
    },
  },
  sevim: {
    yes: {
      opening: 'Yes. I will raise my hand, and you may write that down.',
      caught: 'One of your stories was false. I have marked it, and I have marked the rest of your work too.',
      'let-down': 'This week was not perfect. I weighed the rest of your work as well.',
      good: 'You were punctual every time. I keep count.',
    },
    no: {
      opening: 'No. I will not promise that.',
      caught: 'You told a story that was false. I do check.',
      'let-down': 'You let me down this week. I do not reward that with a raise.',
      good: 'Your work is correct. Correct work is what we already pay for.',
    },
  },
  burak: {
    yes: {
      opening: 'You have my vote, my friend.',
      caught: 'That story of yours wasn’t true. We all say stupid things.',
      'let-down': 'This week had a bad moment, but I know how hard the job is.',
      good: 'I could count on you every day.',
    },
    no: {
      opening: 'I can’t promise you that. I’m sorry.',
      caught: 'That story of yours wasn’t true. I thought we were friends.',
      'let-down': 'I was counting on you this week, and it went wrong.',
      good: 'You do the job well. I just can’t agree to more money now.',
    },
  },
  derya: {
    yes: {
      opening: 'Yes. I’ll vote for you, even if I come straight from a shift.',
      caught: 'You said something that wasn’t true. Don’t do it again.',
      'let-down': 'Not everything went right this week. My ward is like that too.',
      good: 'I never had to chase you for anything after a night shift.',
    },
    no: {
      opening: 'No. I don’t want to promise that.',
      caught: 'You said something that wasn’t true. I’m too tired for that.',
      'let-down': 'I needed something from you this week, and it went wrong.',
      good: 'The work is fine. I want to hear the others first.',
    },
  },
  tarik: {
    yes: {
      opening: 'Yes, son. I give you my word.',
      caught: 'You told a story that was not true. Let that be the last one.',
      'let-down': 'Something went wrong this week. One slip does not undo your work.',
      good: 'You climbed all those stairs for me, and you were never late.',
    },
    no: {
      opening: 'No, son. I will not give my word on that.',
      caught: 'You told a story that was not true. I cannot put my word behind yours.',
      'let-down': 'I was let down this week. I still feel it.',
      good: 'Your work is good. I want to hear the meeting before I decide.',
    },
  },
};
export const raiseOpening = (who: Rid, yes: boolean): string =>
  RAISE_ANSWERS[who][yes ? 'yes' : 'no'].opening;
/** A resident's answer to the raise request, with the part of the week that colours it. */
export function raiseAnswer(who: Rid, yes: boolean, week: Week): string {
  const answer = RAISE_ANSWERS[who][yes ? 'yes' : 'no'];
  return week === 'new' ? answer.opening : `${answer.opening} ${answer[week]}`;
}
