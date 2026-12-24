// Unit-level control: retreats, kiting, SAM dodging, medevac. How much of it runs depends on the difficulty tier.
const DODGE = [0, 0, 0.5, 0.85, 0.98], RETREAT = [0, 0.2, 0.35, 0.3, 0.38];
export class AITacticalMicro {
  constructor(bot) { this.bot = bot; }
  run() {
    const { bot } = this, { sim, p, tier, board } = bot; if (tier === 0) return; const G = sim.map.grid;
    for (const u of p.units) {
      if (u.dead || u.inside) continue;
      if (u.lastHit > sim.time - 1 && u.lastHitHex >= 0) { const a = sim.byId.get(u.lastHitBy); if (a?.type === 'light_helicopter') board.airHit = true; if (a?.type === 'missile_truck') board.siegeHit = true; }
      if (u.domain === 'air') { this.heli(u); continue; }
      const f = u.hp / u.maxHp;
      if (f < RETREAT[tier] && u.ai !== 'evac' && !u.def.isBuilder && !u.cargo?.length && sim.time - u.lastHit < 6 && (u.domain !== 'infantry' || tier >= 3 || p.structs.some((s) => s.type === 'hospital'))) { const h = this.haven(u); if (h >= 0 && G.dist(h, u.hex) > 2 && bot.act()) { u.ai = 'evac'; u.evacT = sim.time; bot.do({ type: 'move', ids: [u.id], hex: h }); } continue; }
      if (u.ai === 'evac') { if (f > 0.9 || sim.time - u.evacT > 60) u.ai = 'main'; continue; }
      if (u.def.isBuilder) { if (!u.ploy && tier >= 2 && sim.time - u.lastHit < 1.5 && f < 0.7 && bot.act()) { sim.moveTo(u, bot.home, true); u.holdUntil = sim.time + 5; } continue; }
      if (tier >= 2 && u.engaged && (u.type === 'sniper' || (tier >= 3 && u.type === 'gunner') || u.type === 'rocketeer' || u.type === 'missile_truck')) this.kite(u);
    }
    for (const s of p.structs) if (s.lastHit > sim.time - 1) { const a = sim.byId.get(s.lastHitBy); if (a?.type === 'missile_truck') board.siegeHit = true; if (a?.type === 'light_helicopter') board.airHit = true; }
    if (tier >= 4) this.medevac();
  }
  haven(u) { const { bot } = this, want = u.domain === 'naval' ? 'harbor' : 'hospital', G = bot.sim.map.grid; let b = -1, bs = 1e9; for (const q of bot.sim.players) if (q.team === bot.p.team && q.alive) for (const s of q.structs) if (s.type === want && s.done) { const d = G.dist(s.hex, u.hex); if (d < bs) { bs = d; b = s.hex; } } if (b < 0) return u.domain === 'naval' ? -1 : bot.staging; const near = bot.sim.freeNear(u.domain, u.team, b); return near; }
  kite(u) { // slide away from anything that has to get closer than we do
    const { bot } = this, { sim, p } = bot, G = sim.map.grid, R = u.def.weapons[0].range_hex; let near = null, bd = 99;
    for (const c of G.disc(u.hex, Math.max(1, R - 1))) for (const e of sim.cell[c]) if (e.team !== p.team && e.vis[p.team] && e.def.weapons.length && e.domain !== 'air') { const r = Math.max(...e.def.weapons.map((w) => w.range_hex)); const d = G.dist(c, u.hex); if (r < R && d < bd) { bd = d; near = e; } }
    if (!near || u.moving || !bot.act(0.5)) return; let best = -1, bs = -1e9; for (let d = 0; d < 6; d++) { const j = G.nb[u.hex * 6 + d]; if (!sim.path.canStep(u.team, u.domain, u.hex, d)) continue; const s = G.dist(j, near.hex) * 2 - sim.cell[j].length * 0.4 - (G.dist(j, near.hex) > R ? 5 : 0); if (s > bs) { bs = s; best = j; } }
    if (best >= 0 && G.dist(best, near.hex) > bd) { const o = u.order, f = u.focus; sim.setPath(u, { cells: Int16Array.of(best), reached: true, end: best }); u.order = o; u.focus = f; }
  }
  heli(u) {
    const { bot } = this, { sim, p, tier } = bot, G = sim.map.grid;
    if (sim.time - u.lockedAt < 0.25 && !u.dodge) {
      if (u.dodgeFor !== u.lockedBy || sim.time > (u.dodgeT || 0)) { u.dodgeFor = u.lockedBy; u.dodgeT = sim.time + 3; if (sim.rnd() < DODGE[tier]) { const a = sim.byId.get(u.lockedBy); if (a) { const dx = u.x - a.x, dz = u.z - a.z, l = Math.hypot(dx, dz) || 1; let h = -1; for (let k = 34; k > 8 && h < 0; k -= 6) h = G.atWorld(u.x + dx / l * k, u.z + dz / l * k); if (h >= 0 && bot.act(0.5)) { sim.moveTo(u, h, true); u.dodge = sim.time; bot.board.known.set(a.id, { id: a.id, type: a.type, hex: a.hex, owner: a.owner, seen: sim.time }); } } } }
    }
    if (u.dodge && sim.time - u.dodge > 4) u.dodge = 0;
    if (u.hp < u.maxHp * [0, 0.3, 0.45, 0.5, 0.55][tier] && u.order?.t !== 'pad') { const pad = p.structs.filter((s) => s.type === 'helipad' && s.done).sort((a, b) => (a.padUnit ? 5 : 0) - (b.padUnit ? 5 : 0) || G.dist(a.hex, u.hex) - G.dist(b.hex, u.hex))[0]; if (pad && bot.act()) bot.do({ type: 'pad', ids: [u.id], target: pad.id }); }
  }
  medevac() { // Humvees ferry wounded specialists back to a hospital
    const { bot } = this, { sim, p } = bot, G = sim.map.grid;
    for (const h of p.units) { if (h.type !== 'humvee' || h.dead || h.inside) continue;
      if (h.ai === 'shuttle') { if (!h.cargo.length && !h.waitFor) { h.ai = 'main'; continue; } if (h.waitFor && (h.cargo.length || sim.time > h.waitFor)) { h.waitFor = 0; const c = this.haven(h.cargo[0] || h); if (c >= 0 && h.cargo.length) sim.order(h, { t: 'unload', hex: c }); } else if (h.cargo.length && !h.order) { const c = this.haven(h.cargo[0]); if (c >= 0) sim.order(h, { t: 'unload', hex: c }); } continue; }
      if (h.engaged || h.cargo.length || h.hp < h.maxHp * 0.5) continue;
      const w = p.units.find((u) => !u.dead && !u.inside && (u.type === 'sniper' || u.type === 'rocketeer') && u.hp < u.maxHp * 0.5 && G.dist(u.hex, h.hex) <= 3 && G.dist(u.hex, bot.home) > 8); if (w && bot.act()) { h.ai = 'shuttle'; h.waitFor = sim.time + 6; sim.halt(h); bot.do({ type: 'embark', ids: [w.id], target: h.id }); return; } }
  }
}
