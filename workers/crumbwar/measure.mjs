// node workers/crumbwar/measure.mjs rush-hill [1,7,42] [--off] [--trace] [--check]
// A paired opening experiment. Each JSON line is a match or a summary.
// --trace adds transitions for the first seed's hill player in seat zero.
import { measureHaul } from './haul-measure.mjs';
import { addAnt, createWorld, foodNear, setInput, step } from './src/sim.mjs';
import { balance, pickColony, think } from './src/bots.mjs';
import { NESTS, TICK_HZ, WORLD } from './public/crumbwar/shared/config.js';
import { byteOf } from './public/crumbwar/shared/move.js';

const plans = ['hill', 'forage', 'idle'];
const centre = WORLD / 2;
const checkpoint = 30 * TICK_HZ;
const print = record => console.log(JSON.stringify(record));

function drive(w, ant, plan) {
  if (plan === 'idle' || !ant.alive || (w.tick + ant.id) % 5) return;
  let x = centre, y = centre, moving = true;
  if (plan === 'hill') {
    moving = Math.hypot(x - ant.x, y - ant.y) > w.rules.hillRadius / 2;
  } else if (ant.carry) {
    [x, y] = NESTS[ant.colony];
  } else {
    // Closest carryable food visible on the 390 × 844 page. The public
    // centre marker supplies a destination when there is no food on screen.
    const halfHeight = 550, halfWidth = halfHeight * 390 / 844;
    let closest = Infinity;
    foodNear(w, ant.x, ant.y, halfHeight, id => {
      if (w.fkind[id] > 2 || Math.abs(w.fx[id] - ant.x) > halfWidth) return;
      const distance = Math.hypot(w.fx[id] - ant.x, w.fy[id] - ant.y);
      if (distance >= closest) return;
      closest = distance;
      x = w.fx[id];
      y = w.fy[id];
    });
  }
  setInput(w, ant, byteOf(Math.atan2(y - ant.y, x - ant.x)), moving, false);
}

function tick(w) {
  for (const ant of w.ants) if (ant?.bot) think(w, ant);
  step(w);
}

function state(w, ant) {
  return {
    colony: ant.colony, bank: w.colonyScore[ant.colony], points: ant.score,
    trips: ant.deliveries, carry: ant.carry, deaths: ant.deaths,
    alive: ant.alive, onHill: ant.alive && Math.hypot(ant.x - centre, ant.y - centre) < w.rules.hillRadius,
  };
}

function match(seed, plan, seat, off, trace) {
  const w = createWorld(seed, 'rush');
  balance(w);
  while (w.tick < 10 * TICK_HZ) tick(w); // Room.fresh
  const players = [];
  for (let i = 0; i < 2; i++) {
    players.push(addAnt(w, pickColony(w), false, 0, 0));
    balance(w);
  }
  // Start all interventions at the same joined state. Move the payment
  // interval beyond this round. Hill geometry, goals and bot AI still run.
  if (off) w.rules = { ...w.rules, hillEvery: w.rules.roundSeconds + 1 };
  const actor = players[seat], opponent = players[1 - seat];
  const at = w.tick + checkpoint;
  let mid, previous;
  while (!w.breakUntil) {
    drive(w, actor, plan);
    drive(w, opponent, 'forage');
    tick(w);
    if (w.tick === at) mid = { actor: state(w, actor), opponent: state(w, opponent), banks: [...w.colonyScore] };
    if (trace) {
      const now = state(w, actor);
      const key = [now.onHill, now.alive, now.carry, now.points, now.trips].join('/');
      if (previous !== key) print({ traceTick: w.tick, move: actor.move, ...now });
      previous = key;
    }
  }
  const banks = [...w.colonyScore];
  const top = Math.max(...banks);
  const leaders = banks.filter(score => score === top).length;
  const margin = banks[actor.colony] - Math.max(...banks.filter((_, colony) => colony !== actor.colony));
  const winner = leaders === 1 ? w.lastWinner : null;
  return { seed, plan, seat, off, at, mid, endTick: w.tick, banks, winner, serverWinner: w.lastWinner,
    tiedLead: leaders > 1, margin, actorWon: actor.colony === winner, opponentWon: opponent.colony === winner };
}

function main(args) {
  if (args[0] === 'haul') return measureHaul(args.slice(1));
  const usage = 'Usage: measure.mjs <rush-hill|haul> [1,7,42] [--off] [--trace] [--check]\n       measure.mjs haul --calibrate [--check] [--write-anchors]';
  if (args.includes('--help')) { console.log(usage); return; }
  const positional = args.filter(arg => !['--off', '--trace', '--check'].includes(arg));
  if (positional[0] !== 'rush-hill' || positional.length > 2) throw new Error(usage);
  const input = positional[1] ?? '1,7,42,73,101,211';
  if (!/^\d+(,\d+)*$/.test(input)) throw new Error(usage);
  const seeds = input.split(',').map(Number);
  if (seeds.some(s => s > 0xffffffff) || new Set(seeds).size !== seeds.length)
    throw new Error('Use distinct unsigned 32-bit seeds.');
  const off = args.includes('--off');
  const totals = plans.map(plan => ({ plan, points: 0, opponentPoints: 0, trips: 0, margin: 0,
    wins: 0, opponentWins: 0, tiedLeads: 0, marginGainOverIdle: 0, gainedWinsOverIdle: 0, lostWinsVsIdle: 0 }));
  for (const seed of seeds) for (const seat of [0, 1]) {
    const rows = plans.map(plan => match(seed, plan, seat, off,
      args.includes('--trace') && seed === seeds[0] && seat === 0 && plan === 'hill'));
    const idle = rows.find(row => row.plan === 'idle');
    rows.forEach((r, i) => {
      print(r);
      const t = totals[i];
      t.points += r.mid.actor.points;
      t.opponentPoints += r.mid.opponent.points;
      t.trips += r.mid.actor.trips;
      t.margin += r.margin;
      t.wins += Number(r.actorWon);
      t.opponentWins += Number(r.opponentWon);
      t.tiedLeads += Number(r.tiedLead);
      t.marginGainOverIdle += r.margin - idle.margin;
      t.gainedWinsOverIdle += Number(r.actorWon && !idle.actorWon);
      t.lostWinsVsIdle += Number(!r.actorWon && idle.actorWon);
    });
  }
  const n = 2 * seeds.length;
  for (const t of totals) {
    print({ summary: t.plan, off, matches: n, meanPointsAt30s: t.points/n,
      meanOpponentPointsAt30s: t.opponentPoints/n, meanTripsAt30s: t.trips/n,
      meanFinalMargin: t.margin/n, meanPairedMarginGainOverIdle: t.marginGainOverIdle/n,
      actorWins: t.wins, opponentWins: t.opponentWins, otherColonyWins: n - t.wins - t.opponentWins - t.tiedLeads,
      tiedLeads: t.tiedLeads, gainedWinsOverIdle: t.gainedWinsOverIdle, lostWinsVsIdle: t.lostWinsVsIdle });
  }
  const advantage = (totals[0].points - totals[2].points) / n;
  const pass = advantage >= 4;
  print({ check: 'mean hill points minus idle at 30 seconds >= 4', advantage, pass });
  if (!args.includes('--check')) return;
  if (!pass) process.exitCode = 1;
  if (!off) {
    let pointsWithoutPayment = 0;
    for (const seed of seeds) for (const seat of [0, 1])
      pointsWithoutPayment += match(seed, 'hill', seat, true, false).mid.actor.points;
    const decrease = (totals[0].points - pointsWithoutPayment) / n;
    print({ check: 'disabling hill payments costs at least 4 mean points at 30 seconds', decrease, pass: decrease >= 4 });
    if (decrease < 4) process.exitCode = 1;
  }
}
try { main(process.argv.slice(2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
