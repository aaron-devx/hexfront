// Runs one story mission on a Match: puts the enemy's buildings and guards in place, sends the attacks, watches the goals.
import { LEVELS, STORY_DIFFS } from '../shared/Campaign.js';
import { UNITS } from '../shared/UnitsRegistry.js';
export class StoryDirector {
  constructor(sim, id, diff) {
    this.sim = sim; this.L = LEVELS.find((l) => l.id === id); this.diff = STORY_DIFFS[diff] ? diff : 'Normal'; this.D = STORY_DIFFS[this.diff]; this.allow = new Set([...this.L.all, 'core']);
    this.targets = []; this.raiders = new Set(); this.queue = this.L.waves.map((w) => ({ ...w })); this.total = this.L.waves.length; this.sent = 0; this.low = 1;
  }
  // Which slots play: those with a Core on the map, and red camps that have no Core
  has(i) { return !!this.sim.map.core(i) || this.L.base.some((b) => b[0] === i); }
  bot(i) { const k = this.L.bots?.[i]; return !k ? null : k === 'foe' ? (i === 4 && this.diff === 'Hard' ? 'Easy' : this.D.foe) : this.diff === 'Hard' ? 'Hard' : 'Normal'; }
  count(n) { return Math.max(1, Math.round(n * this.D.count)); }
  setup() {
    const { sim, L } = this, at = sim.map.at; for (const [o, type, p, tag, side] of L.base) { const s = sim.addStructure(o, type, at(p), true, side ?? -1); if (tag === 'target') { s.target = true; this.targets.push(s); } }
    for (const [o, type, n, p] of L.guards) this.spawn(o, type, type === 'scout' ? n : Math.max(1, Math.round(n * Math.min(1.25, this.D.count))), at(p)).forEach((u) => { u.guard = u.hex; });
  }
  spawn(o, type, n, hex) { const L = []; for (let i = 0; i < n; i++) L.push(this.sim.spawnUnit(o, type, this.sim.freeNear(UNITS[type].domain, 1, hex))); this.sim.rebuildCells(); return L; }
  say(msg, hex = -1) { this.sim.emit({ t: 'story', msg, hex }); }
  // ---- once a second ----
  tick() {
    const { sim } = this, me = sim.players[0]; if (sim.over) return; if (!me.alive) { sim.finish(1, 'cores'); return; } this.low = Math.min(this.low, me.core.hp / me.core.maxHp);
    const red = (type) => sim.players.some((p) => p.team === 1 && p.structs.some((s) => s.type === type));
    for (const w of this.queue.slice()) if (sim.time >= w.at) {
      this.queue.splice(this.queue.indexOf(w), 1); if (w.needs && !red(w.needs)) { this.sent++; continue; } if (w.every) this.queue.push({ ...w, at: w.at + w.every, say: '', extra: (w.extra || 0) + 1 }); else this.sent++;
      const from = sim.map.at(w.from); for (const [type, n] of Object.entries(w.units)) for (const u of this.spawn(3, type, this.count(n) + (type === 'light_helicopter' ? 0 : Math.min(3, w.extra || 0)), from)) this.raiders.add(u);
      if (w.say) this.say(w.say, from); sim.emit({ t: 'wave', n: this.sent, of: this.total, hex: from });
    }
    if (sim.tickNo % 40 === 0) for (const u of this.raiders) { if (u.dead) { this.raiders.delete(u); continue; } if (!u.order && !u.engaged && !u.inside) this.hunt(u); }
    if (this.goals().every((g) => g.done)) { sim.finish(0, 'story'); }
  }
  // Raiders go for the nearest thing they can hurt; those who hurt nothing follow along
  hunt(u) {
    const { sim } = this, G = sim.map.grid, me = sim.players[0]; let best = null, bd = 1e9; for (const s of me.structs) { if (s.dead || s.def.mine || (s.def.edge && u.domain !== 'naval') || !u.weapons.some((w) => sim.combat.canHit(w, s))) continue; const d = G.dist(u.hex, s.hex) + (s.type === 'core' ? -2 : 0); if (d < bd) { bd = d; best = s; } }
    if (!best) { sim.groupMove([u], me.core.hex, 'amove'); return; }
    if (u.domain === 'infantry' || u.domain === 'land_vehicle') { if (G.dist(u.hex, best.hex) > 5) sim.groupMove([u], best.hex, 'amove'); else sim.order(u, { t: 'attack', id: best.id }); return; }
    best.vis[1] = true; best.seenHex[1] = best.hex; best.seenAt[1] = sim.time; sim.order(u, { t: 'attack', id: best.id });
  }
  // ---- goals ----
  goals() {
    const { sim, L } = this; return L.goals.map((g) => {
      if (g.t === 'raze') { const n = this.targets.filter((s) => s.dead).length; return { ...g, now: n, of: this.targets.length, done: n >= this.targets.length }; }
      if (g.t === 'cores') { const R = sim.players.filter((p) => p.team === 1 && sim.map.core(p.idx)), n = R.filter((p) => !p.alive).length; return { ...g, now: n, of: R.length, done: n >= R.length }; }
      if (g.t === 'income') { const n = sim.eco.ipm(sim.players[0]); return { ...g, now: Math.min(n, g.n), of: g.n, done: n >= g.n }; }
      const left = this.queue.length, alive = [...this.raiders].some((u) => !u.dead); return { ...g, now: Math.max(0, this.sent - (alive ? 1 : 0)), of: this.total, done: !left && !alive };
    });
  }
  nextWave() { const w = this.queue.reduce((a, b) => (!a || b.at < a.at ? b : a), null); return w && (!w.needs || this.sim.players[3].structs.some((s) => s.type === w.needs)) ? Math.max(0, w.at - this.sim.time) : -1; }
  // Stars: finish, keep the Core above 60%, and the mission's own third wish
  stars() { const { sim, L } = this, won = sim.over?.winner === 0, third = L.third.time ? sim.over?.time <= L.third.time : sim.players[0].stats.razedOwn <= L.third.lost; return [won, won && this.low >= 0.6, won && third]; }
}
