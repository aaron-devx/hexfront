// Coins, income cycles, population, production queues, bounties and selling.
import { CFG } from '../shared/GameConfig.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';

export class EconomySystem {
  constructor(sim) { this.sim = sim; this.next = CFG.incomeInterval; }
  incomePerCycle(p) {
    let sum = 0;
    for (const s of p.structs) if (s.done && !s.dead) sum += STRUCTURES[s.type].income_per_cycle || 0;
    return sum * p.incomeMult * (this.sim.opts.blitz ? CFG.blitz.income : 1);
  }
  ipm(p) { return Math.round(this.incomePerCycle(p) * 60 / CFG.incomeInterval); }
  popCap(p) {
    let c = 0; for (const s of p.structs) if (s.done && !s.dead) c += s.def.housing_provided || 0;
    return Math.round(Math.min(p.human || this.sim.players.length < 7 || !this.sim.players.every((q) => !q.absent) ? CFG.pop.max : CFG.pop.crowd, c) * (p.recruits || 1));
  }
  tick(dt) {
    const { sim } = this;
    if (sim.time >= this.next) {
      this.next += CFG.incomeInterval;
      for (const p of sim.players) if (p.alive) {
        const mult = p.incomeMult * (sim.opts.blitz ? CFG.blitz.income : 1);
        for (const s of p.structs) {
          const inc = s.done && !s.dead ? s.def.income_per_cycle : 0; if (!inc) continue;
          p.coins += inc * mult; p.stats.earned += inc * mult;
          sim.emit({ t: 'coin', id: s.id, owner: p.idx, x: s.x, y: s.y, z: s.z, hex: s.hex, n: inc >= 3000 ? 3 : inc >= 1500 ? 2 : 1, amt: Math.round(inc * mult) });
        }
      }
    }
    for (const p of sim.players) {
      p.pop = 0; for (const u of p.units) if (!u.dead) p.pop += u.def.housing;
      p.popCap = this.popCap(p);
      if (p.alive) this.produce(p, dt);
    }
  }
  produce(p, dt) {
    const { sim } = this; let used = p.pop;
    // Slots already being trained reserve their housing first.
    for (const s of p.structs) if (s.queue.length && s.qProg > 0 && s.queue[0].owner === p.idx) used += UNITS[s.queue[0].type].housing;
    for (const s of p.structs) {
      s.blocked = false;
      if (!s.done || s.dead || !s.queue.length) continue;
      if (s.repairing) continue;               // helipads pause production while a helicopter is on the pad
      const it = s.queue[0], def = UNITS[it.type], h = def.housing;
      const guest = it.owner !== p.idx ? sim.players[it.owner] : null; // ally training a builder at this Core
      if (guest) { if (guest.pop + h > guest.popCap) { s.blocked = true; continue; } if (s.qProg <= 0) s.qProg = 1e-6; }
      else if (s.qProg <= 0) { if (used + h > p.popCap) { s.blocked = true; continue; } used += h; s.qProg = 1e-6; }
      else if (used > p.popCap) { s.blocked = true; continue; } // a lost house freezes production until below cap
      s.qProg += dt * (sim.opts.blitz ? CFG.blitz.production : 1) * p.buildMult;
      if (s.qProg >= def.build_time_sec) {
        s.queue.shift(); s.qProg = 0;
        const o = sim.players[it.owner ?? p.idx];
        const u = sim.spawnUnitFrom(s, it.type, o.alive ? o : p);
        sim.emit({ t: 'spawn', id: u.id, x: u.x, y: u.y, z: u.z, hex: u.hex, owner: u.owner });
      }
    }
  }
  queueLimit(s) { return s.def.max_queue || CFG.coreMaxQueue; }
  enqueue(p, s, type) {
    const { sim } = this;
    if (!s || s.dead || !s.done || !s.def.produces?.includes(type)) return 'Not available';
    if (!sim.can(p, type)) return 'Not unlocked yet';
    if (s.owner !== p.idx && !(s.type === 'core' && s.team === p.team && sim.opts.sharedCore)) return 'Not your building';
    if (s.queue.length >= this.queueLimit(s)) return 'Queue is full';
    const def = UNITS[type]; if (p.coins < def.cost) return 'Not enough coins';
    p.coins -= def.cost; p.stats.spent += def.cost; s.queue.push({ type, owner: p.idx }); return null;
  }
  cancel(p, s, i) {
    const it = s?.queue[i]; if (!it || it.owner !== p.idx) return 'Nothing to cancel';
    p.coins += UNITS[it.type].cost; p.stats.spent -= UNITS[it.type].cost; s.queue.splice(i, 1); if (i === 0) s.qProg = 0; return null;
  }
  bounty(killer, victim) {
    if (killer == null) return; const p = this.sim.players[killer]; if (!p || !p.alive || p.team === victim.team) return;
    const amt = Math.round((victim.def.cost || 0) * (victim.kind === 's' ? CFG.bountyStructure : CFG.bountyUnit));
    if (victim.kind === 's') p.stats.razed++; else p.stats.kills++;
    if (amt) { p.coins += amt; p.stats.earned += amt; p.stats.bounty += amt; }
    return amt;
  }
  sell(p, e) {
    if (!e || e.dead || e.owner !== p.idx || e.type === 'core') return 'Cannot sell that';
    const { sim } = this; let v = e.def.cost;
    if (e.kind === 's' && !e.done && !e.started) p.coins += v;           // untouched blueprint: full refund
    else {
      v = Math.round(v * CFG.sellRefund); if (e.upgrade) v += STRUCTURES[e.upgrade.to].cost * (e.upgrade.started ? CFG.sellRefund : 1);
      p.coins += v;
      for (const c of e.cargo || []) { p.coins += Math.round(c.def.cost * CFG.sellRefund); sim.remove(c, 'sold'); }
    }
    sim.remove(e, 'sold'); return null;
  }
}
