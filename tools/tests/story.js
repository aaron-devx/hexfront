// Plays every story mission from start to end with a simple stand-in player that uses the same commands as a person:
//   node tools/tests/story.js [mission|all|first-last] [Easy|Normal|Hard] [seeds]     (missions count from 1 to 80)
// It builds an economy, a few turrets on the road, an army of whatever is unlocked, then attacks. A mission counts as winnable when this player wins it.
import { Match } from '../../js/server/MatchManager.js';
import { AIStrategist } from '../../js/server/AIStrategist.js';
import { LEVELS } from '../../js/shared/Campaign.js';
import { STRUCTURES } from '../../js/shared/StructuresRegistry.js';
import { UNITS } from '../../js/shared/UnitsRegistry.js';
import { T } from '../../js/shared/GameConfig.js';
// Missions with enemy commanders need more than that. There one of the game's own commanders plays your part, with your rules and only what you have
// unlocked: PLAYER=Easy|Normal|Hard|Brutal|Nightmare says how good (Brutal if not given).
const PLAYER = process.env.PLAYER || 'Brutal', [from, to] = (process.argv[2] || '').split('-').map(Number);
class Commander { constructor(m) { const p = m.players[0]; p.diff = PLAYER; m.bots[0] = new AIStrategist(m, p, m.board[0]); } tick() {} }
const [, , which = 'all', diff = 'Normal', seeds = '1'] = process.argv; let failed = 0;
class Player {
  constructor(m) { this.m = m; this.p = m.players[0]; this.G = m.map.grid; this.home = this.p.core.hex; this.front = m.map.lanes[0][0].exit; this.next = 0; }
  do(c) { return this.m.cmd(0, c); } can(t) { return this.m.story.allow.has(t); } n(t) { return this.m.build.count(this.p, t); }
  put(type, near, back) { const { m, p, G } = this; let b = -1, bs = 1e9, side = 0; for (let i = 0; i < m.map.n; i++) { if (m.build.check(p, type, i, false)) continue; if (type !== 'farm' && type !== 'oil_pump' && type !== 'gold_mine' && m.map.terrain[i] === T.FARM) continue; const s = G.dist(i, near) + (back ? G.dist(i, this.home) * 0.5 : 0); if (s < bs) { bs = s; b = i; } } return b >= 0 && !this.do({ type: 'build', btype: type, hex: b, side }); }
  train(at, L) { for (const s of this.p.structs) if (s.type === at && s.done && s.queue.length < 2) for (const u of L) if (this.can(u) && this.p.coins >= UNITS[u].cost && this.p.pop + UNITS[u].housing <= this.p.popCap) { this.do({ type: 'queue', sid: s.id, utype: u }); break; } }
  tick() {
    const { m, p } = this; if (m.time < this.next) return; this.next = m.time + 1.5; const L = m.story.L, t = m.time, me = p.units.filter((u) => !u.dead && !u.inside), B = me.filter((u) => u.type === 'builder'), army = me.filter((u) => u.weapons.length && u.domain !== 'naval' && !u.def.isBuilder), ships = me.filter((u) => u.domain === 'naval' && u.weapons.length), idle = B.filter((u) => !u.order);
    if (B.length + p.core.queue.length < 3) this.do({ type: 'queue', sid: p.core.id, utype: 'builder' });
    const sites = p.structs.filter((s) => !s.done || s.upgrade).length; for (const u of idle) { const s = p.structs.find((x) => m.build.needsWork(x) && m.build.canWork(u, x)); if (s) this.do({ type: 'work', ids: [u.id], target: s.id }); }
    const naval = this.can('harbor'), hold = L.goals[0].t === 'waves', want = [];
    if (this.n('farm') + this.n('oil_pump') < 3) want.push('farm'); if (!this.n('training_camp')) want.push('training_camp');
    if (this.can('oil_pump') && this.n('oil_pump') < 4) want.push('oil_pump'); if (this.can('gold_mine') && this.n('gold_mine') < 5) want.push('gold_mine');
    if (naval && this.n('harbor') < 1) want.unshift('harbor'); if (p.pop > p.popCap - 4 && this.can('house') && this.n('house') < 6) want.unshift('house');
    if (this.can('vehicle_factory') && this.n('vehicle_factory') < 2) want.push('vehicle_factory'); if (this.n('training_camp') < 3 && p.coins > 6000) want.push('training_camp');
    const def = this.can('cannon_turret') ? ['cannon_turret', 'gatling_turret'] : ['gatling_turret']; if (this.can('gatling_turret')) for (const d of def) if (this.n(d) < (hold ? 4 : 2) && (t > 60 || hold)) want.splice(hold ? 1 : want.length, 0, d); if (this.can('air_defense') && this.n('air_defense') < 1 && t > 240) want.unshift('air_defense');
    if (this.can('hospital') && !this.n('hospital') && p.coins > 9000) want.push('hospital');
    if (sites < B.length) for (const w of want) if (p.coins >= STRUCTURES[w].cost && this.put(w, /turret|air_def|hospital|camp|factory/.test(w) ? this.front : this.home, !/turret/.test(w))) break;
    const tank = L.k >= 5; this.train('vehicle_factory', L.k === 7 && me.filter((u) => u.type === 'missile_truck').length < 3 ? ['missile_truck'] : ['heavy_tank', 'light_tank', 'humvee']); this.train('training_camp', tank ? (army.length % 3 ? ['rocketeer', 'gunner'] : ['gunner']) : army.length % 3 ? ['gunner'] : ['shotgunner', 'gunner']);
    if (naval) { const bg = me.filter((u) => u.type === 'barge'); this.train('harbor', bg.length < 2 ? ['barge'] : ['destroyer', 'speedboat']); if (this.sea(army, bg, ships)) return; }
    if (hold) { const far = army.filter((u) => !u.order && !u.engaged && this.G.dist(u.hex, this.front) > 3); if (far.length) this.do({ type: 'amove', ids: far.map((u) => u.id), hex: this.front }); return; }
    const foes = m.players.filter((q) => q.team === 1).flatMap((q) => q.structs).filter((s) => (L.goals[0].t === 'raze' ? s.target : s.type === 'core')), pow = army.reduce((a, u) => a + u.def.housing, 0); if (!foes.length || naval) return;
    if (!this.go && (pow >= Math.min(p.popCap - 4, [0, 5, 0, 12, 13, 0, 18, 24, 0, 0, 26][L.k]))) this.go = true; if (this.go && pow < 4) this.go = false;
    if (this.go && t > (this.sent || 0)) { this.sent = t + 7; const a = foes.sort((x, y) => this.G.dist(x.hex, army[0].hex) - this.G.dist(y.hex, army[0].hex))[0]; const ids = army.filter((u) => !u.engaged).map((u) => u.id); if (ids.length) this.do({ type: 'amove', ids, hex: a.hex }); }
  }
  // Islands: ships clear the coast, barges carry the army over
  sea(army, barges, ships) {
    const { m, G } = this, foe = m.players[3].core; const coast = (c, from) => { let b = -1, bs = 1e9; for (const i of G.disc(c, 7)) if (m.map.terrain[i] === T.SAND) for (let d = 0; d < 6; d++) { const j = G.nb[i * 6 + d]; if (j >= 0 && (m.map.pass[j] & 2) && G.dist(j, from) < bs) { bs = G.dist(j, from); b = i; } } return b; }; this.mine ??= coast(this.home, foe.hex); this.theirs ??= coast(foe.hex, this.home);
    const over = army.filter((u) => G.dist(u.hex, foe.hex) <= 8), here = army.filter((u) => !over.includes(u) && u.domain !== 'air'), air = army.filter((u) => u.domain === 'air'); for (const s of [...over, ...air]) if (!s.order && !s.engaged) this.do({ type: 'attack', ids: [s.id], target: foe.id });
    for (const u of ships) if (!u.order) { const s = m.players[3].structs.concat(m.players[3].units.filter((x) => x.domain === 'naval')).filter((x) => !x.dead && u.weapons.some((w) => m.combat.canHit(w, x))).sort((a, b) => G.dist(a.hex, u.hex) - G.dist(b.hex, u.hex))[0]; if (s && ships.length > 3) { s.vis[0] = true; this.do({ type: 'attack', ids: [u.id], target: s.id }); } }
    for (const b of barges) { if (b.cargo.length >= 6 || (b.cargo.length && (here.length < 2 || m.time - (b._t ||= m.time) > 40))) { if (ships.length < 3 && m.time < 420) continue; if (!b.order) { this.do({ type: 'unload', ids: [b.id], hex: this.theirs }); b._t = 0; } } else if (G.dist(b.hex, this.mine) > 3) { if (!b.order) this.do({ type: 'move', ids: [b.id], hex: this.G.disc(this.mine, 2).find((c) => m.map.pass[c] & 2) }); } else if (here.length + b.cargo.length >= 6) { const ids = here.filter((u) => m.trans.canCarry(b, u)).slice(0, 8 - b.cargo.length).map((u) => u.id); if (ids.length) this.do({ type: 'embark', ids, target: b.id }); } }
    return true;
  }
}
for (const L of LEVELS) if (which === 'all' || which === L.id || +which === L.k || (to && L.k >= from && L.k <= to)) for (let seed = 1; seed <= +seeds; seed++) {
  const m = new Match({ story: L.id, difficulty: diff, fog: L.fog, seed: seed * 7919 }), P = L.bots ? new Commander(m) : new Player(m), t0 = performance.now(); let worst = 0, inc = [], waves = 0; while (!m.over && m.time < 60 * 35) { const a = performance.now(); m.tick(); worst = Math.max(worst, performance.now() - a); for (const e of m.drain()) if (e.t === 'wave') waves++; P.tick(); if (m.tickNo % 2400 === 0) inc.push(Math.round(m.eco.ipm(m.players[0]) / 1000) + 'k'); }
  const win = m.over?.winner === 0, s = m.story.stars(); if (!win) failed++; console.log(win ? 'ok  ' : 'LOST', `${L.ch}.${L.n}`.padStart(4), L.name.padEnd(22), diff, 'after', (m.time / 60).toFixed(1), 'min', '★'.repeat(s.filter(Boolean).length).padEnd(3, '·'), 'Core low', Math.round(m.story.low * 100) + '%', 'attacks', waves, 'income', inc.join(' '), 'killed', m.players[0].stats.kills, 'lost', m.players[0].stats.lost, 'buildings lost', m.players[0].stats.razedOwn, `${((performance.now() - t0) / m.tickNo).toFixed(2)} ms`, win ? '' : JSON.stringify(m.story.goals()));
}
process.exitCode = failed ? 1 : 0;
