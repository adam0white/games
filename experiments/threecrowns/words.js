import { words } from '../kit/i18n.js';

// Every word the player reads. English only in the first build.
const tables = { en: {
  title: 'Three Crowns', subtitle: 'One long supper table',
  campaign: 'Campaign', daily: 'Daily', puzzles: 'Puzzles', options: 'Settings', pause: 'Pause', menu: 'Menu', resume: 'Resume',
  play: 'Play', fresh: 'Start a new one', goBack: 'Back {n} turns', goBack1: 'Go back {n} turns, to where it can still be won, for 1 star', close: 'Close', leave: 'Save & leave', retry: 'Try again', again: 'Start again', againSure: 'Press again: this supper starts over', goBackSome: 'Back some turns', goBackNone: 'No win was found further back either.', forward: 'Next supper', nextPuzzle: 'Next puzzle',
  prev: 'Previous', next: 'Next', book: 'People', supper: 'Last supper', seeSupper: 'Walk the table', rules: 'How it works',
  storage: 'Could not save on this device.', invalid: 'This save cannot be read.', boardStyle: 'Board', valleyView: 'Valley', mapView: 'Paper map',
  board: 'The valley. Arrow keys draw the table. Backspace takes a piece back. Enter goes to the choices. A number presses one.',
  one: 'A Place for One', bread: 'Bread and Bees', ribbon: 'The Saved Chair', rain: 'Rain by Eight', thread: 'Two Who Don’t Speak', lean: 'A Lean Year',
  oneInfo: 'Seat one crown in five turns. Seat two people of one colour, then build the table to their crown.',
  breadInfo: 'Two crowns, nine turns. The second also wants a stranger near: a guest of another colour.',
  ribbonInfo: 'Three crowns. The second wants 1 stranger near, the third 2. So ask first where few strangers live.',
  rainInfo: 'After turn 8 the rain floats off any table over a stream. A guest beside it holds it down.',
  threadInfo: 'A thread joins two people who do not speak. Seat them more than 6 steps apart, or hang a curtain.',
  leanInfo: 'Threads, rain and one turn fewer. Good luck, and bring a coat.',
  locked: 'Win the supper before this one first.', dailyInfo: 'The same valley for everyone today.', noPuzzles: 'No puzzles here yet.',
  solve: 'Win in {n} turns.', solve1: 'Win this turn.',
  look: 'Light', dusk: 'Dusk', noon: 'Noon', cloth: 'Tablecloth', sound: 'Sound', on: 'On', off: 'Off', motion: 'Motion', full: 'Full', still: 'Reduced', lossMarks: 'Mark each answer that loses the supper',
  clothLocked: '{n} ideas to unlock',
  step1: '1 step', steps: '{n} steps',
  turn: 'Turn {n} of {m} · ♛ {c}/{g}', turnLast: 'Last turn · ♛ {c}/{g}', lastCall: 'The candles are low. This is the last turn.', oneCrown: 'One more crown and supper begins.', allUp: 'Everybody at the table gets up, and the last lamps come on.', planks: 'planks', plank: 'plank', rainOn: 'Rain after {n}', rainNow: 'Rain tonight', due: '{name} by {n}',
  habit0: 'want room', habit1: 'hate draughts', habit2: 'never first', warm: 'warm to you', cool: 'cool to you', hasCrown: 'seated', cutCrown: 'cut off', content: 'content', blocked: 'no way in', strangers: 'strangers {n}/{m}', strangersNow: 'strangers {n}', friendOf: 'ribbon for {name}',
  first: 'Tap a house, or drag the table from the well to its door. Asking is free.', // the first words of level 1
  spends: 'A button below ends the turn. × does not.', keys: 'Draw with the arrow keys. Backspace shortens the line. Enter goes to the choices, a number presses one.', prices: 'The number by a name is the planks it takes to seat them. If they stay home, it is 1 less.',
  goalFirst: 'Seat {n} guests of one colour. Then build the table to their crown.',
  goalReady: '{name} would come down now.', goalReady2: '{name} would both come down now.', goalReady3: 'All three crowns would come down now.', goalDear: '{name} would come down, for {n} planks. You have {m}.', goalMaybe: '{name} has two of their own at the table now.', goalOrder: 'The next one will want one stranger more, so the order matters.', and: ' and ',
  goalProud1: '{name} still needs 1 stranger within 3 steps.', goalProud: '{name} still needs {n} strangers within 3 steps.', goalNo: '{name} would say no today. {why}',
  goalTwo: 'Two crowns tonight. The second also wants a stranger near, so mix your colours.', goalThree: 'Three crowns. The second wants 1 stranger within 3 steps, the third wants 2. Mix your guests.',
  goalCut: '{name} is cut off from the well. Lay table to join them again.', goalCutGuest: '{name} is cut off. Tap the name to lay the missing piece.', goalRibbon: 'The crowns sit, but a ribbon is still open. Fetch {name}.',
  'pace.one': 'A win takes at least 1 more turn. You have {m}.', pace: 'A win takes at least {n} more turns. You have {m}.', pace0: 'A win takes at least the {m} turns you have left.', noWin: 'No win was found from here. You may still draw a way to one.', paceNear: 'Strangers near the next crown: {n} of {m}.', pace1: 'One turn is left, and a win may still be in it.', goalOne: 'One more {names} and a crown will listen.', or: ' or ',
  idle: 'Whose door is next? Drag there, or tap a name.', drawing: 'Keep going to a door. Or leave the table here for now.',
  short: '{name} is {n} planks away. You have {m}.', shortWay: 'This way to {name} costs {n} planks. You have {m}.', short0: 'That is {n} planks away. You have {m}.', shortLay: 'Lay the first part now, or press × and ask somebody else.', shortRest: 'You cannot start that way yet.',
  scoutYes: 'At their door today, they would say yes.', scoutNo: 'Today they would say no.', cutGuest: '{name} is cut off. Lay this piece to join them again.', cutOff: 'cut off', keepIs: 'That is {name}’s {what}. A line cannot cross it.',
  'ground0.one': 'A cleared lane, free. 1 plank left.', 'groundT.one': 'Your own table, free. 1 plank left.', ground0: 'A cleared lane, free. {n} planks left.', ground1: 'Meadow, 1 plank. {n} left.', ground2: 'A stream, 2 planks. {n} left.', ground3: 'Rock, 3 planks. {n} left.', groundT: 'Your own table, free. {n} planks left.', at: 'Row {r}, column {c}.', shutBy: 'You cannot get to {name} yet. {who}’s {what} are in the way.', shutBy1: 'You cannot get to {name} yet. {who}’s {what} is in the way.', shutPoor: 'The way to {name} goes past somebody else first.',
  cheaper: 'You are going over {what}. The cheapest way costs {n}: tap the door again.', cheaper1: 'The cheapest way costs {n}: tap the door again.', overRock: 'a rock', overStream: 'a stream', rockTag: 'rock {n}', streamTag: 'stream {n}',
  noWay: 'There is no open way to {name} from here.', noCell: 'The table cannot go there.', poor: 'Not enough planks for that.',
  aCousin: 'a cousin', aNeighbour: 'a neighbour', waiting: 'Who is waiting', away: '{name}, {n} planks', away1: '{name}, 1 plank', awayNo: '{name}, no open way', aCrown: 'a crown', knownYes: 'would sit now', knownNo: 'would say no now', knownNot: 'has changed their mind since you asked',
  lackRoof: 'a hole in the roof', lackChair: 'an empty chair', markBusy: 'bread until turn {n}', markTiff: 'not speaking to {name}', markFeud: 'firm quarrel with {name}', markKeep: '{what} in front',
  rest: 'Rest this turn', back: 'Take the line back', backFree: 'It costs nothing', undo: 'Take the line back',
  another: 'Other way', nextWay: '{n} of {m}', wayYes: 'brings a yes', wayWins: 'can win now', dearYes: 'The cheapest way, {n}, gets a no.', dearWins: 'The cheapest way, {n}, does not win now.', anotherLong: 'Try another way to this door. This is way {n} of {m}.', safe: '{name} is {n} away along this table.', apart: 'No steps lead from them to {name}.', afterGift: 'With a gift:', afterPromise: 'With a ribbon:',
  // What the evening will bring, under every button.
  later: '{n} planks tomorrow', laterShort: '{n} tomorrow', winsNow: 'Supper is served!', lastTurn: 'Supper is lost', willBreak: 'A promise breaks', willKeep: 'Promise kept', tooLate: 'Then no win is left', noneHere: 'No answer here keeps a win. Another name or another way still may.', noneFound: 'No answer here keeps a win, and no other was found. You may still draw a way to one.', goBackFor: 'to where a win was found, for 1 star', 'goBackSure.one': 'Press again: back 1 turn', goBackSure: 'Press again: back {n} turns', wash: 'Rain takes table', washCut: 'Rain cuts off {who}', guest1: '1 guest', guestsN: '{n} guests', rises: 'This crown gets up again', risesOther: 'A crown gets up', risesMany: 'Crowns get up again',
  ifRest: 'If you rest: {what}', rainCuts: 'Rain tonight cuts off {names}.', risesThis: 'So this crown gets up again.', risesName: '{name} gets up.',
  lay: 'Lay the table here', seat: 'Seat them', crown: 'Seat the crown', crownLast: 'Seat the last crown', stop: 'Lay the table only', mend: 'Mend roof, seat them', gift: 'Bring a gift, seat them', promise: 'Seat them, fetch {name} by {n}',
  cost: '{n} planks', cost1: '1 plank', cost0: 'No planks', brings: ', +{n}', bringsPlanks: '+{n} planks', brings1: '+1 plank',
  ideakeep: 'Ask to clear the way', ideaalone: 'Send for {name}', ideaword: 'Say sorry', ideafeud: 'Hang a curtain', ideatiff: 'Hang a curtain',
  ideaproud: 'Carry {name}’s house here', ideaelbow: 'Let them move house', ideadraught: 'Borrow their bench', ideafirst: 'Swap houses with {name}', ideabusy: 'Take the oven door',
  dokeep: 'then you can pass', doalone: 'then ask {name}: no oven, no habit', doword: 'all of them forgive', dofeud: 'steps stop there', dotiff: 'steps stop there', cold: 'then no guest is near', stillNear: 'still too close', askAgain: 'then a yes next turn',
  doproud: 'then no more strangers needed', doelbow: 'they won’t mind again', dodraught: '{n} cells of free table', dodraught1: '1 cell of free table', dofirst: 'then ask {name} here', dobusy: 'still baking until turn {n}',
  // The plain reason, always under what they say.
  whykeep: 'The line runs over their {what}.', keeps0: 'hens', keeps1: 'bath', keeps2: 'bees', whybusy: 'Bread in the oven until turn {n}.', whyword: 'You broke a promise to the {people}.',
  whytiff: '{name} sits {n} away. They want more than {m}.', whyfeud: '{name} sits {n} away. A double thread needs more than {m}.',
  whyelbow: '{name} sits {n} away. Laddermen want more than {m}.', whydraught: 'No guest sits within {m} steps.', notCrowns: 'A crown does not count.', whyfirst: 'Late at the table: {c}. Both others need more.',
  whyalone: '{n} of 2 {people} sit here.', whyproud: 'Strangers within {k} steps: {n} of {m}.', nearest: 'Nearest guest: {name}, {n} along the table.',
  // Why there is no gift.
  giftCrown: 'A crown takes no gifts.', giftTwo: 'One gift cannot answer two reasons.', giftFirm: 'Their no is firm. A gift will not move them.',
  turn1: '1 turn', turnsN: '{n} turns',
  giftRoof: 'Their roof is fine. They want company.', giftLater: 'Their roof is fine. Take their idea first. After that a small gift will do.', giftRibbons: 'Your ribbon is already out. Keep that promise first.', giftLate: 'Too late in the evening for a promise.', giftFriend: 'Their friend {name} is not free for a promise.', giftNear: 'No ribbon for {name}. A ribbon is for a friend at least {n} planks from the table.', giftFar: 'No ribbon for {name}. Nobody could fetch them in time.',
  giftPlanks: 'Mending the hole in their roof would seat them. It costs {m} planks, and you would have {n}.', giftPlanks2: 'A small gift would seat them. It costs {m} planks, and you would have {n}.', markRoof: 'There is a hole in their roof. Mending it for {n} planks would seat them.', markChair: 'They have an empty chair, so they want company. A ribbon can seat them.', giftCool: 'The {people} flag is cool. A gift will not move them.', giftNone: 'A gift is not enough this time.',
  stuckHere: 'They have no idea to offer. Try another way round, or somebody else.',
  stuckNear: 'No idea to offer: {name} already lives close by. Seat them first.', stuckRoom: 'No idea to offer: there is no stranger’s house to carry here. Seat strangers near, or come another way.',
  stuckUsed: 'You already took their idea. Try another way round, or somebody else first.', stuckBread: 'You already have the oven door. Only the bread can hurry now.',
  tribbon: 'A ribbon seats them now. Supper cannot start until their friend sits.', nribbon: 'With a ribbon out, {name} minds neither oven nor habit.', tmend: 'Mend the hole in their roof, and they sit.', giftWarm: 'They are warm to you, so a small gift will do.', giftAfter: 'You took their idea, so now a small gift will do.', giftNoIdea: 'They have no idea to offer, so a small gift will do.',
  noelbow: 'No free spot on the hill for their house today.', nodraught: 'Their bench reaches nobody today.', nofirst: 'Nobody can swap houses with them today.',
  thenNo: 'After this, {names} would say no.', thenCrown: 'After this, {name} wants {m} strangers near and has {n}.', thenCrown1: 'After this, {name} wants a stranger near and has none.', thenLast: 'This is the last stranger {name} could send for.', tcrown: 'Two of their own are here, so the crown comes down.', tyes: 'A guest who sits brings a plank along.',
  lostAlready: 'This supper can no longer be won.',
  nkept: 'Promise kept. The {people} warm to you.', nbroke: 'A promise broke. {name} went home.', nwith: 'Gone home too: {names}.', nrose: 'The crown of the {people} got up. Two of their own must stay joined.',
  nrain: 'Rain. {n} pieces of table floated off.', nrain1: 'Rain. A piece of table floated off.', nrest: 'You rest. The planks arrive.', nlay: 'The table waits here.', nnext1: 'The next crown also wants 1 stranger within 3 steps.', nnext: 'The next crown wants {n} strangers within 3 steps.', nowYes: '{names} would sit now.', nowNo: '{names} would say no now.', changed1: '{names} thinks differently now. Ask again.', changed: '{names} think differently now. Ask again.', others: '{n} others',
  won: 'Supper is served', lost: 'The soup went cold', wonReport: '{n} guests, {c}, {t}.', crown1: '1 crown', crownsN: '{n} crowns', lostReport: '{c} of {m} crowns sat down in time.', lostReport1: 'The evening ran out before a crown sat down.', lostReady: '{name} was ready to sit. There was no turn left for it.', lostNear: '{name} was one guest short.', lostProud1: '{name} wanted 1 stranger near, and had {n}.', lostProud: '{name} wanted {m} strangers near, and had {n}.',
  lostCut: '{name} sat down, but was cut off from the well.', lostRibbon: 'The crowns sat, but you still owed a ribbon: {name} never came.', lostNear2: '{name} still wanted {n} guests of the same colour.',
  tonight: 'Stars: win, a turn to spare, {n} guests.', starsAdd: 'Stars add up over several suppers.', starsNow: 'Stars tonight', starGuests: '{m} guests at the table. Now {n}', starTurns: 'Win by turn {n}', guestsNow: '★ guests {n}/{m}', lastGasp: 'On the very last turn!',
  sureGo: 'Press again: gives up {name}, turn {n}', lostBack: 'Go back into your last supper',
  seebusy: 'An orange number is bread in the oven. They say no until that turn.', seekeep: 'Hens, a bath or bees stop the table. Go round, or ask them to clear the way.', seewant: 'A hole in a roof, or an empty chair by the house, shows which gift can change a soft no.', seerough: 'A stream costs 2 planks a square, a rock 3.', seefoe: 'A red thread joins two who do not speak. They want more than {n} steps between them.',
  wonBack: 'Turns were taken back, so this win counts for the first star only.', star1: 'Win the supper', star2: 'A turn to spare', star3: '{n} guests',
  solved: 'Solved in {n}.', complete: 'That was the last valley. Everybody is full.', newCloth: 'New tablecloth: {name}.', newIdea: 'New in the people’s book: {names}.',
  tapGuest: 'Tap a guest and ask how they got here.', bookInfo: 'Ideas you have taken: {n} of 10. Tablecloths come at 2, 5 and 8.', unknown: 'Not heard yet',
  seated: '{n} suppers shared', seated1: '1 supper shared', seated0: 'Never sat with you yet',
  rule1: 'One turn|Draw one line of table to a door, or tap the house. The person there answers. Asking is free: another name, another way or × costs nothing. Each answer button ends the turn.',
  rule2: 'Winning|Two guests of one colour bring their crown. Seat enough crowns before the turns run out, all joined to the well and with no ribbon open. Each crown lights more lamps.',
  rule3: 'Planks|Meadow costs 1, a stream 2, rock 3. Every evening 2 arrive, rest or not, and each guest brings 1. You can hold 8. The number by a name is the planks to seat them. If they stay home, their own square costs nothing.',
  rule4: 'The three peoples|Laddermen (green) will not sit within 4 steps of a guest. Dampfeet (blue) want a guest within 2 steps. The Late (purple) sit only when both other peoples have more guests than they have. Steps go along the table. A crown does not count as a guest here.',
  rule5: 'Strangers|A stranger is a guest of another colour. The second crown wants 1 within 3 steps, the third wants 2. Steps count from the crown’s own square. Start with the crown who has the fewest strangers near.',
  rule6: 'What is in the way|An orange number is bread in the oven: no until that turn. Hens, a bath or bees stop a line until their owner sits or clears the way. Two people joined by a thread will not sit within 6 steps of each other. A curtain hides guests from each other.',
  rule7: 'Their ideas|Everybody has one idea for each reason. Taking it uses the turn and changes the map. They stay home, so ask again later.',
  rule8: 'Gifts|A gift helps against one soft reason. The mark on the house shows which one. A hole in the roof: mend it for 2 planks. An empty chair: they want company, so a ribbon. After you have taken their idea, or when their flag is warm, a small gift for 2 planks can do too. A cool flag hardly ever takes one.',
  rule9: 'Ribbons|You owe their friend a seat within 4 turns, or by the last turn if that comes first. It is always a friend at least 4 planks from your table. “Ribbon for” beside a name shows who that would be. Until then the friend minds neither oven nor habit. Kept, their people warm to you. Broken, they leave, guests within 3 steps go home, even past a curtain. You lose up to 2 planks and every flag cools.',
  rule10: 'Losing things|Rain floats off table over streams, unless a seated home is next to it. A crown with fewer than two joined guests gets up again.',
  rule11: 'Before you choose|Tap any house to hear what they would say today. It costs nothing. A tick means they would sit, by the shortest way or another one. Dots mean no. From the fourth supper on, ? means they changed their mind since you asked. In a puzzle, the marks speak only of the shortest way and of ways you drew.',
  rule12: 'Paper map|A second board, in Settings. H is hens, B is a bath, a flower is bees. Orange numbers are ovens, pink numbers are ribbons. An umbrella marks table that the rain may take. A dark hole is a roof to mend.',
} };
export const { t, lang, apply } = words(tables);

export const flags = ['#2f9e52', '#2f83e0', '#a8449c']; // the coats in scene.js
export const peoples = [
  { name: 'Laddermen', one: 'Ladderman', guest: 'Ladderman', says: '“Give me elbow room. I love you all, from five steps off.”' },
  { name: 'Dampfeet', one: 'Dampfoot', guest: 'Dampfoot', says: '“I hate a draughty end. Sit me next to somebody warm.”' },
  { name: 'Late', one: 'one of the Late', guest: 'guest of the Late', says: '“Never before the others. An entrance needs an audience.”' },
];
const names = [
  ['Tilda Topstep', 'Hob Rafter', 'Peg Lofty', 'Otto Perch', 'Nan Gable', 'Wick Eaves', 'Sim Highsill', 'Bea Rung', 'Alf Skylark'],
  ['Moss Puddle', 'Greta Galosh', 'Finn Drizzle', 'Dot Welly', 'Old Sponge', 'Marsh Mildred', 'Ned Ripple', 'Tansy Trickle', 'Bram Bog'],
  ['Eve Almost', 'Tom Orrow', 'Dilly Dallow', 'Lou Linger', 'Percy Pardon', 'Ida Later', 'Max Minute', 'Sunny Down', 'Fay Tardy'],
];
const crowns = ['The High Rung', 'The Grand Puddle', 'The Last Arrival'];
// Home i belongs to people i % 3. The same board always has the same names.
export const nameOf = (s, w) => w.kind === 'hall' ? crowns[w.i] : names[w.i % 3][(s.setup.seed * 4 + (w.i / 3 | 0)) % 9];
export const firstName = (s, w) => w.kind === 'hall' ? crowns[w.i] : nameOf(s, w).replace(/^(Old|Marsh) /, '').split(' ')[0];
export const ideas = { // the collection in the people's book
  elbow: 'A house can be carried up a hill, if the company is too close.', draught: 'A bench is a table that has not been asked yet.', first: 'If I must not be first, somebody else can live here.',
  keep: 'Even a bath can be carried indoors, if you ask.', alone: 'A cousin will come if a crown writes the letter.', word: 'Sorry is short, and it works for a whole people.',
  feud: 'A curtain can stop a war.', tiff: 'A curtain can also stop a sulk.', proud: 'If the strangers are too far, bring the stranger’s house.', busy: 'An oven door makes a good table.',
};

// What people say. Every list is [Laddermen, Dampfeet, Late]. say() never gives the same line twice running.
const lines = {
  // The last crown the supper needs, asked and willing.
  finale: [
    ['You are all looking up here. All right. Hold the ladder.', 'I can see every candle from here, and one empty chair. It must be mine.'],
    ['So many lights, and one dry chair left. I am coming.', 'It is only me you are waiting for? Then warm the soup.'],
    ['You are all waiting for me? Then it is finally time.', 'Everybody waited. I could not have planned it better.'],
  ],
  keep: [
    ['Mind the hens. They were here first and they hold meetings.', 'Straight through my hens? Bold. No.', 'My hens do not like tables. They have heard about supper.', 'They just sat down. You know how long that takes.'],
    ['Not through my bath! I only just got it warm.', 'That is a bath, dear, not a bridge.', 'It is the one place where I want to be wet. Go round.', 'I filled it by the spoon. It took all of spring.'],
    ['Through the bees? At this hour? They are asleep, and I envy them.', 'The bees say no, and I do what they say.', 'One does not walk over a hive. One strolls round it. Slowly.', 'They are making honey. They are behind, of course.'],
  ],
  busy: [
    ['Bread in the oven. If I climb down now, it burns.', 'Smell that? Not ready. Neither am I.', 'I am watching a loaf rise. It is the best view up here.', 'It has just gone golden. Do not rush gold.'],
    ['I can’t leave the oven. It is the only dry place I own.', 'The bread is in, and so are my socks.', 'Ten more minutes. Or rather a few turns. It is a big loaf.', 'Come in and wait by the oven? No? Then come back.'],
    ['The bread will be late. It runs in the family.', 'I put it in late, so it comes out late. Do keep up.', 'You are early. My oven has never seen that before.', 'It needs a little longer. So do I.'],
  ],
  word: [
    ['You promised one of us a friend. I can see a long way from up here, and I saw no friend.', 'Your last ribbon came undone. We all noticed.', 'We remember promises. We keep them on a high shelf.'],
    ['You left one of ours waiting in the wet.', 'You said that last time, and last time we got soup for one.', 'A broken promise is like a wet sock. I can still feel it.'],
    ['I am late. You simply never came. There is a difference.', 'We forgive slowly. We do everything slowly.', 'One of us waited for your friend. We are good at waiting. It still hurt.'],
  ],
  tiff: [
    ['Sit by them? We fell out over a ladder. It was my ladder.', 'Not that close. They hum.', 'We are not speaking. I would have to not speak all evening.', 'I would drop a pea on them. By accident. Twice.'],
    ['They borrowed my towel in spring. It is not spring now.', 'Next to them? I would rather sit in the rain, and I hate the rain.', 'They called my soup thin. So, no.', 'They splashed me and called it weather.'],
    ['We had words. I am still thinking of mine.', 'They once started without me. Once.', 'I would need to sulk, and there is no room to do it properly.', 'I am going to forgive them. Not this week.'],
  ],
  feud: [
    ['No. They sawed a rung off. The third one. I still step on it.', 'Them or me. And I am taller.', 'I moved up a ladder to get away from that face.'],
    ['Never. They know what they did to my well.', 'If I hear that laugh again, I will flood something.', 'No. I have been cross since the big frost, and I am not finished.'],
    ['Never. And I say that as somebody who is usually just late.', 'We have not spoken in nine years. I would hate to spoil it.', 'I arrive after everybody. After them, I do not arrive.'],
  ],
  elbow: [['Too close. I can hear them chew.', 'I need room for my elbows. They are long elbows.', 'Lovely people. I like them best from over here.', 'If somebody can pass me the salt, they are too near.', 'I can count their buttons from here. That is too close.', 'One more guest and I would have to fold my arms.', 'I carry a ladder. Ladders need turning space.', 'I came down once for a crowd. Once.', 'Move them along a bit. A bit more. Now one hill more.', 'I like to hear the soup, not the slurping.'], [], []],
  draught: [[], ['All alone at the end? In this wind?', 'Who is next to me? Nobody? Then it is a draught with a chair in it.', 'I can feel a breeze from here. Sit somebody down first.', 'My feet say no, and my feet are never wrong.', 'An empty chair is a small wind. I have measured.', 'Sit me by a big warm person. Or two small ones.', 'I have been damp and lonely before. Never again on the same evening.', 'My candle would blow out, and then I would blow out.', 'Is there a lap free? No? Then no.', 'A chair at the end is only a bench for the wind.'], []],
  first: [[], [], ['Am I early? How awful. Fetch the others first.', 'I will come when the soup is being talked about.', 'If I sit now, somebody will see me arrive on time.', 'After them. No, really. After them.', 'Is the bread cut? Is it passed round? Then it is too soon.', 'Nobody has asked where I am yet. Wait until they do.', 'I heard no clapping, so I thought it had not begun.', 'My good coat is still deciding.', 'Start without me. That is rather the point.', 'I can see free chairs. That is a bad sign.']],
  alone: [
    ['A crown does not dine alone. Who will hold the ladder?', 'Where are my people? I counted, and I got to nearly.', 'Seat two of mine and I will come down. It takes a while, so start now.'],
    ['On my own at that big table? I would catch a chill.', 'I need two of mine. One for each foot.', 'Where are my Dampfeet? I hear no squelching.'],
    ['No one of mine is there? Then nobody can announce me.', 'I need two of my own to be later than.', 'I do not dine alone. I barely dine on time.'],
  ],
  proud: [
    ['Another crown was asked before me. So impress me. Show me some new faces.', 'If I am not first, I want better company than the first one had.', 'Only my own lot around me? I see them every day, from above.'],
    ['Somebody else is already wearing a crown. Then at least give me warm neighbours, from all over.', 'I was asked second. Second soup is cold soup. Where are the strangers?', 'Sit some strangers by me, and I will forget I was not first.'],
    ['Late is fine. An afterthought is not. Where are my admirers?', 'I choose to be last. I do not like to be put last.', 'My own people have heard all my stories. Bring some who have not.'],
  ],
  yes: [
    ['Coming down. Mind your heads.', 'Good view, good distance. I will take it.', 'A chair with nobody breathing on it. Bliss.'],
    ['Oh, somebody warm! Budge up.', 'Yes please. Is that soup?', 'Dry feet and company. I may cry a little.'],
    ['Everybody here? Good. Now I can be late.', 'I suppose I could. Fashionably.', 'You kept a seat for me? I kept you waiting. We are even.'],
  ],
  crowned: [
    ['Two of mine at the table? Then hold the ladder. I am coming down.', 'A crown, a chair, and some air. Splendid.', 'From up there you all looked smaller. Hello.'],
    ['My people are warm. So I am warm. Pass the bread.', 'I wore my good boots. Only one leaks.', 'What a table. Nobody is dripping on it yet.'],
    ['You may all stop waiting. I have arrived.', 'I meant to come tomorrow. This is me being early.', 'Announce me. Then announce me again, I was not listening.'],
  ],
  mend: [
    ['You fixed my roof? Now I have no excuse. Coming.', 'No more hole. I will miss the stars, a bit. Supper, then.', 'That is a good nail. I will sit with a person who brings a good nail.'],
    ['The dripping stopped! Forget what I said. I am coming.', 'A dry bed to come home to. Then I can go out.', 'You mended it? With your own supper planks? Move over, friend.'],
    ['I was going to mend that. Any year now. Thank you.', 'You did my chore for me. I can hardly say no.', 'A roof! Now I can be late in comfort.'],
  ],
  gift: [
    ['A jar of nails, for me? You do know how to talk to a Ladderman.', 'You carried that all the way up here? Then I can come all the way down.', 'A present. Now it would be rude to stay up here.'],
    ['Dry socks! Two of them! I am coming.', 'For me? It is not even my birthday. Budge up.', 'A warm brick for my feet. You think of everything.'],
    ['A present, and I have nothing for you. I will bring something late.', 'Is that for me? Then I suppose the others can watch me arrive.', 'You brought me a clock. How funny. How rude. I love it.'],
  ],
  promise: [
    ['A ribbon for {friend}? Then I will sit. I can see the road from here.', 'Bring {friend}, and I will put up with elbows.', 'I will tie it on the top rung, where I can’t miss it. {friend}, remember.'],
    ['You will fetch {friend}? Then save the warm chair next to me.', 'A ribbon! I will keep it dry until {friend} comes.', 'For {friend} I would sit in a puddle. Do not forget.'],
    ['{friend} is coming? Then I am not the last one. Fine.', 'I will wait for {friend}. Waiting is what I do best.', 'You promise? Then I will sit, and look at the ribbon, and look at you.'],
  ],
  kept: [
    ['There is {friend}! I saw them from here first.', 'You said it, and you did it. I will tell everyone uphill.', '{friend} is here. You can have your ribbon back. It is a good one.'],
    ['{friend}! Come here, you are freezing.', 'You brought {friend}. My heart is warm, and one foot too.', 'I kept the chair warm. You kept your word.'],
    ['{friend} made it, and nobody waited but me. Lovely.', 'You kept your word. On time, even. How strange.', 'I had a complaint ready. Now I must save it for somebody else.'],
  ],
  broke: [
    ['No {friend}. Then I am going back up, and I am taking my chair.', 'I watched the road all evening. It was empty.', 'You tied a ribbon and forgot it. I did not.'],
    ['You said {friend} would come. It is cold next to an empty chair.', 'I waited until my feet went numb. Goodbye.', 'I will take my chair home. It was only borrowed anyway.'],
    ['I know late. This is not late. This is never.', 'Even I would have fetched {friend} by now.', 'I am leaving first. See what you made me do?'],
  ],
  leaving: [
    ['If they go, I go. I never unpacked.', 'I am not staying for that kind of supper. Up I go.', 'All this fuss at elbow height. Good night.'],
    ['It turned cold at this end. I am going home.', 'I am not sitting next to a hole. I would fall in.', 'I will finish my soup at home, by the stove.'],
    ['People are leaving? Then for once I will not be last.', 'I came late, so I will go early. It evens out.', 'What a scene. I will hear about it later.'],
  ],
  ikeep: [['The hens can sleep in the kitchen. They will talk about it for years.', 'Here is a bit of fence. The hens never liked it.'], ['I will carry the bath inside. Mind the splash.', 'Take a board from the fence, and wipe your feet.'], ['I will move the bees tomorrow. Oh, all right. Now.', 'Take a plank of the fence. I was going to paint it. One day.']],
  ibusy: [['Take the oven door. It is a fine flat thing.', 'The door comes off. The bread can look at the view.'], ['Have the oven door. It is still warm. Lucky you.', 'Take the door. Now the whole kitchen is cosy.'], ['The door? Take it. The bread will be even later now.', 'Four good planks, that door. I never close it anyway.']],
  iword: [['Well. That was said nicely. The ladder is down again.', 'Sorry reaches quite high, if you mean it.'], ['Come in out of the wet, then. We say no more of it.', 'Apology accepted. Socks forgiven.'], ['A late sorry. Our favourite kind.', 'Accepted. We will tell the others when we get round to it.']],
  itiff: [['A curtain. Now I can’t see them, and I can see most things.', 'Hang it high. Higher. There.'], ['A curtain keeps out the draught and the neighbours.', 'Oh, that is nice cloth. Who were we cross with?'], ['A curtain. I could make an entrance through that.', 'Good. I will sulk on this side.']],
  ifeud: [['Thick curtain. Two nails. Then ask me again.', 'If I can’t see them, they did not saw my ladder.'], ['Behind a curtain they may as well be weather.', 'Hang it. And if they laugh, hang another.'], ['A curtain. Nine years, and nobody thought of a curtain.', 'Fine. They exist on that side only.']],
  ialone: [['My cousin will come down for me. I have written it large.', '{friend} is on the way. We share a ladder.'], ['I sent for {friend}. Dry the bench, would you?', 'My cousin {friend} never says no to soup.'], ['I sent for {friend}. That was the quickest letter I ever wrote.', 'My cousin will come. Before me, of course.']],
  iproud: [['Bring their house here. Gently. Mind the chimney.', 'A stranger next door! I can look down on a whole new roof.'], ['Carry them over here. They will be warm by me.', 'Put the house there. Now that is what I call a neighbour.'], ['They come to me. That is how it should be.', 'You carried a whole house. I would have left it till Friday.']],
  ielbow: [['Up we go. House and all. The porch is yours.', 'I will take the house and leave you the porch. Four planks, no elbows.', 'Lift with the knees. There. Now that is a distance.'], [], []],
  idraught: [[], ['Take my bench. It reaches further than you think.', 'Lay my bench out that way, and somebody will come and warm it.', 'It is a long bench. We are a close family.'], []],
  ifirst: [[], [], ['Take {friend} instead. We will swap houses. I need the walk.', 'I will live there, {friend} lives here, and nobody is first. Except {friend}.', 'We change houses. It is quicker than changing my mind.']],
  // The first time somebody has this reason, they explain it themselves.
  tkeep: [['Those are my hens. The table can’t cross them. Go round, or let me take them in.'], ['That is my bath. The table can’t cross it. Go round, or let me take it in.'], ['Those are my bees. The table can’t cross them. Go round, or let me take them in.']], tbusy: ['See the orange number at my oven? Until that turn I stay with the bread.'],
  tword: ['You broke a promise to one of us, so all of us say no. Say sorry once, and it is mended.'],
  ttiff: ['See the thread? We do not get on. Seat us far apart, or hang a curtain.'], tfeud: ['A double thread is a proper quarrel. Seat us far apart, or hang a curtain.'],
  telbow: ['We like elbow room. With a guest within 4 steps of table, I stay up here.'], tdraught: ['We hate a draughty end. I only sit if a guest is already within 2 steps of me.'],
  tfirst: ['Never first! Both other peoples must have more guests here than we do.'], talone: ['A crown comes down once two of their own people sit. Mine wear my colour.'],
  tproud: ['I was not asked first. So I want strangers near me: guests of another colour, one for each crown that sits.'],
};
const turnOf = {};
export function say(key, p, vars = {}) {
  const own = Array.isArray(lines[key][p]), list = own ? lines[key][p] : lines[key], id = key + (own ? p : ''), n = turnOf[id] = ((turnOf[id] ?? Math.random() * list.length | 0) + 1) % list.length;
  return list[n].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? 'somebody');
}
export const spoken = lines;
// A word from the next chair when somebody sits down: [who speaks][who came: Laddermen, Dampfeet, Late, a crown].
const greetings = [
  [['Good. Another head for heights. Sit over there.', 'I know that hat. I have the same hat.'], ['You are dripping on the bread. It is fine. It is fine.', 'Welcome. Is that puddle yours?'], ['You came! I had started on your soup.', 'Late? No, no. We only finished the bread.'], ['A crown, and I brought my small spoon.', 'Look at that. I will sit up straight. Straighter.', 'Does the crown come off for soup? Asking for a friend.']],
  [['Come closer! No? Then wave now and then.', 'You are very tall. Can you see if it will rain?'], ['Shove up, cousin. Mind my wet side.', 'Two pairs of boots under one table. Lovely.'], ['I kept your chair warm. For quite a while.', 'You missed the soup, so I ate it. It was warm.'], ['Oh, a real crown! May I dry it?', 'Do crowns get cold ears? I have a spare scarf.', 'Sit by me. I will keep the crumbs off your robe.']],
  [['Oh good, somebody to be later than.', 'You were quick. We will not hold it against you.'], ['You are early. Or am I? Do not tell me.', 'Save me the dry end, would you?'], ['You too? Then who is still missing?', 'I thought I was the last one. How awkward.'], ['The crown came before pudding. Bold.', 'I was going to make an entrance. Never mind.', 'A crown on time. What is the valley coming to?']],
];
const said = {};
export function chat(from, to) { const list = greetings[from][to], id = from + '-' + to; said[id] = ((said[id] ?? Math.random() * list.length | 0) + 1) % list.length; return list[said[id]]; }

// After supper: how this guest came to sit here. `h` is what really happened, read from the moves.
export function tale(h, p) {
  const out = [];
  if (h.back) out.push('I left once, you know. Then you came and asked again. That took nerve.');
  if (h.carried) out.push(['They picked up my house with me in it and put it down by a crown. I waved to people.', 'My house was carried here. I stayed inside with the soup. Not a drop spilled.', 'I went to bed over there and woke up over here. I did not even have to hurry.'][p]);
  if (h.moved) out.push('I carried my own house up the hill to get some air. You kept the porch. I think we are sitting on it.');
  if (h.swapped) out.push(p === 2 ? `I swapped houses with ${h.swapped} so I would not be first. Best walk of my life.` : `${h.swapped} did not want to be first, so we swapped houses. Their kettle is better.`);
  if (h.sent) out.push('My cousin with the crown wrote to me. You do not say no to that handwriting.');
  if (h.ribbon) out.push(`You gave me a ribbon and said ${h.ribbon} would come. And look who came.`);
  if (h.fetched) out.push(`${h.fetched} would not enjoy the soup without me. So you came to my door with a ribbon’s worth of hurry.`);
  if (h.gift) out.push(['You came up with a small present. I still have it. It is up on the shelf.', 'You brought me something warm. I am wearing it now.', 'You brought me a present on time. I did not know where to look.'][p]);
  if (h.mended) out.push('You climbed up and mended my roof. After that I could hardly stay under it.');
  if (h.sorry) out.push('You said sorry to us. It was a good sorry, so I came.');
  if (h.curtain) out.push('There is somebody here I do not speak to. You hung a curtain. I like the pattern.');
  if (h.bench) out.push('Part of this table is my bench. Sit up straight on it.');
  if (h.door) out.push('That flat bit there? My oven door. The bread came out a funny shape.');
  if (h.fence) out.push('You asked before you came through my yard. Good manners.');
  if (h.asked > 1) out.push(h.asked === 2 ? 'You asked me twice. The first time I said no. I am glad you are stubborn.' : `You asked me ${h.asked} times. I ran out of reasons.`);
  if (h.first) out.push('I sat down first. It was me, the well and a lot of empty table.');
  if (h.crown === 1) out.push('I was the first crown to sit. Tell the others. Tell them again.');
  if (h.crown === 3) out.push('Third crown at the table. The soup had settled by then, and so had I.');
  if (!out.length || h.crown) out.push([`You came to my door on turn ${h.turn}, and there was room for my elbows. So I said yes.`, `You asked on turn ${h.turn}, and somebody warm was already here. That is all I need.`, `Turn ${h.turn}. The others had sat down, so it was safe to arrive.`][p]);
  if (h.crown) out[out.length - 1] = `Two of my own were already sitting. So on turn ${h.turn} I came down.`;
  return out;
}
