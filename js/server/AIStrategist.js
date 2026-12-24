// Team blackboard + per-bot strategic planners (economy, defence, production, squads). Micro lives in AITacticalMicro.
import { AI_PROFILES, DIFFICULTIES } from '../shared/AIDifficultyProfiles.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { TIERS, profileFor } from '../shared/Balance.js';
import { T } from '../shared/GameConfig.js';
import { AITacticalMicro } from './AITacticalMicro.js';
import { AISchemes } from './AISchemes.js';

const val = (e) => (e.def.cost || 300) * (0.35 + 0.65 * e.hp / e.maxHp);

// ---- shared per team: last-seen enemy buildings, threat heatmap, expansion claims, pings, joint targets -------------
export class Blackboard {
  constructor(sim, team) { this.sim = sim; this.team = team; this.known = new Map(); this.heat = new Float32Array(sim.map.n); this.claims = new Map(); this.pings = []; this.comp = {}; this.joint = null; this.sightings = new Map(); this.airSeen = false; this.siegeSeen = false; this.helpUntil = 0; this.lastAlert = null; }
  update() {
    const { sim, team } = this, vis = sim.fog.vis[team];
    for (let i = 0; i < this.heat.length; i++) this.heat[i] *= 0.9;
    for (const e of sim.foes[team]) {
      if (e.dead || !e.vis[team]) continue;
      if (e.kind === 's') { this.known.set(e.id, { id: e.id, type: e.type, hex: e.hex, owner: e.owner, seen: sim.time }); if (e.type === 'helipad') this.airSeen = true; if (e.type === 'vehicle_factory') this.siegeSeen = true; }
      else { this.sightings.set(e.id, { type: e.type, owner: e.owner, at: sim.time, hex: e.hex, v: val(e) }); if (e.domain === 'air') this.airSeen = true; if (e.type === 'missile_truck') this.siegeSeen = true; }
      if (e.def.weapon || e.def.weapons?.length) for (const c of sim.map.grid.disc(e.hex, 3)) this.heat[c] = Math.min(60, this.heat[c] + (e.def.cost || 1500) / 6000);
    }
    for (const [id, k] of this.known) { const e = sim.byId.get(id); if ((!e || e.dead) && (vis[k.hex] || !sim.players[k.owner].alive)) this.known.delete(id); else if (e && e.type !== k.type && vis[k.hex]) k.type = e.type; }
    this.comp = {}; for (const [id, s] of this.sightings) { if (sim.time - s.at > 60) this.sightings.delete(id); else this.comp[s.type] = (this.comp[s.type] || 0) + 1; }
    this.pings = this.pings.filter((p) => sim.time - p.at < p.life);
    for (const [h, c] of this.claims) if (sim.time - c.at > 60 || !sim.players[c.owner].alive) this.claims.delete(h);
    if (this.joint && sim.time > this.joint.until) this.joint = null;
  }
  addPing(p, kind, hex) { this.pings.push({ kind, hex, from: p.idx, at: this.sim.time, life: kind === 'attack' ? 45 : 30, taken: new Set() }); if (kind === 'help') this.helpUntil = this.sim.time + 45; }
  enemyPower(hex, r) { let v = 0; for (const e of this.sim.foes[this.team]) if (!e.dead && e.vis[this.team] && (e.def.weapon || e.def.weapons?.length) && this.sim.map.grid.dist(e.hex, hex) <= r) v += e.type === 'core' ? 6000 : val(e); return v; }
}

export class AIStrategist {
  constructor(sim, p, board) {
    this.sim = sim; this.p = p; this.board = board; this.prof = profileFor(p.diff, p.team === 1 && !sim.opts.soak); this.tier = DIFFICULTIES.indexOf(p.diff); p.focus = this.tier;
    this.tokens = 3; this.nextThink = 1 + sim.rnd() * this.prof.decision_tick_interval_sec; this.nextMicro = 1;
    this.nextWave = TIERS[p.diff].firstWave + sim.rnd() * 20 + (this.tier === 0 ? (p.idx % 3) * 55 : 0); const hold = p.team === 0 && !sim.opts.soak && TIERS[sim.opts.difficulty]?.allyWave; if (hold) this.nextWave = hold + sim.rnd() * 40; this.role = p.role; this.mode = 'gather'; this.atk = null; this.expedition = null; this.used = 0;
    const m = sim.map, G = m.grid, core = p.core.hex; this.home = core; this.side = p.team ? -1 : 1;
    this.staging = this.pickStaging(); this.enemyCores = sim.players.filter((q) => q.team !== p.team && !q.coreless).map((q) => ({ idx: q.idx, hex: m.cores[q.idx] }));
    this.farmland = []; this.gold = []; this.oil = [];
    for (let i = 0; i < m.n; i++) { if (m.terrain[i] === T.FARM) this.farmland.push(i); if (m.terrain[i] === T.GOLD) this.gold.push(i); if (m.terrain[i] === T.OIL) this.oil.push(i); }
    const byD = (a, b) => G.dist(a, core) - G.dist(b, core); this.farmland.sort(byD); this.gold.sort(byD); this.oil.sort(byD);
    // Where this map sends us: ways out of the base, routes to the enemy, and whether there is a sea worth fighting over
    this.lanes = m.lanes[p.team]; this._lanes = this.lanes.map((l) => l.exit); this.oil = this.oil.filter((h) => m.seaSize[m.sea[h]] > 150); this.K = m.scale; this.navyOk = false; for (const h of G.disc(core, Math.round(9 * m.scale))) if (this.port(h)) { this.navyOk = true; break; } if (!this.navyOk && this.role === 'siege_naval') this.role = 'siege_anchor';
    this.micro = new AITacticalMicro(this); this.schemes = new AISchemes(this); this.counter = 0;
  }
  pickStaging() { const G = this.sim.map.grid; let best = this.home, bs = 1e9; const q = G.q[this.home] + this.side * 3, v = G.r[this.home] + G.q[this.home] / 2; for (const c of G.disc(this.home, 5)) if (this.sim.map.buildable(c)) { const s = Math.abs(G.q[c] - q) + Math.abs(G.r[c] + G.q[c] / 2 - v * 0.85); if (s < bs) { bs = s; best = c; } } return best; }
  port(h) { const m = this.sim.map; return m.harborOk(h) && m.seaSize[m.sea[h]] > 150; } // a pond does not count
  act(n = 1) { if (this.tokens < n) return false; this.tokens -= n; this.used += n; return true; }
  do(c) { return this.sim.cmd(this.p.idx, c); }
  tick(dt) {
    const rate = this.prof.max_actions_per_minute / 60; this.tokens = Math.min(Math.max(3, rate * 5), this.tokens + rate * dt);
    if (this.sim.time >= this.nextMicro) { this.nextMicro = this.sim.time + [1.6, 1.0, 0.6, 0.35, 0.2][this.tier]; this.micro.run(); }
    if (this.sim.time >= this.nextThink) { this.nextThink = this.sim.time + this.prof.decision_tick_interval_sec; this.think(); }
  }
  // ---- census ----
  census() {
    const c = { n: {}, builders: [], boats: [], army: [], inf: 0, milPop: 0, ships: [], helis: [], barges: [], humvees: [] };
    for (const s of this.p.structs) { c.n[s.type] = (c.n[s.type] || 0) + 1; if (s.upgrade) c.n[s.upgrade.to] = (c.n[s.upgrade.to] || 0) + 1; }
    for (const u of this.p.units) {
      if (u.dead) continue; c.n[u.type] = (c.n[u.type] || 0) + 1;
      if (u.type === 'builder') { c.builders.push(u); continue; } if (u.type === 'builder_boat') { c.boats.push(u); continue; }
      c.milPop += u.def.housing; if (u.inside) continue;
      if (u.domain === 'air') c.helis.push(u); else if (u.type === 'barge') c.barges.push(u); else if (u.domain === 'naval') c.ships.push(u); else c.army.push(u);
    }
    for (const s of this.p.structs) for (const q of s.queue) { c.n[q.type] = (c.n[q.type] || 0) + 1; if (q.type !== 'builder' && q.type !== 'builder_boat') c.milPop += UNITS[q.type].housing; }
    return c;
  }
  get min() { return this.sim.time / 60; }
  think() {
    const c = this.c = this.census(), { sim, p, tier, board } = this;
    const threat = this.findThreat();
    this.expeditions(c); this.unblock();
    this.spend(c, threat);
    this.defend(c, threat);
    this.schemes.run(c, threat);
    this.pings(c);
    this.army(c, threat);
    this.navy(c); this.air(c); if (tier >= 1) this.amphibious(c);
    if (tier >= 1) this.scouting(c);
    void sim; void p; void board;
  }
  // ---- threats ----
  findThreat() {
    const { sim, p, tier, board } = this, G = sim.map.grid; let best = null, bs = 0;
    for (const e of sim.foes[p.team]) {
      if (e.dead || !e.vis[p.team] || e.kind !== 'u' || !e.def.weapons.length) continue;
      for (const s of p.structs) { if (G.dist(s.hex, this.home) > 8) continue; const d = G.dist(e.hex, s.hex); if (d <= 5) { const v = (s.type === 'core' ? 3 : 1) * (7 - d) * (1 + e.def.cost / 3000); if (v > bs) { bs = v; best = { hex: e.hex, own: true, e, core: s.type === 'core' }; } } }
    }
    if (best) return best;
    if (tier >= 1) for (const q of sim.players) if (q.team === p.team && q !== p && q.alive && sim.time - q.core.lastHit < [0, 45, 20, 12, 8][tier]) return { hex: q.core.hex, own: false, core: true, ally: q };
    void board; return null;
  }
  // ---- economy + production ----
  allyClaims(hex) { // farmland or gold right beside a living teammate's core is theirs
    const { sim, p } = this, G = sim.map.grid, mine = G.dist(hex, this.home);
    for (const q of sim.players) if (q !== p && q.team === p.team && q.alive) { const d = G.dist(hex, sim.map.cores[q.idx]); if (d < mine && d <= 6) return true; }
    const c = this.board.claims.get(hex); return !!c && c.owner !== p.idx;
  }
  safe(hex) { return this.board.heat[hex] < [0.5, 1.2, 4, 9, 14][this.tier]; }
  spend(c, threat) {
    const { sim, p, tier, prof, role } = this, G = sim.map.grid, t = sim.time, n = c.n, wants = [], cyc = sim.eco.incomePerCycle(p), farms = (n.farm || 0), pumps = (n.oil_pump || 0);
    // Only commit to as many sites as the crew can actually work on.
    let sites = 0; for (const s of p.structs) if (!s.proxy && (!s.done || s.upgrade) && !STRUCTURES[s.type].mine) sites++; const room = sites < c.builders.length + (tier >= 3 ? 1 : 0);
    const add = (pri, cost, run, save = true, unit = false) => { if (unit || room || pri >= 78) wants.push({ pri, cost, run, save }); };
    // builders
    const goalB = [2, 2, 3, 4, 4][tier]; const haveB = n.builder || 0;
    if (haveB < goalB && p.core.queue.length < 2) add(haveB === 0 ? 100 : haveB < 2 ? 88 : 66, 200, () => this.do({ type: 'queue', sid: p.core.id, utype: 'builder' }), true, true);
    // farms -> pumps -> gold, ranked by ROI = income / cost
    const freeFarm = this.farmland.filter((h) => !sim.structAt[h] && !this.allyClaims(h) && this.safe(h));
    const near = freeFarm.filter((h) => G.dist(h, this.home) <= 5);
    if (near.length) add(90, 800, () => this.placeAt('farm', near[0]));
    const pumpOk = [t > 360, farms + pumps >= 3 || !near.length, farms + pumps >= 3 || !near.length, true, true][tier];
    if (pumpOk) for (const s of p.structs) if (s.type === 'farm' && s.done && !s.upgrade) { add(80, 2800, () => this.placeAt('oil_pump', s.hex)); break; }
    if (tier >= 1) {
      const gold = this.gold.filter((h) => !sim.structAt[h] && !this.allyClaims(h) && this.safe(h) && G.dist(h, this.home) <= (tier === 1 ? 6 : (tier === 2 ? 17 : 21) * this.K));
      if (gold.length && (pumps || tier >= 2) && (n.gold_mine || 0) < 5) add(G.dist(gold[0], this.home) <= 6 ? 78 : 60, 4500, () => this.placeAt('gold_mine', gold[0]));
      const far = freeFarm.filter((h) => G.dist(h, this.home) > 5 && G.dist(h, this.home) <= (tier >= 3 ? 19 : 16) * this.K);
      if (tier >= 2 && far.length && t > [0, 0, 200, 130, 100][tier]) add(56, 2800, () => this.placeAt('oil_pump', far[0]));
    }
    if (tier >= 2 && n.harbor && (n.oil_rig || 0) < 3) {
      const oil = this.oil.filter((h) => !sim.structAt[h] && !this.allyClaims(h) && this.safe(h));
      if (oil.length) { if (!(n.builder_boat)) add(64, 1500, () => this.queueAt('harbor', 'builder_boat'), true, true); else add(63, 7500, () => this.placeAt('oil_rig', oil[0])); }
    }
    // housing at >= 80% utilisation
    const used = p.pop / Math.max(1, p.popCap), pendingHouse = p.structs.some((s) => s.type === 'house' && !s.done);
    if (used >= 0.8 && (n.house || 0) < 6 && (!pendingHouse || (tier >= 2 && p.coins > 9000))) add(tier >= 2 ? (t > 100 ? 79 : 72) : 58, 4000, () => this.placeBase('house', 'back'));
    // tech
    // Always leave housing free for the builder crew, or a bot at cap that loses its builders can never recover.
    const mil = c.milPop, ratioCap = Math.min(prof.max_active_military_ratio_of_cap * p.popCap, p.popCap - goalB), roomMil = mil < ratioCap - 0.5;
    if (!haveB && p.pop >= p.popCap && p.core.queue.length) { const u = p.units.filter((x) => !x.dead && !x.inside).sort((a, b) => a.def.cost - b.def.cost)[0]; if (u && this.act()) this.do({ type: 'sell', ids: [u.id] }); }
    if (!n.training_camp) add(threat ? 95 : t > 40 || tier >= 3 ? 82 : 76, 2200, () => this.placeBase('training_camp', 'front'));
    const eco = cyc >= [2000, 2800, 3600, 3600, 3600][tier];
    if (tier >= 1 && !n.vehicle_factory && n.training_camp && eco) add(role === 'siege_anchor' || tier >= 3 ? 71 : 62, 5000, () => this.placeBase('vehicle_factory', 'front'));
    if (tier === 0 && !n.vehicle_factory && t > 480 && n.training_camp) add(50, 5000, () => this.placeBase('vehicle_factory', 'front'));
    if (!n.harbor && this.navyOk && tier >= 1 && cyc >= 4500 && (role === 'siege_naval' || (tier >= 2 && (role === 'economy_air' || tier >= 3) && t > 170) || (tier >= 1 && this.board.comp.destroyer && t > 240))) add(role === 'siege_naval' ? 65 : 55, 3500, () => this.placeHarbor());
    const heliOk = [false, t > 720 && cyc > 6000 && role === 'economy_air', t > 420 && cyc > 6000, t > (role === 'economy_air' ? 270 : 340) && cyc > 6000, t > (role === 'economy_air' ? 210 : 300) && cyc > 6000][tier];
    const pads = n.helipad || 0; if (heliOk && pads < [0, 1, 1, 2, 3][tier] && (pads === 0 || p.coins > 45000)) add(role === 'economy_air' ? 61 : 48, 35000, () => this.placeBase('helipad', 'back'), role === 'economy_air' && cyc > 9000);
    if (tier >= 1 && !n.hospital && t > 240 && n.vehicle_factory) add(54, 3000, () => this.placeBase('hospital', 'front'));
    if (sim.opts.fog && tier >= 1 && (n.radar_tower || 0) < (tier >= 4 ? 3 : 1) && t > 200) add(46, 2500, () => (tier >= 3 && (n.radar_tower || 0) > 0 ? this.placeForward('radar_tower') : this.placeBase('radar_tower', 'front')));
    // spare coins buy more production
    const rich = Math.min(3, Math.floor(p.coins / 40000));
    if (roomMil && p.coins > 9000 + 2500 * (4 - tier)) { if ((n.training_camp || 0) < Math.min(6, [1, 2, 3, 4, 4][tier] + (tier ? rich : 0))) add(44, 2200, () => this.placeBase('training_camp', 'front'), false); if (tier >= 1 && (n.vehicle_factory || 0) < Math.min(4, [0, 1, 2, 3, 3][tier] + (tier > 1 ? rich : 0))) add(43, 5000, () => this.placeBase('vehicle_factory', 'front'), false); }
    this.defences(c, add, t, cyc);
    // units
    if (roomMil && used < 0.999) {
      const depth = [1, 1, 2, 2, 3][tier], pri = threat?.own ? 92 : mil < [3, 6, 8, 10, 10][tier] && t > 60 ? 79 : 52;
      for (const s of p.structs) {
        if (!s.done || !s.def.produces || s.type === 'core' || s.blocked || s.queue.length >= depth || (s.proxy && (s.full || threat?.own))) continue;
        const u = this.pickUnit(s, c); if (!u) continue; add(pri + (s.queue.length ? -6 : 0) + (s.proxy && !threat?.own ? 4 : 0) + sim.rnd() * 3, UNITS[u].cost, () => this.do({ type: 'queue', sid: s.id, utype: u }), s.type === 'helipad' ? cyc > 9000 : true, true);
      }
    }
    wants.sort((a, b) => b.pri - a.pri); let budget = p.coins;
    for (const w of wants) {
      if (this.tokens < 1) break;
      if (w.cost <= budget) { const err = w.run(); if (err !== false) { this.act(); if (!err) { budget = Math.min(budget - w.cost, p.coins); } } }
      else if (w.save) budget -= w.cost * [0.35, 0.6, 0.8, 0.9, 0.9][tier];
      if (budget < 200) break;
    }
  }
  pickUnit(s, c) {
    const { tier, role, board, sim } = this, n = c.n, comp = board.comp, cyc = sim.eco.incomePerCycle(this.p);
    const foeInf = (comp.gunner || 0) + (comp.shotgunner || 0) + (comp.sniper || 0) + (comp.rocketeer || 0) + (comp.scout || 0) + (comp.medic || 0), foeVeh = (comp.light_tank || 0) + (comp.heavy_tank || 0) + (comp.humvee || 0) + (comp.missile_truck || 0), foeAir = comp.light_helicopter || 0, forts = [...board.known.values()].filter((k) => k.type === 'wall' || k.type === 'cannon_turret' || k.type === 'gatling_turret' || k.type === 'gate').length; let gat = 0, can = 0; for (const k of board.known.values()) if (k.type === 'gatling_turret') gat++; else if (k.type === 'cannon_turret') can++;
    const W = {}; const cnt = this.prof.micro_behaviors.counter_composition_switching ? (tier === 1 ? 0.5 : 1) : 0;
    if (s.type === 'training_camp') {
      Object.assign(W, tier === 0 ? { gunner: 5, scout: 3, shotgunner: 2, rocketeer: 0.6 } : tier === 1 ? { gunner: 3.4, rocketeer: 4, shotgunner: 1, sniper: 1, medic: 0.6, scout: 0.3 } : { gunner: 1.6, rocketeer: 5.5, shotgunner: 0.6, sniper: 2.2, medic: 0.8, scout: 0.2 });
      W.rocketeer += cnt * (foeVeh * 0.9 + foeAir * 2.5); W.sniper = (W.sniper || 0) + cnt * foeInf * 0.35; W.shotgunner += cnt * foeInf * 0.2; W.rocketeer += cnt * (can + gat) * 0.3; W.gunner *= 1 + cnt * Math.min(1, can * 0.15) - cnt * Math.min(0.5, gat * 0.1);
      W.flamethrower = [0, 0.5, 0.7, 0.9, 1][tier] + cnt * foeInf * 0.12; W.mortar = (n.mortar || 0) >= 2 + tier ? 0 : (sim.time > 540 ? 1.2 : 0) + [0, 0.5, 1, 1.3, 1.6][tier] + cnt * (gat + can) * 0.25;
      if ((n.medic || 0) >= (tier >= 2 ? 3 : 1)) W.medic = 0; if ((n.scout || 0) >= 2 && tier) W.scout = 0;
    } else if (s.type === 'vehicle_factory') {
      Object.assign(W, tier <= 1 ? { light_tank: 2.4, humvee: tier ? 2.6 : 1, heavy_tank: tier ? 2 : 0.5, missile_truck: tier ? 0.6 : 0 } : { heavy_tank: 3, humvee: role === 'skirmish_harass' ? 4 : 3, light_tank: 0.8, missile_truck: role === 'siege_anchor' ? 2.6 : 1.4 });
      if ((n.motorcycle || 0) < (role === 'skirmish_harass' ? 4 : 2)) W.motorcycle = role === 'skirmish_harass' ? 2 : 0.8; W.aa_truck = (n.aa_truck || 0) < 3 && tier ? foeAir * 2.2 + (board.airSeen ? 0.5 : 0) : 0;
      W.humvee += cnt * foeInf * 0.25; W.heavy_tank += cnt * (foeVeh * 0.4 + gat * 0.6); W.heavy_tank *= 1 - cnt * Math.min(0.45, can * 0.09); if (this.prof.builds_missile_trucks) W.missile_truck += cnt * forts * 0.35; else W.missile_truck = 0;
      const drag = Math.max(0, (sim.time - 600) / 240); if (W.missile_truck) W.missile_truck += drag * 1.6; W.heavy_tank += drag; if ((n.missile_truck || 0) >= [0, 1, 3, 4, 5][tier] + Math.min(2, Math.floor(drag))) W.missile_truck = 0; if ((n.humvee || 0) >= (role === 'skirmish_harass' ? 9 : 7)) W.humvee = 0;
    } else if (s.type === 'harbor') {
      if (tier < 1) return null; const nav = role === 'siege_naval' || (comp.destroyer || 0) >= 2;
      if ((n.destroyer || 0) < (nav ? 4 : 1)) W.destroyer = 3; if ((n.submarine || 0) < (nav ? 2 : 0) + (comp.destroyer ? 1 : 0)) W.submarine = 1.5; if ((n.missile_cruiser || 0) < (nav && tier >= 2 ? 2 : 0) && n.destroyer) W.missile_cruiser = 2; if ((n.speedboat || 0) < (nav ? 3 : 2)) W.speedboat = n.speedboat ? 1.2 : 2.2;
      if (!n.barge && sim.time > [0, 420, 300, 260, 220][tier] && (nav || tier >= 3)) W.barge = 3;
    } else if (s.type === 'helipad') { if ((n.light_helicopter || 0) < [0, 1, 2, 3, 4][tier]) W.light_helicopter = 1; if (tier >= 2 && (n.bomber || 0) < tier - 1) W.bomber = 0.8; }
    else if (s.type === 'forward_base') Object.assign(W, { gunner: 1.5, rocketeer: 4 + foeVeh * 0.5, flamethrower: 1, mortar: (n.mortar || 0) < 3 ? 1.2 : 0 });
    for (const u in W) if (!sim.can(this.p, u)) W[u] = 0;
    if (cyc < 3000) for (const u in W) if (UNITS[u].cost > 5000) W[u] *= 0.3;
    let sum = 0; for (const u in W) sum += Math.max(0, W[u]); if (sum <= 0) return null; let r = sim.rnd() * sum; for (const u in W) { r -= Math.max(0, W[u]); if (r <= 0 && W[u] > 0) return u; } return null;
  }
  // ---- placement ----
  crowd(h) { const { sim } = this, nb = sim.map.grid.nb; let k = 0; for (let d = 0; d < 6; d++) { const j = nb[h * 6 + d]; if (j < 0 || sim.structAt[j] || !(sim.map.pass[j] & 1)) k++; } return k; }
  // Never wall the team in: every living ally must still be able to march out of the base through every lane.
  seals(h) { this.sim.path.solid = true; const r = this._seals(h); this.sim.path.solid = false; return r; } // planned blueprints count as walls too
  _seals(h) {
    const { sim, p } = this, G = sim.map.grid;
    for (const L of this._lanes) if (h === L || G.dist(h, L) === 1) return true;
    // A building may only take its own hex: if flood fill from the ways out loses any other cell, it would trap someone.
    const base = this.reach(-1); return this.reach(h) < base - 1;
  }
  sealsEdge(h, d) { const { path } = this.sim; path.solid = true; const r = this.reach(-1, h * 6 + d) < this.reach(-1); path.solid = false; return r; }
  reach(block, edge = -1) {
    const { sim, p } = this, G = sim.map.grid, seen = this._seen || (this._seen = new Uint8Array(sim.map.n)); seen.fill(0); const q = [], edge2 = edge < 0 ? -1 : G.nb[edge] * 6 + (edge % 6 + 3) % 6; let n = 0;
    for (const L of this._lanes) if (!seen[L]) { seen[L] = 1; q.push(L); }
    while (q.length) { const i = q.pop(); n++; for (let d = 0; d < 6; d++) { const j = G.nb[i * 6 + d]; if (j < 0 || seen[j] || j === block || G.q[j] * this.side > -sim.map.baseQ || !sim.map.landStep(i, d) || sim.path.blocked(p.team, j, 1) || sim.path.shut(p.team, i, d) || i * 6 + d === edge || i * 6 + d === edge2) continue; seen[j] = 1; q.push(j); } }
    return n;
  }
  // If a lane still ends up shut (a teammate's building, a sold gate), clear our own obstruction.
  unblock() {
    const { sim, p } = this; if (sim.time < (this.nextUnblock || 0)) return; this.nextUnblock = sim.time + 12;
    const a = sim.freeNear('infantry', p.team, this.home); if (this._lanes.some((L) => sim.path.find(p.team, 'infantry', a, L).reached)) return;
    let best = null; for (const L of this._lanes) { const r = sim.path.find(p.team, 'infantry', a, L, { breach: 'own' }); if (r.reached && (!best || r.cells.length < best.cells.length)) best = r; }
    if (best) { const s = sim.path.firstBlock(p.team, 'infantry', a, best.cells)?.s; if (s && s.team === p.team) { if (s.owner === p.idx) this.do({ type: 'sell', ids: [s.id] }); else if (sim.players[s.owner].human) { if (sim.time > (this.nagged || 0)) { this.nagged = sim.time + 90; sim.emit({ t: 'chat', from: p.idx, msg: `Your ${s.def.name} is blocking my way out of the base. A Gate would let us both through.` }); } } else if (s.def.teammate_can_demolish) this.do({ type: 'demolish', target: s.id }); } }
  }
  mine(h) { const { sim, p } = this, G = sim.map.grid, d = G.dist(h, this.home); for (const q of sim.players) if (q !== p && q.team === p.team && q.alive && G.dist(h, q.core.hex) < d + (q.human ? 1 : 0)) return false; return true; }
  bestSpot(list) { list.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(40, list.length); i++) if (!this.seals(list[i][1])) return list[i][1]; return -1; }
  placeBase(type, where) {
    const { sim, p } = this, G = sim.map.grid, m = sim.map; const spots = [], hx = G.x[this.home];
    for (const h of G.disc(this.home, 8)) {
      if (sim.structAt[h] || m.terrain[h] === T.FARM || m.terrain[h] === T.GOLD || !m.buildable(h) || !this.mine(h) || sim.build.check(p, type, h, true)) continue;
      const d = G.dist(h, this.home), f = (G.x[h] - hx) * this.side / 9, k = this.crowd(h); if (d < 2 || k > 3) continue; // leave a ring around the core clear
      if (where !== 'turret' && G.dist(h, this.staging) < 2) continue;
      let s = d * 0.8 + k * 1.1 + sim.rnd() * 0.9; if (where === 'back') s += f * 0.9; else if (where === 'front') s -= f * 0.35; else if (where === 'turret') s += Math.abs(d - 3) * 1.5 - f * 0.9;
      spots.push([s, h]);
    }
    const best = this.bestSpot(spots); if (best < 0) return false; return this.do({ type: 'build', btype: type, hex: best });
  }
  placeNear(type, around, r = 2) { const { sim, p } = this, G = sim.map.grid, spots = []; for (const h of G.disc(around, r)) { if (sim.map.terrain[h] === T.FARM || sim.map.terrain[h] === T.GOLD || !this.mine(h) || sim.build.check(p, type, h, true) || this.crowd(h) > 3) continue; const s = G.dist(h, around) - (G.x[h] - G.x[around]) * this.side / 18 + sim.rnd() * 0.5; spots.push([s, h]); } const best = this.bestSpot(spots); return best < 0 ? false : this.do({ type: 'build', btype: type, hex: best }); }
  placeForward(type) { const s = this.p.structs.filter((x) => x.done && !x.proxy && x.type !== 'wall').sort((a, b) => (b.x - a.x) * this.side)[0]; return s ? this.placeNear(type, s.hex, 3) : false; }
  placeHarbor() {
    const { sim, p } = this, G = sim.map.grid; let best = -1, bs = 1e9; const north = G.r[this.home] + G.q[this.home] / 2;
    for (let h = 0; h < sim.map.n; h++) { if (!this.port(h)) continue; const d = G.dist(h, this.home); if (d > 9 * this.K) continue; const s = d + (this.board.heat[h] || 0) * 2 - (north ? Math.abs(G.r[h] + G.q[h] / 2) * 0.12 : 0); if (s < bs) { bs = s; best = h; } }
    return best < 0 ? false : this.placeAt('harbor', best);
  }
  // Place now if in range, otherwise send a builder (or builder boat) to walk there first.
  placeAt(type, hex) {
    const { sim, p } = this, err = sim.build.check(p, type, hex, false); if (!err) { this.board.claims.set(hex, { owner: p.idx, at: sim.time }); return this.do({ type: 'build', btype: type, hex }); }
    if (!err.startsWith('Too far') || this.expedition) return false; const crew = type === 'oil_rig' ? this.c.boats : this.c.builders; if (!crew.length || (type !== 'oil_rig' && crew.length < 2)) return false;
    const u = crew.filter((x) => !x.inside && !x.ploy).sort((a, b) => sim.map.grid.dist(a.hex, hex) - sim.map.grid.dist(b.hex, hex))[0]; if (!u) return false;
    if (!sim.path.find(p.team, u.domain, u.hex, hex, { within: 3 }).reached) { this.board.claims.set(hex, { owner: (p.idx + 1) % sim.players.length, at: sim.time }); return false; }
    this.expedition = { type, hex, id: u.id, at: sim.time }; this.board.claims.set(hex, { owner: p.idx, at: sim.time }); sim.goNear(u, hex, 2); u.order = { t: 'move', hex }; u.holdUntil = sim.time + 40 * this.K; return null;
  }
  expeditions() {
    const x = this.expedition; if (!x) return; const { sim, p } = this, u = sim.byId.get(x.id);
    if (!u || u.dead || sim.time - x.at > 70 * this.K || sim.structAt[x.hex] || !this.safe(x.hex)) { this.expedition = null; if (u) { u.holdUntil = 0; if (!u.dead) sim.clearOrder(u); } return; }
    if (sim.map.grid.dist(u.hex, x.hex) <= 3) { if (p.coins < STRUCTURES[x.type].cost) return; if (this.act()) { sim.clearOrder(u); u.holdUntil = 0; sim.halt(u); this.do({ type: 'build', btype: x.type, hex: x.hex }); this.expedition = null; } }
    else if (!u.moving) { sim.goNear(u, x.hex, 2); u.order = { t: 'move', hex: x.hex }; if (!u.moving) this.expedition = null; }
  }
  queueAt(stype, utype) { const s = this.p.structs.find((x) => x.type === stype && x.done && x.queue.length < 2); return s ? this.do({ type: 'queue', sid: s.id, utype }) : false; }
  // ---- defence planner ----
  defences(c, add, t, cyc) {
    const { sim, p, tier, board, role } = this, n = c.n, G = sim.map.grid, m = sim.map; if (tier === 0) { if (t > 300 && !n.gatling_turret) add(41, 3000, () => this.placeBase('gatling_turret', 'turret'), false); else if (t > 420 && !n.cannon_turret) add(40, 3500, () => this.placeBase('cannon_turret', 'turret'), false); return; }
    const packed = sim.players.filter((q) => !q.absent).length > 6; // four bases side by side cover each other
    const nc = n.cannon_turret || 0, ng = n.gatling_turret || 0, tur = nc + ng, goalT = Math.min(10, [0, 2, 3, 4, 5][tier] + (role === 'siege_anchor' ? 1 : 0)) - Math.floor(Math.max(0, t - (packed ? 540 : 840)) / 150) - (packed ? 1 : 0); // fewer replacements as a match drags on, so stand-offs end. Which turret: whatever the enemy brings, otherwise an even mix
    if (tur < goalT && t > [0, 200, 170, 150, 130][tier] && cyc > 4000) { const C = board.comp || {}, inf = (C.gunner || 0) + (C.shotgunner || 0) + (C.sniper || 0) + (C.rocketeer || 0), veh = ((C.light_tank || 0) + (C.heavy_tank || 0) + (C.humvee || 0)) * 2, lean = Math.max(-1.5, Math.min(1.5, (inf - veh) * 0.25)), ty = ng - nc < lean + 0.5 && ng < 8 ? 'gatling_turret' : 'cannon_turret'; add(50 - tur * 3, STRUCTURES[ty].cost, () => (tur % 2 ? this.placeBase(ty, 'turret') : this.guardOil(ty)), false); }
    if (sim.can(p, 'watchtower') && (n.watchtower || 0) < (packed ? 1 : [0, 1, 2, 2, 3][tier]) && t > 150) add(38, 1200, () => this.placeBase('watchtower', 'turret'), false);
    if (sim.can(p, 'artillery') && tier >= 2 && (n.artillery || 0) < (packed ? 1 : tier - 1) && (!packed || t < 840) && cyc > 8000 && t > 300) add(45, 14000, () => this.placeBase('artillery', 'turret'), false);
    if (sim.can(p, 'forward_base') && tier >= 2 && !n.forward_base && cyc > 7000 && t > 260) add(49, 9000, () => this.placeForward('forward_base'), false);
    const hitBySiege = board.siegeHit, hitByAir = board.airHit;
    const wantMD = tier === 1 ? hitBySiege : tier >= 2 ? board.siegeSeen && t > 260 : false, wantAA = tier === 1 ? hitByAir : tier >= 2 ? board.airSeen || t > [0, 0, 540, 420, 360][tier] : false;
    if (wantMD && (n.missile_defense || 0) < [0, 1, 2, 3, 4][tier] && cyc > 6000) add(53 - (n.missile_defense || 0) * 6, 16000, () => this.placeNear('missile_defense', (n.missile_defense || 0) % 2 ? this.oilHex() : this.home, 3) || this.placeBase('missile_defense', 'turret'), false);
    if (wantAA && (n.air_defense || 0) < [0, 1, 2, 3, 4][tier] && cyc > 5000) add((board.airSeen ? 62 : 47) - (n.air_defense || 0) * 6, 12000, () => this.placeNear('air_defense', (n.air_defense || 0) % 2 ? this.oilHex() : this.home, 3) || this.placeBase('air_defense', 'turret'), false);
    // Where a bridge landing is the only way into the base, a gate there holds the lane.
    if (tier >= 2 && t > [0, 0, 260, 200, 170][tier] && cyc > 5000) {
      for (const land of sim.map.landings[p.idx]) if (this.safe(land)) for (let d = 0; d < 6; d++) if (m.terrain[G.nb[land * 6 + d]] === T.BRIDGE && !sim.build.check(p, 'gate', land, true, d)) add(42, STRUCTURES.gate.cost, () => this.do({ type: 'build', btype: 'gate', hex: land, side: d }), false);
      // Walls go on the enemy-facing sides of turrets and pumps, where they soak up blast damage without closing any path.
      if ((n.wall || 0) < [0, 0, 3, 6, 9][tier]) { const w = this.wallSpot(); if (w) add(30, STRUCTURES.wall.cost, () => this.do({ type: 'build', btype: 'wall', hex: w[0], side: w[1] }), false); }
    }
    // Mines
    const mines = n.anti_tank_mine || 0, goalM = [0, 2, 4, 8, 12][tier]; if (mines < goalM && t > [0, 330, 240, 200, 170][tier] && cyc > 5000) { const h = this.mineSpot(); if (h >= 0) add(34, 800, () => this.do({ type: 'build', btype: 'anti_tank_mine', hex: h }), false); }
    if (tier >= 2 && c.boats.length && (n.naval_mine || 0) < tier + 1 && n.oil_rig && cyc > 8000) { const rig = p.structs.find((s) => s.type === 'oil_rig'); const h = rig && [...G.disc(rig.hex, 2)].find((x) => x !== rig.hex && !sim.build.check(p, 'naval_mine', x, true) && G.x[x] * this.side > G.x[rig.hex] * this.side); if (h) add(33, 900, () => this.do({ type: 'build', btype: 'naval_mine', hex: h }), false); }
  }
  wallSpot() { const { sim, p } = this; for (const s of p.structs) { if (!s.done || (s.type !== 'cannon_turret' && s.type !== 'gatling_turret' && s.type !== 'oil_pump' && s.type !== 'gold_mine')) continue; for (const d of this.side > 0 ? [0, 5] : [3, 2]) if (!sim.build.check(p, 'wall', s.hex, true, d) && !this.sealsEdge(s.hex, d)) return [s.hex, d]; } return null; }
  oilHex() { const s = this.p.structs.find((x) => x.type === 'oil_pump' || x.type === 'gold_mine'); return s ? s.hex : this.home; }
  guardOil(type) { return this.placeNear(type, this.oilHex(), 3) || this.placeBase(type, 'turret'); }
  mineSpot() {
    const { sim, p, tier } = this, G = sim.map.grid, L = sim.map.chokes[p.idx], around = L >= 0 ? L : this.staging, opts = [];
    for (const h of G.disc(around, 3)) { if (sim.build.check(p, 'anti_tank_mine', h, true)) continue; const t = sim.map.terrain[h]; if (t === T.FARM || t === T.GOLD) continue; let s = G.dist(h, around) + sim.rnd(); if (t === T.BRIDGE) s -= 2; if (t === T.BUSH && tier >= 3) s -= 1.5; if (tier >= 3) for (let d = 0; d < 6; d++) if (sim.structAt[G.nb[h * 6 + d]]?.def.mine) { s -= 0.8; break; } opts.push([s, h]); }
    opts.sort((a, b) => a[0] - b[0]); return opts.length ? opts[0][1] : -1;
  }
  // ---- squads ----
  free(list) { return list.filter((u) => !u.ai || u.ai === 'main'); }
  send(units, hex, extra) { const ids = units.filter((u) => u.order?.hex !== hex || !u.order).map((u) => u.id); if (!ids.length) return; if (this.act()) this.do({ type: 'amove', ids, hex, ...extra }); }
  defend(c, threat) {
    if (!threat) { if (this.mode === 'defend') this.mode = 'gather'; return; }
    const { sim, tier } = this, G = sim.map.grid; if (!threat.own && this.tier === 1 && this.mode === 'attack') return;
    const C = this.p.core, crisis = threat.own && (C.hp < C.maxHp * 0.55 || this.board.enemyPower(this.home, 6) > this.p.units.reduce((a, u) => a + (u.def.weapons.length && G.dist(u.hex, this.home) < 9 ? val(u) : 0), 0) * 1.6 + 5000);
    if (this.mode === 'attack' && !(crisis && tier >= 1 && c.army.some((u) => u.ai === 'atk' && G.dist(u.hex, this.home) < 15))) { // an assault under way is never recalled for pinpricks; home units respond
      const home = c.army.filter((u) => u.ai !== 'atk' && u.ai !== 'hold' && G.dist(u.hex, this.home) < 9); if (home.length) this.send(home, threat.hex); return;
    }
    if (!crisis && !threat.core && this.board.enemyPower(threat.hex, 5) < 4000) { const few = c.army.filter((u) => !u.engaged && u.ai !== 'hold' && u.ai !== 'raid' && G.dist(u.hex, threat.hex) < 9).slice(0, 8); if (few.length) this.send(few, threat.hex); return; }
    if (!threat.own && this.tier < 3 && G.dist(threat.hex, this.home) > 12 * this.K) return;
    this.mode = 'defend'; this.atk = null; const list = c.army.filter((u) => u.ai !== 'hold' && u.type !== 'missile_truck' && (u.ai !== 'ploy' || (threat.own && crisis && G.dist(u.hex, this.home) < 14))); list.forEach((u) => { u.ai = 'main'; });
    const go = list.filter((u) => !u.engaged && (threat.own || G.dist(u.hex, threat.hex) < 26 * this.K)); if (go.length) this.send(go, threat.hex);
  }
  pings(c) {
    const { sim, p, board } = this, G = sim.map.grid;
    for (const q of board.pings) {
      if (q.from === p.idx || q.taken.has(p.idx)) continue;
      if (q.kind === 'attack') { // nearest free allied AI commits its primary squad
        if (q.lead != null) continue; const allies = sim.bots.filter((b) => b && b.p.alive && b.p.team === p.team).map((b) => [b, b.p.units.filter((u) => u.def.weapons.length && u.domain !== 'naval').length, G.dist(b.home, q.hex)]).filter((x) => x[1] > 0).sort((a, b) => (a[2] - a[1] * 0.4) - (b[2] - b[1] * 0.4));
        if (!allies.length || allies[0][0] !== this) continue; q.lead = p.idx; q.taken.add(p.idx); const g = this.free(c.army).filter((u) => u.def.weapons.length || u.type === 'medic'); if (!g.length) { sim.emit({ t: 'chat', from: p.idx, msg: 'No army ready for that attack yet.' }); continue; }
        g.forEach((u) => { u.ai = 'atk'; }); this.mode = 'attack'; this.atk = { hex: q.hex, until: sim.time + 90 * this.K, ping: true, start: g.length }; if (this.act()) this.do({ type: 'amove', ids: g.map((u) => u.id), hex: q.hex }); sim.emit({ t: 'chat', from: p.idx, msg: `Attacking your ping with ${g.length} unit${g.length > 1 ? 's' : ''}.` });
      } else if (q.kind === 'defend') {
        q.taken.add(p.idx); const g = [...c.army.filter((u) => u.ai !== 'atk' && u.def.weapons.length && (u.def.speed >= 5.4 || G.dist(u.hex, q.hex) < 14)), ...c.helis.filter((u) => u.hp > u.maxHp * 0.5)]; if (g.length && this.act()) { this.mode = 'gather'; g.forEach((u) => { u.ai = 'hold'; u.holdAt = q.hex; u.holdTill = sim.time + 40; }); this.do({ type: 'amove', ids: g.map((u) => u.id), hex: q.hex }); sim.emit({ t: 'chat', from: p.idx, msg: `Sending ${g.length} unit${g.length > 1 ? 's' : ''} to defend.` }); }
      } else if (q.kind === 'help') {
        q.taken.add(p.idx); const core = sim.players[q.from].core; const g = c.builders.slice(0, Math.max(1, c.builders.length - 1)); if (!core.dead && core.hp < core.maxHp * 0.7) { if (g.length && this.act()) { this.do({ type: 'work', ids: g.map((u) => u.id), target: core.id }); sim.emit({ t: 'chat', from: p.idx, msg: `Builders are on the way to repair your Core.` }); } } else if (!core.dead) sim.emit({ t: 'chat', from: p.idx, msg: 'Your Core is above 70% health, so I am keeping my builders for now.' });
      }
    }
  }
  chooseTarget() {
    const { sim, p, tier, board, role } = this, G = sim.map.grid, cores = this.enemyCores.filter((c) => sim.players[c.idx].alive); if (!cores.length) return null;
    const list = [...board.known.values()].filter((k) => sim.players[k.owner].alive && !STRUCTURES[k.type].mine && k.type !== 'wall' && k.type !== 'gate' && k.type !== 'oil_rig' && k.type !== 'harbor');
    if (tier === 0) { list.sort((a, b) => G.dist(a.hex, this.home) - G.dist(b.hex, this.home)); return list[0]?.hex ?? cores.sort((a, b) => G.dist(a.hex, this.home) - G.dist(b.hex, this.home))[0].hex; }
    const wish = p.team === 0 && sim.story ? sim.story.targets.filter((s) => !s.dead) : []; // your friends know what the mission is about
    const team = tier >= 2 || (tier === 1 && (sim.time > 720 || (p.team === 0 && !!sim.story))); if (team && board.joint && sim.players[board.joint.owner].alive) return board.joint.hex;
    // Pick a victim: nearest for Normal, weakest and least defended for higher tiers.
    const sc = cores.map((c) => { const q = sim.players[c.idx]; let s = G.dist(c.hex, this.home) - (q.core.target && p.team === 0 ? 16 : 0) - wish.filter((x) => x.owner === c.idx).length * 6 - (c.idx === 0 && tier >= 4 && sim.story ? 8 : 0); if (c.idx === this.schemes.foe && sim.time < this.schemes.angry) s -= 7; if (tier >= 2) { s += board.enemyPower(c.hex, 7) / 2500; if (board.known.has(q.core.id) || tier >= 3) s -= (1 - q.core.hp / q.core.maxHp) * 14; } return [s, c]; }).sort((a, b) => a[0] - b[0]);
    const victim = sc[0][1]; let hex = victim.hex;
    if (tier >= 3 || role === 'skirmish_harass') { const eco = list.filter((k) => k.owner === victim.idx && STRUCTURES[k.type].income_per_cycle && k.type !== 'core' && G.dist(k.hex, victim.hex) > 3); if (eco.length && sim.rnd() < 0.45) hex = eco[0].hex; }
    const mark = wish.filter((x) => x.owner === victim.idx)[0]; if (mark && sim.rnd() < 0.7) hex = mark.hex;
    if (team) board.joint = { hex, owner: victim.idx, by: p.idx, until: sim.time + 100 * this.K, at: sim.time, ready: new Set(), lane: -1 };
    return hex;
  }
  army(c, threat) {
    const { sim, p, tier, board } = this, G = sim.map.grid, t = sim.time, late = tier >= 1 && t > [0, 720, 540, 480, 420][tier];
    for (const u of c.army) { if (u.ai === 'hold' && t > u.holdTill) u.ai = 'main'; if (u.ai === 'evac' && u.hp >= u.maxHp * 0.9) u.ai = 'main'; if (u.ai === 'drop' && !u.inside && !u.order && t > (u.dropT || 0) + 30) u.ai = 'main'; }
    const fighters = this.free(c.army).filter((u) => u.type !== 'medic'), meds = this.free(c.army).filter((u) => u.type === 'medic');
    if (this.mode === 'attack') {
      const g = c.army.filter((u) => u.ai === 'atk'), A = this.atk; if (!A || g.length < Math.max(1, A.start * [0, 0.2, 0.25, 0.25, 0.25][tier]) || t > A.until) { this.endAttack(g, tier >= 1); return; }
      let cx = 0, cz = 0; for (const u of g) { cx += u.x; cz += u.z; } const ch = G.atWorld(cx / g.length, cz / g.length), mid = ch >= 0 ? ch : g[0].hex;
      if (tier >= 2 && !A.ping && A.leg < (A.legs?.length || 0)) { let mine = 0; for (const u of sim.foes[1 - p.team]) if (u.kind === 'u' && !u.dead && u.def.weapons.length && G.dist(u.hex, mid) <= 7) mine += val(u); const foe = board.enemyPower(mid, 7); A.bad = foe > mine * [9, 9, 2.8, 2.6, 2.4][tier] * (1 + Math.max(0, t - 840) / 900) ? (A.bad || 0) + 1 : 0; if (A.bad >= 3) { this.endAttack(g, true); return; } }
      const tgtS = sim.structAt[A.hex], gone = sim.fog.vis[p.team][A.hex] && !(tgtS && tgtS.team !== p.team) && G.dist(mid, A.hex) <= 4 && !g.some((u) => u.engaged);
      if (gone) { const nx = this.nextNear(mid); if (nx < 0) { this.endAttack(g, false); return; } A.hex = nx; A.until = t + 70; if (this.act()) this.do({ type: 'amove', ids: g.map((u) => u.id), hex: nx }); return; }
      if (A.legs && A.leg < A.legs.length) { // hold at each waypoint until most of the column has caught up
        const L = A.legs[A.leg], here = g.filter((u) => G.dist(u.hex, L) <= (A.leg === A.legs.length - 1 ? 5 : 4)).length, fight = g.filter((u) => u.engaged).length;
        const J = (tier >= 2 || late || (p.team === 0 && sim.story)) && A.leg === 0 ? board.joint : null; // last stop before the enemy bridge: wait for partners and for the odds
        if (J && t - A.legAt < 60 * this.K) {
          if (here >= g.length * 0.6) J.ready.add(p.idx); const mates = sim.bots.filter((b) => b && b.p.team === p.team && b.p.alive && b.mode === 'attack' && b.atk?.hex === A.hex && b !== this && !b.atk.ping), late = mates.some((b) => !J.ready.has(b.p.idx) && b.atk.leg <= A.leg);
          let mine = 0; for (const u of sim.foes[1 - p.team]) if (u.kind === 'u' && u.def.weapons.length && G.dist(u.hex, L) <= 6) mine += val(u);
          const foe = Math.max(...A.legs.slice(1).map((h) => board.enemyPower(h, 5)), 0); const wait = !J.ready.has(p.idx) || late || (foe > mine * 1.1 && t - A.legAt < 40);
          if (wait) { const more = fighters.filter((u) => u.ai !== 'atk'); if (more.length) { more.forEach((u) => { u.ai = 'atk'; }); this.send(more, L); } const strag = g.filter((u) => !u.order && !u.engaged && G.dist(u.hex, L) > 5); if (strag.length) this.send(strag, L); A.size = Math.max(A.size, g.length); return; }
        }
        const lastLeg = A.leg === A.legs.length - 1, mid = A.leg > 0; if (here >= g.length * (lastLeg ? 0.6 : mid ? 0.65 : 0.75) || (t - A.legAt > (lastLeg ? 20 : mid ? 24 : 40) * this.K && here >= Math.min(6, g.length * 0.4)) || t - A.legAt > (lastLeg ? 32 : mid ? 48 : 70) * this.K) { A.leg++; A.legAt = t; const nx = A.legs[A.leg] ?? A.hex, go = g.filter((u) => G.dist(u.hex, L) <= 15 || tier < 2), late = g.filter((u) => !go.includes(u));
          if (A.leg === A.legs.length && g.length < A.size * [0, 0.35, 0.4, 0.4, 0.4][tier] && !A.ping) { this.endAttack(g, true); this.nextWave = t + 12; return; } // too few made it: fall back and regroup rather than feed
          if (A.leg === A.legs.length) { A.start = Math.max(3, go.length); A.until = t + 110 * this.K; late.forEach((u) => { u.ai = 'main'; u.pace = 0; }); if (late.length && this.act()) this.do({ type: 'move', ids: late.map((u) => u.id), hex: this.staging }); const core = tier >= 1 && tgtS?.type === 'core' ? tgtS : null, first = core ? go.filter((u) => u.domain === 'land_vehicle' && u.type !== 'missile_truck') : go; const guns = core ? this.guns(go) : []; if (guns.length > 1) { A.shell = t; A.until += 60 * this.K; if (this.act()) this.do({ type: 'attack', ids: guns.map((u) => u.id), target: core.id }); return; } A.rush = core ? t : 0; if (this.act()) this.do(core && first.length ? { type: 'attack', ids: first.map((u) => u.id), target: core.id } : { type: 'amove', ids: go.map((u) => u.id), hex: nx }); }
          else if (this.act()) this.do({ type: 'amove', ids: g.map((u) => u.id), hex: nx }); }
        else if (fight < g.length * 0.3) { const lost = g.filter((u) => !u.order && !u.engaged && G.dist(u.hex, L) > 5); if (lost.length) this.send(lost, L); }
        const join2 = fighters.filter((u) => u.ai !== 'atk'); if (A.leg === 0 && join2.length) { join2.forEach((u) => { u.ai = 'atk'; }); this.send(join2, L); } return;
      }
      const boss = tgtS && tgtS.type === 'core' && tgtS.team !== p.team ? tgtS : null;
      if (boss && A.shell && !A.rush) { // siege first: whatever outranges the beam works on the Core, the rest keeps it safe
        const guns = this.guns(g), more = guns.filter((u) => u.focus !== boss.id); if (guns.length && t - A.shell < 75 * this.K && boss.hp > boss.maxHp * 0.45) { if (more.length && this.act()) this.do({ type: 'attack', ids: more.map((u) => u.id), target: boss.id }); const lost = g.filter((u) => !guns.includes(u) && !u.order && !u.engaged && G.dist(u.hex, A.legs[A.legs.length - 1]) > 4); if (lost.length) this.send(lost, A.legs[A.legs.length - 1]); return; }
      }
      if (boss && tier >= 1) { // the assault: armour soaks the beam first, rocketeers and everyone else follow
        const can = (u) => u.focus !== boss.id && u.type !== 'medic' && u.def.weapons.some((w) => sim.combat.canHit(w, boss)); const tanks = g.filter((u) => u.domain === 'land_vehicle' && u.type !== 'missile_truck' && u.type !== 'aa_truck' && can(u)), rest = g.filter((u) => u.domain !== 'land_vehicle' && u.type !== 'shotgunner' && can(u));
        if (tanks.length && !A.rush) { A.rush = t; if (this.act()) this.do({ type: 'attack', ids: tanks.map((u) => u.id), target: boss.id }); }
        else if (rest.length && (!A.rush || t - A.rush > 1.6)) { A.rush = A.rush || t; if (this.act()) this.do({ type: 'attack', ids: [...tanks, ...rest].map((u) => u.id), target: boss.id }); }
      }
      const idle = g.filter((u) => !u.order && !u.engaged); if (idle.length) this.send(idle, A.hex);
      if (tier >= 2) for (const u of g) if (u.type === 'missile_truck' && !u.engaged && this.tokens > 2) { const s = this.siegeTarget(u); if (s && u.focus !== s.id && this.act()) this.do({ type: 'attack', ids: [u.id], target: s.id }); }
      const join = fighters.filter((u) => u.ai !== 'atk' && G.dist(u.hex, mid) < 6 && G.dist(u.hex, A.hex) < 12); join.forEach((u) => { u.ai = 'atk'; }); return;
    }
    if (this.mode === 'defend') return;
    const full = Math.min(p.popCap - [2, 2, 3, 4, 4][tier], p.popCap * this.prof.max_active_military_ratio_of_cap), need = Math.min(Math.min([3, 12, 18, 21, 23][tier] + (late ? 5 : 0), Math.max(4, p.popCap * ([0.3, 0.5, 0.6, 0.6, 0.6][tier] + (late ? 0.08 : 0)))) * (this.grit || 1), Math.max(4, full * 0.86)), jointCall = (tier >= 2 || late) && board.joint && board.joint.by !== p.idx && t - board.joint.at < 30;
    const power = fighters.reduce((a, u) => a + u.def.housing, 0);
    const seenFoe = [...board.sightings.values()].reduce((a, x) => a + (t - x.at < 40 ? x.v : 0), 0), ours = sim.players.reduce((a, q) => a + (q.team === p.team ? q.units.reduce((b, u) => b + (u.def.weapons.length ? val(u) : 0), 0) : 0), 0), winning = tier >= 1 && ((t > 240 && ours > seenFoe * 2.2 && power >= need * 0.55) || (t < this.counter && power >= Math.max(5, need * 0.7)));
    if ((t >= this.nextWave - (winning ? 30 : 0) && (power >= need || winning)) || (jointCall && power >= need * 0.65)) {
      const hex = this.chooseTarget(); if (hex == null) return; let g = fighters; if (tier === 0) g = fighters.filter((u) => u.domain === 'infantry').slice(0, TIERS.Easy.waveSize); else if (tier === 1) g = fighters.slice(0, Math.ceil(fighters.length * 0.8));
      if (tier >= 1) g = this.schemes.flank(g.concat(meds), hex); g.forEach((u) => { u.ai = 'atk'; }); this.mode = 'attack'; const legs = this.legs(hex); this.atk = { hex, until: t + 230 * this.K, start: g.length, size: g.length, legs, leg: 0, legAt: t }; this.nextWave = t + this.prof.attack_wave_interval_sec; if (this.act()) this.do({ type: 'amove', ids: g.map((u) => u.id), hex: legs[0] ?? hex });
      if (tier >= 1) { const pace = Math.min(...g.filter((u) => u.type !== 'missile_truck').map((u) => u.def.speed), 9); g.forEach((u) => { u.pace = pace; }); } // march together, arrive together
      if (!p.human && p.team === 0 && sim.players[0].human) { const v = sim.players.find((q) => sim.map.cores[q.idx] === hex); sim.emit({ t: 'chat', from: p.idx, msg: v ? `Pushing ${v.slot}'s Core with ${g.length} units. Join me!` : `Raiding enemy buildings with ${g.length} units.` }); }
      return;
    }
    // Gather at the staging point in a loose line.
    const stray = [...fighters, ...meds].filter((u) => !u.order && !u.moving && !u.engaged && G.dist(u.hex, this.staging) > 4); if (stray.length && !threat) { if (this.act()) this.do({ type: 'amove', ids: stray.map((u) => u.id), hex: this.staging }); }
  }
  // Easy trickles straight in; everyone else marches along one of the map's lanes, regrouping at each stop, the last one just
  // outside the 5-hex reach of the Core beam. Brutal and up sometimes flank through another lane.
  legs(hex) {
    const { sim, tier, board, lanes } = this, G = sim.map.grid; if (tier === 0 || G.q[hex] * this.side < 6 || !lanes.length) return [];
    const cost = lanes.map((l) => G.dist(l.head, hex) + G.dist(l.exit, this.home) * 0.35 + sim.rnd() * 0.5); let k = cost.indexOf(Math.min(...cost)); if (tier >= 3 && lanes.length > 1 && sim.rnd() < 0.35) k = (k + 1 + Math.floor(sim.rnd() * (lanes.length - 1))) % lanes.length;
    if (tier >= 2 || sim.time > 720) { // look at every beachhead and take a thinner one; partners use the same lane so the blow lands together
      const J = board.joint, foe = lanes.map((l) => board.enemyPower(l.head, 5)); if (J && J.lane >= 0) k = J.lane; else { let b = k; for (let n = 0; n < foe.length; n++) if (foe[n] < foe[b]) b = n; if (foe[k] > foe[b] * 1.4 + 3000) k = b; if (J) J.lane = k; } }
    const near = (h) => { for (const c of G.disc(h, 3)) if (sim.path.open(this.p.team, 'infantry', c) && !sim.structAt[c] && sim.map.level[c] === sim.map.level[h]) return c; return this.staging; }, L = lanes[k].legs, out = L.map((h, n) => (n < L.length - 1 ? near(h) : h));
    return out.filter((h) => h >= 0 && (sim.map.pass[h] & 1) && !sim.players.some((q) => q.team !== this.p.team && q.alive && G.dist(q.core.hex, h) <= 5));
  }
  guns(g) { return g.filter((u) => u.type === 'missile_truck' || u.type === 'mortar'); } // they shoot further than a Core
  siegeTarget(u) { const { sim, p } = this, G = sim.map.grid; let b = null, bs = 1e9; for (const e of sim.foes[p.team]) if (e.kind === 's' && !e.dead && e.vis[p.team] && !e.def.mine) { const s = G.dist(e.hex, u.hex) - (e.def.weapon ? 4 : 0) - (this.tier >= 4 && (e.type === 'wall' || e.type === 'gate') ? 3 : 0); if (s < bs) { bs = s; b = e; } } return bs < 12 ? b : null; }
  nextNear(mid) { const { sim, p, board } = this, G = sim.map.grid; let b = -1, bs = 1e9; for (const k of board.known.values()) { if (!sim.players[k.owner].alive || STRUCTURES[k.type].mine || k.type === 'oil_rig') continue; const s = G.dist(k.hex, mid) + (k.type === 'wall' ? 6 : 0) - (k.type === 'core' ? 3 : 0); if (s < bs) { bs = s; b = k.hex; } } if (b < 0) { const c = this.enemyCores.filter((x) => sim.players[x.idx].alive).sort((x, y) => G.dist(x.hex, mid) - G.dist(y.hex, mid))[0]; if (c) b = c.hex; } void p; return b; }
  endAttack(g, back) { // learn from it: a wave that was wiped out makes the next one bigger, a broken Core resets that
    const A = this.atk, q = A && this.sim.players.find((x) => this.sim.map.cores[x.idx] === A.hex); if (this.tier >= 1 && A) this.grit = q && !q.alive ? 1 : g.length < (A.size || 1) * 0.4 ? Math.min(1.7, (this.grit || 1) + 0.12 + this.tier * 0.04) : this.grit;
    this.mode = 'gather'; this.atk = null; g.forEach((u) => { u.ai = 'main'; u.pace = 0; }); if (back && g.length && this.act()) this.do({ type: 'move', ids: g.map((u) => u.id), hex: this.staging }); }
  scouting(c) { const { sim, p } = this, G = sim.map.grid, s = c.army.find((u) => u.type === 'scout' && u.ai !== 'atk'); if (!s) return; s.ai = 'scout'; if (s.moving || s.engaged && this.tier < 2) return; if (!this.act()) return; let best = -1, bs = -1e9; for (let k = 0; k < 24; k++) { const h = Math.floor(sim.rnd() * sim.map.n); if (!(sim.map.pass[h] & 1) || !sim.path.open(p.team, 'infantry', h)) continue; const v = (sim.fog.explored[p.team][h] ? 0 : 6) + (sim.fog.vis[p.team][h] ? -6 : 0) - this.board.heat[h] * 2 - G.dist(h, s.hex) * 0.15 + sim.rnd() * 3; if (v > bs) { bs = v; best = h; } } if (best >= 0) this.do({ type: 'move', ids: [s.id], hex: best }); }
  // ---- naval ----
  navy(c) {
    const { sim, p, board, tier } = this, G = sim.map.grid, ships = c.ships.filter((u) => u.ai !== 'evac' && u.ai !== 'ploy'); if (!ships.length) return;
    const idle = ships.filter((u) => !u.moving && !u.engaged); if (!idle.length || (ships.length < 2 && sim.time < this.nextWave && tier < 3)) return;
    let best = null, bs = 1e9; for (const e of sim.foes[p.team]) { if (e.dead || !e.vis[p.team] || (e.domain !== 'naval' && e.type !== 'oil_rig' && e.type !== 'harbor')) continue; const s = G.dist(e.hex, idle[0].hex); if (s < bs) { bs = s; best = e.hex; } }
    if (best == null) for (const k of board.known.values()) { if (!sim.players[k.owner].alive || STRUCTURES[k.type].mine) continue; const r = sim.path.find(p.team, 'naval', idle[0].hex, k.hex, { within: 5 }); if (!r.reached) continue; const s = r.cells.length + (k.type === 'oil_rig' || k.type === 'harbor' ? -8 : k.type === 'core' ? -4 : 0) + board.heat[k.hex]; if (s < bs) { bs = s; best = k.hex; } }
    if (best == null) { if (!this.oil.length) return; best = this.oil[Math.floor(sim.rnd() * this.oil.length)]; } if (this.act()) { const r = sim.path.find(p.team, 'naval', idle[0].hex, best, { within: 4 }); this.do({ type: 'amove', ids: idle.map((u) => u.id), hex: r.end }); }
  }
  // ---- helicopters: snipe soft economy, fly around known AA rings ----
  air(c) {
    const { sim, p, board, tier } = this, G = sim.map.grid; const hs = c.helis.filter((u) => u.order?.t !== 'pad'); if (!hs.length) return;
    const ready = hs.filter((u) => u.hp > u.maxHp * 0.55 && !u.dodge && !u.moving && !u.engaged && !u.order && u.ai !== 'hold'); if (!ready.length || (tier >= 4 && hs.length < 2 && sim.rnd() < 0.7)) return;
    const danger = this.airDanger(); let best = null, bs = 1e9;
    for (const k of board.known.values()) { if (!sim.players[k.owner].alive || STRUCTURES[k.type].mine) continue; const S = STRUCTURES[k.type]; const w = k.type === 'helipad' ? -7 : k.type === 'oil_pump' || k.type === 'oil_rig' || k.type === 'gold_mine' ? -6 : k.type === 'farm' ? -4 : S.income_per_cycle ? 2 : 0; const s = G.dist(k.hex, ready[0].hex) * 0.4 + w + danger[k.hex] * 3; if (s < bs) { bs = s; best = k; } }
    if (!best) return; const tgt = sim.byId.get(best.id); if (!this.act()) return;
    for (const u of ready) { const r = sim.path.find(p.team, 'air', u.hex, best.hex, { within: 3, danger }); if (tgt && !tgt.dead) { sim.clearOrder(u); u.order = { t: 'attack', id: tgt.id }; u.focus = tgt.id; } if (r.cells.length) { u.cells = r.cells.length > 2 ? r.cells : Int16Array.of(r.end); u.pi = 0; u.ox = (u.id % 3 - 1) * 4; u.oz = (u.id % 2) * 4; u.moving = true; } }
  }
  airDanger() { const { sim, p, board } = this, d = new Float32Array(sim.map.n); if (this.tier < 1) return d; for (const k of board.known.values()) if (k.type === 'air_defense') for (const c of sim.map.grid.disc(k.hex, 6)) d[c] += 8; for (const e of sim.foes[p.team]) if (e.vis[p.team] && (e.type === 'destroyer' || e.type === 'rocketeer')) for (const c of sim.map.grid.disc(e.hex, e.type === 'destroyer' ? 5 : 4)) d[c] += 2; return d; }
  // ---- barge landings ----
  amphibious(c) {
    const { sim, p, board } = this, G = sim.map.grid, b = c.barges.find((x) => !x.dead); if (!b) return; const D = this.drop;
    if (!D) { const cand = this.free(c.army).filter((u) => (u.domain === 'infantry' || u.type === 'heavy_tank' || u.type === 'light_tank') && u.type !== 'medic').sort((x, y) => G.dist(x.hex, b.hex) - G.dist(y.hex, b.hex)).slice(0, 8); if (cand.length < 5 || this.mode === 'defend') return; const beach = this.pickBeach(b); if (beach < 0) return; if (!this.act(2)) return; cand.forEach((u) => { u.ai = 'drop'; }); this.drop = { ids: cand.map((u) => u.id), beach, at: sim.time, st: 'load', barge: b.id }; const shore = this.loadPoint(b); sim.order(b, { t: 'move', hex: shore.sea }); this.do({ type: 'embark', ids: this.drop.ids, target: b.id }); return; }
    if (D.barge !== b.id) { this.drop = null; return; }
    if (D.st === 'load') { const left = D.ids.map((i) => sim.byId.get(i)).filter((u) => u && !u.dead && !u.inside); if (!left.length || (sim.time - D.at > 45 && b.cargo.length >= 3)) { left.forEach((u) => { u.ai = 'main'; }); D.st = 'sail'; if (this.act()) sim.order(b, { t: 'unload', hex: D.beach }); const esc = c.ships.filter((s) => s.type === 'destroyer'); if (esc.length && this.act()) { const r = sim.path.find(p.team, 'naval', esc[0].hex, D.beach, { within: 3 }); this.do({ type: 'amove', ids: esc.map((s) => s.id), hex: r.end }); } } else if (sim.time - D.at > 60) { left.forEach((u) => { u.ai = 'main'; }); this.drop = null; if (b.cargo.length) this.trans(b); } else for (const u of left) if (!u.order && this.act(0.5)) this.do({ type: 'embark', ids: [u.id], target: b.id }); return; }
    if (D.st === 'sail') { if (!b.cargo.length) { const g = D.ids.map((i) => sim.byId.get(i)).filter((u) => u && !u.dead && !u.inside); const tgt = this.nextNear(b.hex); g.forEach((u) => { u.dropT = sim.time; }); if (g.length && tgt >= 0 && this.act()) this.do({ type: 'amove', ids: g.map((u) => u.id), hex: tgt }); D.st = 'ashore'; D.at = sim.time; (sim.ploys ||= {}).landing = (sim.ploys.landing || 0) + 1; return; } else if (!b.order && this.act()) sim.order(b, { t: 'unload', hex: D.beach }); if (sim.time - D.at > 160) this.drop = null; }
    if (D.st === 'ashore') { // the boat waits off the beach: if it goes badly, whoever is left gets back on board
      const g = D.ids.map((i) => sim.byId.get(i)).filter((u) => u && !u.dead && u.ai === 'drop'), out = g.filter((u) => !u.inside), age = sim.time - D.at, mid = out[0]?.hex, home = () => { const hb = p.structs.find((s) => s.type === 'harbor'); if (hb) sim.order(b, { t: b.cargo.length ? 'unload' : 'move', hex: b.cargo.length ? this.loadPoint(b).sea : hb.hex }); this.drop = b.cargo.length ? { ...D, st: 'home', at: sim.time } : null; };
      if (!out.length || age > 45) { home(); return; } const bad = age > 5 && board.enemyPower(mid, 5) > out.reduce((a, u) => a + (u.def.weapons.length ? val(u) : 0), 0) * 1.5; if ((bad || D.flee) && out.some((u) => G.dist(u.hex, b.hex) < 9)) { if (!D.flee) { D.flee = sim.time; this.do({ type: 'embark', ids: out.map((u) => u.id), target: b.id }); } else if (sim.time - D.flee > 11) home(); } return;
    }
    if (D.st === 'home') { if (!b.cargo.length || sim.time - D.at > 90) { if (b.cargo.length) this.trans(b); for (const i of D.ids) { const u = sim.byId.get(i); if (u && u.ai === 'drop') u.ai = 'main'; } this.drop = null; } else if (!b.order && !b.moving) this.trans(b); return; }
  }
  trans(b) { this.sim.trans.unload(b, b.hex); }
  loadPoint(b) { const { sim, p } = this, G = sim.map.grid; let best = b.hex, bs = 1e9; for (let h = 0; h < sim.map.n; h++) { if (!sim.map.harborOk(h) || sim.structAt[h] || sim.map.sea[h] !== sim.map.sea[b.hex]) continue; const s = G.dist(h, this.staging) * 1.5 + G.dist(h, b.hex); if (s < bs) { bs = s; best = h; } } void p; return { sea: best }; }
  pickBeach(b) { const { sim, p, board } = this, G = sim.map.grid, victims = this.enemyCores.filter((c) => sim.players[c.idx].alive); if (!victims.length) return -1; let best = -1, bs = 1e9; for (let h = 0; h < sim.map.n; h++) { if (sim.map.terrain[h] !== T.SAND || sim.map.level[h] !== 0 || G.q[h] * this.side < 10) continue; let d = 99; for (const v of victims) d = Math.min(d, G.dist(h, v.hex)); if (d < 3 || d > 9) continue; const s = d + board.heat[h] * 2 + sim.rnd() * 2; if (s < bs) { bs = s; best = h; } } if (best < 0) return -1; return sim.path.find(p.team, 'naval', b.hex, best, { within: 2 }).reached ? best : -1; }
}
