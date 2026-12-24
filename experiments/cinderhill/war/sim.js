// The war sim: several colonies on one hill (docs/design/colony/13-full-game.md, section 7 step 1).
//
// A second sim beside sim/ (sim 11), which bakes one home into every rule. This one keeps everything per colony from
// the start: stores, queen, brood, trails, rally point. Integers only, fixed 20 ticks a second, one order queue for
// every seat (the rival's orders go through it too), so a run replays exactly from its seed and its order log.
//
// The map: a surface (top-down) and one underground layer under all of it (side cutaway). Every colony's nest is in
// that one layer, so tunnels can meet. A door links one surface cell to one nest cell.
//
// An ant walks from cell to cell: on arriving at a cell she picks the next one from her task, usually by walking down
// a distance field (home, door, a trail, the rally point). Fighters steer straight at an enemy they can see.

import { CASTE, CASTES, ROOM, ROOMS, MISSIONS, MAPS, TRAITS, TIERS, BRANCH } from './tables.js';
import { makeLayout, cellAt, diagOpen, MAT, SURFACE, NEST } from '../sim/grid.js';
import { seedStreams, below, STREAM } from '../sim/rng.js';
import { angleOf } from '../sim/math.js';
import { hashArray, hashInt, finish } from '../sim/hash.js';
import { generate } from './world.js';

export const WAR_VERSION = 11;
export const TICK_HZ = 20;
export { MAT, SURFACE, NEST };

export const TEAMS = 2;
export { CASTE, CASTES, ROOM, ROOMS, MISSIONS };
export const CASTE_HP = CASTES.map(c => c.hp), CASTE_BITE = CASTES.map(c => c.bite), CASTE_SPEED = CASTES.map(c => c.speed), CASTE_FOOD = CASTES.map(c => c.food); // FOOD: meat to raise one
const FIGHTS = CASTES.map(c => c.fights);
const NEWBORN = -2; // to[] until the first tick, including across a checkpoint
/** One colony's numbers: the tables' rows, then its traits (`cfg.traits[team]`, ids of TRAITS) laid over them. */
function statsFor(traits = [], grown = []) {
  const st = { hp: CASTES.map(c => c.hp), bite: CASTES.map(c => c.bite), speed: CASTES.map(c => c.speed), food: CASTES.map(c => c.food), reach: CASTES.map(c => c.reach), per: ROOMS.map(r => (r ? r.per : 0)), eatPer: C.ADULTS_PER_SUGAR, garden: 1, pupa: C.PUPA_TICKS, room: ROOMS.map(() => 0), loot: 0, hold: 0, breach: 0, side: 0, at: {} };
  for (const id of traits) { const tr = TRAITS[id]; if (!tr) throw new Error(`no trait ${id}`); for (const [key, a, b] of tr.set) { if (b === undefined) st[key] = a; else st[key][a] = b; if (tr.at) st.at[b === undefined ? key : key + a] = tr.at; } }
  // What its chamber has grown into (TIERS): [key, per cent] or [key, index, per cent] of the number as it stands.
  for (const [key, a, b] of grown) { if (b === undefined) st[key] = Math.floor((st[key] * a) / 100); else st[key][a] = Math.floor((st[key][a] * b) / 100); }
  return st;
}
export const TASK = { REST: 0, OUT: 1, BACK: 2, GUARD: 3, NURSE: 4, DIG: 5 };
// What a nest cell is used for is in tables.js (ROOM). A room counts once its cell is dug open.
export const CARRY = { NONE: 0, SUGAR: 1, PROTEIN: 2, KIND: 3, LOOT: 4, PRIZE: 8 }; // LOOT is a flag on a stolen load: carry & KIND is the food
export const FOOD = { SUGAR: 0, PROTEIN: 1 };
export const STAGE = { EGG: 0, LARVA: 1, PUPA: 2 };
export const KIND = { FORAGE: 0, RAID: 1 };
// What a raid trail's fighters do at its end. PRESS: go down an enemy door close by, for the queen. LOOT: go down it for
// the store and carry a load home (the colony needs the Raiders node). HOLD: stand at the end and never go down a door
// (the Hold fast node).
export const MODE = { PRESS: 0, LOOT: 1, HOLD: 2 };
export const CMD = { TRAIL: 1, ERASE: 2, CREW: 3, DIET: 4, RALLY: 5, RECALL: 6, DIG: 7, ROOM: 8, PICK: 9, FILL: 10, GROW: 11, DOOR: 12 };
/** A plug: an open tunnel cell packed shut again. It is clay with this in `room`, slow and dear to dig. */
export const PLUG = 15;
// Events: [type, a, b, c].
/** Why an ant died, in EVENT.DIED's third field above its caste. Hunger: the store had no seeds for a minute. */
export const DEATH = { FIGHT: 0, HUNGER: 1, BEAST: 2, WEEVIL: 3 };
export const EVENT = {
  HOME: 1, // team, food kind, trail
  BORN: 2, // team, caste, cell
  DIED: 3, // team, cell, caste | cause << 4 (DEATH)
  PILE_EMPTY: 4, // pile
  RESULT: 5, // winner team (-1: a draw), reason (REASON)
  REJECTED: 6, // team, order id, why (WHY)
  TRAIL: 7, // team, trail, kind: a trail was laid
  QUEEN_HIT: 8, // team, hit points left
  STOLEN: 9, // from team, by team, food kind + 2 * the cell it lay in
  DRY: 10, // team, trail: nothing left at its end
  RALLY: 11, // team, cell
  DUG: 12, // team, cell: a marked cell was dug open
  FULL: 13, // team, food kind: a load came home to full stores and was lost
  FROST: 14, // the frost came: the food outside is gone
  SITE: 15, // site, the team that holds it now (-1: no one), the team that held it
  FOUND: 16, // team, cell, loads * 2 + food kind: a cache in the clay was dug open
  HEARD: 17, // the team whose ground it is, cell, the team digging: a rival opened a cell on this colony's side
  PLUG: 19, // team, cell: an open cell was packed shut
  TIER: 20, // team, the tier it has reached (2 or 3), its branch
  GARDEN: 21, // team, seeds its fungus gardens paid
  BEAST_BIT: 22, // the beast's cell, ants it bit this time, its health left
  BEAST_DEAD: 23, // the beast's cell, the colony that did it more harm
  DOOR: 25, // team, its cell on the surface, the column of the nest it opens from
  FALL: 26, // a windfall: its cell on the surface, the food kind, loads landed (0: it is about to fall there)
  PEST: 24, // the team whose nest it is in, what (PEST), a number: seeds eaten so far, or its health left
  BREACH: 18, // the team that dug the last cell, cell: the two nests are joined under ground
};
// What a nest's visitor did (EVENT.PEST): came in at the door, ate a seed, went out, or was killed.
export const PEST = { CAME: 0, ATE: 1, LEFT: 2, DIED: 3, NEAR: 4 };
export const REASON = { QUEEN: 1, DUSK: 2, STARVED: 3, POINTS: 4, HAUL: 5, BEAST: 6 };
export const DRAW = 3; // sim.result when both queens die in the same tick (0: running, else 1 + the winning team)
export const WHY = { FULL: 1, BLOCKED: 2, LONG: 3, NONE: 4, SEEDS: 5 };

export const TRAILS = 6; // per colony
export const PATH_MAX = 1024;
/** Map-wide searches one trail order may run (sim.buildPath); a drawn trail needs few. */
export const ROUTES_MAX = 8;
export const MAX_PILES = 48;
export const MAX_SITES = 8;
export const BROOD_MAX = 640; // all colonies together
export const OFF = 8192; // a trail field's value off the path: OFF + steps to the path
const FAR = 0xFFFF;
export const LEVEL_SHARE = [0, 10, 25, 50]; // percent of the workers: none, Light, Steady, Surge
export const RAID_SHARE = [0, 25, 50, 100]; // percent of the majors on a raid trail

// Per-colony numbers, CG.SIZE each, in sim.cg.
export const CG = {
  SUGAR: 0, PROTEIN: 1, QUEEN_HP: 2, LAY: 3, STARVE: 4, BORN: 5, DIED: 6, KILLS: 7, LOADS_S: 8, LOADS_P: 9, STOLEN: 10, LOST: 11,
  DIET: 12, RECALL: 13, RALLY_CELL: 14, RALLY_HOLD: 15, ADULTS: 16, MAJORS: 17, WORKERS: 18, RESTING: 19, LAID: 20, SEQ: 21,
  CAP_FOOD: 22, CAP_BROOD: 23, CAP_ADULTS: 24, MARKS: 25, DIGGERS: 26,
  POINTS: 30, // paid by held sites, one a second each
  HAUL: 31, // loads taken from a rival's store and carried all the way home
  TIER: 33, GROW: 34, BRANCH: 35, GROWN: 37, CRAFT: 38, MEAT0: 39, // with cfg.tiers: chamber growths done (0 to 2), ticks left of one under way, the branch taken at the first
  PICK: 27, DIET2: 28, SPECIALS: 29, // the caste this colony chose (0: none yet), its share of the brood in four, how many live
  FOUND: 32, // loads dug out of caches in the clay
  HARM: 36, // harm this colony's ants have done to the mission's beast
  SIZE: 40,
};
export const C = {
  LAY_EVERY: 14, EGG_TICKS: 300, LARVA_TICKS: 500, PUPA_TICKS: 400, LARVA_STARVE: 1200, MAJOR_WAIT: 600,
  SITE_R: 3, SITE_MIN: 3,
  EAT_EVERY: 1200, ADULTS_PER_SUGAR: 10, STARVE_AFTER: 1200, STARVE_EVERY: 200,
  // Rooms: a store cell holds eight loads of each food, a nursery cell one brood, a quarters cell four ants (adults and brood together; the queen stops laying at the cap).
  STORE_MIN: 24, BROOD_MIN: 8, REST_BASE: 90, REST_MIN: 40, GARDEN_EVERY: 1200, MESS_FEEDS: 4, HEAL_EVERY: 32, DIG_TICKS: 120, DIG_SUGAR: 1, DIG_KEEP: 3, DIG_CREW: 8, MARKS_MAX: 96, PLUGS_MAX: 3, DOOR_SUGAR: 12, DOOR_APART: 8, PLUG_SUGAR: 3, PLUG_SLOW: 5, PLUG_BREAK: 4, PLUG_CLEAR: 8,
  QUEEN_HP: 800, BITE_EVERY: 10, BITE_R: 200, SEE: 3, PRESS_OPEN: 5, PRESS_TUNNEL: 2, WAIT_AT_END: 60, GUARD_R: 4,
};

export const DEFAULTS = {
  seed: 1, sw: 160, sh: 112, nw: 160, nh: 64, maxAnts: 4000,
  mission: 'crossing', // a row of MISSIONS; its kit (ants, food, brood, duskTick: 0 for no dusk) sits under these options
  frostTick: 0, frostEat: 1200, // a mission's frost: from this tick the food outside is gone and a meal comes this often
  queenHp: C.QUEEN_HP,
  digTicks: C.DIG_TICKS, digSugar: C.DIG_SUGAR, // one cell of clay: the ticks of digging and the seeds it costs (a mission's kit may make its ground soft)
  starveAfter: 1200, starveDiv: 100, // ticks at no seeds before ants die, and the share that die every ten seconds (one in starveDiv)
  truce: 0, // a long mission's morning: until this tick no raid goes down the other hill's door and no queen takes harm, so the first lost fight does not end it
  reserve: false, // the queen's reserve: a hill with almost no workers left sends its nurses out and feeds a larva without meat, so a long mission is not lost for good in one fight
  tiers: true, // growth inside the mission (TIERS): rooms beyond the first three, the third caste and the nodes wait on the queen's chamber
  blank: false, // an empty map for tests: no stones, creek or food
};

const est = (dx, dy) => { const ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy; return ax > ay ? ax + ((ay * 3) >> 3) : ay + ((ax * 3) >> 3); };

export class Sim {
  constructor(options = {}) {
    const mission = (this.mission = MISSIONS[options.mission ?? DEFAULTS.mission]);
    if (!mission) throw new Error(`no mission ${options.mission}`);
    const cfg = (this.cfg = { ...DEFAULTS, ...mission.kit, ...options });
    const L = (this.L = makeLayout(cfg)), n = L.n, A = cfg.maxAnts;
    this.stat = Array.from({ length: TEAMS }, (_, t) => statsFor(cfg.traits?.[t]));
    this.tick = 0;
    this.mess = new Array(TEAMS).fill(0); // open mess cells, counted in recount()
    this.gardens = new Array(TEAMS).fill(0); // open fungus garden cells, counted in recount()
    this.result = 0; // 0: running; else 1 + the winning team, or DRAW
    this.starved = 0; // the colonies whose queen starved this tick, a bit each (judged at the end of the same tick)
    this.why = 0; // how it ended (REASON)
    this.rng = seedStreams(cfg.seed);
    this.mat = new Uint8Array(n);
    // Nest cells only (index: cell - L.nestBase): the room painted there, the colony that marked it to dig (1 + team), work left.
    const NN = n - L.nestBase;
    this.room = new Uint8Array(NN); this.mark = new Uint8Array(NN); this.digLeft = new Uint8Array(NN);
    this.bare = new Uint8Array(NN); // 1: a cell dug as plain tunnel, which cost nothing; a room painted on it costs the seed then
    this.link = new Int32Array(n).fill(-1);
    // Per colony, fixed by the map: the door (surface cell), the store and the queen (nest cells), the nursery rectangle.
    this.door = new Int32Array(TEAMS).fill(-1); this.store = new Int32Array(TEAMS).fill(-1); this.queen = new Int32Array(TEAMS).fill(-1);
    this.nursery = []; // per team { x, y, w, h } in nest cells
    this.cg = new Int32Array(TEAMS * CG.SIZE);
    // Food piles.
    this.pileCell = new Int32Array(MAX_PILES).fill(-1); this.pileAmount = new Int32Array(MAX_PILES); this.pileKind = new Uint8Array(MAX_PILES); this.pilePrize = new Uint8Array(MAX_PILES); // pilePrize: 1 for meat off the beast where it is what the mission counts
    // Ants.
    this.n = 0;
    this.x = new Uint16Array(A); this.y = new Uint16Array(A); this.layer = new Uint8Array(A); this.heading = new Uint8Array(A);
    this.team = new Uint8Array(A); this.caste = new Uint8Array(A); this.hp = new Uint8Array(A); this.task = new Uint8Array(A);
    this.carry = new Uint8Array(A); this.tr = new Int8Array(A).fill(-1); this.cool = new Uint8Array(A); this.press = new Uint8Array(A);
    this.to = new Int32Array(A).fill(-1); this.tx = new Uint16Array(A); this.ty = new Uint16Array(A);
    this.since = new Uint16Array(A); this.inv = new Uint8Array(A); // inv: 1 while she is inside an enemy's nest run
    this.id = new Int32Array(A); this.nextId = 1;
    // Brood, all colonies in one pool.
    this.bn = 0;
    this.bTeam = new Uint8Array(BROOD_MAX); this.bStage = new Uint8Array(BROOD_MAX); this.bAge = new Uint16Array(BROOD_MAX);
    this.bFed = new Uint8Array(BROOD_MAX); this.bHunger = new Uint16Array(BROOD_MAX); this.bCell = new Int32Array(BROOD_MAX); this.bMajor = new Uint8Array(BROOD_MAX);
    // Trails: TEAMS * TRAILS slots.
    const T = TEAMS * TRAILS;
    // Stores: the loads lying in each nest cell. The colony's totals in cg are their sums.
    this.binS = new Uint8Array(L.nw * L.nh); this.binP = new Uint8Array(L.nw * L.nh);
    this.cache = new Uint8Array(L.nw * L.nh); // a cache buried in a clay cell: loads * 2 + food kind
    this.trLive = new Uint8Array(T); this.trKind = new Uint8Array(T); this.trLevel = new Uint8Array(T); this.trDry = new Uint8Array(T); this.trMode = new Uint8Array(T);
    this.trLen = new Int32Array(T); this.trSeq = new Int32Array(T); this.trPath = new Int32Array(T * PATH_MAX);
    // Derived (rebuilt from the state above; not hashed): distance fields, counts, the spatial hash.
    this.trF = Array.from({ length: T }, () => null);
    this.homeF = Array.from({ length: TEAMS }, () => new Uint16Array(n)); this.doorF = Array.from({ length: TEAMS }, () => new Uint16Array(n));
    this.queenF = Array.from({ length: TEAMS }, () => new Uint16Array(n)); this.rallyF = Array.from({ length: TEAMS }, () => null);
    this.crew = new Int32Array(T); this.want = new Int32Array(T); this.crewW = new Int32Array(T); this.wantW = new Int32Array(T); // all of a trail's ants, and the workers among them
    this.digF = Array.from({ length: TEAMS }, () => null); this.storeCells = [[], []]; this.nurseryCells = [[], []]; this.postCells = [[], []]; this.postF = [null, null]; this.side = new Int32Array(TEAMS).fill(-1); this.dirty = false; // side: a colony's second door, as its cell on the surface (-1 none)
    this.underF = [null, null]; this.linked = false; this.lastDug = null; this.plugTick = -1; this.plugHit = new Set(); // (the plugs struck this tick: within a tick only) // under ground only: steps to each queen with no door used, and whether the two nests are joined
    this.bins = [[], []]; this.floor = [0, 0]; this.dirtyStore = false; // bins: the nest cells that hold food, nearest the door first
    this.putF = Array.from({ length: TEAMS * 2 }, () => new Uint16Array(n)); this.lootF = Array.from({ length: TEAMS }, () => new Uint16Array(n)); this.putAny = new Uint8Array(TEAMS * 2); this.lootAny = new Uint8Array(TEAMS);
    this.head = new Int32Array(n).fill(-1); this.nextAnt = new Int32Array(A); this.occ = new Uint8Array(n);
    this.bq = new Int32Array(n); this.prev = new Int32Array(n);
    // Sites that pay while held (a mission's `sites`): their surface cells, fixed by the map, and who holds each (-1: no one).
    this.sites = []; this.siteHold = new Int8Array(MAX_SITES).fill(-1);
    // A mission's beast (mission.beast): [health, surface cell, press taken this window]. It never leaves its cell.
    this.beast = new Int32Array(3); this.beast[1] = -1;
    // A nest's visitor (cfg.pest), one for each colony: [health, cell, seeds eaten this visit, 1 going in or 2 going out, bites taken
    // this window, seeds eaten in all, visitors killed, visits].
    this.pest = new Int32Array(TEAMS * 8); for (let t = 0; t < TEAMS; t++) this.pest[t * 8 + 1] = -1;
    this.queue = []; this.events = []; this.anyDead = false;
    if (options.restoring) return;
    if (cfg.blank) { this.mat.fill(MAT.OPEN, 0, L.nestBase); this.mat.fill(MAT.CLAY, L.nestBase); }
    generate(this);
    if (cfg.nests) this.inherit(cfg.nests);
    // Second doors kept from an earlier mission, as the surface column of each (or -1): open where the tunnel below still is.
    if (cfg.sides) for (let t = 0; t < TEAMS; t++) {
      const x = cfg.sides[t] | 0, L = this.L, k = 2 * L.nw + x, dx = this.door[t] % L.sw;
      if (x < 2 || x >= Math.min(L.nw, L.sw) - 2 || Math.abs(x - dx) < C.DOOR_APART || this.owner(k) !== t || this.mat[L.nestBase + k] !== MAT.OPEN) continue;
      const up = Math.floor(this.door[t] / L.sw) * L.sw + x;
      if (this.mat[up] !== MAT.OPEN) {
        if (this.mission.map !== 'crossing' || this.mat[up] !== MAT.STONE) continue;
        // Clear rerolled stones along the door row up to the first cell reachable from the main door.
        const reach = this.field(this.doorF[t], [this.door[t]], false), toward = Math.sign(dx - x);
        let join = up;
        while (reach[join] === FAR && (this.mat[join] === MAT.STONE || this.mat[join] === MAT.OPEN)) join += toward;
        if (reach[join] === FAR) continue; // the creek still divides the hills
        for (let c = up; c !== join; c += toward) this.mat[c] = MAT.OPEN;
      }
      for (let y = 0; y < 2; y++) this.mat[L.nestBase + y * L.nw + x] = MAT.OPEN;
      this.side[t] = up; this.link[up] = L.nestBase + x; this.link[L.nestBase + x] = up;
    }
    this.recount();
    for (let t = 0; t < TEAMS; t++) this.startColony(t);
    this.orderSpawns();
    this.rebuildFields();
  }

  g(t, k) { return this.cg[t * CG.SIZE + k]; }

  mealInterval() { return this.cfg.frostTick && this.tick >= this.cfg.frostTick ? this.cfg.frostEat : C.EAT_EVERY; }

  /** Each colony's nest as dug: [cells out from its door towards the middle of the map, depth, room] for every open cell
   *  it owns. A page keeps this at a mission's end so that a later mission on the same hill starts in it (`nests`). */
  nests() {
    const L = this.L, out = [[], []], mid = ((this.door[0] % L.sw) + (this.door[1] % L.sw)) >> 1;
    for (let k = 0; k < this.room.length; k++) {
      if (this.mat[L.nestBase + k] !== MAT.OPEN) continue;
      const t = this.owner(k), dx = this.door[t] % L.sw;
      out[t].push(((k % L.nw) - dx) * (dx < mid ? 1 : -1), Math.floor(k / L.nw), this.room[k]);
    }
    return out;
  }

  /** Start in nests dug earlier (the lists `nests()` gives, one per colony). Only tunnels, stores and nurseries are kept.
   *  Quarters come back as bare tunnels: housing is the one brake a colony has on its own numbers, so how many to house
   *  is each mission's choice (painting them again needs no digging). So does a room that needs a growth or a deed. Nothing is kept within four cells of the
   *  line between the hills, so two nests that were joined start apart. A cache where a kept cell lies is gone. */
  inherit(nests) {
    const L = this.L, mid = ((this.door[0] % L.sw) + (this.door[1] % L.sw)) >> 1, fresh = [];
    for (let t = 0; t < TEAMS; t++) {
      const list = nests[t]; if (!Array.isArray(list)) continue;
      const dx = this.door[t] % L.sw, side = dx < mid ? 1 : -1;
      for (let j = 0; j + 2 < list.length; j += 3) {
        const x = dx + side * (list[j] | 0), y = list[j + 1] | 0, r = list[j + 2] | 0;
        if (x < 0 || x >= L.nw || y < 0 || y >= L.nh || Math.abs(x - mid) < 4) continue;
        const k = y * L.nw + x, m = L.nestBase + k;
        if (this.owner(k) !== t || (this.mat[m] !== MAT.CLAY && this.mat[m] !== MAT.OPEN)) continue;
        if (this.mat[m] === MAT.CLAY) fresh.push(k, t);
        this.mat[m] = MAT.OPEN; this.cache[k] = 0;
        this.room[k] = r === ROOM.STORE || r === ROOM.NURSERY ? r : 0;
      }
    }
    // A kept cell that the gap between the hills cut off from its queen is clay again: a room no ant can reach is no room.
    const F = [this.field(null, [this.queen[0]], false), this.field(null, [this.queen[1]], false)];
    for (let j = 0; j < fresh.length; j += 2) { const k = fresh[j], m = L.nestBase + k; if (F[fresh[j + 1]][m] === FAR) { this.mat[m] = MAT.CLAY; this.room[k] = 0; } }
  }

  startColony(t) {
    const cfg = this.cfg, o = t * CG.SIZE, cg = this.cg;
    cg[o + CG.SUGAR] = cfg.sugar; cg[o + CG.PROTEIN] = cfg.protein; cg[o + CG.QUEEN_HP] = cfg.queenHp; cg[o + CG.DIET] = 0; cg[o + CG.RALLY_CELL] = -1;
    if (cfg.pointsBy) cg[o + CG.POINTS] = cfg.pointsBy[t] | 0;
    if (cfg.harmBy) cg[o + CG.HARM] = cfg.harmBy[t] | 0; // a start that differs by colony: points already held
    const ants = cfg.antsBy ? cfg.antsBy[t] : t === 1 && cfg.foeAnts ? cfg.foeAnts : cfg.ants; // antsBy: a start that differs by colony
    for (let k = 0; k < ants; k++) {
      const i = this.spawn(t, CASTE.WORKER, k % 10 === 9 ? this.nurseryCell(t) : this.store[t]);
      if (i >= 0 && k % 10 === 9) this.task[i] = TASK.NURSE;
    }
    for (let k = 0; k < (cfg.majors | 0); k++) this.spawn(t, CASTE.MAJOR, this.store[t]);
    for (let k = 0; k < cfg.pupae; k++) { const b = this.addBrood(t, STAGE.PUPA); if (b >= 0) this.bAge[b] = Math.max(0, this.stat[t].pupa - 20 * (8 + 3 * k)); }
    for (let k = 0; k < cfg.larvae; k++) { const b = this.addBrood(t, STAGE.LARVA); if (b >= 0) this.bAge[b] = this.bHunger[b] = Math.floor((400 * k) / Math.max(1, cfg.larvae)); }
    for (let k = 0; k < cfg.eggs; k++) { const b = this.addBrood(t, STAGE.EGG); if (b >= 0) this.bAge[b] = Math.floor((200 * k) / Math.max(1, cfg.eggs)); }
  }

  /** The colony that owns a nest cell: the one whose door is nearer in x. */
  owner(k) { const x = k % this.L.nw; let best = 0, bd = 1e9; for (let t = 0; t < TEAMS; t++) { const d = Math.abs(x - (this.door[t] % this.L.sw)); if (d < bd) { bd = d; best = t; } } return best; }

  /** Count each colony's open rooms into its caps and its lists of store and nursery cells. */
  recount() {
    const L = this.L, cg = this.cg, NN = this.room.length, n = new Array(TEAMS * 8).fill(0), marks = [0, 0];
    for (let t = 0; t < TEAMS; t++) { this.storeCells[t].length = 0; this.nurseryCells[t].length = 0; this.postCells[t].length = 0; this.bins[t].length = 0; }
    for (let k = 0; k < NN; k++) {
      if (this.mark[k]) marks[this.mark[k] - 1]++;
      const r = this.room[k];
      const bin = (r === ROOM.STORE && this.mat[L.nestBase + k] === MAT.OPEN) || L.nestBase + k === this.store[0] || L.nestBase + k === this.store[1];
      if (bin) this.bins[this.owner(k)].push(k); else if (this.binS[k] | this.binP[k]) this.binS[k] = this.binP[k] = 0; // food in a cell that is a store no longer: settle() finds it room or it spoils
      if (!r || this.mat[L.nestBase + k] !== MAT.OPEN) continue;
      const t = this.owner(k); n[t * 8 + r]++;
      if (r === ROOM.STORE) this.storeCells[t].push(L.nestBase + k); else if (r === ROOM.NURSERY) this.nurseryCells[t].push(L.nestBase + k); else if (r === ROOM.POST) this.postCells[t].push(L.nestBase + k);
    }
    for (let t = 0; t < TEAMS; t++) {
      const o = t * CG.SIZE;
      const cap = { food: 0, brood: 0, ants: 0 };
      for (let r = 1; r < ROOMS.length; r++) if (ROOMS[r].cap) cap[ROOMS[r].cap] += this.stat[t].per[r] * n[t * 8 + r];
      this.floor[t] = Math.max(0, C.STORE_MIN - cap.food); // a hill with few store cells keeps this much in a heap on its founding cell
      cg[o + CG.CAP_FOOD] = Math.max(C.STORE_MIN, cap.food); cg[o + CG.CAP_BROOD] = Math.max(C.BROOD_MIN, cap.brood); cg[o + CG.CAP_ADULTS] = Math.max(C.REST_MIN, C.REST_BASE + cap.ants); this.gardens[t] = n[t * 8 + ROOM.GARDEN]; this.mess[t] = n[t * 8 + ROOM.MESS];
      cg[o + CG.MARKS] = marks[t];
    }
    // The cells that hold food stay in door order, so a meal or a cost paid before the fields are rebuilt comes from the same cells.
    if (this.doorF) for (let t = 0; t < TEAMS; t++) { const D = this.doorF[t], base = L.nestBase; if (D) this.bins[t].sort((a, b) => D[base + a] - D[base + b] || a - b); }
    this.dirty = true;
  }

  /** How many loads of one food a nest cell holds. */
  binCap(t, k) { return (this.room[k] === ROOM.STORE && this.mat[this.L.nestBase + k] === MAT.OPEN ? this.stat[t].per[ROOM.STORE] : 0) + (this.L.nestBase + k === this.store[t] ? this.floor[t] : 0); }

  /** Make the cells agree with the totals after the rooms change: food with no cell is carried to cells with room, nearest the door first; what finds none spoils. */
  settle(t) {
    const o = t * CG.SIZE, cg = this.cg, list = this.bins[t];
    for (let kind = 0; kind < 2; kind++) {
      const bin = kind === FOOD.PROTEIN ? this.binP : this.binS, slot = o + (kind === FOOD.PROTEIN ? CG.PROTEIN : CG.SUGAR);
      let held = 0;
      for (const k of list) { const cap = this.binCap(t, k); if (bin[k] > cap) bin[k] = cap; held += bin[k]; }
      let loose = cg[slot] - held;
      for (const k of list) { if (loose <= 0) break; const put = Math.min(this.binCap(t, k) - bin[k], loose); bin[k] += put; loose -= put; }
      if (loose > 0) cg[slot] -= loose;
    }
  }

  /** Put one load in a cell: the one she stands by if it has room, or the nearest to the door that has. False when the stores are full. */
  put(t, kind, c) {
    const L = this.L, bin = kind === FOOD.PROTEIN ? this.binP : this.binS, o = t * CG.SIZE;
    let k = -1;
    const fits = m => m >= L.nestBase && this.owner(m - L.nestBase) === t && bin[m - L.nestBase] < this.binCap(t, m - L.nestBase);
    if (fits(c)) k = c - L.nestBase; else for (let j = 0; j < 4 && k < 0; j++) { const m = L.nb[c * 4 + j]; if (m >= 0 && fits(m)) k = m - L.nestBase; }
    if (k < 0) for (const b of this.bins[t]) if (bin[b] < this.binCap(t, b)) { k = b; break; }
    if (k < 0) return false;
    if (!(this.binS[k] | this.binP[k])) this.dirtyStore = true;
    if (++bin[k] >= this.binCap(t, k)) this.dirtyStore = true;
    this.cg[o + (kind === FOOD.PROTEIN ? CG.PROTEIN : CG.SUGAR)]++;
    return true;
  }

  /** A colony's numbers again, from its traits and what its chamber has grown into. */
  restat(t) {
    const o = t * CG.SIZE, tier = this.cfg.tiers ? this.cg[o + CG.TIER] : 0, br = this.cg[o + CG.BRANCH], sets = [];
    // The branch's own numbers stay its own: the second growth brings the other branch's nodes and caste, not these.
    if (tier >= 1 && TIERS.branch[br]) sets.push(...TIERS.branch[br].set);
    if (tier >= 2 && TIERS.craft[this.cg[o + CG.CRAFT]]) sets.push(...TIERS.craft[this.cg[o + CG.CRAFT]].set);
    this.stat[t] = statsFor(this.cfg.traits?.[t], sets);
  }

  /** A chamber growth is done: the colony is a tier up. The nest's cells do not change (a wider chamber lets more
   *  attackers press on the queen at once, and a guard post no longer held a breach), so the client draws the growth. */
  grown(t) {
    const o = t * CG.SIZE, tier = ++this.cg[o + CG.TIER];
    this.events.push(EVENT.TIER, t, tier + 1, this.cg[o + CG.BRANCH]);
    const was = this.stat[t].hp.slice(); this.restat(t);
    // Its living ants grow into the new numbers too, keeping the wounds they have.
    for (let i = 0; i < this.n; i++) if (this.team[i] === t && this.hp[i] > 0) this.hp[i] += this.stat[t].hp[this.caste[i]] - was[this.caste[i]];
    this.recount(); this.dirty = true;
  }

  /** Take up to n loads of a food for the colony's own use, from the cells nearest the door first (cfg.eatDeep: farthest first). Returns the loads taken. */
  take(t, kind, n) {
    const bin = kind === FOOD.PROTEIN ? this.binP : this.binS, list = this.bins[t], deep = this.cfg.eatDeep;
    let got = 0;
    for (let j = 0; j < list.length && got < n; j++) {
      const k = list[deep ? list.length - 1 - j : j], d = Math.min(bin[k], n - got);
      if (d) { bin[k] -= d; got += d; this.dirtyStore = true; }
    }
    this.cg[t * CG.SIZE + (kind === FOOD.PROTEIN ? CG.PROTEIN : CG.SUGAR)] -= got;
    return got;
  }

  /** The fields that follow the food: to a cell with room for each food, and to a cell with anything to steal. */
  rebuildStoreFields() {
    this.dirtyStore = false;
    const L = this.L, src = [];
    for (let t = 0; t < TEAMS; t++) {
      for (let kind = 0; kind < 2; kind++) {
        const bin = kind === FOOD.PROTEIN ? this.binP : this.binS; src.length = 0;
        for (const k of this.bins[t]) if (bin[k] < this.binCap(t, k)) src.push(L.nestBase + k);
        this.putAny[t * 2 + kind] = src.length ? 1 : 0;
        if (src.length) this.field(this.putF[t * 2 + kind], src);
      }
      src.length = 0;
      for (const k of this.bins[t]) if (this.binS[k] | this.binP[k]) src.push(L.nestBase + k);
      this.lootAny[t] = src.length ? 1 : 0;
      if (src.length) this.field(this.lootF[t], src);
    }
  }


  nurseryCell(t) {
    const list = this.nurseryCells[t];
    return list.length ? list[below(this.rng, STREAM.spare, list.length)] : this.store[t];
  }

  addBrood(t, stage) {
    if (this.bn >= BROOD_MAX) return -1;
    const k = this.bn++, laid = this.cg[t * CG.SIZE + CG.LAID]++;
    this.bTeam[k] = t; this.bStage[k] = stage; this.bAge[k] = 0; this.bFed[k] = 0; this.bHunger[k] = 0; this.bCell[k] = this.nurseryCell(t);
    // The diet: of every four larvae, this many are fed to be soldiers and (from the other end) this many the chosen caste.
    const o = t * CG.SIZE, slot = laid & 3;
    this.bMajor[k] = slot < this.cg[o + CG.DIET] ? CASTE.MAJOR : this.cg[o + CG.PICK] && slot >= 4 - this.cg[o + CG.DIET2] ? this.cg[o + CG.PICK] : 0;
    return k;
  }

  spawn(team, caste, cell) {
    if (this.n >= this.cfg.maxAnts || cell < 0) return -1;
    const i = this.n++, L = this.L, nest = cell >= L.nestBase, w = nest ? L.nw : L.sw, k = nest ? cell - L.nestBase : cell;
    this.x[i] = ((k % w) << 8) + 128; this.y[i] = (Math.floor(k / w) << 8) + 128; this.layer[i] = nest ? NEST : SURFACE; this.heading[i] = below(this.rng, STREAM.ants, 256);
    this.team[i] = team; this.caste[i] = caste; this.hp[i] = this.stat[team].hp[caste]; this.task[i] = FIGHTS[caste] ? TASK.GUARD : TASK.BACK;
    this.tx[i] = this.ty[i] = 0; // a reused slot can fight before it ever aims
    this.carry[i] = 0; this.tr[i] = -1; this.cool[i] = 0; this.press[i] = 0; this.to[i] = NEWBORN; this.since[i] = 0; this.inv[i] = 0; this.id[i] = this.nextId++;
    return i;
  }

  cellOf(i) { return cellAt(this.L, this.layer[i], this.x[i] >> 8, this.y[i] >> 8); }

  event(type, a = 0, b = 0, c = 0) { if (this.events.length < 4096) this.events.push(type, a, b, c); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  // ---- Orders ----

  /** Queue an order: { team, type, id?, tick?, ... }. It applies at the start of its tick (the next one by default). */
  order(o) {
    const e = { ...o, tick: Math.max(o.tick ?? this.tick, this.tick) };
    if (o.points) e.points = Array.from(o.points); if (o.cells) e.cells = Array.from(o.cells); if (o.under) e.under = Array.from(o.under); // the log keeps its own copy
    let at = this.queue.length;
    while (at > 0 && this.queue[at - 1].tick > e.tick) at--;
    this.queue.splice(at, 0, e);
    return e;
  }

  /** The mode a raid trail may have: what was asked if the colony has the node for it, else PRESS. */
  modeFor(t, kind, mode) { return kind !== KIND.RAID ? MODE.PRESS : mode === MODE.LOOT && this.has(t, 'loot') ? MODE.LOOT : mode === MODE.HOLD && this.has(t, 'hold') ? MODE.HOLD : MODE.PRESS; }
  /** With cfg.tiers, the one gate on what a colony has grown into. `at` is [tier, branch]: open once the colony's
   *  chamber is at that tier on that branch (0: either), and at tier 3 whatever the branch. Without cfg.tiers, always. */
  open(t, at) {
    if (!this.cfg.tiers || !at) return true;
    const o = t * CG.SIZE, tier = this.cg[o + CG.TIER] + 1;
    return tier >= 3 || (tier >= at[0] && (!at[1] || at[1] === this.cg[o + CG.BRANCH]));
  }
  /** A node's number (loot, hold, breach), if the colony has the node and has grown to where it opens. */
  has(t, key) { const st = this.stat[t]; return st[key] && this.open(t, st.at[key]) ? st[key] : 0; }
  /** May this colony grow its chamber now? 0: yes. -1: never (no tiers, or full grown). 1: one is under way. Else 2 + the seeds it is short of. */
  mayGrow(t) {
    const o = t * CG.SIZE, row = this.cfg.tiers ? TIERS.grow[this.cg[o + CG.TIER]] : null;
    if (!row || this.cg[o + CG.QUEEN_HP] <= 0) return -1;
    if (this.cg[o + CG.GROW] > 0) return 1;
    // The count can run ahead of the cells for a tick (a store cleared this tick): only seeds that lie in a cell pay.
    let held = 0; for (const k of this.bins[t]) held += this.binS[k];
    const short = Math.max(row.sugar + C.DIG_KEEP - Math.min(held, this.cg[o + CG.SUGAR]), row.protein - this.cg[o + CG.PROTEIN]);
    return short > 0 ? 2 + short : 0;
  }
  /** May this colony choose its third caste yet? */
  mayPick(t) { return this.open(t, TIERS.pick); }
  /** May this colony dig this kind of room here? The mission's list, and the rooms its own nodes open. */
  mayRoom(t, kind) { return this.mission.rooms.includes(kind) || (!!this.cfg.tiers && !!TIERS.rooms[kind] && this.open(t, TIERS.rooms[kind])) || (!!this.stat[t].room[kind] && this.open(t, this.stat[t].at['room' + kind])); }

  /** May this colony dig past its own ground, into the rival's? The mission says, or a node of its own. */
  mayBreach(t) { return !!this.mission.breach || !!this.has(t, 'breach'); }
  /** Where either colony may tunnel into the other, both may pack a tunnel shut. */
  /** May this colony open a second door? By the mission's say (cfg.sideDoor) or by a trait (`side`). */
  mayDoor(t) { return !!this.cfg.sideDoor || !!this.has(t, 'side'); }
  mayPlug() { return this.mayBreach(0) || this.mayBreach(1); }

  apply(o) {
    const t = o.team | 0, cg = this.cg, base = t * CG.SIZE;
    if (t < 0 || t >= TEAMS) return;
    const no = why => this.event(EVENT.REJECTED, t, o.id | 0, why);
    if (o.type === CMD.TRAIL) {
      let k = -1;
      for (let j = 0; j < TRAILS && k < 0; j++) if (!this.trLive[t * TRAILS + j]) k = j;
      if (k < 0) return no(WHY.FULL);
      const s = t * TRAILS + k;
      let len;
      if (o.under) {
        // A raid under ground: its end is one open nest cell, and its soldiers take the shortest way there, a breach if there is one.
        const L = this.L, x = o.under[0] | 0, y = o.under[1] | 0, m = x >= 0 && x < L.nw && y >= 0 && y < L.nh ? L.nestBase + y * L.nw + x : -1;
        if (o.kind !== KIND.RAID || !this.mayBreach(t) || m < 0 || this.mat[m] !== MAT.OPEN || this.queenF[t][m] === FAR) return no(WHY.BLOCKED);
        if (this.owner(m - L.nestBase) !== t && this.underF[1 - t]?.[m] === FAR) return no(WHY.BLOCKED); // its own tunnel in the rival's ground, not yet through: soldiers sent there would wait for a fight that cannot start
        this.trPath[s * PATH_MAX] = m; len = 1;
      } else len = this.buildPath(t, o.points || [], s * PATH_MAX);
      if (len < 0) return no(len === -2 ? WHY.LONG : WHY.BLOCKED);
      this.trLive[s] = 1; this.trKind[s] = o.kind === KIND.RAID ? KIND.RAID : KIND.FORAGE; this.trLevel[s] = o.level >= 1 && o.level <= 3 ? o.level : 2;
      this.trLen[s] = len; this.trSeq[s] = ++cg[base + CG.SEQ]; this.trDry[s] = 0; this.trMode[s] = this.modeFor(t, this.trKind[s], o.mode);
      this.buildTrailField(s);
      this.event(EVENT.TRAIL, t, k, this.trKind[s]);
    } else if (o.type === CMD.ERASE) {
      const s = t * TRAILS + (o.trail | 0);
      if (!(o.trail >= 0 && o.trail < TRAILS) || !this.trLive[s]) return no(WHY.NONE);
      this.trLive[s] = 0; this.trF[s] = null;
    } else if (o.type === CMD.CREW) {
      const s = t * TRAILS + (o.trail | 0);
      if (!(o.trail >= 0 && o.trail < TRAILS) || !this.trLive[s]) return no(WHY.NONE);
      if (o.level >= 0 && o.level <= 3) this.trLevel[s] = o.level;
      if (o.kind === KIND.RAID || o.kind === KIND.FORAGE) this.trKind[s] = o.kind;
      if (o.mode != null || this.trKind[s] !== KIND.RAID) this.trMode[s] = this.modeFor(t, this.trKind[s], o.mode);
    } else if (o.type === CMD.DIET) {
      cg[base + CG.DIET] = Math.max(0, Math.min(4, o.share | 0));
      if (o.special != null) cg[base + CG.DIET2] = cg[base + CG.PICK] ? Math.max(0, Math.min(4 - cg[base + CG.DIET], o.special | 0)) : 0;
      else if (cg[base + CG.DIET] + cg[base + CG.DIET2] > 4) cg[base + CG.DIET2] = 4 - cg[base + CG.DIET];
    } else if (o.type === CMD.FILL) {
      // cells: nest [x, y, ...] of its own open tunnel to pack shut, a few seeds each. Refused: in a room or the shaft, with a
      // rival near, past the few a colony may keep, or where it would cut the queen from her door or her rooms.
      if (!this.mayPlug()) return no(WHY.NONE);
      const L = this.L, pts = o.cells || [], e = 1 - t; let done = 0, have = 0;
      for (let k = 0; k < this.room.length; k++) if (this.room[k] === PLUG && this.mat[L.nestBase + k] === MAT.CLAY && this.owner(k) === t) have++;
      for (let j = 0; j + 1 < pts.length && j < 16; j += 2) {
        const x = pts[j] | 0, y = pts[j + 1] | 0, k = y * L.nw + x, m = L.nestBase + k;
        if (x < 1 || x >= L.nw - 1 || y < 4 || y >= L.nh - 1 || this.owner(k) !== t || this.mat[m] !== MAT.OPEN || this.room[k] || m === this.queen[t] || m === this.store[t]) continue;
        if (have >= C.PLUGS_MAX || cg[base + CG.SUGAR] < C.PLUG_SUGAR + C.DIG_KEEP) break;
        let clear = true;
        for (let i = 0; i < this.n && clear; i++) {
          if (this.hp[i] <= 0 || this.layer[i] !== NEST) continue;
          const ax = this.x[i] >> 8, ay = this.y[i] >> 8;
          if (this.team[i] === e && Math.abs(ax - x) <= C.PLUG_CLEAR && Math.abs(ay - y) <= C.PLUG_CLEAR) clear = false;
        }
        if (!clear) continue;
        this.mat[m] = MAT.CLAY;
        const F = this.field(null, [this.queen[t]], true); let whole = F[this.door[t]] !== FAR;
        for (let c = 0; c < this.room.length && whole; c++) if (this.room[c] && this.room[c] !== PLUG && this.mat[L.nestBase + c] === MAT.OPEN && this.owner(c) === t && F[L.nestBase + c] === FAR) whole = false;
        // (Ants of its own left on the far side are its own loss: they wait there until the plug is dug out.)
        if (!whole) { this.mat[m] = MAT.OPEN; continue; }
        // Its own ants standing there step back toward the queen.
        let back = -1; for (let d = 0; d < 4; d++) { const a = L.nb[m * 4 + d]; if (a >= L.nestBase && this.mat[a] === MAT.OPEN && F[a] !== FAR && (back < 0 || F[a] < F[back])) back = a; }
        if (back >= 0) for (let i = 0; i < this.n; i++) if (this.hp[i] > 0 && this.layer[i] === NEST && (this.x[i] >> 8) === x && (this.y[i] >> 8) === y) { const bk = back - L.nestBase; this.x[i] = ((bk % L.nw) << 8) + 128; this.y[i] = (Math.floor(bk / L.nw) << 8) + 128; this.to[i] = -1; }
        this.take(t, FOOD.SUGAR, C.PLUG_SUGAR); this.room[k] = PLUG; this.mark[k] = 0; have++; done++; this.event(EVENT.PLUG, t, m);
      }
      if (!done) return no(WHY.BLOCKED);
      this.recount(); this.dirty = true;
    } else if (o.type === CMD.DOOR) {
      // A second door: the shaft is opened from the tunnel below (row 2 of the nest, at column x) up to the surface.
      const L = this.L, x = o.x | 0, dx = this.door[t] % L.sw, dy = Math.floor(this.door[t] / L.sw);
      if (!this.mayDoor(t) || this.side[t] >= 0) return no(WHY.NONE);
      if (x < 2 || x >= L.nw - 2 || Math.abs(x - dx) < C.DOOR_APART || this.owner(2 * L.nw + x) !== t) return no(WHY.BLOCKED);
      const up = dy * L.sw + x;
      if (this.mat[L.nestBase + 2 * L.nw + x] !== MAT.OPEN || this.mat[up] !== MAT.OPEN) return no(WHY.BLOCKED);
      if (cg[base + CG.SUGAR] < C.DOOR_SUGAR + C.DIG_KEEP) return no(WHY.FULL);
      this.take(t, FOOD.SUGAR, C.DOOR_SUGAR);
      for (let y = 0; y < 2; y++) { const k = y * L.nw + x; this.mat[L.nestBase + k] = MAT.OPEN; this.mark[k] = 0; this.room[k] = 0; }
      this.side[t] = up; this.link[up] = L.nestBase + x; this.link[L.nestBase + x] = up;
      this.dirty = true; this.event(EVENT.DOOR, t, up, x);
    } else if (o.type === CMD.PICK) {
      // One caste beyond workers and soldiers, chosen once from the mission's list.
      if (cg[base + CG.PICK] || !this.mission.picks.includes(o.caste | 0) || !this.mayPick(t)) return no(WHY.NONE);
      cg[base + CG.PICK] = o.caste | 0;
    } else if (o.type === CMD.GROW) {
      // Grow the queen's chamber a tier. It is paid from the stores at once, and she lays nothing while it is done.
      const tier = cg[base + CG.TIER], row = TIERS.grow[tier], br = o.branch | 0, may = this.mayGrow(t);
      if (may < 0) return no(WHY.NONE);
      if (tier === 0 && br !== BRANCH.WAR && br !== BRANCH.DEEP) return no(WHY.NONE);
      if (may !== 0) return no(WHY.BLOCKED);
      this.take(t, FOOD.SUGAR, row.sugar); if (row.protein) this.take(t, FOOD.PROTEIN, row.protein);
      if (tier === 0) cg[base + CG.BRANCH] = br;
      if (tier === 1) { const row = TIERS.craft[o.craft | 0]; cg[base + CG.CRAFT] = row && (!row.branch || row.branch === cg[base + CG.BRANCH]) ? o.craft | 0 : 0; } // none asked for: none had
      cg[base + CG.GROW] = row.ticks;
    } else if (o.type === CMD.RALLY) {
      const c = this.snap(o.x | 0, o.y | 0);
      if (c < 0 || o.hold <= 0) { cg[base + CG.RALLY_CELL] = -1; cg[base + CG.RALLY_HOLD] = 0; this.rallyF[t] = null; return; }
      cg[base + CG.RALLY_CELL] = c; cg[base + CG.RALLY_HOLD] = Math.min(o.hold | 0, 2400);
      this.rallyF[t] = this.field(this.rallyF[t], [c]);
      this.event(EVENT.RALLY, t, c);
    } else if (o.type === CMD.RECALL) cg[base + CG.RECALL] = o.on ? 1 : 0;
    else if (o.type === CMD.DIG || o.type === CMD.ROOM) {
      // cells: nest [x, y, ...]. DIG marks clay to be dug (on: 0 takes the mark off). ROOM paints a use on open or marked cells;
      // with dig: 1 it marks clay first, and with kind NONE it also takes marks off, so one stroke is one order.
      const L = this.L, pts = o.cells || [], dig = o.type === CMD.DIG, kind = o.kind | 0;
      if (!dig && kind !== ROOM.NONE && !this.mayRoom(t, kind)) return no(WHY.NONE);
      let done = 0, marks = cg[base + CG.MARKS], stores = false, short = 0;
      const use = (k, to) => { if (this.room[k] === ROOM.STORE || to === ROOM.STORE || this.room[k] === ROOM.POST || to === ROOM.POST) stores = true; this.room[k] = to; done++; };
      for (let j = 0; j + 1 < pts.length && j < 512; j += 2) {
        const x = pts[j] | 0, y = pts[j + 1] | 0;
        if (x < 1 || x >= L.nw - 1 || y < 2 || y >= L.nh - 1) continue;
        const k = y * L.nw + x, m = this.mat[L.nestBase + k];
        if (this.owner(k) !== t) {
          // The rival's ground: a colony that may breach marks plain clay there and takes its own marks off, and no more.
          if (!this.mayBreach(t)) continue;
          if (dig && o.on !== 0 && o.on !== false) { if (m === MAT.CLAY && !this.mark[k] && marks < C.MARKS_MAX) { this.mark[k] = t + 1; this.digLeft[k] = this.cfg.digTicks; marks++; done++; } }
          else if ((dig || !kind) && this.mark[k] === t + 1) { this.mark[k] = 0; marks--; done++; }
          continue;
        }
        if (dig) {
          if (o.on === 0 || o.on === false) { if (this.mark[k] === t + 1) { this.mark[k] = 0; marks--; done++; if (this.room[k]) use(k, ROOM.NONE); } }
          else if (m === MAT.CLAY && this.mark[k] !== t + 1 && marks < C.MARKS_MAX) { this.mark[k] = t + 1; this.digLeft[k] = this.cfg.digTicks; marks++; done++; } // on its own ground a colony takes a rival's mark over
        } else {
          if (this.room[k] === PLUG && m !== MAT.OPEN) { if (!kind && this.mark[k] === t + 1) { this.mark[k] = 0; marks--; done++; } continue; } // a plug is not a room: it is dug out or left
          if (o.dig && kind && m === MAT.CLAY && this.mark[k] !== t + 1 && marks < C.MARKS_MAX) { this.mark[k] = t + 1; this.digLeft[k] = this.cfg.digTicks; marks++; done++; }
          if (!kind && this.mark[k] === t + 1) { this.mark[k] = 0; marks--; done++; }
          if ((m === MAT.OPEN || this.mark[k] === t + 1 || !kind) && this.room[k] !== kind) {
            // A plain tunnel is dug for nothing; a room on it costs the seed its digging did not. Without the seed the cell stays tunnel.
            if (kind && m === MAT.OPEN && this.bare[k] && this.cfg.digSugar) { if (cg[base + CG.SUGAR] < this.cfg.digSugar + C.DIG_KEEP) { short++; continue; } this.take(t, FOOD.SUGAR, this.cfg.digSugar); this.bare[k] = 0; }
            use(k, kind);
          }
        }
      }
      if (short) no(WHY.SEEDS);
      if (!done) return short ? undefined : no(WHY.BLOCKED);
      this.recount();
      // Marks change only where the diggers go; the way home changes only with the stores.
      if (stores) this.dirty = true; else this.rebuildDig();
    }
  }

  /** The open surface cell at or nearest (x, y) within two cells, or -1. */
  snap(x, y) {
    let best = -1, bd = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const c = cellAt(this.L, SURFACE, x + dx, y + dy), d = Math.abs(dx) + Math.abs(dy);
      if (c >= 0 && this.mat[c] === MAT.OPEN && d < bd) { best = c; bd = d; }
    }
    return best;
  }

  /** A trail's path into trPath at `at`: from the colony's door by the shortest way to the first point, then through
   *  the points, around anything closed. Returns its length; -1 blocked, -2 too long. */
  buildPath(t, points, at) {
    const P = this.trPath, sw = this.L.sw;
    // A page sends at most 64 points (main.js trailPoints), and a drawn trail rarely needs a search between them. A
    // crafted order of hundreds of far-apart points ran a map-wide search for each and stalled every page in a room
    // (review round 3), so a longer list, or one needing more than ROUTES_MAX searches, is refused as too long.
    if (points.length > 128) return -2;
    let len = 0, prev = this.door[t], routes = 0;
    // A colony with a second door starts the trail at whichever door is nearer its first point.
    if (this.side[t] >= 0 && points.length >= 2) {
      const far = c => Math.max(Math.abs((c % sw) - (points[0] | 0)), Math.abs(Math.floor(c / sw) - (points[1] | 0)));
      if (far(this.side[t]) < far(prev)) prev = this.side[t];
    }
    P[at + len++] = prev;
    for (let j = 0; j + 1 < points.length; j += 2) {
      const c = this.snap(points[j] | 0, points[j + 1] | 0);
      if (c < 0) { if (j + 2 >= points.length) return -1; continue; } // a closed point in the middle is skipped; a closed end refuses the trail
      if (c === prev) continue;
      const px = prev % sw, py = Math.floor(prev / sw), cx = c % sw, cy = Math.floor(c / sw);
      const start = len;
      let ok = Math.max(Math.abs(cx - px), Math.abs(cy - py)) <= (j === 0 ? 3 : 64); // the first point: straight only when it is by the door
      if (ok) {
        // A straight run of cells; a diagonal step with a closed side takes the open side first.
        let x = px, y = py, last = prev;
        const dx = Math.abs(cx - px), dy = Math.abs(cy - py), sx = px < cx ? 1 : -1, sy = py < cy ? 1 : -1;
        let err = dx - dy;
        while (ok && (x !== cx || y !== cy)) {
          const e2 = 2 * err; let nx = x, ny = y;
          if (e2 > -dy) { err -= dy; nx += sx; }
          if (e2 < dx) { err += dx; ny += sy; }
          const nc = ny * sw + nx;
          if (this.mat[nc] !== MAT.OPEN) { ok = false; break; }
          if (nx !== x && ny !== y) {
            const a = y * sw + nx, b = ny * sw + x, ao = this.mat[a] === MAT.OPEN, bo = this.mat[b] === MAT.OPEN;
            if (!ao && !bo) { ok = false; break; }
            if (!(ao && bo)) { if (len >= PATH_MAX) return -2; P[at + len++] = ao ? a : b; }
          }
          if (len >= PATH_MAX) return -2;
          P[at + len++] = nc; x = nx; y = ny; last = nc;
        }
        if (!ok) len = start;
      }
      if (!ok) {
        if (++routes > ROUTES_MAX) return -2;
        const got = this.route(prev, c, at + len, PATH_MAX - len);
        if (got < 0) return got;
        len += got;
      }
      prev = c;
    }
    return len > 1 ? len : -1;
  }

  /** The shortest walk from a to b on the surface, written after a (not including it). Returns its length; -1 none, -2 too long. */
  route(a, b, at, room) {
    const L = this.L, q = this.bq, prev = this.prev, mat = this.mat;
    prev.fill(-1, 0, L.nestBase);
    let qh = 0, qt = 0;
    q[qt++] = a; prev[a] = a;
    while (qh < qt && prev[b] < 0) {
      const c = q[qh++];
      for (let k = 0; k < 8; k++) {
        const m = k < 4 ? L.nb[c * 4 + k] : diagOpen(L, mat, c, k - 4);
        if (m < 0 || m >= L.nestBase || mat[m] !== MAT.OPEN || prev[m] >= 0) continue;
        prev[m] = c; q[qt++] = m;
      }
    }
    if (prev[b] < 0) return -1;
    let steps = 0;
    for (let c = b; c !== a; c = prev[c]) steps++;
    if (steps > room) return -2;
    let c = b;
    for (let j = steps - 1; j >= 0; j--) { this.trPath[at + j] = c; c = prev[c]; }
    return steps;
  }

  // ---- Fields ----

  /** Steps to the nearest source over open cells (four ways and through doors), FAR where there is no way. */
  field(out, sources, doors = true, shut = -1) {
    const L = this.L, n = L.n, mat = this.mat, q = this.bq, link = this.link, nb = L.nb;
    const d = out || new Uint16Array(n);
    d.fill(FAR);
    let qh = 0, qt = 0;
    for (const s of sources) if (s >= 0 && d[s] === FAR) { d[s] = 0; q[qt++] = s; }
    while (qh < qt) {
      const c = q[qh++], v = d[c] + 1;
      for (let k = 0; k < 4; k++) { const m = nb[c * 4 + k]; if (m >= 0 && d[m] === FAR && mat[m] === MAT.OPEN) { d[m] = v; q[qt++] = m; } }
      const m = doors && c !== shut && link[c] !== shut ? link[c] : -1; // shut: one door this field does not use
      if (m >= 0 && d[m] === FAR && mat[m] === MAT.OPEN) { d[m] = v; q[qt++] = m; }
    }
    return d;
  }

  buildTrailField(s) {
    const len = this.trLen[s], at = s * PATH_MAX, P = this.trPath;
    // A raid sent under ground goes under ground: its field does not use the other hill's door, so a soldier standing
    // outside walks home and down the tunnel with the rest, not over the top alone into the guard at the pass.
    const t = Math.floor(s / TRAILS), under = len === 1 && P[at] >= this.L.nestBase && this.owner(P[at] - this.L.nestBase) !== t;
    const d = (this.trF[s] = this.field(this.trF[s], P.subarray(at, at + len), true, under ? this.door[1 - t] : -1));
    for (let c = 0; c < d.length; c++) if (d[c] !== FAR) d[c] = Math.min(FAR - 1, d[c] + OFF);
    for (let j = 0; j < len; j++) { const c = P[at + j], left = len - 1 - j; if (d[c] >= OFF || left < d[c]) d[c] = left; } // on the path: steps left to its end
  }

  rebuildFields() {
    for (let t = 0; t < TEAMS; t++) {
      this.field(this.homeF[t], this.storeCells[t].length ? this.storeCells[t] : [this.store[t]]); this.field(this.doorF[t], [this.door[t], this.side[t]]); this.field(this.queenF[t], [this.queen[t]]);
      this.postF[t] = this.postCells[t].length ? this.field(this.postF[t], this.postCells[t]) : null;
      const r = this.cg[t * CG.SIZE + CG.RALLY_CELL];
      this.rallyF[t] = r >= 0 ? this.field(this.rallyF[t], [r]) : null;
      const D = this.doorF[t], base = this.L.nestBase; this.bins[t].sort((a, b) => D[base + a] - D[base + b] || a - b); this.settle(t);
    }
    this.rebuildStoreFields();
    for (let s = 0; s < TEAMS * TRAILS; s++) if (this.trLive[s]) this.buildTrailField(s); else this.trF[s] = null;
    if (this.mayBreach(0) || this.mayBreach(1)) {
      for (let t = 0; t < TEAMS; t++) this.underF[t] = this.field(this.underF[t], [this.queen[t]], false);
      const was = this.linked; this.linked = this.underF[0][this.queen[1]] !== FAR;
      if (this.linked && !was && this.lastDug) this.event(EVENT.BREACH, this.lastDug[0], this.lastDug[1]);
    }
    this.rebuildDig();
  }

  /** Per colony: steps to the nearest open nest cell beside a cell it has marked to dig, or null with nothing to dig. */
  rebuildDig() {
    const L = this.L, NN = this.mark.length;
    for (let t = 0; t < TEAMS; t++) {
      const src = [];
      if (this.cg[t * CG.SIZE + CG.MARKS] > 0) for (let k = 0; k < NN; k++) {
        if (this.mark[k] !== t + 1) continue;
        // Only from its own earth: a mark on the border is not a way into the rival's nest. A colony that may breach
        // digs from any cell its own ants can walk to under ground, on either side.
        const U = this.mayBreach(t) ? this.underF[t] : null;
        for (let d = 0; d < 4; d++) { const m = L.nb[(L.nestBase + k) * 4 + d]; if (m >= L.nestBase && this.mat[m] === MAT.OPEN && (U ? U[m] !== FAR : this.owner(m - L.nestBase) === t)) src.push(m); }
      }
      this.digF[t] = src.length ? this.field(this.digF[t], src) : null;
    }
  }

  /** The neighbour of c to step to: the lowest value of F (up: the highest value under OFF), among open cells four ways, the
   *  door, and diagonals that cut no corner. Ties go to the first found. -1: nowhere better.
   *  On a trail's own path she takes a step at most two ranks on (a corner between open cells), so a bend the player drew is
   *  walked round and not across; where the path crosses itself and no such step is left, the best neighbour will do. */
  next(F, c, up = false) {
    const L = this.L, mat = this.mat, cur = F[c];
    let best = -1, bv = cur, near = -1, nv = cur;
    for (let k = 0; k < 9; k++) {
      const m = k < 4 ? L.nb[c * 4 + k] : k < 8 ? diagOpen(L, mat, c, k - 4) : this.link[c];
      if (m < 0 || mat[m] !== MAT.OPEN) continue;
      const v = F[m];
      if (up ? v < OFF && v > bv : v < bv) { best = m; bv = v; }
      if (cur < OFF && (up ? v <= cur + 2 && v > nv : v >= cur - 2 && v < nv)) { near = m; nv = v; }
    }
    return near >= 0 ? near : best;
  }

  // ---- The tick ----

  step() {
    this.orderSpawns(); // before orders or hunger can act on the new ants
    while (this.queue.length && this.queue[0].tick <= this.tick) this.apply(this.queue.shift());
    if (this.dirty) { this.dirty = false; this.rebuildFields(); } else if (this.dirtyStore) this.rebuildStoreFields();
    this.census();
    this.stepColonies();
    this.buildBuckets();
    if ((this.tick % C.BITE_EVERY) === 0) { this.press.fill(0, 0, this.n); this.beast[2] = 0; this.pest[4] = this.pest[12] = 0; }
    for (let i = 0; i < this.n; i++) this.stepAnt(i);
    this.fight();
    if (this.beast[0] > 0 && this.tick % this.mission.beast.every === 0) this.beastBites();
    if (this.cfg.pest) this.stepPests();
    if (this.anyDead) this.removeDead();
    if (this.dirty) { this.dirty = false; this.rebuildFields(); } else if (this.dirtyStore) this.rebuildStoreFields();
    if (this.tick % 50 === 49) this.checkTrails();
    if (this.sites.length && this.tick % TICK_HZ === TICK_HZ - 1) this.paySites();
    if (this.cfg.frostTick && this.tick + 1 === this.cfg.frostTick) this.frost();
    if (this.cfg.falls) this.windfall(this.cfg.falls);
    this.judge();
    this.tick++;
  }

  census() {
    const cg = this.cg, crew = this.crew.fill(0), crewW = this.crewW.fill(0);
    for (let t = 0; t < TEAMS; t++) { const o = t * CG.SIZE; cg[o + CG.ADULTS] = cg[o + CG.MAJORS] = cg[o + CG.WORKERS] = cg[o + CG.RESTING] = cg[o + CG.DIGGERS] = cg[o + CG.SPECIALS] = 0; }
    for (let i = 0; i < this.n; i++) {
      if (this.hp[i] === 0) continue;
      const t = this.team[i], o = t * CG.SIZE;
      cg[o + CG.ADULTS]++;
      if (FIGHTS[this.caste[i]]) { cg[o + CG.MAJORS]++; if (this.caste[i] !== CASTE.MAJOR) cg[o + CG.SPECIALS]++; } else if (this.task[i] !== TASK.NURSE) cg[o + CG.WORKERS]++;
      if (this.task[i] === TASK.REST) cg[o + CG.RESTING]++; else if (this.task[i] === TASK.DIG) cg[o + CG.DIGGERS]++;
      if (this.tr[i] >= 0) { crew[t * TRAILS + this.tr[i]]++; if (!FIGHTS[this.caste[i]]) crewW[t * TRAILS + this.tr[i]]++; }
    }
    for (let t = 0; t < TEAMS; t++) {
      const o = t * CG.SIZE; let left = cg[o + CG.WORKERS], fight = cg[o + CG.MAJORS];
      for (let k = 0; k < TRAILS; k++) {
        const s = t * TRAILS + k; let w = 0, x = 0; // x: the workers among them
        if (this.trLive[s] && !this.trDry[s] && this.trLevel[s]) {
          if (this.trKind[s] === KIND.FORAGE) { w = Math.min(left, Math.max(1, Math.floor((cg[o + CG.WORKERS] * LEVEL_SHARE[this.trLevel[s]] + 50) / 100))); left -= w; x = w; }
          else { w = Math.min(fight, Math.max(1, Math.floor((cg[o + CG.MAJORS] * RAID_SHARE[this.trLevel[s]] + 50) / 100))); fight -= w; if (this.trLevel[s] === 3) { x = Math.min(left, cg[o + CG.WORKERS] >> 2); w += x; left -= x; } }
        }
        this.want[s] = w; this.wantW[s] = x;
      }
    }
  }

  /** Places left on trail s for an ant of her kind: soldiers and workers are counted apart, so neither takes the other's. */
  room4(s, major) { const w = this.wantW[s] - this.crewW[s]; return major ? this.want[s] - this.crew[s] - w : w; }
  leave(s, major) { if (this.crew[s] > 0) this.crew[s]--; if (!major && this.crewW[s] > 0) this.crewW[s]--; }

  stepColonies() {
    const cg = this.cg;
    // Brood.
    const fedThisTick = [false, false, false, false];
    // Meat is kept back for a larva waiting on the major diet, so a slow trickle still raises soldiers.
    const held = [0, 0, 0, 0];
    for (let k = 0; k < this.bn; k++) if (this.bStage[k] === STAGE.LARVA && this.bMajor[k] && this.bFed[k] === 0 && this.bHunger[k] < C.MAJOR_WAIT) held[this.bTeam[k]] = Math.max(held[this.bTeam[k]], this.stat[this.bTeam[k]].food[this.bMajor[k]]);
    let w = 0;
    for (let k = 0; k < this.bn; k++) {
      const t = this.bTeam[k], o = t * CG.SIZE;
      let keep = cg[o + CG.QUEEN_HP] > 0, stage = this.bStage[k];
      if (this.bAge[k] < 0xFFFF && !(this.cfg.growFreeze && cg[this.bTeam[k] * CG.SIZE + CG.GROW])) this.bAge[k]++; // while the chamber grows the nurses dig: the brood waits
      const age = this.bAge[k];
      if (stage === STAGE.EGG) { if (age >= C.EGG_TICKS) { stage = STAGE.LARVA; this.bAge[k] = 0; } }
      else if (stage === STAGE.LARVA) {
        if (this.bFed[k] === 0 && !fedThisTick[t] && cg[o + CG.PROTEIN] > 0) {
          // A larva on the major diet waits for three loads; after MAJOR_WAIT hungry she takes one and grows up a worker.
          const major = this.bMajor[k] && cg[o + CG.PROTEIN] >= this.stat[t].food[this.bMajor[k]];
          if (major || ((!this.bMajor[k] || this.bHunger[k] >= C.MAJOR_WAIT) && cg[o + CG.PROTEIN] > held[t])) {
            const meal = major ? this.stat[t].food[this.bMajor[k]] : 1;
            this.take(t, FOOD.PROTEIN, meal); this.bFed[k] = meal; this.bHunger[k] = 0; fedThisTick[t] = true;
          } else this.bHunger[k]++;
        } else if (this.bFed[k] === 0 && this.cfg.reserve && !fedThisTick[t] && cg[o + CG.WORKERS] < 6) { this.bFed[k] = 1; this.bHunger[k] = 0; fedThisTick[t] = true; /* the queen's reserve: with no meat and almost no workers she feeds a larva herself, and it grows up a worker */
        } else if (this.bFed[k] === 0 && this.bHunger[k] < 0xFFFF) this.bHunger[k]++;
        if (this.bHunger[k] >= C.LARVA_STARVE) keep = false;
        else if (this.bFed[k] > 0 && age >= C.LARVA_TICKS) { stage = STAGE.PUPA; this.bAge[k] = 0; }
      } else if (age >= this.stat[t].pupa) {
        const caste = this.bMajor[k] && this.bFed[k] >= this.stat[t].food[this.bMajor[k]] ? this.bMajor[k] : CASTE.WORKER;
        const i = this.spawn(t, caste, this.bCell[k]);
        if (i >= 0) { keep = false; const born = cg[o + CG.BORN]++; if (caste === CASTE.WORKER && born % 10 === 9) this.task[i] = TASK.NURSE; this.event(EVENT.BORN, t, caste, this.bCell[k]); }
      }
      this.bStage[k] = stage;
      if (!keep) continue;
      if (w !== k) { this.bTeam[w] = this.bTeam[k]; this.bStage[w] = this.bStage[k]; this.bAge[w] = this.bAge[k]; this.bFed[w] = this.bFed[k]; this.bHunger[w] = this.bHunger[k]; this.bCell[w] = this.bCell[k]; this.bMajor[w] = this.bMajor[k]; }
      w++;
    }
    this.bn = w;
    const count = [0, 0, 0, 0];
    for (let k = 0; k < this.bn; k++) count[this.bTeam[k]]++;
    for (let t = 0; t < TEAMS; t++) {
      const o = t * CG.SIZE;
      if (cg[o + CG.QUEEN_HP] <= 0) continue;
      if (cg[o + CG.GROW] > 0 && --cg[o + CG.GROW] === 0) this.grown(t);
      if (cg[o + CG.LAY] > 0) cg[o + CG.LAY]--;
      if (cg[o + CG.LAY] === 0 && cg[o + CG.GROW] === 0 && cg[o + CG.SUGAR] > 0 && count[t] < cg[o + CG.CAP_BROOD] && cg[o + CG.ADULTS] + count[t] < cg[o + CG.CAP_ADULTS] && this.n + this.bn < this.cfg.maxAnts) { if (this.addBrood(t, STAGE.EGG) >= 0) cg[o + CG.LAY] = C.LAY_EVERY; }
      // A fungus garden pays a seed a cell, if there is a store cell with room for it.
      // It pays for the time its cells were gardens, so a room painted for the last tick before the harvest earns nothing.
      cg[o + CG.GROWN] += this.gardens[t];
      if (this.tick % C.GARDEN_EVERY === C.GARDEN_EVERY - 2) { const due = Math.min(this.gardens[t], Math.floor(cg[o + CG.GROWN] / C.GARDEN_EVERY)); cg[o + CG.GROWN] = 0; let got = 0; for (let j = 0; j < due * this.stat[t].garden; j++) if (this.put(t, FOOD.SUGAR, this.store[t])) got++; if (got) this.event(EVENT.GARDEN, t, got); }
      // A full-grown hill tends its wounded.
      if (this.cfg.tiers && cg[o + CG.TIER] + 1 >= TIERS.heal && this.tick % C.HEAL_EVERY === t) {
        const nw = this.L.nw, max = this.stat[t].hp;
        for (let i = 0; i < this.n; i++) if (this.team[i] === t && this.hp[i] > 0 && this.layer[i] === NEST && this.hp[i] < max[this.caste[i]] && this.owner((this.y[i] >> 8) * nw + (this.x[i] >> 8)) === t) this.hp[i] = Math.min(max[this.caste[i]], this.hp[i] + Math.max(1, max[this.caste[i]] >> 4));
      }
      // Meals: a major eats as three.
      const eat = this.mealInterval();
      if (this.tick % eat === eat - 1) {
        const mouths = cg[o + CG.ADULTS] + 2 * Math.max(0, cg[o + CG.MAJORS] - C.MESS_FEEDS * this.mess[t]), per = this.stat[t].eatPer, need = Math.floor((mouths + per - 1) / per);
        this.take(t, FOOD.SUGAR, need);
      }
      // Starving: after a minute at no sugar the oldest die, one in a hundred every ten seconds.
      if (cg[o + CG.SUGAR] > 0) cg[o + CG.STARVE] = 0;
      else {
        const s = ++cg[o + CG.STARVE] - this.cfg.starveAfter;
        if (s >= 0 && s % C.STARVE_EVERY === 0) {
          let kill = Math.max(1, Math.floor(cg[o + CG.ADULTS] / this.cfg.starveDiv));
          if (cg[o + CG.ADULTS] === 0) { cg[o + CG.QUEEN_HP] = 0; this.starved |= 1 << t; }
          for (let i = 0; i < this.n && kill > 0; i++) if (this.hp[i] > 0 && this.team[i] === t) { this.hurt(i, 255, -1, DEATH.HUNGER); kill--; }
        }
      }
      if (cg[o + CG.RALLY_HOLD] > 0 && --cg[o + CG.RALLY_HOLD] === 0) { cg[o + CG.RALLY_CELL] = -1; this.rallyF[t] = null; }
    }
  }

  /** Give simultaneous births the same colony order as startColony, preserving order within a colony.
   *  Ids and seeded headings belong to slots. The slot order also decides movement, target ties and which
   *  ant gets each seeded bite cooldown. Never move an ant that has already taken a turn. */
  orderSpawns() {
    let start = this.n, ordered = true;
    while (start && this.to[start - 1] === NEWBORN) {
      start--;
      this.to[start] = -1;
      if (start + 1 < this.n && this.team[start] > this.team[start + 1]) ordered = false;
    }
    if (ordered) return;
    const order = Array.from({ length: this.n - start }, (_, k) => start + k);
    order.sort((a, b) => this.team[a] - this.team[b] || a - b);
    for (const field of [this.x, this.y, this.layer, this.team, this.caste, this.hp, this.task, this.carry, this.tr, this.cool, this.press, this.since, this.inv]) {
      field.set(order.map(i => field[i]), start);
    }
  }

  buildBuckets() {
    this.orderSpawns(); // brood that hatched during stepColonies
    this.head.fill(-1); this.occ.fill(0);
    for (let i = this.n - 1; i >= 0; i--) {
      if (this.hp[i] === 0) continue;
      const c = this.cellOf(i);
      this.nextAnt[i] = this.head[c]; this.head[c] = i; this.occ[c] |= 1 << this.team[i];
    }
  }

  /** The nearest living enemy within r cells on her layer, or -1 (ties: the first found in reading order). */
  enemyNear(i, r) {
    const L = this.L, layer = this.layer[i], cx = this.x[i] >> 8, cy = this.y[i] >> 8, mine = 1 << this.team[i];
    let best = -1, bd = 1 << 30;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      const c = cellAt(L, layer, cx + ox, cy + oy);
      if (c < 0 || !(this.occ[c] & ~mine)) continue;
      for (let j = this.head[c]; j >= 0; j = this.nextAnt[j]) {
        if (this.team[j] === this.team[i] || this.hp[j] === 0) continue;
        const d = est(this.x[i] - this.x[j], this.y[i] - this.y[j]);
        if (d < bd) { bd = d; best = j; }
      }
    }
    return best;
  }

  stepAnt(i) {
    if (this.hp[i] === 0) return;
    if (this.since[i] < 0xFFFF) this.since[i]++;
    const t = this.team[i], o = t * CG.SIZE, cg = this.cg, c = this.cellOf(i);
    const tr = this.tr[i], s = tr >= 0 ? t * TRAILS + tr : -1;
    const fighter = FIGHTS[this.caste[i]] || (s >= 0 && this.trKind[s] === KIND.RAID);
    // Fighters go straight at an enemy they can see, unless they carry something home.
    if (fighter && !this.carry[i]) {
      const e = this.enemyNear(i, C.SEE);
      if (e >= 0 && !(cg[o + CG.RECALL] && this.layer[i] === SURFACE)) {
        // Straight at her, unless a stone is in the way: then she walks on by her task and meets her round it.
        const x0 = this.x[i], y0 = this.y[i];
        const reach = this.stat[this.team[i]].reach[this.caste[i]]; // a spitter stops at her own reach and spits from there
        const sees = reach <= 256 || this.sees(i, e); // a stone between them: her spit cannot land, so she goes on round it
        this.steer(i, this.x[e], this.y[e], sees ? reach - 40 : 0);
        if (this.x[i] !== x0 || this.y[i] !== y0 || (sees && est(this.x[e] - x0, this.y[e] - y0) <= reach)) { this.to[i] = -1; this.since[i] = 0; return; }
      }
    }
    if (this.to[i] >= 0 && this.mat[this.to[i]] !== MAT.OPEN) this.to[i] = -1;
    if (this.to[i] < 0 || (this.x[i] === this.tx[i] && this.y[i] === this.ty[i])) {
      const nc = this.decide(i, c, t, o, s);
      if (nc >= 0 && nc !== c && this.link[c] === nc) {
        // Through the door: she is on the other layer at once.
        const L = this.L, nest = nc >= L.nestBase, w = nest ? L.nw : L.sw, k = nest ? nc - L.nestBase : nc;
        this.layer[i] = nest ? NEST : SURFACE; this.x[i] = ((k % w) << 8) + 128; this.y[i] = (Math.floor(k / w) << 8) + 128; this.to[i] = -1;
        return;
      }
      this.aim(i, c, nc < 0 ? c : nc);
    }
    this.walk(i);
  }

  /** Set her target point in cell nc: its centre, moved to the right of her direction of travel so two streams pass. */
  aim(i, c, nc) {
    const L = this.L, nest = nc >= L.nestBase, w = nest ? L.nw : L.sw, k = nest ? nc - L.nestBase : nc, k0 = nest ? c - L.nestBase : c;
    const dx = (k % w) - (k0 % w), dy = Math.floor(k / w) - Math.floor(k0 / w), lane = 30 + (this.id[i] % 5) * 12;
    this.to[i] = nc;
    this.tx[i] = ((k % w) << 8) + 128 - dy * lane; this.ty[i] = (Math.floor(k / w) << 8) + 128 + dx * lane;
  }

  walk(i) { this.steer(i, this.tx[i], this.ty[i], 0); }

  /** Move toward (px, py) at her speed, stopping `keep` short of it and never into a closed cell. */
  steer(i, px, py, keep) {
    const dx = px - this.x[i], dy = py - this.y[i], d = est(dx, dy);
    if (d <= keep) return;
    const sp = Math.min(this.stat[this.team[i]].speed[this.caste[i]], d - keep);
    this.heading[i] = angleOf(dx, dy);
    let nx, ny;
    if (d <= sp) { nx = px; ny = py; } else { nx = this.x[i] + Math.trunc((dx * sp) / d); ny = this.y[i] + Math.trunc((dy * sp) / d); }
    const nc = cellAt(this.L, this.layer[i], nx >> 8, ny >> 8);
    if (nc < 0 || this.mat[nc] !== MAT.OPEN) { this.to[i] = -1; return; }
    this.x[i] = nx; this.y[i] = ny;
  }

  /** Her next cell, by task. Called when she stands on her last target. */
  decide(i, c, t, o, s) {
    // A carrier walks to a cell with room for her load; everyone else to the stores.
    const cg = this.cg, task = this.task[i], load = this.carry[i] & CARRY.KIND, pf = load ? t * 2 + (load === CARRY.PROTEIN ? 1 : 0) : -1, home = pf >= 0 && this.putAny[pf] ? this.putF[pf] : this.homeF[t];
    const recall = cg[o + CG.RECALL] === 1;
    // The queen's reserve (cfg.reserve, a long mission's rule): a hill with almost no worker left outside sends its nurses out,
    // since with nobody to carry meat home there is no brood to nurse.
    if (this.cfg.reserve && task === TASK.NURSE && cg[o + CG.WORKERS] < 4 && !cg[o + CG.RECALL]) { this.task[i] = TASK.REST; return this.assign(i, c, t, o); }
    if (task === TASK.NURSE) return this.mill(i, c, m => m >= this.L.nestBase && this.room[m - this.L.nestBase] === ROOM.NURSERY, 24);
    if (task === TASK.DIG) {
      const F = this.digF[t], L0 = this.L;
      if (!F || recall || F[c] === FAR) { this.task[i] = TASK.REST; return c; }
      if (F[c] > 0) { const m = this.next(F, c); if (m >= L0.nestBase) return m; this.task[i] = TASK.REST; return c; } // a digger never leaves the nest
      // Beside a marked cell: dig it. The last stroke opens it.
      const L = L0;
      for (let d = 0; d < 4; d++) {
        const m = L.nb[c * 4 + d], k = m - L.nestBase;
        if (m < L.nestBase || this.mark[k] !== t + 1) continue;
        this.to[i] = -1;
        // The opening stroke of a room cell costs a seed: earth is carried out on food. The last few seeds are kept for the colony
        // to eat: the cell waits. A plain tunnel costs nothing, and is remembered as bare.
        const plug = this.room[k] === PLUG, cost = plug ? C.PLUG_BREAK : this.room[k] ? this.cfg.digSugar : 0;
        if (plug) { // packed earth: one stroke on it every fifth tick, however many dig
          if (this.tick % C.PLUG_SLOW) return c;
          if (this.plugTick !== this.tick) { this.plugTick = this.tick; this.plugHit.clear(); }
          if (this.plugHit.has(k)) return c; this.plugHit.add(k);
        }
        if (this.digLeft[k] === 1 && cost) { if (cg[o + CG.SUGAR] < cost + C.DIG_KEEP) return c; this.take(t, FOOD.SUGAR, cost); }
        if (--this.digLeft[k] === 0) { this.mat[m] = MAT.OPEN; this.mark[k] = 0; this.bare[k] = !plug && !this.room[k] && this.owner(k) === t ? 1 : 0; if (plug) this.room[k] = 0; this.recount(); this.dirty = true; this.event(EVENT.DUG, t, m);
          if (this.owner(k) !== t) this.event(EVENT.HEARD, this.owner(k), m, t);
          this.lastDug = [t, m]; // if this stroke joins the nests, the rebuild at the end of the tick says whose it was
          // A cache: its loads join the stores (the next rebuild finds them cells; what finds no room spoils).
          if (this.cache[k]) { const v = this.cache[k], slot = o + (v & 1 ? CG.PROTEIN : CG.SUGAR), got = Math.max(0, Math.min(v >> 1, cg[o + CG.CAP_FOOD] - cg[slot])); cg[slot] += got; cg[o + CG.FOUND] += got; this.cache[k] = 0; this.settle(t); this.dirtyStore = true; this.event(EVENT.FOUND, t, m, got * 2 + (v & 1)); } }
        return c;
      }
      this.task[i] = TASK.REST; return c;
    }
    // A raid told to hold while its ants are inside: they turn round and walk back to the trail's end.
    if (this.inv[i] && s >= 0 && this.trLive[s] && this.trMode[s] === MODE.HOLD) this.inv[i] = 0;
    if (this.inv[i]) return this.invade(i, c, t);
    if (task === TASK.OUT) {
      if (s < 0 || !this.trLive[s] || recall) { this.task[i] = TASK.BACK; this.tr[i] = -1; return this.next(home, c); }
      const F = this.trF[s], v = F[c];
      if (v === 0) return this.atEnd(i, c, t, s);
      const m = this.next(F, c);
      if (m < 0) { this.task[i] = TASK.BACK; return this.next(home, c); }
      return m;
    }
    if (task === TASK.BACK) {
      if (home[c] <= 1 && this.layer[i] === NEST) {
        const kind = this.carry[i] & CARRY.KIND;
        if (kind) {
          if (this.carry[i] & CARRY.PRIZE) cg[o + CG.MEAT0]++; // a load of the beast, home
          if (this.carry[i] & CARRY.LOOT) cg[o + CG.HAUL]++; // counted here, at home: a thief who dies on the way hauls nothing
          const food = kind === CARRY.PROTEIN ? FOOD.PROTEIN : FOOD.SUGAR;
          this.carry[i] = 0;
          if (!this.put(t, food, c)) this.event(EVENT.FULL, t, food); // no room in the stores: the load is lost
          else { cg[o + (food === FOOD.PROTEIN ? CG.LOADS_P : CG.LOADS_S)]++; this.event(EVENT.HOME, t, food, this.tr[i]); }
        }
        // Home: she leaves her crew, so a trail's count is of ants at work and the next free ant can take the place.
        if (this.tr[i] >= 0) { this.leave(t * TRAILS + this.tr[i], FIGHTS[this.caste[i]]); this.tr[i] = -1; }
        this.task[i] = FIGHTS[this.caste[i]] ? TASK.GUARD : TASK.REST; this.since[i] = 0;
        return this.assign(i, c, t, o);
      }
      // A carrier who came by a trail walks it back to its start, so a trail is one stream both ways.
      if (s >= 0 && this.trLive[s] && this.layer[i] === SURFACE) { const F = this.trF[s]; if (F[c] < OFF) { const m = this.next(F, c, true); if (m >= 0) return m; } }
      return this.next(home, c);
    }
    if (task === TASK.GUARD) {
      if (recall) { if (home[c] <= 2 && this.layer[i] === NEST) return this.mill(i, c, m => home[m] <= 3, 40); return this.next(home, c); }
      const r = this.assign(i, c, t, o);
      if (this.task[i] !== TASK.GUARD) return r;
      const R = this.rallyF[t];
      if (R) return R[c] > 2 ? this.next(R, c) : this.mill(i, c, m => R[m] <= 3, 12);
      // A guard post keeps a share of the guard inside: one in eight for each of its cells.
      const P = this.postF[t];
      if (P && (this.id[i] & 7) < this.postCells[t].length) return P[c] > 0 ? this.next(P, c) : c;
      const D = this.doorF[t];
      return D[c] > C.GUARD_R || this.layer[i] === NEST ? this.next(D, c) : this.mill(i, c, m => D[m] <= C.GUARD_R && m < this.L.nestBase, 30);
    }
    // REST: by the store, until a trail wants her. A share of the resting answer a rally.
    if (home[c] > 3 || this.layer[i] !== NEST) { const R = this.rallyF[t]; if (R && !recall && (this.id[i] & 3) === 0) return R[c] > 2 ? this.next(R, c) : this.mill(i, c, m => R[m] <= 3, 12); return this.next(home, c); }
    const r = this.assign(i, c, t, o);
    if (this.task[i] !== TASK.REST) return r;
    const R = this.rallyF[t];
    if (R && !recall && (this.id[i] & 3) === 0) return this.next(R, c);
    return this.mill(i, c, m => home[m] <= 3, 40);
  }

  /** Stand, and now and then step to a neighbour cell that passes `ok`. */
  mill(i, c, ok, every) {
    if (below(this.rng, STREAM.ants, every) !== 0) return c;
    const L = this.L, k = below(this.rng, STREAM.ants, 4), m = L.nb[c * 4 + k];
    return m >= 0 && this.mat[m] === MAT.OPEN && ok(m) ? m : c;
  }

  /** Give a free ant at home a trail that is short of its crew (the largest gap first). Returns her next cell. */
  assign(i, c, t, o) {
    if (this.cg[o + CG.RECALL]) return c;
    const major = FIGHTS[this.caste[i]];
    if (!major && this.digF[t] && this.layer[i] === NEST && this.digF[t][c] !== FAR && this.cg[o + CG.DIGGERS] < Math.min(C.DIG_CREW, 2 * this.cg[o + CG.MARKS])) { this.cg[o + CG.DIGGERS]++; this.task[i] = TASK.DIG; this.since[i] = 0; return this.next(this.digF[t], c); }
    let best = -1, gap = 0;
    for (let k = 0; k < TRAILS; k++) {
      const s = t * TRAILS + k;
      if (!this.trLive[s] || this.trDry[s]) continue;
      const g = this.room4(s, major); // none for a soldier on a forage trail, nor for a worker on a raid short of full
      if (g > gap) { gap = g; best = k; }
    }
    if (best < 0) return c;
    this.tr[i] = best; this.crew[t * TRAILS + best]++; if (!major) this.crewW[t * TRAILS + best]++; this.task[i] = TASK.OUT; this.since[i] = 0;
    return this.next(this.trF[t * TRAILS + best], c);
  }

  /** At her trail's end. A forager takes a load; a raider holds, or goes in through an enemy door close by. */
  atEnd(i, c, t, s) {
    const raid = this.trKind[s] === KIND.RAID;
    if (this.room4(s, FIGHTS[this.caste[i]]) < -1) { this.leave(s, FIGHTS[this.caste[i]]); this.tr[i] = -1; this.task[i] = TASK.BACK; return this.next(this.homeF[t], c); }
    if (this.caste[i] === CASTE.WORKER) {
      const p = this.pileNear(c);
      if (p >= 0) {
        this.carry[i] = this.pileKind[p] === FOOD.PROTEIN ? CARRY.PROTEIN : CARRY.SUGAR;
        if (this.pilePrize[p]) this.carry[i] |= CARRY.PRIZE;
        if (--this.pileAmount[p] === 0) { this.event(EVENT.PILE_EMPTY, p); this.pileCell[p] = -1; }
        this.task[i] = TASK.BACK; this.since[i] = 0;
        return c;
      }
    }
    if (raid) {
      if (this.trMode[s] !== MODE.HOLD && this.tick >= this.cfg.truce) for (let e = 0; e < TEAMS; e++) if (e !== t && this.cg[e * CG.SIZE + CG.QUEEN_HP] > 0 && (this.doorF[e][c] <= 4 || (c >= this.L.nestBase && this.owner(c - this.L.nestBase) === e))) { this.inv[i] = 1 + e; return this.invade(i, c, t); }
      return this.mill(i, c, m => this.trF[s] && this.trF[s][m] <= 2, 16);
    }
    if (this.since[i] > C.WAIT_AT_END) { this.task[i] = TASK.BACK; this.tr[i] = -1; return this.next(this.homeF[t], c); }
    return this.mill(i, c, m => this.trF[s][m] <= 1, 8);
  }

  /** Inside an enemy's nest: a worker goes to the store, takes a load and leaves; a major goes for the queen. */
  invade(i, c, t) {
    const e = this.inv[i] - 1, eo = e * CG.SIZE, cg = this.cg, s = this.tr[i] >= 0 ? t * TRAILS + this.tr[i] : -1;
    if (s < 0 || !this.trLive[s] || cg[t * CG.SIZE + CG.RECALL] || cg[eo + CG.QUEEN_HP] <= 0) { this.inv[i] = 0; this.task[i] = TASK.BACK; return this.next(this.homeF[t], c); }
    if (this.caste[i] === CASTE.WORKER || this.trMode[s] === MODE.LOOT) { // a thief: a worker, or a fighter on a raid sent for the store
      // She walks to the nearest cell with anything in it, so a store dug deep is a longer walk past the guard.
      const F = this.lootF[e], L = this.L;
      if (!this.lootAny[e]) { this.inv[i] = 0; this.task[i] = TASK.BACK; return this.next(this.homeF[t], c); }
      if (F[c] <= 1 && this.layer[i] === NEST) {
        let m = F[c] === 0 ? c : -1;
        for (let j = 0; j < 4 && m < 0; j++) { const a = L.nb[c * 4 + j]; if (a >= 0 && F[a] === 0) m = a; }
        const k = m - L.nestBase;
        // Another thief emptied it this tick: she waits a tick for the next nearest cell.
        if (m < 0 || !(this.binS[k] | this.binP[k])) { if (cg[eo + CG.SUGAR] + cg[eo + CG.PROTEIN] > 0) return c; }
        else {
          const kind = this.binP[k] > this.binS[k] ? FOOD.PROTEIN : FOOD.SUGAR, bin = kind === FOOD.PROTEIN ? this.binP : this.binS;
          bin[k]--; cg[eo + (kind === FOOD.PROTEIN ? CG.PROTEIN : CG.SUGAR)]--; this.dirtyStore = true;
          cg[eo + CG.LOST]++; cg[t * CG.SIZE + CG.STOLEN]++; this.carry[i] = (kind === FOOD.PROTEIN ? CARRY.PROTEIN : CARRY.SUGAR) | CARRY.LOOT; this.event(EVENT.STOLEN, e, t, kind + 2 * m);
        }
        this.inv[i] = 0; this.task[i] = TASK.BACK;
        return this.next(this.homeF[t], c);
      }
      const m = this.next(F, c);
      if (m < 0) { this.inv[i] = 0; this.task[i] = TASK.BACK; return this.next(this.homeF[t], c); } // no way to the food
      return m;
    }
    // Where the stores are the goal, the fighters hold the store for the thieves and leave the queen be.
    const Q = this.mission.goals.haul ? this.homeF[e] : this.queenF[e];
    if (Q[c] <= 1) return c;
    const m = this.next(Q, c); return m < 0 ? c : m;
  }

  /** A pile with food within two cells of c, or -1 (the beast's meat first, then the nearest; ties: the lower index). */
  pileNear(c) {
    if (c >= this.L.nestBase) return -1;
    const sw = this.L.sw, x = c % sw, y = Math.floor(c / sw);
    let best = -1, bd = 99;
    for (let p = 0; p < MAX_PILES; p++) {
      if (this.pileAmount[p] <= 0) continue;
      const pc = this.pileCell[p], d = Math.max(Math.abs((pc % sw) - x), Math.abs(Math.floor(pc / sw) - y)), v = this.pilePrize[p] ? d - 8 : d;
      if (d <= 2 && v < bd) { bd = v; best = p; }
    }
    return best;
  }

  /** Add food at a surface cell: to a pile of that kind within a cell, or as a new pile (`apart`: always as a new one). A `prize`, the beast's
   *  meat where the mission counts it, never shares a pile with other meat. */
  drop(c, kind, amount, prize = false, apart = false) {
    const sw = this.L.sw, x = c % sw, y = Math.floor(c / sw);
    let free = -1;
    for (let p = 0; p < MAX_PILES; p++) {
      if (this.pileAmount[p] <= 0) { if (free < 0) free = p; continue; }
      if (apart) continue;
      const pc = this.pileCell[p];
      if (this.pileKind[p] === kind && !this.pilePrize[p] === !prize && Math.abs((pc % sw) - x) <= 1 && Math.abs(Math.floor(pc / sw) - y) <= 1) { this.pileAmount[p] += amount; return p; }
    }
    // An objective food pile takes precedence over the smallest ordinary pile when all slots are in use.
    if (free < 0 && prize) free = this.pileAmount.indexOf(Math.min(...this.pileAmount));
    if (free >= 0) { this.pileCell[free] = c; this.pileKind[free] = kind; this.pileAmount[free] = amount; this.pilePrize[free] = prize ? 1 : 0; }
    return free;
  }

  hurt(i, amount, by, cause = DEATH.FIGHT) {
    const hp = this.hp[i];
    if (hp === 0) return;
    this.hp[i] = hp > amount ? hp - amount : 0;
    if (this.hp[i] === 0) {
      const t = this.team[i];
      this.cg[t * CG.SIZE + CG.DIED]++; this.anyDead = true;
      if (by >= 0) this.cg[by * CG.SIZE + CG.KILLS]++;
      const c = this.cellOf(i);
      this.event(EVENT.DIED, t, c, this.caste[i] | (cause << 4));
      if (by >= 0 && c < this.L.nestBase) this.drop(c, FOOD.PROTEIN, 1); // the dead are food
    }
  }

  /** Bites: an ant whose wait is over bites the nearest enemy she touches. An ant takes at most PRESS bites in each
   *  window of BITE_EVERY ticks: five in the open, two in a tunnel, so numbers win outside and a narrow way holds. */
  fight() {
    const L = this.L, cg = this.cg, n = this.n;
    // Every bite of a tick lands together, and the scan runs forward and back by turns, so neither colony strikes first.
    const dmg = this.dmg ?? (this.dmg = new Uint16Array(this.cfg.maxAnts)), by = this.dmgBy ?? (this.dmgBy = new Uint8Array(this.cfg.maxAnts));
    let any = false;
    const fwd = (this.tick & 1) === 0;
    for (let q = 0; q < n; q++) {
      const i = fwd ? q : n - 1 - q;
      if (this.cool[i]) { this.cool[i]--; continue; }
      if (this.hp[i] === 0) continue;
      const t = this.team[i], mine = 1 << t, layer = this.layer[i], cx = this.x[i] >> 8, cy = this.y[i] >> 8, cap = layer === NEST ? C.PRESS_TUNNEL : C.PRESS_OPEN;
      const reach = this.stat[t].reach[this.caste[i]], far = reach > 256, R = far ? (reach > 768 ? 4 : 3) : 1;
      let target = -1, bd = reach;
      for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
        const cc = cellAt(L, layer, cx + ox, cy + oy);
        if (cc < 0 || !(this.occ[cc] & ~mine)) continue;
        if (far && !this.clear(layer, cx, cy, ox, oy)) continue; // a spit needs a clear line
        for (let j = this.head[cc]; j >= 0; j = this.nextAnt[j]) {
          if (this.team[j] === t || this.hp[j] === 0 || (!far && this.press[j] >= cap)) continue;
          const d = est(this.x[i] - this.x[j], this.y[i] - this.y[j]);
          if (d < bd) { bd = d; target = j; }
        }
      }
      if (target >= 0) { if (!far) this.press[target]++; dmg[target] += this.stat[t].bite[this.caste[i]]; by[target] = t; any = true; this.cool[i] = C.BITE_EVERY - 1 + below(this.rng, STREAM.ants, 3); continue; }
      // No ant to bite: a visitor in the nest, if she is beside it.
      if (layer === NEST && this.cfg.pest) {
        let hit = false;
        for (let u = 0; u < TEAMS && !hit; u++) {
          const po = u * 8, pc = this.pest[po + 1]; if (this.pest[po] <= 0 || pc < 0 || this.pest[po + 4] >= this.cfg.pest.press) continue;
          const k = pc - L.nestBase, px = ((k % L.nw) << 8) + 128, py = (Math.floor(k / L.nw) << 8) + 128;
          if (est(this.x[i] - px, this.y[i] - py) > reach + 128) continue;
          const d = Math.min(this.pest[po], this.stat[t].bite[this.caste[i]]);
          this.pest[po] -= d; this.pest[po + 4]++; this.cool[i] = C.BITE_EVERY - 1 + below(this.rng, STREAM.ants, 3); hit = true;
          if (this.pest[po] === 0) this.pestDies(u, t);
        }
        if (hit) continue;
      }
      // No ant to bite: the beast, if she is beside it. Its body takes more bites in a window than an ant's.
      if (layer !== NEST && this.beast[0] > 0 && this.beast[2] < this.mission.beast.press) {
        const bc = this.beast[1], bx = ((bc % L.sw) << 8) + 128 - 128 * this.half(bc), byy = (Math.floor(bc / L.sw) << 8) + 128;
        if (est(this.x[i] - bx, this.y[i] - byy) <= reach + this.mission.beast.girth) {
          const d = Math.min(this.beast[0], this.stat[t].bite[this.caste[i]]);
          this.beast[0] -= d; this.beast[2]++; cg[t * CG.SIZE + CG.HARM] += d; this.cool[i] = C.BITE_EVERY - 1 + below(this.rng, STREAM.ants, 3);
          if (this.beast[0] === 0) this.beastFalls();
          continue;
        }
      }
      // No ant to bite: an enemy queen within a cell.
      if (layer === NEST && !this.holds(i, t)) for (let e = 0; e < TEAMS; e++) {
        if (e === t || cg[e * CG.SIZE + CG.QUEEN_HP] <= 0 || this.queenF[e][this.cellOf(i)] > 1 || this.tick < this.cfg.truce) continue; // before a mission's noon (cfg.truce) no queen can be harmed
        const hp = (cg[e * CG.SIZE + CG.QUEEN_HP] = Math.max(0, cg[e * CG.SIZE + CG.QUEEN_HP] - this.stat[t].bite[this.caste[i]]));
        this.cool[i] = C.BITE_EVERY; this.event(EVENT.QUEEN_HIT, e, hp); break;
      }
    }
    if (any) for (let i = 0; i < n; i++) if (dmg[i]) { if (this.hp[i] > 0) this.hurt(i, dmg[i], by[i]); dmg[i] = 0; }
  }

  /** Is she on a raid that was told to hold? Such an ant fights what comes to her and leaves the queen be. */
  holds(i, t) { const s = t * TRAILS + this.tr[i]; return this.tr[i] >= 0 && this.trKind[s] === KIND.RAID && this.trMode[s] === MODE.HOLD; }

  /** The beast bites the ants nearest it, of either colony: `hits` of them within `range` cells, `bite` each. */
  beastBites() {
    const B = this.mission.beast, L = this.L, bc = this.beast[1], cx = bc % L.sw, cy = Math.floor(bc / L.sw), half = this.half(bc), bx = (cx << 8) + 128 - 128 * half, by = (cy << 8) + 128, R = B.range;
    const near = [], d = j => est(this.x[j] - bx, this.y[j] - by);
    for (let oy = -R; oy <= R; oy++) for (let ox = -R - half; ox <= R; ox++) {
      const cc = cellAt(L, SURFACE, cx + ox, cy + oy); if (cc < 0) continue;
      for (let j = this.head[cc]; j >= 0; j = this.nextAnt[j]) if (this.hp[j] > 0 && d(j) <= R * 256 + 128) near.push(j);
    }
    if (!near.length) return;
    near.sort((a, b) => d(a) - d(b) || this.id[a] - this.id[b]);
    const n = Math.min(B.hits, near.length);
    for (let k = 0; k < n; k++) this.hurt(near[k], B.bite, -1, DEATH.BEAST);
    this.event(EVENT.BEAST_BIT, bc, n, this.beast[0]);
  }

  /** A nest's visitors (cfg.pest). Each comes in at a colony's door at the ticks in `at`, walks to the nearest cell with
   *  food in it, and eats there: a seed every `every` ticks until it has had `fill`. Then it walks out. It goes no more
   *  than `reach` steps from the door: with nothing to eat that near, it turns round. It bites one ant beside it
   *  every `biteEvery` ticks. Killed in the nest, it is `meat` loads of meat in that colony's stores. */
  stepPests() {
    const P = this.cfg.pest, L = this.L, cg = this.cg;
    for (let t = 0; t < TEAMS; t++) {
      const po = t * 8, D = this.doorF[t], under = this.link[this.door[t]];
      if (this.pest[po] <= 0) {
        if (cg[t * CG.SIZE + CG.QUEEN_HP] <= 0 || under < 0) continue;
        if (P.at.includes(this.tick + P.warn)) this.event(EVENT.PEST, t, PEST.NEAR, P.warn);
        if (!P.at.includes(this.tick)) continue;
        this.pest[po] = P.hp; this.pest[po + 1] = under; this.pest[po + 2] = 0; this.pest[po + 3] = 1;
        this.pest[po + 7]++; this.event(EVENT.PEST, t, PEST.CAME, P.hp);
        continue;
      }
      let c = this.pest[po + 1];
      if (this.tick % P.biteEvery === 0) {
        const k = c - L.nestBase, cx = k % L.nw, cy = Math.floor(k / L.nw), px = (cx << 8) + 128, py = (cy << 8) + 128;
        let best = -1, bd = 400;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const cc = cellAt(L, NEST, cx + ox, cy + oy); if (cc < 0) continue;
          for (let j = this.head[cc]; j >= 0; j = this.nextAnt[j]) { if (this.hp[j] === 0) continue; const d = est(this.x[j] - px, this.y[j] - py); if (d < bd || (d === bd && best >= 0 && this.id[j] < this.id[best])) { bd = d; best = j; } }
        }
        if (best >= 0) this.hurt(best, P.bite, -1, DEATH.WEEVIL);
      }
      const F = this.lootF[t], going = this.pest[po + 3] === 1;
      if (going && this.lootAny[t] && F[c] === 0) { // at the food: it eats
        if (this.tick % P.every === 0) {
          const k = c - L.nestBase, kind = this.binP[k] > this.binS[k] ? FOOD.PROTEIN : FOOD.SUGAR, bin = kind === FOOD.PROTEIN ? this.binP : this.binS;
          if (bin[k] > 0) { bin[k]--; cg[t * CG.SIZE + (kind === FOOD.PROTEIN ? CG.PROTEIN : CG.SUGAR)]--; cg[t * CG.SIZE + CG.LOST]++; this.dirtyStore = true; this.pest[po + 5]++; this.event(EVENT.PEST, t, PEST.ATE, ++this.pest[po + 2]); }
          if (this.pest[po + 2] >= P.fill) this.pest[po + 3] = 2;
        }
        continue;
      }
      if (this.tick % P.step) continue;
      const W = going ? F : D; let m = -1, best = going && !this.lootAny[t] ? -1 : W[c];
      if (best >= 0) for (let j = 0; j < 4; j++) { const a = L.nb[c * 4 + j]; if (a >= L.nestBase && this.mat[a] === MAT.OPEN && W[a] < best) { best = W[a]; m = a; } }
      if (going && (m < 0 || D[m] > P.reach)) { this.pest[po + 3] = 2; continue; } // nothing to eat this near the door
      if (!going && (m < 0 || c === under)) { this.event(EVENT.PEST, t, PEST.LEFT, this.pest[po + 2]); this.pest[po] = 0; this.pest[po + 1] = -1; this.pest[po + 3] = 0; continue; }
      this.pest[po + 1] = m;
    }
  }

  /** Colony t's visitor is dead, killed by colony `by`: meat in the stores of the colony whose nest it lies in. */
  pestDies(t, by) {
    const po = t * 8, c = this.pest[po + 1];
    for (let k = 0; k < this.cfg.pest.meat; k++) if (!this.put(t, FOOD.PROTEIN, c)) break;
    this.event(EVENT.PEST, t, PEST.DIED, by);
    this.pest[po + 1] = -1; this.pest[po + 3] = 0; this.pest[po + 6]++;
  }

  /** Windfalls (cfg.falls): food that keeps arriving, so a long mission is not over when the first piles are carried
   *  home. Fall n lands at tick from + n * every, and is told `warn` ticks before. Two falls in three land as a pair,
   *  one on each colony's own ground at mirrored cells; the third lands once, on the middle line, and is larger.
   *  Where and what follow from n and the seed alone, so nothing here is kept in a save. */
  windfall(fl) {
    const M = MAPS[this.mission.map], at = this.tick + 1 - fl.from, sw = this.L.sw;
    if (!M || !M.falls || at + fl.warn < 0) return;
    const landed = at >= 0 && at % fl.every === 0, told = (at + fl.warn) % fl.every === 0;
    if (!landed && !told) return;
    const n = landed ? at / fl.every : (at + fl.warn) / fl.every, seed = this.cfg.seed >>> 0;
    const mid = n % 3 === 2 && M.fallsMid && M.fallsMid.length, kind = mid || (((n / 3) | 0) + (n % 3) + seed) & 1 ? FOOD.PROTEIN : FOOD.SUGAR; // the fords get meat: it is what a hill runs short of
    const cells = [];
    if (mid) { const f = M.fallsMid[(((n / 3) | 0) + seed) % M.fallsMid.length]; cells.push(this.openNear((sw >> 1) + f[0], f[1])); }
    else { const f = M.falls[(n * 3 + seed) % M.falls.length], c = this.openNear(f[0], f[1]); cells.push(c, c < 0 ? -1 : c - (c % sw) + (sw - 1 - (c % sw))); }
    for (const c of cells) {
      if (c < 0 || this.mat[c] !== MAT.OPEN) continue;
      const amount = mid ? fl.mid : fl.amount;
      if (landed) this.drop(c, kind, amount);
      this.event(EVENT.FALL, c, kind, landed ? amount : 0);
    }
  }

  /** The open surface cell nearest (x, y), looking a little way round it, or -1. */
  openNear(x, y) {
    const sw = this.L.sw, sh = this.L.sh;
    for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const cx = x + dx, cy = y + dy; if (cx < 1 || cy < 1 || cx >= sw - 1 || cy >= sh - 1) continue;
      if (this.mat[cy * sw + cx] === MAT.OPEN) return cy * sw + cx;
    }
    return -1;
  }

  /** The beast is dead: its body is meat where it fell, and where the mission says so the colony that did it more harm wins. */
  beastFalls() {
    const cg = this.cg, B = this.mission.beast;
    const score = t => cg[t * CG.SIZE + CG.HARM] * 4096 + cg[t * CG.SIZE + CG.ADULTS]; // equal harm: the larger hill, as at dusk
    let best = 0; for (let t = 1; t < TEAMS; t++) if (score(t) > score(best)) best = t;
    const half = this.half(this.beast[1]), prize = !!this.mission.goals.carry; // on the middle line: half its meat to either side
    if (half) this.drop(this.beast[1] - 1, FOOD.PROTEIN, B.meat >> 1, prize, true);
    this.drop(this.beast[1], FOOD.PROTEIN, half ? B.meat - (B.meat >> 1) : B.meat, prize, !!half);
    this.event(EVENT.BEAST_DEAD, this.beast[1], best);
    // Where the mission says `carry`, the fall ends nothing: the body is the prize, and the hill that hurt it more starts `lead` loads ahead.
    if (this.mission.goals.carry) { for (let t = 0; t < TEAMS; t++) cg[t * CG.SIZE + CG.MEAT0] = t === best ? this.mission.goals.lead | 0 : 0; return; }
    if (this.mission.goals.beast && !this.result && cg[best * CG.SIZE + CG.QUEEN_HP] > 0) { this.result = 1 + best; this.why = REASON.BEAST; this.event(EVENT.RESULT, best, REASON.BEAST); }
  }

  /** No clay or stone on the straight line from a cell to the cell (ox, oy) away. */
  clear(layer, cx, cy, ox, oy) {
    const n = Math.max(Math.abs(ox), Math.abs(oy));
    for (let k = 1; k < n; k++) { const c = cellAt(this.L, layer, cx + Math.round(ox * k / n), cy + Math.round(oy * k / n)); if (c < 0 || this.mat[c] === MAT.CLAY || this.mat[c] === MAT.STONE) return false; }
    return true;
  }

  /** Has ant i a clear line to ant j, on the same layer? The rule her spit goes by. */
  sees(i, j) { const x = this.x[i] >> 8, y = this.y[i] >> 8; return this.clear(this.layer[i], x, y, (this.x[j] >> 8) - x, (this.y[j] >> 8) - y); }

  removeDead() {
    const keys = ['x', 'y', 'layer', 'heading', 'team', 'caste', 'hp', 'task', 'carry', 'tr', 'cool', 'press', 'to', 'tx', 'ty', 'since', 'inv', 'id'];
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.hp[i] === 0) continue;
      if (w !== i) for (const k of keys) this[k][w] = this[k][i];
      w++;
    }
    this.n = w; this.anyDead = false;
  }

  /** A forage trail is dry when no food lies within two cells of its end; its crew is released until food appears. */
  checkTrails() {
    for (let s = 0; s < TEAMS * TRAILS; s++) {
      if (!this.trLive[s] || this.trKind[s] !== KIND.FORAGE) continue;
      const dry = this.pileNear(this.trPath[s * PATH_MAX + this.trLen[s] - 1]) < 0 ? 1 : 0;
      if (dry && !this.trDry[s]) this.event(EVENT.DRY, Math.floor(s / TRAILS), s % TRAILS);
      this.trDry[s] = dry;
    }
  }

  /** The field is an even number of cells wide, so its middle line runs between two cells. A thing standing on that line (a
   *  site, the beast) is kept as the right-hand cell of the two and is as far from either door: `half` is 1 for such a cell,
   *  and `ownCell` is the cell of the two on colony t's side, where her trail to it ends. */
  half(c) { return c % this.L.sw === this.L.sw >> 1 ? 1 : 0; }
  ownCell(t, c) { return this.half(c) && this.door[t] % this.L.sw < this.L.sw >> 1 ? c - 1 : c; }

  /** Once a second: a site is held by the colony with at least SITE_MIN ants within SITE_R cells of it and more than the
   *  other; a holder keeps it while she has any ant there and is not outnumbered. A held site pays its holder a point. */
  paySites() {
    const L = this.L, sw = L.sw, S = this.sites.length, count = new Int32Array(S * TEAMS);
    for (let i = 0; i < this.n; i++) {
      if (this.hp[i] === 0 || this.layer[i] !== 0) continue;
      const x = this.x[i] >> 8, y = this.y[i] >> 8;
      for (let k = 0; k < S; k++) { const c = this.sites[k], cx = c % sw; if (x <= cx + C.SITE_R && x >= cx - C.SITE_R - this.half(c) && Math.abs(y - Math.floor(c / sw)) <= C.SITE_R) count[k * TEAMS + this.team[i]]++; }
    }
    for (let k = 0; k < S; k++) {
      let best = -1, most = 0, tie = false;
      for (let t = 0; t < TEAMS; t++) { const v = count[k * TEAMS + t]; if (v > most) { most = v; best = t; tie = false; } else if (v === most && v > 0) tie = true; }
      const was = this.siteHold[k];
      let now = was;
      if (!tie && most >= C.SITE_MIN) now = best; else if (was >= 0 && (count[k * TEAMS + was] === 0 || (!tie && best !== was))) now = -1;
      if (now !== was) { this.siteHold[k] = now; this.event(EVENT.SITE, k, now, was); }
      if (now >= 0) this.cg[now * CG.SIZE + CG.POINTS]++;
    }
  }

  /** The frost: every pile outside is gone. Trails to them run dry at the next check. */
  frost() {
    for (let p = 0; p < MAX_PILES; p++) if (this.pileAmount[p] > 0) { this.pileAmount[p] = 0; this.pileCell[p] = -1; }
    this.event(EVENT.FROST);
  }

  /** The beast is dead on this map. */
  get fallen() { return this.beast[1] >= 0 && this.beast[0] === 0; }
  /** Loads of meat colony t has carried home since the beast fell, with its head start. */
  carried(t) { return this.fallen ? this.cg[t * CG.SIZE + CG.MEAT0] : 0; }

  /** The mission: a colony whose queen dies loses at once; at dusk the colony with more adults wins (a tie goes to team 0). */
  judge() {
    if (this.result) return;
    const cg = this.cg;
    let alive = 0, last = -1;
    for (let t = 0; t < TEAMS; t++) if (cg[t * CG.SIZE + CG.QUEEN_HP] > 0) { alive++; last = t; }
    if (this.mission.goals.queen && alive <= 1) {
      // Both in one tick: a draw. Hunger is the reason only if no queen was killed: a queen who starves is nobody's kill.
      const dead = ((1 << TEAMS) - 1) & ~(alive ? 1 << last : 0);
      this.result = alive ? 1 + last : DRAW; this.why = (this.starved & dead) === dead ? REASON.STARVED : REASON.QUEEN;
      this.event(EVENT.RESULT, alive ? last : -1, this.why); return;
    }
    const goal = this.mission.goals.points | 0;
    if (goal) for (let t = 0; t < TEAMS; t++) if (cg[t * CG.SIZE + CG.POINTS] >= goal) { this.result = 1 + t; this.why = REASON.POINTS; this.event(EVENT.RESULT, t, REASON.POINTS); return; }
    const carry = this.mission.goals.carry | 0;
    if (carry && this.fallen) for (let t = 0; t < TEAMS; t++) if (this.carried(t) >= carry && this.carried(t) > this.carried(1 - t)) { this.result = 1 + t; this.why = REASON.BEAST; this.event(EVENT.RESULT, t, REASON.BEAST); return; }
    const haul = this.mission.goals.haul | 0;
    if (haul) for (let t = 0; t < TEAMS; t++) if (cg[t * CG.SIZE + CG.HAUL] >= haul) { this.result = 1 + t; this.why = REASON.HAUL; this.event(EVENT.RESULT, t, REASON.HAUL); return; }
    if (this.mission.goals.dusk && this.cfg.duskTick > 0 && this.tick + 1 >= this.cfg.duskTick) {
      this.census(); // count this tick's births and deaths before the dusk score
      // Dusk: more points where the mission counts them, else (and on a tie of points) more adults.
      const d = this.mission.goals.dusk, score = t => (d === 'points' ? cg[t * CG.SIZE + CG.POINTS] : d === 'haul' ? cg[t * CG.SIZE + CG.HAUL] : d === 'harm' ? (this.fallen && this.mission.goals.carry ? 4096 * (64 + this.carried(t)) : cg[t * CG.SIZE + CG.HARM]) : 0) * 100000 + cg[t * CG.SIZE + CG.ADULTS];
      let best = 0;
      for (let t = 1; t < TEAMS; t++) if (score(t) > score(best)) best = t;
      if (d === 'holder') best = 1; // a siege: the colony under attack (team 1) wins by lasting until dusk
      this.result = 1 + best; this.why = REASON.DUSK; this.event(EVENT.RESULT, best, REASON.DUSK);
    }
  }

  /** Which of the mission's deeds colony t has done, one boolean each. A deed row asks for any of: won (it won), why (a
   *  REASON name: how the mission ended), by (it ended by this tick), min and max (CG names and bounds on its counts).
   *  A `min` alone is done the moment the count is reached; everything else is judged when the mission ends. */
  deeds(t) {
    const cg = this.cg, o = t * CG.SIZE;
    return (this.mission.deeds || []).map(d => {
      if ((d.won || d.why || d.by || d.max) && !this.result) return false;
      if (d.won && this.result !== 1 + t) return false;
      if (d.why && REASON[d.why] !== this.why) return false;
      if (d.by && this.tick > d.by) return false;
      for (const k in d.min || {}) if (cg[o + CG[k]] < d.min[k]) return false;
      for (const k in d.max || {}) if (cg[o + CG[k]] > d.max[k]) return false;
      return true;
    });
  }

  // ---- Hash and save ----

  stateArrays() {
    const n = this.n, b = this.bn;
    return [
      ['mat', this.mat], ['room', this.room], ['binS', this.binS], ['binP', this.binP], ['cache', this.cache], ['mark', this.mark], ['digLeft', this.digLeft], ['bare', this.bare], ['cg', this.cg], ['rng', this.rng], ['pileCell', this.pileCell], ['pileAmount', this.pileAmount], ['pileKind', this.pileKind], ['pilePrize', this.pilePrize], ['siteHold', this.siteHold], ['beast', this.beast], ['pest', this.pest], ['side', this.side],
      ...['x', 'y', 'layer', 'heading', 'team', 'caste', 'hp', 'task', 'carry', 'tr', 'cool', 'press', 'to', 'tx', 'ty', 'since', 'inv', 'id'].map(k => [k, this[k], n]),
      ...['bTeam', 'bStage', 'bAge', 'bFed', 'bHunger', 'bCell', 'bMajor'].map(k => [k, this[k], b]),
      ['trLive', this.trLive], ['trKind', this.trKind], ['trLevel', this.trLevel], ['trDry', this.trDry], ['trMode', this.trMode], ['trLen', this.trLen], ['trSeq', this.trSeq], ['trPath', this.trPath],
    ];
  }

  hash() {
    let h = hashInt(0x9747B28C, this.tick);
    h = hashInt(h, this.n); h = hashInt(h, this.bn); h = hashInt(h, this.result); h = hashInt(h, this.nextId);
    for (const [, a, len] of this.stateArrays()) h = hashArray(h, a, len ?? a.length);
    return finish(h);
  }

  /** A sim checkpoint, independent of the page's campaign saves. */
  save() {
    const out = { v: WAR_VERSION, cfg: { ...this.cfg }, tick: this.tick, n: this.n, bn: this.bn, result: this.result, why: this.why, nextId: this.nextId, a: {} };
    for (const [k, a, len] of this.stateArrays()) out.a[k] = a.slice(0, len ?? a.length);
    if (this.queue.length) out.queue = structuredClone(this.queue);
    return out;
  }

  static load(s) {
    if (s.v !== WAR_VERSION) throw new Error(`save is version ${s.v}, this sim is ${WAR_VERSION}`);
    const sim = new Sim({ ...s.cfg, restoring: true });
    delete sim.cfg.restoring;
    generate(sim, true); // the fixed layout (doors, stores, rooms); the terrain itself comes from the save
    sim.tick = s.tick; sim.n = s.n; sim.bn = s.bn; sim.result = s.result; sim.why = s.why | 0; sim.nextId = s.nextId;
    // Plain JSON encodes typed arrays as integer-keyed objects without a length.
    for (const [k, a] of Object.entries(s.a)) sim[k].set(a.length === undefined ? Object.values(a) : a);
    for (const order of s.queue ?? []) sim.order(order);
    for (let t = 0; t < TEAMS; t++) if (sim.side[t] >= 0) { const up = sim.side[t], dn = sim.L.nestBase + (up % sim.L.sw); sim.link[up] = dn; sim.link[dn] = up; }
    for (let t = 0; t < TEAMS; t++) sim.restat(t);
    sim.recount(); sim.rebuildFields();
    return sim;
  }
}
