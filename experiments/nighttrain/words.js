import { words } from '../kit/i18n.js';

// Every word the player reads. English only for now.
const tables = { en: {
  title: 'The Night Train', subtitle: 'A railway built on your word',
  campaign: 'Campaign', daily: 'Daily', puzzles: 'Puzzles', options: 'Settings', pause: 'Pause', menu: 'Menu', resume: 'Resume',
  play: 'Play', close: 'Close', leave: 'Save & leave', retry: 'Try again', forward: 'Next line',
  prev: 'Previous line', next: 'Next line', roster: 'The crews', ride: 'Ride the line', depot: 'Wagon', rules: 'How it works',
  storage: 'Could not save on this device.', invalid: 'This save cannot be read.',
  meadow: 'Meadow Branch', river: 'Alder River', hill: 'Ash Hill', frost: 'Frost Fen', gorge: 'Kettle Gorge', coast: 'Storm Coast',
  meadowInfo: 'Lay {n} yards of track in seven nights. Four crews work for you, and each one can say no.',
  riverInfo: 'Build the bridge between showers or buy lamps for the rain.',
  hillInfo: 'Brace the tunnel before you dig. A crew takes one night. Timber works at once.',
  frostInfo: 'Frost costs an extra point of energy outdoors. Watch the next payday.',
  gorgeInfo: 'Two bridges and a tunnel. Use dry nights for the bridges.',
  coastInfo: 'Eleven nights, two tunnels. Storms may come: tunnel work is safe from them.',
  delivery: 'Last delivery', downpour: 'Before the rain', rock: 'Frozen rock', crossing: 'Last crossing',
  deliveryInfo: 'One night. Lay seven yards with four rails and two coin. Who can deliver in time?',
  downpourInfo: 'Two nights. The bridge needs seven yards. Rain starts tomorrow and you can’t afford lamps.',
  rockInfo: 'Two nights. A storm follows the frost. You have enough coin for one purchase.',
  crossingInfo: 'Three nights. Rain, then a storm. You need four rails and a safe tunnel.',
  deliveryHint: 'Hale can haul three rails before Rook and Isla lay track. Two coin can win over a tired crew.',
  downpourHint: 'On night 1 put Maren on track and the others on the bridge. Promise Hale and Rook tomorrow off.',
  rockHint: 'Buy timber now. Rook can start digging while the others lay track.',
  crossingHint: 'Finish the bridge first. Keep coin for rails, then timber.',
  solved: 'Puzzle solved. Your campaign is unchanged.', nextPuzzle: 'Next puzzle',
  locked: 'Finish the previous line to unlock this one.', best: 'Best {n}',
  look: 'Light', moon: 'Moonlit', ember: 'Lantern glow', sound: 'Sound', on: 'On', off: 'Off',
  motion: 'Motion', full: 'Full', still: 'Reduced', gear: 'One item rides with you on each campaign line.',
  none: 'Empty', cook: 'Cook car · camp rests more', lamps: 'Lamp wagon · safe bridges in rain',
  timber: 'Timber stock · first tunnel is braced', wire: 'Telegraph · see six nights',
  gearLocked: '{n} ★ to unlock',

  // The evening
  night: 'Night {n} of {m}', goal: '{n} yards left → {m} by dawn', yardsLeft: '{n} yards left', 'yardsLeft.one': '1 yard left',
  clear: 'Clear', rain: 'Rain', frost_: 'Frost', storm: 'Storm',
  rails: 'Rails {n}', coin: 'Coin {n}', spend: 'Coin {n} − {c}', lampsLit: 'Lamps lit', rockSafe: 'Braced',
  payTonight: 'Payday tonight: you owe {n} coin.', payLater: 'Payday is night {n}: you owe {c} coin.',
  payNext: 'Next payday: {n} coin.', payLast: 'Final pay tonight: {n} coin.', payShort: 'You have only {n}.',
  track: 'Lay track', bridge: 'Build bridge', tunnel: 'Dig tunnel', haul: 'Haul rails', shore: 'Brace the tunnel', camp: 'Rest in camp',
  trackShort: 'Track', bridgeShort: 'Bridge', tunnelShort: 'Tunnel', haulShort: 'Haul', shoreShort: 'Brace', campShort: 'Camp',
  gangtrack: 'Track crew', gangbridge: 'Bridge crew', gangtunnel: 'Tunnel crew', ganghaul: 'Haulers',
  tonightLeft: '{n} left', nextUp: '{n}', gainRails: '+{n} rails', gainRest: '+{n} ⚡', gainBrace: 'one night',
  askRest: 'Rest tomorrow', askRestNote: 'a promise', askPay: '{n} coin bonus', askPayNote: 'on payday', insist: 'Insist', insistNote: 'costs trust',
  visit: 'Visit {name}', visiting: 'Visiting {name}', visitGain: 'trust +{n}', visitNone: 'no change',
  tagRest: 'rest next', tagPay: 'bonus', tagStrike: 'on strike', tagDue: 'rest due', tagOwed: 'you owe', tagBonus: 'pay due',
  whoTrust: '♥ trust {n}', whoEnergy: '⚡ energy {n} of 5', whoNights: '☾ {n} nights in a row', 'whoNights.one': '☾ 1 night in a row', whoRested: '☾ rested',
  markHurt: 'Hurt, resting', markInjury: 'Will get hurt', markNo: 'No, will rest', markNoBrace: 'No, will brace', markForced: 'forced',
  markFull: 'nothing left', markRails: 'no rails', markBraced: 'already braced',
  buyRails: '+{n} rails', buyLamps: 'Lamps', buyTimber: 'Timber', buyFeast: 'Feast', cost: '{n} coin',
  strikePay: '{name} is on strike over a missed bonus.', strikeRest: '{name} is on strike until they get a night in camp.',
  oweBonus: 'You missed {name}’s bonus.', oweNight: 'You owe {name} a night in camp.',
  payNow: 'Pay {n} coin', paying: 'Paying {n} coin', giveCamp: 'Give them camp', campClears: 'Camp tonight settles it.', campOther: 'Tonight is the other night you promised, so one is still owed.', needCoin: 'That takes {n} coin.',
  send: 'Send crews · +{n} yards', 'send.one': 'Send crews · +1 yard', sendZero: 'Send anyway · 0 yards tonight', sendRails: 'Send crews · +{n} rails, 0 yards',
  sendBreak: 'Send and break your word to {name}', sendHurt: 'Send and get {name} hurt', sendBoth: 'Send: {name} hurt, your word broken', sendWin: 'Send crews and finish the line', sendLost: 'Send the last shift · {n} yards short', 'sendLost.one': 'Send the last shift · 1 yard short',
  skipNight: 'Skip to dawn', skip: 'See results', unsafe: 'Dangerous tonight', and: ' and ',

  // First line, night by night
  teachSend: '{name} came straight from another job, so that crew rests tonight. The others are ready. Press Send.',
  teachNo: '{name} says no. Make an offer below, or press Send and let them rest.',
  teachYes: 'Every crew says yes tonight. Press Send.',
  teachPay: 'Every third night is payday. You can now change jobs too: tap a crew, then a job.',
  teachAll: 'Now you have every tool: supplies, one free visit a night, and insisting, which costs trust.',

  // Advice, one line
  tip: 'Make an offer, choose another job, or let them rest.', tipNone: 'No offer will change this tonight. Try another job or camp.',
  tipEmpty: 'Nothing is left for this crew at that job tonight. Pick another job or camp.',
  tipOwed: 'Make good on your word first.', tipUnpaid: 'You still owe this crew a bonus, so another one changes nothing.',
  tipTired: 'Coin does not help a crew this tired. Only rest does.', tipRest: 'This crew wants a night in camp. The more they trust you, the longer they keep going.',
  changeTip: 'Tap a crew, then a job. Trying costs nothing until you send.',
  willHurt: '{name} will get hurt and miss two nights. Change the job.',
  willBreakRest: 'You promised {name} tonight off. Every crew will hear about it.', willBreakPay: 'You can’t cover {name}’s bonus. Every crew will hear about it.',
  ready: 'This shift finishes the line!', readyRest: 'This shift finishes the line. The night off you promised comes first, so it takes one spare night.',
  idleFull: '{name} adds nothing. Only {n} yards left here tonight, and spare work never carries over.', 'idleFull.one': '{name} adds nothing. Only 1 yard left here tonight, and spare work never carries over.',
  idleRails: '{name} adds nothing. The crews before them use the last rails.', idleBraced: '{name} adds nothing. The tunnel is already braced.', idleNone: '{name} has no work of that kind left.',
  recover: 'This crew is hurt. They rest in camp until they recover.',
  braceTip: 'Bare rock is dangerous. Brace it tonight or buy timber.', braceTomorrow: 'This makes the tunnel safe from tomorrow on.',
  lampTip: 'A wet bridge is dangerous. Buy lamps or wait for a dry night.', stormTip: 'Track and bridges are dangerous in a storm.',
  pushTip: 'A forced yes costs trust. A tired crew can get hurt.', nowGo: '{name} will go now.', needless: 'They would go without that promise.',
  restDeal: 'Give this crew camp tomorrow to keep your word.', payDeal: 'You pay the bonus on payday or when the line ends.', payDealLast: 'You pay this bonus at dawn. The coin is set aside.',
  haulTip: 'Crews work in order, 1 to 4. Later crews can use these rails tonight.', campTip: 'Camp gives energy back and clears the nights in a row.',
  frostTip: 'Frost costs one extra energy outdoors.',
  lampsLast: 'The lamps stay lit for the rest of this line.', timberLast: 'The timber holds for the rest of this line.', feastNote: 'Every crew gets 1 energy and trusts you a little more.', railsNote: 'The rails are here before the shift starts.',

  // What happened
  actTrack: '{name}’s crew laid {n} yards', 'actTrack.one': '{name}’s crew laid 1 yard', actBridge: '{name}’s crew built {n} yards of bridge', 'actBridge.one': '{name}’s crew built 1 yard of bridge',
  actTunnel: '{name}’s crew dug {n} yards of tunnel', 'actTunnel.one': '{name}’s crew dug 1 yard of tunnel',
  didHaul: '{name}’s crew hauled {n} rails.', didBrace: '{name}’s crew braced the tunnel.', didHurt: 'An accident. {name}’s crew is hurt.', didBuilt: 'That stretch is finished. +{n} coin.',
  didIdle: '{name}’s crew found nothing to do and went back to camp.', didRest: '{name}’s crew rested.', didNothing: '{name}’s crew went out and found nothing to do.', didNo: '{name}’s crew said no and stayed in camp.', didHeal: '{name}’s crew is healing in camp.',
  didKeptRest: 'You kept your word to {name}.', didKeptPay: 'You paid {name}’s bonus.', didBroke: 'You broke your word to {name}.',
  dawnYards: 'Night {k}: {n} yards done.', 'dawnYards.one': 'Night {k}: 1 yard done.', dawnNone: 'Night {k}: no yards done.', dawnRails: '{n} rails hauled.', dawnBuilt: 'A stretch is finished: +{n} coin.',
  dawnBrokeRest: 'You promised {name} a night off, then sent them to work.', dawnBrokePay: 'You missed the bonus you promised {name}.', dawnHeard: 'The other crews heard.',
  dawnForced: '{name} went out only because you insisted, and will remember it.', dawnHurt: 'Hurt for two nights: {name}.',
  startTired: '{name} came straight from another job and starts tired.', startTiredMany: '{name} came straight from another job and start tired.', startTrust: 'Since the last line, trust has drifted halfway back to fair (50).',
  square0: 'Paid is paid. My crew will be on the bank before you are.', square1: 'You came back and made it right. Few do.',
  square2: 'Huh. I had a bet you wouldn’t.', square3: 'We’re square. The horses never held it against you.',

  // The end and the ride
  won: 'The night train runs', lost: 'The train waits at the gap',
  wonReport: 'Nights to spare: {n}.', wonWaited: 'One went to the night off you promised.', lostReport: '{n} yards were left.', 'lostReport.one': '1 yard was left.',
  tallies: 'Promises kept {kept}, broken {broken}. Crews forced {pushed}, hurt {hurt}.',
  points: '{n} points', award: 'New in the wagon: {gear}. Choose it on the menu before a line.', awardOn: 'New in the wagon: {gear}. It is on for your next line.', complete: 'Every line is open. The crews remember you.',
  drift: 'By the next line, trust drifts halfway back to fair (50): {list}.', carried: 'What the crews think of you travels to the next line, halfway back to fair (50).',
  momentKept: ' on a promise you kept.', momentBroke: ' on a promise you broke.', momentForced: ' because you insisted.',
  moment: 'Night {k}: {what}', momentHurt: '{name}’s crew was hurt here.', momentBuilt: '{name}’s crew finished this stretch.',
  whistle: 'Whistle', again: 'Ride again', trustWord: 'Trust', remembers: 'Remembers',
  tier0: 'Will not hear you', tier1: 'Wary', tier2: 'Fair', tier3: 'Trusts you', tier4: 'Would follow you anywhere',
  memKept: 'a promise kept', memBroken: 'a promise broken', memPushed: 'being pushed', memGood: 'a kindness', memHurt: 'an accident',
  noMemory: 'Nothing yet. You have not worked together.',

  rule1: 'Tap a crew, then a job. They answer before you send them, and trying costs nothing.',
  rule2: 'Crews work in order, 1 to 4. Each yard of track takes a rail. Each kind of work goes to its first unfinished stretch, one stretch a night, and spare work never carries over. A crew with nothing to do rests.',
  rule3: '♥ is trust: the more they trust you, the more nights in a row they work. ⚡ is energy. ☾ is nights worked in a row. Camp gives 2 energy and clears ☾.',
  rule4: 'You pay bonuses every third night and when the line ends. Until you pay, a second bonus changes nothing. A very tired crew wants rest, not coin. On the last night you can’t promise rest.',
  rule5: 'A promise you keep builds trust. A promise you break starts a strike, and every crew hears about it.',
  rule6: 'Bridges are dangerous in rain without lamps. Track and bridges are dangerous in storms. Bare rock is dangerous until you brace it. Frost costs one extra energy outdoors.',
  starTip: '★ Finish. ★ Nobody hurt, no promise broken. ★ Finish early and force nobody.',
  starLost: 'Finish a line to earn stars.',
  star1: 'Finish.', star2: 'Nobody hurt, no promise broken.', star3: 'Finish early and force nobody.',
  keys: '1 to 4: crew · T track · B bridge · U tunnel · H haul · R brace · C camp · F rest tomorrow · M bonus · I insist · V visit · Enter: send',

  fire0a: 'My crew heard what you promised the others. They keep count.',
  fire0b: 'Coin is fine. A night off, when you say it, is better.',
  fire0c: 'We can work late if you keep your word.',
  fire1a: 'Break your word once and I’m done.',
  fire1b: 'I don’t put men on a wet span without lamps. Nobody should.',
  fire1c: 'You have kept faith with us. I’ll remember that at the next river.',
  fire1d: 'Straight track, dry ground. I have had worse winters.',
  fire2a: 'Coin talks. Words, I’ve heard before.',
  fire2b: 'I can cut bare rock. Can I trust you to keep us safe?',
  fire2c: 'I’ll risk bare rock for you. It might cost us.',
  fire2d: 'You sit with us. The last engineer sent a note.',
  fire3a: 'Even the horses get to rest.',
  fire3b: 'Short of rails? Send us. We bring five where the others bring three.',
  fire3c: 'Payday’s every third night. We keep count.',
  still0: 'Good of you to come over. It’s still no for tonight.',
  still1: 'Have some tea. The answer hasn’t changed.',
  still2: 'You can have the warm stone. You can’t have my crew tonight.',
  still3: 'The horses like you. They’re still not going out.',
} };
export const { t, lang, apply } = words(tables);

// A foreman's answer in their own voice. `r` is HF's resolution for one ask, `why`
// the fact behind a no (sim.js) and `idle` the reason a yes would add nothing.
export function speech(r, order, c, why, idle, i = 0, coin = true) {
  if (r.verdict === 'hurt') return `We’re laid up. Ask me in ${c.hurt} night${c.hurt > 1 ? 's' : ''}.`;
  if (order.job === 'camp') return c.owed === 'rest' && !c.rest ? 'About time. Then we’re square.' : c.owed === 'rest' ? 'That’s one night. You owe us another.' : c.rest ? 'As you promised. Thank you.' : 'We’ll take the rest.';
  const yes = r.verdict === 'assented' || r.verdict === 'complied';
  if (yes && idle) return { full: 'The others will finish that stretch without us.', rails: 'With what rails? They’ll be gone by our turn.', braced: 'It’s braced already.' }[idle] || 'There’s nothing for us there.';
  if (r.verdict === 'complied') return 'You insist. We’ll go, and we’ll remember it.';
  if (yes) return order.promise === 'rest' ? 'One more shift. Tomorrow we sleep.' : order.promise === 'pay' ? 'For a bonus on payday, we’ll do it. Don’t forget.'
    : { track: 'Track it is. We’re on it.', bridge: 'The bridge. We’re on it.', tunnel: 'Into the rock, then.', haul: 'We’ll fetch the rails.', shore: 'We’ll put the timber up.' }[order.job];
  if (why === 'owed') return `You broke your word. Not a rail until ${c.owed === 'pay' ? 'we’re paid' : 'we get that night off'}.`;
  if (why === 'risk') return r.action === 'shore' ? 'Not into bare rock. We’ll brace it first.' : 'Too dangerous. We’ll stay in camp.';
  if (why === 'unpaid') return 'You haven’t paid the last bonus yet.';
  if (why === 'trust') return 'We’ve done enough on your say-so. Not tonight.';
  if (why === 'shaken') return 'Not so soon after that accident.';
  if (order.promise === 'pay') return 'Coin won’t carry a tired crew. Not tonight.';
  return c.streak >= 2 ? [`${c.streak} nights straight. We need a rest.`, `That’s ${c.streak} nights in a row. My men sleep tonight.`,
    coin ? `${c.streak} nights running? Not without something for it.` : `${c.streak} nights running? Not tonight.`, `${c.streak} nights, and the horses are stumbling. Not tonight.`][i] : 'We’re worn out. Let us sleep.';
}
