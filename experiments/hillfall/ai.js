// Hillfall AI: plays through sim.cmd() only, the same orders a player gives. It sees the whole map.
import { HZ, C, UNITS, POWERS } from './sim.js';

export const PERSONAS = {
  rusher:  { workers: 5,  tierAt: 240, mix: { soldier: 5, spitter: 2, beetle: 1, wasp: 1 }, first: 5,  grow: 3, opener: 'raid' },
  hoarder: { workers: 10, tierAt: 70,  mix: { soldier: 2, spitter: 3, beetle: 3, wasp: 1 }, first: 12, grow: 5, opener: 'harvest' },
  skyward: { workers: 7,  tierAt: 60,  mix: { soldier: 2, spitter: 2, beetle: 1, wasp: 5 }, first: 7,  grow: 4, opener: 'wings' },
  warden:  { workers: 8,  tierAt: 110, mix: { soldier: 3, spitter: 4, beetle: 2, wasp: 1 }, first: 9,  grow: 4, opener: 'harvest' },
};
export const PERSONA_IDS = Object.keys(PERSONAS);
export const LEVELS = {
  easy:   { think: 3.0, income: 0.8, powers: false, micro: false, greed: 0.7 },
  normal: { think: 1.5, income: 1.0, powers: true,  micro: false, greed: 1 },
  hard:   { think: 0.7, income: 1.15, powers: true, micro: true,  greed: 1 },
};

export class AI {
  constructor(sim, team, persona = 'warden', level = 'normal') {
    this.sim = sim; this.team = team; this.p = PERSONAS[persona] ?? PERSONAS.warden; this.persona = persona; this.l = LEVELS[level] ?? LEVELS.normal;
    this.next = 1; this.need = this.p.first; this.mode = 'gather'; this.launched = 0; this.goal = null; this.rot = team * 3;
  }
  step() {
    const sim = this.sim; if (sim.over || sim.tick < this.next) return;
    this.next = sim.tick + Math.round(this.l.think * HZ) + (sim.tick % 3);
    const me = sim.teams[this.team], hill = sim.hills[this.team], foe = sim.hills[1 - this.team]; if (!hill) return;
    if (!me.opener) { sim.cmd({ t: 'opener', team: this.team, kind: this.p.opener }); return; }
    const mine = [], army = [], enemies = [], count = { worker: 0, soldier: 0, spitter: 0, beetle: 0, wasp: 0, gnat: 0 }, foeCount = { worker: 0, soldier: 0, spitter: 0, beetle: 0, wasp: 0, gnat: 0 };
    for (const u of sim.units) { if (u.team === this.team) { mine.push(u); count[u.kind]++; if (u.kind !== 'worker' && u.kind !== 'gnat') army.push(u); } else { enemies.push(u); foeCount[u.kind]++; } }
    for (const k of me.queue) count[k]++; if (me.building) count[me.building.kind]++;

    // spend: workers first up to the persona's number, then tier, then the army mix bent toward what beats the enemy
    const secs = sim.tick / HZ;
    for (;;) {
      const wantWorkers = Math.min(this.p.workers, 4 + Math.floor(secs / 25) + 1);
      let kind = null;
      if (count.worker < wantWorkers && count.worker <= (army.length + 2) * 2) kind = 'worker';
      else if (me.tier < 2 && me.tierLeft === 0 && secs >= this.p.tierAt * this.l.greed) { if (me.food >= C.tierCost) sim.cmd({ t: 'tier', team: this.team }); break; }
      else {
        const w = { ...this.p.mix };
        w.spitter += foeCount.wasp * 1.5 + foeCount.beetle * 0.8; w.wasp += foeCount.beetle * 1.2 - foeCount.spitter * 0.6; w.soldier += foeCount.spitter * 0.8; w.beetle += foeCount.soldier * 0.3;
        let best = -1e9;
        for (const k of ['soldier', 'spitter', 'beetle', 'wasp']) {
          if (sim.stat(k).tier > me.tier) continue;
          const have = count[k] * UNITS[k].pop, score = Math.max(0.2, w[k]) / (have + 1);
          if (score > best) { best = score; kind = k; }
        }
      }
      if (!kind) break;
      const s = sim.stat(kind);
      if (me.food < s.cost || me.queue.length >= 3 || sim.popOf(this.team) + s.pop > sim.popCap(this.team)) break;
      sim.cmd({ t: 'train', team: this.team, kind });
      break;
    }

    // threats at home or at a stump we own come first
    let threat = null, td = 1e9;
    const posts = [hill, ...sim.stumps.filter(s => s.owner === this.team)];
    for (const e of enemies) for (const p of posts) { const d = (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y); if (d < 13 * 13 && d < td) { td = d; threat = e; } }
    const ids = army.map(u => u.id);
    const strength = army.reduce((a, u) => a + UNITS[u.kind].pop, 0);
    if (sim.honey) {
      // The main group defends the carrier. Send spare troops to the flank
      // between runs. A real attack at home can draw the escorts away.
      const d = sim.honey, carrier = sim.byId.get(d.carrier);
      const atHome = threat && (hill.x - threat.x) ** 2 + (hill.y - threat.y) ** 2 < 13 ** 2;
      const spare = army.filter(u => u !== carrier);
      if (army.some(u => u.state !== 'escort')) sim.cmd({ t: 'escort', team: this.team });
      if (atHome && spare.length) {
        sim.cmd({ t: 'amove', team: this.team, ids: spare.slice(0, 4).map(u => u.id), x: threat.x, y: threat.y });
      } else if (spare.length >= 4 && (d.ready > sim.tick || this.persona === 'warden')) {
        const scout = spare[0];
        const distance = p => (scout.x - p.x) ** 2 + (scout.y - p.y) ** 2;
        const st = sim.stumps.filter(s => s.owner !== this.team).sort((a, b) => distance(a) - distance(b))[0];
        if (st) sim.cmd({ t: 'amove', team: this.team, ids: [scout.id], x: st.x, y: st.y });
      } else if (strength >= 14 && this.persona === 'rusher') {
        sim.cmd({ t: 'amove', team: this.team, ids: spare.slice(0, 6).map(u => u.id), x: foe.x, y: foe.y });
      }
    } else if (threat && army.length) {
      const near = army.filter(u => (u.x - threat.x) * (u.x - threat.x) + (u.y - threat.y) * (u.y - threat.y) < 45 * 45 || this.mode !== 'attack').map(u => u.id);
      if (near.length) sim.cmd({ t: 'amove', team: this.team, ids: near, x: threat.x, y: threat.y });
      if (this.mode !== 'attack') this.mode = 'defend';
    } else if (this.mode === 'defend') { this.mode = 'gather'; if (ids.length) sim.cmd({ t: 'amove', team: this.team, ids, x: me.rally.x, y: me.rally.y }); }

    if (!sim.honey && this.mode === 'gather' && !threat) {
      // take the nearest stump that is not ours as soon as a few fighters exist
      if (strength >= 3) {
        let best = null, bd = 1e9;
        for (const s of sim.stumps) { if (s.owner === this.team) continue; const d = Math.sqrt((s.x - hill.x) * (s.x - hill.x) + (s.y - hill.y) * (s.y - hill.y)) * (s.owner < 0 ? 1 : 1.5); if (d < bd) { bd = d; best = s; } }
        const far = best && foe ? Math.sqrt((best.x - foe.x) * (best.x - foe.x) + (best.y - foe.y) * (best.y - foe.y)) : 99;
        if (best && (far > 22 || strength >= this.need)) { if (ids.length) sim.cmd({ t: 'amove', team: this.team, ids, x: best.x, y: best.y }); }
      }
      if (strength >= this.need || sim.popOf(this.team) >= sim.popCap(this.team) - 2) { this.mode = 'attack'; this.launched = strength; this.goal = null; }
    }
    if (this.mode === 'attack') {
      if (strength < Math.max(2, this.launched * 0.35)) { this.mode = 'gather'; this.need = Math.min(40, this.need + this.p.grow); if (ids.length) sim.cmd({ t: 'move', team: this.team, ids, x: me.rally.x, y: me.rally.y }); }
      else if (!threat || strength > this.launched * 0.8) {
        // enemy stumps on the way first, then the hill
        let goal = null, gd = 1e9, cx = 0, cy = 0; for (const u of army) { cx += u.x; cy += u.y; } cx /= army.length || 1; cy /= army.length || 1;
        for (const s of sim.stumps) { if (s.owner !== 1 - this.team) continue; const d = (s.x - cx) * (s.x - cx) + (s.y - cy) * (s.y - cy); if (d < gd) { gd = d; goal = s; } }
        if (foe && (strength >= 14 || secs > 400)) { const d = (foe.x - cx) * (foe.x - cx) + (foe.y - cy) * (foe.y - cy); if (!goal || d < gd * 1.2 || secs > 420) goal = foe; }
        if (!goal) { let nd = 1e9; for (const s of sim.stumps) { if (s.owner === this.team) continue; const d = (s.x - cx) * (s.x - cx) + (s.y - cy) * (s.y - cy); if (d < nd) { nd = d; goal = s; } } if (!goal) goal = { x: sim.W / 2, y: sim.H / 2 }; }
        if (goal) {
          // regroup: stragglers catch up before the push goes in
          let spread = 0; for (const u of army) spread = Math.max(spread, (u.x - cx) * (u.x - cx) + (u.y - cy) * (u.y - cy));
          if (spread > 16 * 16 && (goal.x - cx) * (goal.x - cx) + (goal.y - cy) * (goal.y - cy) > 20 * 20) sim.cmd({ t: 'amove', team: this.team, ids, x: cx, y: cy });
          else sim.cmd({ t: 'amove', team: this.team, ids, x: goal.x, y: goal.y });
        }
      }
    }

    // hard AI pulls badly hurt units out of a fight
    if (this.l.micro) for (const u of army) if (u.hp < u.maxHp * 0.25 && u.kind !== 'beetle' && sim.tick - u.lastHit < HZ) sim.cmd({ t: 'move', team: this.team, ids: [u.id], x: hill.x, y: hill.y });

    if (this.l.powers) {
      // frenzy into a real fight, mend a hurt group, gnats onto the enemy's workers
      const fight = (x, y, r) => { let a = 0, b = 0, hurt = 0; for (const u of sim.units) { const d = (u.x - x) * (u.x - x) + (u.y - y) * (u.y - y); if (d > r * r) continue; if (u.team === this.team) { a++; if (u.hp < u.maxHp * 0.5) hurt++; } else b++; } return { a, b, hurt }; };
      const carrier = sim.byId.get(sim.honey?.carrier);
      if (army.length) {
        const lead = carrier ?? army[(this.rot++) % army.length], f = fight(lead.x, lead.y, POWERS.frenzy.r);
        const hauling = carrier?.team === this.team;
        if (me.power.frenzy <= 0 && (hauling || (f.a >= 3 && f.b >= 2))) sim.cmd({ t: 'power', team: this.team, kind: 'frenzy', x: lead.x, y: lead.y });
        else if (me.power.mend <= 0 && (f.hurt >= 3 || (hauling && carrier.hp < carrier.maxHp * 0.55))) sim.cmd({ t: 'power', team: this.team, kind: 'mend', x: lead.x, y: lead.y });
      }
      if (me.power.gnats <= 0) {
        const w = enemies.find(u => u.kind === 'worker' && (!foe || (u.x - foe.x) * (u.x - foe.x) + (u.y - foe.y) * (u.y - foe.y) > 10 * 10));
        const anchor = sim.honey ? (carrier && carrier.team !== this.team ? carrier : threat) : threat ?? w;
        if (anchor) sim.cmd({ t: 'power', team: this.team, kind: 'gnats', x: anchor.x, y: anchor.y });
      }
    }
  }
}
