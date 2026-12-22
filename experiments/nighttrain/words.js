// Every word the player reads. English only in the first build.
export const tables = { en: {
  title: 'The Night Train', subtitle: 'A railway built on your word',
  campaign: 'The lines', daily: 'Tonight’s line', options: 'Settings', pause: 'Pause', menu: 'Menu', resume: 'Resume',
  play: 'Start the works', close: 'Close', leave: 'Save & leave', retry: 'Try this line again', forward: 'Next line',
  prev: 'Previous line', next: 'Next line', roster: 'The crews', ride: 'Ride the line', depot: 'Wagon',
  storage: 'Could not save on this device.', invalid: 'This save cannot be read.',
  meadow: 'Meadow Branch', river: 'Alder River', hill: 'Ash Hill', frost: 'Frost Fen', gorge: 'Kettle Gorge', coast: 'Storm Coast',
  meadowInfo: 'Seven nights, open ground. Learn when a gang says no.',
  riverInfo: 'A bridge. Nobody works a wet span without lamps.',
  hillInfo: 'A tunnel. Rock must be timbered before most will cut it.',
  frostInfo: 'Frost drains anyone working outside. Coin is short on payday.',
  gorgeInfo: 'Two bridges, a tunnel and storms. Plan the dry nights.',
  coastInfo: 'Twelve nights of weather. Everything you promised comes due.',
  locked: 'Open the line before it first.', best: 'Best {n}', stars: '{n} ★',
  look: 'Light', moon: 'Moonlit', ember: 'Lantern glow', sound: 'Sound', on: 'On', off: 'Off',
  motion: 'Motion', full: 'Full', still: 'Reduced', gear: 'Wagon',
  none: 'Empty', cook: 'Cook car · camp rests more', lamps: 'Lamp wagon · wet bridges are safe',
  timber: 'Timber stock · first tunnel is shored', wire: 'Telegraph · the whole forecast',
  gearLocked: '{n} ★ to unlock',
  night: 'Night {n} of {m}', goal: 'Finish the line by the last night',
  clear: 'Clear', rain: 'Rain', frost_: 'Frost', storm: 'Storm',
  rails: 'Rails', coin: 'Coin', payday: 'Payday tonight · you owe {n}', paydayIn: 'Payday in {n} · you owe {c}',
  track: 'Lay track', bridge: 'Bridge', tunnel: 'Tunnel', haul: 'Haul rails', shore: 'Timber the rock', camp: 'Rest in camp',
  trackShort: 'Track', bridgeShort: 'Bridge', tunnelShort: 'Tunnel', haulShort: 'Haul', shoreShort: 'Timber', campShort: 'Camp',
  skilltrack: 'track', skillbridge: 'bridge', skilltunnel: 'tunnel', skillhaul: 'haul',
  gangtrack: 'Track gang', gangbridge: 'Bridge gang', gangtunnel: 'Tunnel gang', ganghaul: 'Haulers',
  askRest: 'Promise: night off', askPay: 'Promise: bonus ({n})', insist: 'Insist', asIs: 'Take their answer',
  withdraw: 'Withdraw', promisedRest: 'night off promised', promisedPay: 'bonus pending', insisted: 'insisted',
  buyRails: 'Rails +{n} · {c}', buyLamps: 'Lamps · {c}', buyTimber: 'Timber · {c}', buyFeast: 'Feast · {c}', settle: 'Settle with {name} · {c}',
  send: 'Send the night shift', sendLast: 'Last night: send them',
  tip: 'Tap a foreman, give the order, read the answer.',
  tonight: 'Tonight', plan: '{parts}', nothing: 'Nobody is working.',
  outTrack: 'track +{n}', outBridge: 'bridge +{n}', outTunnel: 'tunnel +{n}', outRails: 'rails +{n}', outShore: 'rock timbered',
  owesRest: 'owed a night off', owesPay: 'owed a bonus', restDue: 'night off due', hurt: 'laid up',
  yes: 'Yes', wont: 'Refuses', rather: 'Would rather', under: 'Under protest',
  won: 'The night train runs', lost: 'The train waits at the gap',
  wonReport: 'Finished with {n} night(s) to spare.', lostReport: '{n} yards of work were left.',
  tallies: 'Promises kept {kept} · broken {broken} · insisted {pushed} · hurt {hurt}',
  points: '{n} points', award: 'New in the wagon: {gear}', complete: 'Every line is open. The crews remember you.',
  carried: 'What the crews think of you travels to the next line.',
  whistle: 'Whistle', again: 'Ride again', trustWord: 'Trust', remembers: 'Remembers',
  t0: 'Will not hear you', t1: 'Wary', t2: 'Fair', t3: 'Trusts you', t4: 'Would follow you anywhere',
  memKept: 'a promise kept', memBroken: 'a promise broken', memPushed: 'being pushed', memGood: 'a kindness', memHurt: 'an accident',
  noMemory: 'Nothing yet. You have not worked together.',
  rules: 'How it works',
  rule1: 'Each night, give every gang one job. They answer before you send them. A no costs nothing to hear.',
  rule2: 'A gang tires after a few nights in a row. A promised night off or a bonus can buy one more. Insisting works on “not tonight”, never on “no”, and it costs trust. ⚡ is strength left, ☾ is nights worked in a row.',
  rule3: 'A promise comes due: the night off tomorrow, the bonus on the next payday. Break one and that gang downs tools until you make it good.',
  rule4: 'Wet bridges, storms and untimbered rock are dangerous. Lamps, timber and patience make them safe.',
  rule6: 'Each evening you may sit at one gang’s fire. It costs nothing, they talk, and they remember that you came.',
  rule5: 'Finish every stretch before the last night ends. Each finished stretch releases 2 coin.',
  eventKept: '{name}: promise kept ({what}).', eventBroke: '{name}: promise broken ({what}). They down tools.',
  eventHurt: '{name}’s gang had an accident. Two nights laid up. Everyone saw.',
  eventBuilt: 'A stretch is finished. The company releases 2 coin.', eventSettled: 'You made it right with {name}.',
  whatRest: 'night off', whatPay: 'bonus',
  sit: 'Sit at their fire', sitting: 'At their fire ✓',
  fire0a: 'My gang heard what you promised the others. They keep count.',
  fire0b: 'Three nights we give freely. A fourth, you ask for properly.',
  fire0c: 'For you they would do a fifth night, if you gave your word on the sixth.',
  fire1a: 'A man who breaks his word once will do it twice. I don’t wait for twice.',
  fire1b: 'I don’t put men on a wet span without lamps. Nobody should.',
  fire1c: 'You have kept faith with us. I’ll remember that at the next river.',
  fire2a: 'Coin talks. Words, I’ve heard before.',
  fire2b: 'Bare rock doesn’t scare me. Trusting the one who sends me in does.',
  fire2c: 'Say the word and I’ll cut untimbered rock tonight. It might cost us.',
  fire3a: 'The horses rest when they’re tired. Odd that men don’t get the same.',
  fire3b: 'Short of rails? Send us. We bring five where the others bring three.',
  fire3c: 'Payday is every third night. The gangs count the days. So should you.',
} };

const first = name => name;
// A foreman's answer in their own voice. `r` is HF's resolution for one ask.
export function speech(t, name, r, order, c) {
  const job = t(order.job + 'Short').toLowerCase();
  if (r.verdict === 'hurt') return `${first(name)}: “We’re laid up. Ask me in ${c.hurt} night${c.hurt > 1 ? 's' : ''}.”`;
  if (order.job === 'camp') return `${name}: “${c.owed === 'rest' ? 'About time. Then we’re square.' : c.rest ? 'As you promised. Thank you.' : 'We’ll take the rest.'}”`;
  if (r.verdict === 'assented') {
    if (order.promise === 'rest') return `${name}: “One more night, then. And tomorrow we sleep. Your word.”`;
    if (order.promise === 'pay') return `${name}: “For a bonus on payday, we’ll do it. Don’t forget.”`;
    return `${name}: “${cap(job)}. We’re on it.”`;
  }
  if (r.verdict === 'complied') return `${name}: “You insist. We’ll go, and we’ll remember it.”`;
  const reason = r.reason || '';
  if (reason === 'norm:owed') return `${name}: “You broke your word. Not a rail until ${c.owed === 'pay' ? 'we’re paid' : 'we get that night off'}.”`;
  if (reason === 'norm:spent') return `${name}: “The gang is spent. They can’t lift a hammer tonight.”`;
  if (reason === 'norm:risk') return r.action === 'shore'
    ? `${name}: “Not into bare rock. We’ll timber it first.”`
    : `${name}: “Not in this. Somebody dies on a night like tonight.”`;
  if (order.promise === 'rest') return `${name}: “You promise a lot. We’d rather rest tonight.”`;
  if (order.promise === 'pay') return `${name}: “Coin won’t carry a tired gang. Not tonight.”`;
  if (r.action === 'camp' && c.streak >= 2) return `${name}: “${c.streak} nights straight. The gang needs a rest.”`;
  return `${name}: “We’ve done enough on your say-so. Not tonight.”`;
}
const cap = text => text[0].toUpperCase() + text.slice(1);
