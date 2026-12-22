import { words } from '../kit/i18n.js';

// Every word the player reads. English only in the first build.
const tables = { en: {
  title: 'The Night Train', subtitle: 'A railway built on your word',
  campaign: 'Campaign', daily: 'Daily', puzzles: 'Puzzles', options: 'Settings', pause: 'Pause', menu: 'Menu', resume: 'Resume',
  play: 'Play', close: 'Close', leave: 'Save & leave', retry: 'Try again', forward: 'Next line',
  prev: 'Previous line', next: 'Next line', roster: 'The crews', ride: 'Ride the line', depot: 'Wagon',
  storage: 'Could not save on this device.', invalid: 'This save cannot be read.',
  meadow: 'Meadow Branch', river: 'Alder River', hill: 'Ash Hill', frost: 'Frost Fen', gorge: 'Kettle Gorge', coast: 'Storm Coast',
  meadowInfo: 'Lay 30 yards in seven nights. Each yard of track takes one rail. Send a crew to haul more.',
  riverInfo: 'Build the bridge between showers or buy lamps for the rain.',
  hillInfo: 'Brace the tunnel before you dig. A crew takes one night. Timber works at once.',
  frostInfo: 'Frost costs an extra point of energy outdoors. Watch the next payday.',
  gorgeInfo: 'Two bridges and a tunnel. Use dry nights for the bridges.',
  coastInfo: 'Twelve nights, two tunnels. Save indoor work for storms.',
  delivery: 'Last delivery', downpour: 'Before the rain', rock: 'Frozen rock', crossing: 'Last crossing',
  deliveryInfo: 'One night. Lay seven yards with four rails and no coin. Who can deliver in time?',
  downpourInfo: 'Two nights. The bridge needs eight yards. Rain starts tomorrow and you can’t afford lamps.',
  rockInfo: 'Two nights. A storm follows the frost. You have enough coin for one purchase.',
  crossingInfo: 'Three nights. Rain, then a storm. You need four rails and a safe tunnel.',
  deliveryHint: 'Hale can haul three rails before Rook and Isla lay track.',
  downpourHint: 'Try all four on the bridge while it’s dry. Give Hale tomorrow off.',
  rockHint: 'Buy timber now. Rook can start digging while the others lay track.',
  crossingHint: 'Finish the bridge first. Brace the tunnel while the others finish the track.',
  solved: 'Puzzle solved. Your campaign is unchanged.', nextPuzzle: 'Next puzzle',
  locked: 'Finish the previous line to unlock this one.', best: 'Best {n}',
  look: 'Light', moon: 'Moonlit', ember: 'Lantern glow', sound: 'Sound', on: 'On', off: 'Off',
  motion: 'Motion', full: 'Full', still: 'Reduced', gear: 'Wagon',
  none: 'Empty', cook: 'Cook car · camp rests more', lamps: 'Lamp wagon · safe bridges in rain',
  timber: 'Timber stock · first tunnel is shored', wire: 'Telegraph · see six nights',
  gearLocked: '{n} ★ to unlock',
  night: 'Night {n} of {m}', goal: '{n} yards left → {m} by dawn',
  clear: 'Clear', rain: 'Rain', frost_: 'Frost', storm: 'Storm',
  rails: 'Rails', coin: 'Coin', payday: 'Pay {n} now · {m} later', paydayIn: 'Night {n} pay · {c} coin', closing: 'Final pay · {n} coin',
  track: 'Lay track', bridge: 'Build bridge', tunnel: 'Dig tunnel', haul: 'Haul rails', shore: 'Brace the tunnel', camp: 'Rest in camp',
  trackShort: 'Track', bridgeShort: 'Bridge', tunnelShort: 'Tunnel', haulShort: 'Haul', shoreShort: 'Brace', campShort: 'Camp',
  trackAbbr: 'Tr', bridgeAbbr: 'Br', tunnelAbbr: 'Tu',
  skilltrack: 'track', skillbridge: 'bridge', skilltunnel: 'tunnel', skillhaul: 'haul',
  gangtrack: 'Track crew', gangbridge: 'Bridge crew', gangtunnel: 'Tunnel crew', ganghaul: 'Haulers',
  askRest: 'Rest tomorrow', askPay: '{n} coin bonus', insist: 'Insist',
  promisedRest: 'rest next', promisedPay: 'bonus', owesRest: 'owe rest', owesPay: 'owe pay', restDue: 'rest due',
  hurt: 'Injured', injury: 'Will get hurt', refuses: 'No', energy: 'Energy {n}, nights worked {m}',
  buyRails: '+{n} rails · {c}', buyLamps: 'Lamps · {c}', buyTimber: 'Timber · {c}', buyFeast: 'Feast · {c}', settle: 'Pay {name} · {c}',
  send: 'Send crews · +{n} yd', sendLast: 'Send final shift · +{n} yd', working: 'Night shift · +{n} yd',
  skip: 'See results', unsafe: 'Dangerous tonight',
  tip: 'Offer a bonus or rest tomorrow. Camp lets them rest now.',
  changeTip: 'Tap a crew, then a job. Send when the plan looks right.',
  willHurt: '{name} will get hurt and miss two nights. Change the job.',
  willBreak: 'You’ll break your promise to {name} ({what}).',
  shortPay: 'You can’t cover the bonuses. Spend less or offer rest.',
  ready: 'This shift finishes the line!',
  noRails: '{name} runs out of rails. Buy more or haul earlier.',
  noWork: '{name} has no work left here. Change jobs or rest.',
  recover: 'Injured crews rest in camp until they recover.',
  braceTip: 'Brace for tomorrow or buy timber to dig safely now.',
  braceTomorrow: 'One crew can make the tunnel safe for tomorrow.',
  lampTip: 'Buy lamps to make the bridge safe in rain.',
  stormTip: 'Track and bridges are dangerous in a storm.',
  payTip: 'Pay this crew to settle the missed bonus.',
  restTip: 'Choose Camp to give this crew the night off.',
  pushTip: 'Forcing a yes costs trust. Tired crews can get hurt.',
  restDeal: 'Give this crew Camp next night to keep your word.',
  payDeal: 'The bonus comes out on payday or when the line closes.',
  haulTip: 'Crews work in order. Later crews can use these rails.',
  campTip: 'Camp restores energy and resets the nights worked.',
  frostTip: 'Frost costs one extra energy outdoors.',
  visitTip: 'One free visit per night · {name}', noneYet: 'none yet',
  won: 'The night train runs', lost: 'The train waits at the gap',
  wonReport: 'Nights to spare · {n}.', lostReport: '{n} yards of work were left.',
  tallies: 'Kept {kept} · Broken {broken} · Forced {pushed} · Hurt {hurt}.',
  points: '{n} points', award: 'New in the wagon: {gear}', complete: 'Every line is open. The crews remember you.',
  carried: 'What the crews think of you travels to the next line.',
  whistle: 'Whistle', again: 'Ride again', trustWord: 'Trust', remembers: 'Remembers',
  t0: 'Will not hear you', t1: 'Wary', t2: 'Fair', t3: 'Trusts you', t4: 'Would follow you anywhere',
  memKept: 'a promise kept', memBroken: 'a promise broken', memPushed: 'being pushed', memGood: 'a kindness', memHurt: 'an accident',
  noMemory: 'Nothing yet. You have not worked together.',
  rules: 'How it works',
  rule1: 'Tap a crew, then a job. Try offers for free. Send commits all four orders. Crews work from left to right, top row first.',
  rule2: 'Each yard of track uses one rail. Haul brings three rails, or five with Isla. Only crews working later can use them tonight. Each job targets one stretch per night. Spare work never carries over.',
  rule3: '♥ shows trust. ⚡ shows energy. ☾ counts nights worked in a row. Camp restores two energy and resets that count. A feast gives everyone one energy and builds trust.',
  rule4: 'Rest tomorrow means Camp next shift. Bonuses cost two coin on the next payday, every third night, or at the end. Pay a missed bonus for three coin. Insisting costs trust if it forces a yes.',
  rule5: 'The first weather tile is tonight. Lamps protect bridges in rain. Storms put track and bridges at risk. Brace a tunnel for tomorrow or buy timber now. Frost costs extra energy outside the tunnel.',
  rule6: 'Visit one crew each night for free to build trust. Finishing a stretch earns two coin. Finish all stretches by the last night.',
  rule7: 'Campaign trust carries over. Daily lines and puzzles start fresh. Puzzles have a separate save and earn check marks.',
  starTip: '★ Finish. ★ No injuries or broken promises. ★ Finish early without forcing a yes.',
  event_kept: '{name} · kept', event_broke: '{name} · broken', event_hurt: '{name} hurt', event_settled: '{name} repaid',
  eventBuilt: 'Built · +{n} coin', whatRest: 'rest', whatPay: 'bonus',
  sit: 'Visit +♥', sitting: 'Visiting ✓',
  fire0a: 'My gang heard what you promised the others. They keep count.',
  fire0b: 'Three nights straight. What’s a fourth worth to you?',
  fire0c: 'We can work late if you keep your word.',
  fire1a: 'Break your word once and I’m done.',
  fire1b: 'I don’t put men on a wet span without lamps. Nobody should.',
  fire1c: 'You have kept faith with us. I’ll remember that at the next river.',
  fire2a: 'Coin talks. Words, I’ve heard before.',
  fire2b: 'I can cut bare rock. Can I trust you to keep us safe?',
  fire2c: 'I’ll risk bare rock for you. It might cost us.',
  fire3a: 'Even the horses get to rest.',
  fire3b: 'Short of rails? Send us. We bring five where the others bring three.',
  fire3c: 'Payday’s every third night. We keep count.',
} };
export const { t, lang, apply } = words(tables);

// A foreman's answer in their own voice. `r` is HF's resolution for one ask.
export function speech(t, name, r, order, c) {
  const job = t(order.job + 'Short').toLowerCase();
  if (r.verdict === 'hurt') return `${name}: “We’re laid up. Ask me in ${c.hurt} night${c.hurt > 1 ? 's' : ''}.”`;
  if (order.job === 'camp') return `${name}: “${c.owed === 'rest' ? 'About time. Then we’re square.' : c.rest ? 'As you promised. Thank you.' : 'We’ll take the rest.'}”`;
  if (r.verdict === 'assented') {
    if (order.promise === 'rest') return `${name}: “One more shift. Tomorrow we sleep.”`;
    if (order.promise === 'pay') return `${name}: “For a bonus on payday, we’ll do it. Don’t forget.”`;
    return `${name}: “${cap(job)}. We’re on it.”`;
  }
  if (r.verdict === 'complied') return `${name}: “You insist. We’ll go, and we’ll remember it.”`;
  const reason = r.reason || '';
  if (reason === 'norm:owed') return `${name}: “You broke your word. Not a rail until ${c.owed === 'pay' ? 'we’re paid' : 'we get that night off'}.”`;
  if (reason === 'norm:spent') return `${name}: “The gang is spent. They can’t lift a hammer tonight.”`;
  if (reason === 'norm:risk') return r.action === 'shore'
    ? `${name}: “Not into bare rock. We’ll timber it first.”`
    : `${name}: “Too dangerous. We’ll stay in camp.”`;
  if (order.promise === 'rest') return `${name}: “You promise a lot. We’d rather rest tonight.”`;
  if (order.promise === 'pay') return `${name}: “Coin won’t carry a tired gang. Not tonight.”`;
  if (r.action === 'camp' && c.streak >= 2) return `${name}: “${c.streak} nights straight. We need a rest.”`;
  return `${name}: “We’ve done enough on your say-so. Not tonight.”`;
}
const cap = text => text[0].toUpperCase() + text.slice(1);
