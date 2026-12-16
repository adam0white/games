/**
 * What each cook says during service, in their own words. Human Framework decides; these are the sentences for what
 * it decided. Selim is old, formal and proud of the grill. Dilek is dry. Rafi is young and eager, and he apologises.
 * Nobody shares a sentence with anybody else: `test/voices.test.ts` checks every line of every cook.
 *
 * On a phone a line has two rows, so a whole answer stays under about ninety letters.
 */
import type { CookId } from './cooks.ts';

/** Why a cook wants something else first. The keys are the kitchen's own names for those things. */
export type FirstThing =
  | 'bathroom'
  | 'prayer'
  | 'breath'
  | 'smoke'
  | 'score'
  | 'call'
  | 'minute'
  | 'break'
  | 'meal'
  | 'home';
/** Why a cook says no or not now, when they name no other thing to do. */
export type Reason = 'bladder' | 'hungry' | 'thirsty' | 'rest' | 'tired' | 'leisure' | 'effort' | 'later';

export interface Voice {
  /** Yes to a job. The kitchen adds where and until when. */
  yes: readonly [string, string, string];
  /** Yes, but only because the chef insisted. */
  pressed: readonly [string, string];
  /** The promise itself: where, and until what time. */
  promise: (place: string, until: string) => string;
  /** Taking over somebody's station for a while. */
  cover: (place: string, until: string) => string;
  /** Agreed at the plan: taking over during somebody's meal. */
  relief: (place: string, at: string) => string;
  cannotCover: string;
  /** Yes to a rest, to a meal and to going home. */
  off: Record<'break' | 'eat' | 'home', string>;
  /** Cannot leave: somebody else is out already, or nobody else is here. */
  out: (names: string) => string;
  mustStay: string;
  /** Asked to work during a meal, a cigarette, a call or a break: first this, or yes after all. */
  finish: (thing: string) => string;
  cut: (thing: string) => string;
  no: (job: string) => string;
  cannot: string;
  notNow: string;
  first: Partial<Record<FirstThing, string>>;
  why: Record<Reason, string>;
  rather: (place: string) => string;
  stay: (place: string) => string;
  saidStay: string;
  /** Leaving for the planned meal, and coming back from anything. */
  mealSoon: string;
  meal: (until: string) => string;
  /** Away eating, and work waits at their station. */
  needCover: (place: string) => string;
  back: (place: string) => string;
  bathroomSoon: string;
  bathroomNow: string;
  hungrySoon: string;
  hungryNow: string;
  /** A table asks why the food is late. The cook asks the chef. */
  tableAsks: (table: number) => string;
  tableGo: (table: number) => string;
  tableTold: (table: number) => string;
  tableStay: string;
  /** Answered, and not to be asked again for a moment. */
  enough: string;
  /** What is said when a station is left for a longer time. */
  left: string;
}

const FOUNDERS: Record<'selim' | 'dilek' | 'rafi', Voice> = {
  selim: {
    yes: ['Yes, Chef.', 'As you say, Chef.', 'Good. Leave it to me.'],
    pressed: [
      'Nevin never raised her voice. I will do it.',
      'I heard you, Chef. The whole street heard you.',
    ],
    promise: (place, until) => `You have me at ${place} until ${until}.`,
    cover: (place, until) => `I will look after ${place} until ${until}.`,
    relief: (place, at) => `At ${at} I will stand at ${place} while they eat.`,
    cannotCover: 'No, Chef. I cannot leave what I am doing to somebody else.',
    off: {
      break: 'Ten minutes in the air will do me good, Chef.',
      eat: 'Then I will sit down and eat, Chef.',
      home: 'Then I will say goodnight, Chef.',
    },
    out: (names) => `No, Chef. ${names} went out already, and a kitchen needs hands.`,
    mustStay: 'If I go, nobody is left to cook, Chef.',
    finish: (thing) => `Let me finish my ${thing}, Chef. Then I will come.`,
    cut: (thing) => `My ${thing} can wait, then.`,
    no: (job) => `No, Chef. I will not ${job} now.`,
    cannot: 'That cannot be done now, Chef.',
    notNow: 'Not at this moment, Chef.',
    first: {
      bathroom: 'An old man needs the bathroom first, Chef.',
      prayer: 'Let me say the sunset prayer first, Chef.',
      breath: 'Let me stand still for a moment first. My knees hurt.',
      break: 'I will take my ten minutes first, Chef.',
      meal: 'I will eat first. Then I will cook.',
      home: 'It is time for me to go home, Chef.',
    },
    why: {
      bladder: 'My bladder is as old as I am.',
      hungry: 'I have fed others all day and not myself.',
      thirsty: 'The grill is hot, and I need some water.',
      rest: 'My knees want a chair.',
      tired: 'I am tired, Chef. I am not a young man.',
      leisure: 'Leave me a little quiet.',
      effort: 'That is work for younger arms.',
      later: 'Ask me again in a while.',
    },
    rather: (place) => `Put me at ${place} instead, Chef. I am more use there.`,
    stay: (place) => `I belong at ${place} for now, Chef.`,
    saidStay: 'I gave my word until closing time, Chef.',
    mealSoon: 'In five minutes I will sit down for my meal, Chef.',
    meal: (until) => `I am sitting down to eat, Chef. Until ${until}.`,
    needCover: (place) => `Orders are waiting at ${place}, Chef. Who stands in for me?`,
    back: (place) => `I am back at ${place}, Chef.`,
    bathroomSoon: 'In five minutes I must use the bathroom, Chef.',
    bathroomNow: 'The bathroom, Chef. Three minutes.',
    hungrySoon: 'I must eat soon, Chef. In five minutes I will sit down.',
    hungryNow: 'I have to sit and eat, Chef. My hands are shaking.',
    tableAsks: (table) => `Table ${table} is asking about their food. Shall I go and speak to them?`,
    tableGo: (table) => `I will speak to table ${table}. Three minutes.`,
    tableTold: (table) => `I spoke to table ${table}. They will wait a little longer.`,
    tableStay: 'Right. The food will speak for us.',
    enough: 'You have my answer, Chef. Let me work.',
    left: 'I have to step away, Chef.',
  },
  dilek: {
    yes: ['Fine, Chef.', 'I’m doing it now.', 'Sure, Chef. Why not?'],
    pressed: ['All right, all right. No need to shout.', 'You are the chef, apparently. Going.'],
    promise: (place, until) => `I’m at ${place} until ${until}. Write it down.`,
    cover: (place, until) => `I’ll hold ${place} until ${until}, not a minute more.`,
    relief: (place, at) => `I’ll be at ${place} at ${at}, for twenty minutes.`,
    cannotCover: 'I have two hands, Chef. Both are busy.',
    off: {
      break: 'A break? You don’t have to ask twice.',
      eat: 'Finally. I’m going to eat.',
      home: 'Good night, then. Don’t burn anything.',
    },
    out: (names) => `And who cooks? ${names} went out before me.`,
    mustStay: 'Then the kitchen is empty. I’m not doing that.',
    finish: (thing) => `After my ${thing}. Not before.`,
    cut: (thing) => `There goes my ${thing}.`,
    no: (job) => `No. Find somebody else to ${job}.`,
    cannot: 'I can’t do that right now. Sorry.',
    notNow: 'Not now.',
    first: {
      bathroom: 'I need the bathroom first. Then we can talk.',
      breath: 'Give me one breath first, will you?',
      smoke: 'I want my cigarette first, Chef. Then I’ll do it.',
      call: 'I’m calling my mother first.',
      break: 'My ten minutes come first. I counted.',
      meal: 'I eat first. You have seen me hungry.',
      home: 'I’m going home, Chef. Enough for today.',
    },
    why: {
      bladder: 'I’ve needed the bathroom for an hour.',
      hungry: 'I’ve made salads all day and eaten none of them.',
      thirsty: 'I need water before I need orders.',
      rest: 'My feet hurt, and I want to sit down.',
      tired: 'I’m too tired for that tonight.',
      leisure: 'I want five minutes where nobody says my name.',
      effort: 'That is too much for me right now.',
      later: 'Try me later.',
    },
    rather: (place) => `Give me ${place}, and I won’t complain much.`,
    stay: (place) => `I’m staying at ${place}. It’s going well here.`,
    saidStay: 'I said until closing time, so until closing time.',
    mealSoon: 'My meal is in five minutes. I’m not skipping it.',
    meal: (until) => `I’m eating now. I’ll be back at ${until}.`,
    needCover: (place) => `Work is piling up at ${place}. Who takes it while I eat?`,
    back: (place) => `Back at ${place}. Did you miss me?`,
    bathroomSoon: 'Five more minutes, and then I need the bathroom.',
    bathroomNow: 'I’m in the bathroom. Nobody touch my salads.',
    hungrySoon: 'I’m too hungry to wait. In five minutes I eat.',
    hungryNow: 'I can’t wait any longer. I’m eating now.',
    tableAsks: (table) => `Table ${table} wants to know where their food is. Do I go and smile at them?`,
    tableGo: (table) => `Going to table ${table}. I’ll be charming for three minutes.`,
    tableTold: (table) => `Table ${table} will wait. I told them the truth.`,
    tableStay: 'Good. I’m better with salads than with people.',
    enough: 'I’ve answered. Let me finish this.',
    left: 'I’m stepping out, Chef.',
  },
  rafi: {
    yes: ['Yes! Yes, Chef.', 'Okay, Chef, going.', 'I can do it. I think.'],
    pressed: ['Okay! Okay. I’m doing it.', 'Sorry, Chef. I’m going, I’m going.'],
    promise: (place, until) => `I’ll stay at ${place} until ${until}. I promise.`,
    cover: (place, until) => `I’ll try ${place} until ${until}. Watch me, okay?`,
    relief: (place, at) => `I’ll go to ${place} at ${at}. Twenty minutes, right?`,
    cannotCover: 'Sorry, Chef, I’d ruin it. I have my own work, too.',
    off: {
      break: 'Really? Ten minutes? Thanks, Chef!',
      eat: 'Oh good, I’m so hungry. Thanks, Chef!',
      home: 'I can go home? Okay! Good night, Chef!',
    },
    out: (names) => `I can’t, Chef. ${names} isn’t back yet.`,
    mustStay: 'But then there’s nobody here, Chef!',
    finish: (thing) => `Can I just finish my ${thing}, Chef? Please?`,
    cut: (thing) => `Okay, I’ll stop my ${thing}. Sorry.`,
    no: (job) => `Sorry, Chef. Please don’t make me ${job}.`,
    cannot: 'I don’t think I can, Chef. Not now.',
    notNow: 'Can it wait, Chef? Sorry.',
    first: {
      bathroom: 'Can I run to the bathroom first? Sorry!',
      breath: 'One second, Chef. I need some air.',
      minute: 'Give me a minute first, Chef.',
      break: 'You said I could have ten minutes. Can I take them first?',
      meal: 'Can I eat something first? I’m starving.',
      home: 'Can I go home now, Chef?',
    },
    why: {
      bladder: 'I didn’t want to say it, but I need the bathroom.',
      hungry: 'My stomach is louder than the fan.',
      thirsty: 'I haven’t had any water.',
      rest: 'My legs are really tired.',
      tired: 'I’m so tired, Chef. Sorry.',
      leisure: 'I just need a moment, Chef.',
      effort: 'It’s a lot, Chef. I’d drop something.',
      later: 'Maybe a bit later?',
    },
    rather: (place) => `Could I do ${place} instead? I’m good at that.`,
    stay: (place) => `Can I stay at ${place}? I’m nearly on top of it.`,
    saidStay: 'I told you I’d stay until we close, Chef.',
    mealSoon: 'It’s nearly my meal time, Chef. Five more minutes.',
    meal: (until) => `I’m going to eat, okay? I’ll be back at ${until}.`,
    needCover: (place) => `Chef, there’s work waiting at ${place}. Can somebody cover for me?`,
    back: (place) => `I’m back, Chef! At ${place}.`,
    bathroomSoon: 'Chef, can I go to the bathroom in five minutes?',
    bathroomNow: 'Bathroom! I’ll be quick!',
    hungrySoon: 'Chef, I need to eat in five minutes. I feel dizzy.',
    hungryNow: 'Sorry, Chef, I have to eat something now.',
    tableAsks: (table) => `Chef, table ${table} is asking me where their food is. Should I go over?`,
    tableGo: (table) => `Okay, I’ll tell table ${table}. I’ll be three minutes!`,
    tableTold: (table) => `Table ${table} said it’s fine! They can wait a bit.`,
    tableStay: 'Okay. I’ll keep working and not look at them.',
    enough: 'I did say, Chef. Can I just finish this?',
    left: 'I have to go for a bit, Chef.',
  },
};

const HIRED: Record<string, Voice> = {
  zeynep: {
    yes: ['Of course.', 'I can do that for you.', 'Certainly, Chef.'],
    pressed: ['You could have asked kindly. I will do it.', 'I have boys at home. Shouting does not help.'],
    promise: (place, until) => `I will be at ${place} until ${until}, like a school bell.`,
    cover: (place, until) => `I can mind ${place} until ${until}.`,
    relief: (place, at) => `I will step in at ${place} at ${at}.`,
    cannotCover: 'I am sorry. One person cannot serve two counters.',
    off: {
      break: 'Thank you. Ten minutes will help.',
      eat: 'How thoughtful. I will have my supper.',
      home: 'Thank you, Chef. My boys will be glad.',
    },
    out: (names) => `I should wait for ${names} to return, Chef.`,
    mustStay: 'I cannot leave the stove alone, Chef.',
    finish: (thing) => `I would like to finish my ${thing}, please.`,
    cut: (thing) => `Very well. I will put my ${thing} aside.`,
    no: (job) => `I am afraid not. I would rather not ${job}.`,
    cannot: 'I am afraid that is not possible now.',
    notNow: 'In a little while, Chef.',
    first: {
      bathroom: 'The bathroom first, please.',
      breath: 'Allow me a moment to breathe.',
      break: 'I would like my ten minutes first, please.',
      meal: 'I would like to eat first, please.',
      home: 'My boys are waiting at home.',
    },
    why: {
      bladder: 'I need the bathroom, if you must know.',
      hungry: 'I have not eaten since this morning.',
      thirsty: 'I would like a glass of water.',
      rest: 'I need to sit for a moment.',
      tired: 'It has been a long day, Chef.',
      leisure: 'I need a minute of peace.',
      effort: 'That is more than I can manage.',
      later: 'Please ask me a little later.',
    },
    rather: (place) => `May I have ${place} instead? I know that work.`,
    stay: (place) => `I would like to stay at ${place}, please.`,
    saidStay: 'I agreed to stay until closing time.',
    mealSoon: 'My supper is in five minutes, Chef.',
    meal: (until) => `I am having my supper. I return at ${until}.`,
    needCover: (place) => `Somebody should mind ${place} while I eat, Chef.`,
    back: (place) => `Here I am again, at ${place}.`,
    bathroomSoon: 'I will need the bathroom in five minutes.',
    bathroomNow: 'Excuse me, the bathroom. Three minutes.',
    hungrySoon: 'I need to eat in about five minutes, Chef.',
    hungryNow: 'Forgive me. I must eat now.',
    tableAsks: (table) => `Table ${table} would like a word about their food. May I go?`,
    tableGo: (table) => `I will talk to table ${table}. I can calm a whole canteen.`,
    tableTold: (table) => `Table ${table} has agreed to be patient.`,
    tableStay: 'Very well. I will keep working.',
    enough: 'I have given you my answer. Thank you.',
    left: 'I must leave my place for a while.',
  },
  hulya: {
    yes: ['Yes. It will be done.', 'Good call, Chef.', 'I’ll take it.'],
    pressed: ['My last chef shouted, too. I’m doing it.', 'Fine. Remember that I was asked twice.'],
    promise: (place, until) => `${place.charAt(0).toUpperCase()}${place.slice(1)} is mine until ${until}.`,
    cover: (place, until) => `I’ll run ${place} until ${until}. My way.`,
    relief: (place, at) => `I’ll take ${place} at ${at}. Twenty minutes.`,
    cannotCover: 'No. If I leave this, it burns.',
    off: {
      break: 'Good. I need ten minutes away from the fire.',
      eat: 'Right. I eat, then I work better.',
      home: 'Fine. My shoes are already by the door.',
    },
    out: (names) => `No. ${names} is out, so I stay in.`,
    mustStay: 'Walk out on an empty kitchen? Never.',
    finish: (thing) => `I finish my ${thing} first. That’s the rule.`,
    cut: (thing) => `I’ll drop my ${thing}. You owe me one.`,
    no: (job) => `No. In Antalya we had people to ${job}.`,
    cannot: 'Impossible right now.',
    notNow: 'Bad moment, Chef.',
    first: {
      bathroom: 'I need the bathroom, and then I work.',
      breath: 'I need a breath away from the heat.',
      break: 'I take my break first. Then I work.',
      meal: 'I’m eating first. A hungry cook makes mistakes.',
      home: 'My day is over, Chef.',
    },
    why: {
      bladder: 'I need the bathroom. It’s not a discussion.',
      hungry: 'I have had nothing but tea today.',
      thirsty: 'That heat takes all the water out of me.',
      rest: 'My back hurts too much for that.',
      tired: 'I have nothing left for that.',
      leisure: 'I want a minute alone.',
      effort: 'That’s two people’s work.',
      later: 'Ask me when this is out.',
    },
    rather: (place) => `Wrong job for me. Give me ${place}.`,
    stay: (place) => `Leave me at ${place}. I have a rhythm.`,
    saidStay: 'I don’t walk out before closing time. Not any more.',
    mealSoon: 'Five minutes to my meal. Who stands here?',
    meal: (until) => `I’m eating. I return to work at ${until}.`,
    needCover: (place) => `Put somebody at ${place}. It won’t cook itself.`,
    back: (place) => `Right. ${place.charAt(0).toUpperCase()}${place.slice(1)} again.`,
    bathroomSoon: 'I’m going to the bathroom in five. Plan for it.',
    bathroomNow: 'I need three minutes for the bathroom.',
    hungrySoon: 'Five minutes, and then I eat. Plan for it.',
    hungryNow: 'I’m eating now, before I fall over.',
    tableAsks: (table) => `Table ${table} is complaining. Do you want me to deal with it?`,
    tableGo: (table) => `I’ll deal with table ${table}. Three minutes, no fight.`,
    tableTold: (table) => `Table ${table} is quiet now. Nobody was hurt.`,
    tableStay: 'Good. I would rather cook.',
    enough: 'Asked and answered, Chef.',
    left: 'I’m leaving this for a while.',
  },
  murat: {
    yes: ['Easy, Chef.', 'Watch this.', 'No problem!'],
    pressed: ['Whoa, okay, Chef. I’m on it.', 'You sound like my old boss. Going.'],
    promise: (place, until) => `${until}? I’ll own ${place} until then.`,
    cover: (place, until) => `I’ve got ${place} until ${until}. Relax.`,
    relief: (place, at) => `${at}? Sure, ${place} is mine for twenty minutes.`,
    cannotCover: 'I’m fast, Chef, but I’m not two people.',
    off: {
      break: 'Ten minutes! See you soon, Chef.',
      eat: 'Food! You read my mind, Chef.',
      home: 'I’m out! See you tomorrow, Chef.',
    },
    out: (names) => `Can’t, Chef. ${names} got out before me.`,
    mustStay: 'Nobody else is here, Chef. I’m the whole team.',
    finish: (thing) => `Nearly done with my ${thing}, Chef. Hold on.`,
    cut: (thing) => `Okay, forget my ${thing}. Coming!`,
    no: (job) => `Nah, Chef. Somebody else can ${job}.`,
    cannot: 'Can’t, Chef. Not this second.',
    notNow: 'One minute, Chef, one minute.',
    first: {
      bathroom: 'Quick bathroom stop first, Chef.',
      breath: 'Phew. Two seconds first.',
      score: 'Let me check the score first, Chef.',
      break: 'Ten minutes first, then I’m twice as fast.',
      meal: 'Let me grab some food first.',
      home: 'I’m off home, Chef.',
    },
    why: {
      bladder: 'I really need the bathroom.',
      hungry: 'I skipped lunch. Bad idea.',
      thirsty: 'I need some water, Chef.',
      rest: 'I said I never get tired. I lied.',
      tired: 'I’m finished, Chef.',
      leisure: 'I need to clear my head.',
      effort: 'That’s heavy, even for me.',
      later: 'Give me a bit.',
    },
    rather: (place) => `Put me on ${place}, Chef. You’ll see.`,
    stay: (place) => `I’m fast at ${place} tonight. Don’t move me.`,
    saidStay: 'I’m here until we close, Chef. I agreed to it.',
    mealSoon: 'Five minutes, Chef, and then I eat.',
    meal: (until) => `Eating time! See you at ${until}.`,
    needCover: (place) => `Who’s got ${place} while I eat, Chef?`,
    back: (place) => `I’m back at ${place}. Who’s hungry?`,
    bathroomSoon: 'Bathroom in five minutes, Chef, just so you know.',
    bathroomNow: 'Bathroom, Chef. Time me.',
    hungrySoon: 'I need food in five minutes, Chef. Seriously.',
    hungryNow: 'I have to eat now, Chef. I can’t think.',
    tableAsks: (table) => `Table ${table} is getting loud, Chef. Want me to talk to them?`,
    tableGo: (table) => `I’ll talk to table ${table}. Three minutes, they’ll love me.`,
    tableTold: (table) => `Table ${table} is good now. We talked football.`,
    tableStay: 'Okay, staying. They’ll live.',
    enough: 'I told you, Chef. Let me get through this.',
    left: 'I’m going out for a while, Chef.',
  },
  sam: {
    yes: ['Yes. I’ll write down how it goes.', 'All right, I’ll try.', 'Understood, Chef.'],
    pressed: ['All right. I’ll do it, and I’ll note that you pushed.', 'You don’t need to say it twice.'],
    promise: (place, until) => `I’ve written it down: ${place}, until ${until}.`,
    cover: (place, until) => `I can try to keep ${place} going until ${until}.`,
    relief: (place, at) => `I’ll be at ${place} from ${at} for twenty minutes.`,
    cannotCover: 'I haven’t learned that well enough to do both.',
    off: {
      break: 'Ten minutes. I’ll set a timer.',
      eat: 'Good idea. I think better after food.',
      home: 'I’ll go, then. Thank you for today.',
    },
    out: (names) => `I think I should wait until ${names} comes back.`,
    mustStay: 'Who would cook? I don’t see anyone else.',
    finish: (thing) => `I’d like to finish my ${thing} before I start.`,
    cut: (thing) => `I’ll leave my ${thing} for later, then.`,
    no: (job) => `I’d rather not ${job}, Chef. I’d do it badly.`,
    cannot: 'I can’t do that at the moment.',
    notNow: 'Could you ask me again soon?',
    first: {
      bathroom: 'I need the bathroom first, please.',
      breath: 'I need to stop for a second first.',
      break: 'It’s my ten minutes now. I checked the time.',
      meal: 'I should eat first. I get clumsy otherwise.',
      home: 'I need to get home, Chef.',
    },
    why: {
      bladder: 'I’ve been waiting to use the bathroom.',
      hungry: 'I forgot to eat before work.',
      thirsty: 'I forgot to drink anything.',
      rest: 'I need to sit down and think.',
      tired: 'I’m too tired to do it safely.',
      leisure: 'I need a quiet minute.',
      effort: 'I can’t lift all that.',
      later: 'I’ll be ready in a while.',
    },
    rather: (place) => `I know ${place} better. Could I do that?`,
    stay: (place) => `I’m just starting to understand ${place}.`,
    saidStay: 'I agreed to closing time, so I’ll stay.',
    mealSoon: 'My meal starts in five minutes. I set an alarm.',
    meal: (until) => `My meal starts now. I’ll come back at ${until}.`,
    needCover: (place) => `There is work waiting at ${place}. Who should do it?`,
    back: (place) => `I’m at ${place} again, Chef.`,
    bathroomSoon: 'I’ll need the bathroom in about five minutes.',
    bathroomNow: 'Going to the bathroom. Three minutes.',
    hungrySoon: 'I’ll have to eat in about five minutes.',
    hungryNow: 'I have to stop and eat, or I’ll break something.',
    tableAsks: (table) => `Table ${table} asked me about their food. What should I tell them?`,
    tableGo: (table) => `I’ll explain it to table ${table}. Three minutes.`,
    tableTold: (table) => `I told table ${table} the truth. They’ll wait.`,
    tableStay: 'All right. I’ll carry on here.',
    enough: 'That was my answer. I need to concentrate.',
    left: 'I have to stop here for a while.',
  },
  can: {
    yes: ['Anything, Chef!', 'Right away, Chef!', 'Me? Yes!'],
    pressed: ['Yes, Chef, sorry, Chef!', 'Please don’t be angry. I’m doing it.'],
    promise: (place, until) => `I won’t move from ${place} until ${until}!`,
    cover: (place, until) => `Me, at ${place}? Until ${until}? Okay!`,
    relief: (place, at) => `Me at ${place}, at ${at}! For twenty whole minutes!`,
    cannotCover: 'I can’t do two things at once, Chef!',
    off: {
      break: 'A break? For me? Thank you, Chef!',
      eat: 'I can eat now? Thank you, Chef!',
      home: 'Home already? Good night, Chef!',
    },
    out: (names) => `But ${names} is still outside, Chef!`,
    mustStay: 'I can’t leave you alone here, Chef!',
    finish: (thing) => `One more minute for my ${thing}, Chef?`,
    cut: (thing) => `I’ll stop my ${thing} right now, Chef!`,
    no: (job) => `Please, Chef, anything else. Not that. I can’t ${job}.`,
    cannot: 'I want to, Chef, but I can’t now.',
    notNow: 'In a moment, Chef? Please?',
    first: {
      bathroom: 'Chef, can I go to the bathroom first?',
      breath: 'Wait, wait. I’m out of breath.',
      break: 'Is it time for my ten minutes yet, Chef?',
      meal: 'Can I have some bread first, Chef?',
      home: 'They want me home, Chef.',
    },
    why: {
      bladder: 'I need to go, Chef. Badly.',
      hungry: 'I haven’t eaten since the morning.',
      thirsty: 'My mouth is so dry.',
      rest: 'Can I sit down for a bit, Chef?',
      tired: 'I keep yawning. Sorry.',
      leisure: 'Can I just stand outside for a bit?',
      effort: 'It’s too heavy for me, Chef.',
      later: 'Soon, Chef. I promise.',
    },
    rather: (place) => `Can I help at ${place}? Please?`,
    stay: (place) => `I like it at ${place}, Chef. Can I stay?`,
    saidStay: 'I said I’d stay to the end!',
    mealSoon: 'Five minutes and I can eat! Right, Chef?',
    meal: (until) => `I get to eat now! Until ${until}!`,
    needCover: (place) => `Chef, nobody is at ${place}! Is that bad?`,
    back: (place) => `I ate it all! I’m at ${place}, Chef.`,
    bathroomSoon: 'Chef? I need to go in five minutes.',
    bathroomNow: 'Toilet, Chef! Sorry!',
    hungrySoon: 'Is there food in five minutes, Chef? I feel funny.',
    hungryNow: 'I have to eat, Chef. The room is spinning.',
    tableAsks: (table) => `Chef! Table ${table} looked at me! They want their food! Do I go?`,
    tableGo: (table) => `I’m going to table ${table}! What do I say? Never mind!`,
    tableTold: (table) => `Table ${table} gave me a sweet! They’ll wait.`,
    tableStay: 'Phew. Okay. I’ll stay here.',
    enough: 'I already said, Chef. Is that okay?',
    left: 'I have to go somewhere, Chef.',
  },
};

/** Only Selim prays during service. */
export const PRAYER_SOON = 'In five minutes I will say the sunset prayer, Chef. I need eight minutes.';
/** Only Dilek smokes. She does it in her own meal break. */
export const SMOKE_THEN_MEAL = (until: string) =>
  `I’m having a cigarette, and then I eat. I’ll be back at ${until}.`;
export const PRAYER_NOW = 'It is time for the sunset prayer. Eight minutes, Chef.';

export const VOICES: Record<string, Voice> = { ...FOUNDERS, ...HIRED };
export const voiceOf = (id: CookId): Voice => VOICES[id] ?? FOUNDERS.rafi;
