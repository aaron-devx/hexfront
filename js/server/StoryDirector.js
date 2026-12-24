// Runs one story mission on a Match: puts the enemy's buildings and guards in place, sends the attacks, watches the goals.
import { LEVELS, STORY_DIFFS } from '../shared/Campaign.js';
import { DIFFICULTIES } from '../shared/AIDifficultyProfiles.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { T } from '../shared/GameConfig.js';
const LONG = 600; // seconds until buildings start to wear down
const TIRED = { Easy: [540, 0.05, 0.3], Normal: [660, 0.05, 0.35], Hard: [900, 0.03, 0.7] }; // the enemy's hits get weaker and their armies smaller: from this second on, so much a minute, down to this
export class StoryDirector {
  constructor(sim, id, diff) {
    this.sim = sim; this.L = LEVELS.find((l) => l.id === id); this.diff = STORY_DIFFS[diff] ? diff : 'Normal'; this.D = STORY_DIFFS[this.diff]; this.allow = new Set([...this.L.all, 'core']); this.later = new Set(this.L.later);
    this.targets = []; this.raiders = new Set(); this.queue = this.L.waves.map((w) => ({ ...w })); this.total = this.L.waves.length; this.sent = this.turn = 0; this.low = this.wear = 1;
  }
  // Which slots play: those with a Core on the map, and red camps that have no Core
  has(i) { return !!this.sim.map.core(i) || this.L.base.some((b) => b[0] === i); }
  bot(i) { // in the team chapters the mission's tier counts; your friends keep up with the enemy, but never play the war for you
    const k = this.L.bots?.[i], step = { Easy: -1, Normal: 0, Hard: 1 }[this.diff], t = this.L.tier; if (!k) return null; if (t === undefined) return this.D.foe;
    return DIFFICULTIES[Math.max(0, Math.min(4, k === 'foe' ? t + step : step < 0 ? Math.min(3, Math.max(1, t)) : t === 4 ? 2 : Math.max(1, t)))];
  }
  count(n) { return Math.max(1, Math.round(n * this.D.count)); }
  setup() {
    const { sim, L } = this, at = sim.map.at; for (const [o, type, p, tag, side] of L.base) { const s = sim.addStructure(o, type, at(p), true, side ?? -1); if (tag === 'target') { s.target = true; this.targets.push(s); } }
    for (const [o, type, n, p] of L.guards) this.spawn(o, type, type === 'scout' ? n : Math.max(1, Math.round(n * Math.min(1.25, this.D.count))), at(p)).forEach((u) => { u.guard = u.hex; });
    this.foes = sim.players.filter((p) => p.team === 1 && sim.map.core(p.idx)); if (L.fort) for (const p of this.foes) this.arm(p); const g = L.goals[0]; if (g.who) sim.players[g.who].core.target = true; if (g.type) for (let i = 0; i < g.n; i++) { const p = this.foes[i % this.foes.length], h = this.spot(p, g.type, 4 + Math.floor(i / this.foes.length)); if (h >= 0) { const s = sim.addStructure(p.idx, g.type, h, true); s.target = true; this.targets.push(s); } }
  }
  // A good place for a building in a commander's base: r hexes out, on the side that faces the enemy
  spot(p, type, r) { const { sim } = this, G = sim.map.grid, c = p.core.hex; let b = -1, bs = 1e9; for (const h of G.disc(c, r + 3)) { const d = G.dist(h, c); if (d < 2 || sim.structAt[h] || sim.build.terrainOk(type, h) || (type !== 'harbor' && sim.map.terrain[h] === T.FARM) || sim.map.terrain[h] === T.GOLD || G.disc(h, 1).some((j) => sim.map.terrain[j] === T.RAMP || sim.map.terrain[j] === T.BRIDGE)) continue; const s = Math.abs(d - r) * 2 + G.dist(h, G.at(0, 0)) * 0.5 + (this.targets.some((x) => G.dist(x.hex, h) < 3) ? 6 : 0); if (s < bs) { bs = s; b = h; } } return b; }
  arm(p) { for (const [type, r] of [['gatling_turret', 3], ['cannon_turret', 4], ['training_camp', 2], ...(this.L.fort > 1 ? [['cannon_turret', 3], ['gatling_turret', 4], ['vehicle_factory', 2], ['air_defense', 2]] : [])]) { const h = this.spot(p, type, r); if (h >= 0) this.sim.addStructure(p.idx, type, h, true); } }
  spawn(o, type, n, hex) { const L = []; for (let i = 0; i < n; i++) L.push(this.sim.spawnUnit(o, type, this.sim.freeNear(UNITS[type].domain, 1, hex))); this.sim.rebuildCells(); return L; }
  say(msg, hex = -1) { this.sim.emit({ t: 'story', msg, hex }); }
  // ---- once a second ----
  tick() {
    const { sim } = this, me = sim.players[0]; if (sim.over) return; if (this.L.talk && !this.spoke && sim.time > 4) { this.spoke = true; sim.emit({ t: 'chat', from: this.L.talk[0], msg: this.L.talk[1] }); } if (!me.alive) { sim.finish(1, 'cores'); return; } this.low = Math.min(this.low, me.core.hp / me.core.maxHp);
    const red = (type) => sim.players.some((p) => p.team === 1 && p.structs.some((s) => s.type === type));
    for (const w of this.queue.slice()) if (sim.time >= w.at) {
      this.queue.splice(this.queue.indexOf(w), 1); if (w.needs && !red(w.needs)) { this.sent++; continue; } if (w.every) this.queue.push({ ...w, at: w.at + w.every, say: '', extra: (w.extra || 0) + 1 }); else this.sent++;
      const up = this.foes.filter((p) => p.alive), lead = w.front ? up[this.turn++ % Math.max(1, up.length)] : null; if (w.front && !lead) continue; const from = lead ? lead.core.hex : sim.map.at(w.from); for (const [type, n] of Object.entries(w.units)) for (const u of this.spawn(lead ? lead.idx : 3, type, this.count(n) + (type === 'light_helicopter' ? 0 : Math.min(3, w.extra || 0)), from)) { this.raiders.add(u); if (lead) u.ai = 'raid'; }
      if (w.say) this.say(w.say, from); sim.emit({ t: 'wave', n: this.sent, of: this.total, hex: from });
    }
    // A war between commanders does not last forever: after a while every building on both sides takes more damage, a little more each minute
    const [late, less, least] = TIRED[this.diff], from = late - (this.L.tier === 4 ? 0 : 120); if (this.L.bots && sim.time > from && sim.tickNo % 200 === 0) { if (!this.fresh) { this.fresh = this.foes.map((p) => p.dmg); this.say('Their best soldiers are gone. Now is the time.'); } this.foes.forEach((p, i) => { const k = Math.max(least, 1 - (sim.time - from) / 60 * less); p.dmg = this.fresh[i] * k; p.recruits = 0.35 + 0.65 * k; }); }
    if (this.L.bots && sim.time > LONG) { if (this.wear === 1) this.say('This war has worn down every wall. All buildings now break faster, yours too.'); const x = (sim.time - LONG) / 60; this.wear = Math.min(14, 1.01 + x * 0.2 + x * x * 0.025); }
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
      if (g.t === 'king') { const p = sim.players[g.who]; return { ...g, now: p.alive ? 0 : 1, of: 1, done: !p.alive }; }
      if (g.t === 'hold') return { ...g, now: Math.min(g.time, Math.floor(sim.time)), of: g.time, done: sim.time >= g.time };
      if (g.t === 'earn') { const n = Math.floor(sim.players[0].stats.earned); return { ...g, now: Math.min(n, g.n), of: g.n, done: n >= g.n }; }
      if (g.t === 'income') { const n = sim.eco.ipm(sim.players[0]); return { ...g, now: Math.min(n, g.n), of: g.n, done: n >= g.n }; }
      const left = this.queue.length, alive = [...this.raiders].some((u) => !u.dead); return { ...g, now: Math.max(0, this.sent - (alive ? 1 : 0)), of: this.total, done: !left && !alive };
    });
  }
  nextWave() { const w = this.queue.reduce((a, b) => (!a || b.at < a.at ? b : a), null); return w && (!w.needs || this.sim.players[3].structs.some((s) => s.type === w.needs)) ? Math.max(0, w.at - this.sim.time) : -1; }
  // Stars: finish, keep the Core above 60%, and the mission's own third wish
  stars() { const { sim, L } = this, won = sim.over?.winner === 0, third = L.third.time ? sim.over?.time <= L.third.time : sim.players[0].stats.razedOwn <= L.third.lost; return [won, won && this.low >= 0.6, won && third]; }
}
