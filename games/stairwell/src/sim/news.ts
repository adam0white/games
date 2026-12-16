/**
 * What each resident has to say when the caretaker asks for news, day by day in the first week.
 * Nobody repeats a neighbour, and every line belongs to something that happens this week.
 * A line may change with what the player has done, and it never claims more than the record holds.
 */
import type { Rid } from './building-cast.ts';
import type { BuildingWorld } from './hf-world.ts';

type Line = string | ((world: BuildingWorld) => string);
const result = (world: BuildingWorld, kind: 'notice' | 'door') =>
  world.situations?.find((entry) => entry.kind === kind)?.result;
/** The two notices are on the table from this minute on. */
const noticeOut = (world: BuildingWorld) =>
  (world.situations?.find((entry) => entry.kind === 'notice')?.opensAt ?? Number.POSITIVE_INFINITY) <=
  world.minute;
const settled = (world: BuildingWorld) => world.stories?.fund.agreed === true;
const named = (world: BuildingWorld) => world.stories?.fund.named === true;

export const NEWS: Record<Rid, [Line, Line, Line, Line, Line, Line]> = {
  hacer: [
    (w) =>
      `Somebody goes up these stairs after eleven at night. I know every foot in this building, and I do not know those. ${noticeOut(w) ? 'That is why I wrote a notice.' : 'I am writing a notice about it.'}`,
    'Did you hear the bell last night? Flat 5, near midnight. She was at work. So who was he looking for?',
    'No hot water, and nobody says why. In the shop, when nobody said why, somebody had not paid.',
    'He was on the stairs again last night. I did not open my door. I stood behind it with my shoes on.',
    'I have told everybody about the street door. Today I am going to ask you.',
    (w) =>
      result(w, 'door') === 0
        ? 'The street door was bolted and I slept until seven. I had forgotten what that is like.'
        : result(w, 'door') === 1
          ? 'I sat up by the door last night until two. I counted the cars. There were nine.'
          : 'I bolted the street door myself last night. The bolt is heavier than I remembered.',
  ],
  sevim: [
    (w) =>
      noticeOut(w)
        ? 'I was a teacher. When I see a sentence that can be read in two ways, my hand moves by itself.'
        : 'Hacer is writing a notice for the street door. I have offered to look at the spelling. She did not say yes.',
    'Hacer and I said good morning today. It was correct in every way, and there was nothing in it.',
    'I heated my water in the teapot. If this is about money, I would rather be asked than have to guess.',
    'Burak has a pencil list of who has paid for the pump. He turned it over when I came in.',
    'I wrote to my child last night and tore the letter up. It was full of corrections.',
    (w) =>
      named(w)
        ? 'There is a name on the board now. I asked for that. I did not know it would be so large.'
        : 'I have chosen my chair for tomorrow. It is the one from which I can see every face.',
  ],
  burak: [
    'They gave me the building’s book last winter. The sums are right. It is the gaps between the sums that worry me.',
    'A flat parcel is coming for me today. If it reaches you first, please do not bend it.',
    'The pump has made that noise for weeks. I listened to it and hoped. That is not accounting.',
    (w) =>
      settled(w)
        ? 'The engineer is booked. Last night I slept.'
        : 'The shop can send a pump in a day. The money cannot come in a day.',
    (w) =>
      settled(w)
        ? 'The supplier has his first payment. I wrote it in ink.'
        : 'I wrote a notice about the pump three times. Each time it sounded like a threat. I have put it in a drawer.',
    'I have found eight good glasses for tomorrow. I need ten. Tarık says he will drink from a jar.',
  ],
  derya: [
    'If anybody asks you who visits me, you do not know. That is not rude. It is true.',
    (w) =>
      result(w, 'notice') === 1
        ? 'Visitors after eleven give their name at flat 1. I read it twice. I live here, and I felt like a visitor.'
        : result(w, 'notice') === 0
          ? 'There is a notice about night visitors by the street door. It does not say my name. It does not have to.'
          : 'The frame by the street door is empty. I know what was meant to hang in it. I looked twice.',
    'The hospital has hot water and no windows. Here I have windows.',
    'Tomorrow somebody comes to me late, and I will be at work until the morning. I have been thinking about the street door all day.',
    'When I come down the stairs now, Hacer stops talking. I can hear that from two floors up.',
    (w) =>
      result(w, 'door') === 1
        ? 'He slept in a bed last night. I came home from work, and there were two cups in the sink.'
        : 'He did not get in last night. I found his message when I came off my shift.',
  ],
  tarik: [
    'From up here I hear the street door at night, and then feet. They stop at the second floor. Then nothing. A man who visits somebody talks, son.',
    'Burak asked me to come down and look at the book with him. I told him that my knees are bad today.',
    'Do not carry hot water up to me, son. I washed in cold water for forty years. It is the waiting that is new.',
    'The postman had nothing for me. I ask him every day now, and every day he is sorry.',
    (w) =>
      settled(w) && !named(w)
        ? 'Burak came up himself. He sat where you are standing, and he did not bring the book.'
        : 'I hear them on the stairs talking about the pump. They stop at the third floor. I live on the fourth.',
    'Tomorrow I will wear the jacket with the buttons. It still closes, if I do not laugh.',
  ],
};

/** One thing from each resident in each later week. None of them depends on what the player did. */
export const LATER: Record<Rid, [string, string, string]> = {
  hacer: [
    'I have started to write the feet on the stairs in a small book. Burak says that is not accounting. I say it is.',
    'A woman stopped me in the street and asked for a kilo of rice. I gave up the shop years ago. I nearly went to look for one.',
    'I bought two cups that match. I do not know yet who the second one is for.',
  ],
  sevim: [
    'I found a mistake in the crossword and wrote to the newspaper. They have not answered. They know that I am right.',
    'An old pupil greeted me in the street. His grammar was terrible. I was so glad to see him that I let it pass.',
    'I am reading the book that I always told my pupils to read. I had forgotten how long it is.',
  ],
  burak: [
    'I counted the good glasses again. There are still eight. I do not know why I hoped for more.',
    'I wrote down everything that I owe to other people. It was one full page, and none of it was money.',
    'I closed the building’s book before midnight yesterday. Then I did not know what to do with my hands.',
  ],
  derya: [
    'I slept for six hours yesterday. Nobody at the hospital will believe it.',
    'A patient asked me what I do in the daytime. I said that I sleep. He told me to try going outside.',
    'I have one free night this week. I wrote “nothing” in the calendar, and I am going to defend it.',
  ],
  tarik: [
    'I told the ferry story in the bakery. They had all heard it. They let me finish.',
    'My jacket has lost a button. I know where it is. It is under the stove, and so is my pride.',
    'The ferries have a new whistle. I heard it from my bed, and I stood up before I knew it.',
  ],
};
/** What each of them says when there is nothing to tell. */
export const NOTHING_NEW: Record<Rid, string> = {
  hacer: 'Nothing today. If there were something, I would know.',
  sevim: 'Nothing today. When there is something, I will tell you in full sentences.',
  burak: 'Nothing today. For this building, that is good news.',
  derya: 'Nothing today. I sleep when things happen here.',
  tarik: 'Nothing new, son. The old things are all still here.',
};

/** This resident's own news: one line a day in the first week, and one line a week after that. */
export function ownNews(world: BuildingWorld, who: Rid): string | undefined {
  const day = Math.floor(world.minute / 1440);
  const line = day < 7 ? NEWS[who][day] : LATER[who][Math.floor(day / 7) - 1];
  const words = typeof line === 'function' ? line(world) : line;
  return world.said.some((entry) => entry.who === who && entry.text === words) ? undefined : words;
}
