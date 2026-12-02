// The scripted players, shared by bots.mjs and measure.mjs. They take the simulation as an argument so that bots.mjs
// can hand them a deliberately broken copy (--mutate).
export function players({ createGame, step, command, leftEdge, rightEdge, GATE }) {
const FRAME = 1 / 30;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
function sweep(game, speed = 26, x = 180) {
  return { x, y: Math.max(148, 414 - game.time * speed) };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// What the careful shepherd wants to do now. careful() acts on it directly; the clumsy bot passes it through a finger.
function intent(game, {wide = true, lie = true, park = false, chase = 'near', main = false} = {}) {
  const {outrun, gate} = game.terrain;
  if (game.dog.mode === 'outrun') return {kind: 'wait'};
  if (outrun && !outrun.gathered && !outrun.lost && wide) return {kind: 'outrun', dir: Math.sign(outrun.x - 180)};
  if (gate && !gate.open && (lie || park)) {
    const atGate = game.sheep.some(s => s.status === 'field' && s.y < gate.y + 19 &&
      s.y > gate.y && Math.abs(s.x - gate.x) < gate.width / 2);
    if (atGate) {
      if (park) return {kind: 'run', target: {x: gate.x - 108, y: gate.y - 22}};
      if (Math.hypot(game.dog.x - gate.x, game.dog.y - gate.y) >= 110) return {kind: 'run', target: {x:gate.x, y:gate.y + 59}};
      return {kind: 'hold'};
    }
  }
  if (game.level === 1) return {kind: 'run', target: sweep(game)};
  const field = game.sheep.filter(sheep => sheep.status === 'field');
  if (!field.length) return {kind: 'wait'};
  // chase: 'near' (the default) sends the dog at a wolf that is close to a sheep; 'always' at any wolf out; 'never' ignores it.
  const hunter = (game.wolves ?? [game.wolf]).find(w => w && (w.active || w.phase === 'eyes' && w.age > 1.7));
  if (hunter && chase !== 'never') {
    if (chase === 'always' || field.some(animal => distance(animal, hunter) < 92)) return {kind: 'run', target: hunter};
  }
  const priority = animal => {
    const edge = Math.min(animal.x - leftEdge(animal.y), rightEdge(animal.y) - animal.x);
    return animal.y + Math.max(0, 21 - edge) * 6;
  };
  // main: drive the biggest band first and leave the separated ones until it is in (the other plan to fetching them).
  let pool = field;
  if (main) {
    const bands = [];
    for (const s of field) {
      if (bands.some(b => b.has(s))) continue;
      const band = new Set([s]), queue = [s];
      while (queue.length) { const a = queue.pop(); for (const o of field) if (!band.has(o) && distance(a, o) < 40) { band.add(o); queue.push(o); } }
      bands.push(band);
    }
    pool = [...bands.reduce((a, b) => b.size > a.size ? b : a)];
  }
  const anchor = pool.reduce((best, animal) => priority(animal) > priority(best) ? animal : best);
  const group = pool.filter(animal => distance(animal, anchor) < 53 && animal.y > anchor.y - 40);
  const barrier = [game.terrain.bridge, game.terrain.gate, game.terrain.lane]
    .find(b => b && anchor.y >= b.y + b.height - .1);
  return {kind: 'run', target: drive(group, barrier ?? GATE)};
}

function careful(game, options) {
  const want = intent(game, options);
  if (want.kind === 'outrun') command(game, 'outrun', want.dir);
  if (want.kind === 'hold' && game.dog.mode !== 'hold') command(game, 'hold');
  return want.kind === 'run' ? want.target : null;
}

function drive(group, gate = GATE) {
  const x = group.reduce((sum, animal) => sum + animal.x, 0) / group.length;
  const y = group.reduce((sum, animal) => sum + animal.y, 0) / group.length;
  const gateDx = gate.x - x;
  const aimX = Math.abs(gateDx) < 24 ? x : gate.x - Math.sign(gateDx) * 8;
  const aimY = gate.y - 21;
  const dx = aimX - x;
  const dy = aimY - y;
  const length = Math.hypot(dx, dy);
  const offset = group.length > 3 ? 37 : 31;
  const goalY = clamp(y - dy / length * offset, GATE.y + 8, 502);
  const goalX = clamp(x - dx / length * offset, leftEdge(goalY) - 25, rightEdge(goalY) + 25);
  return { x: goalX, y: goalY };
}

function bulk(game) {
  if (game.level === 1) return sweep(game);
  const field = game.sheep.filter(animal => animal.status === 'field' && !animal.stray);
  const groups = field.map(anchor => field.filter(animal => distance(animal, anchor) < 49));
  const biggest = groups.reduce((best, group) => group.length > best.length ? group : best, []);
  return biggest.length > 2 ? drive(biggest) : null;
}

function play(level, seed, policy, pace = 3, opts) {
  const game = createGame(level, seed, opts);
  let target = game.dog;
  for (let frame = 0; game.status === 'play' && frame <= (game.limit + 1) / FRAME; frame++) {
    if (frame % pace === 0) target = policy(game);
    step(game, FRAME, target);
  }
  return game;
}

return { sweep, distance, intent, careful, drive, bulk, play, FRAME };
}
