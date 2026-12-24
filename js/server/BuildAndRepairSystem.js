// Blueprint placement, builder task assignment, construction, in-place upgrades, repair, healing auras.
import { CFG, T } from '../shared/GameConfig.js';
import { REPAIR_PER_SEC } from '../shared/Balance.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';

export const UPGRADES = { farm: { to: 'oil_pump', cost: () => STRUCTURES.oil_pump.cost }, wall: { to: 'gate', cost: () => Math.max(0, STRUCTURES.gate.cost - STRUCTURES.wall.cost) } };
const BOAT_ONLY = { oil_rig: 1, naval_mine: 1 };

export class BuildAndRepairSystem {
  constructor(sim) { this.sim = sim; }
  count(p, type) { let n = 0; for (const s of p.structs) if (!s.dead && (s.type === type || s.upgrade?.to === type)) n++; return n; }
  terrainOk(type, i) {
    const { map } = this.sim, t = map.terrain[i];
    switch (type) {
      case 'farm': case 'oil_pump': return t === T.FARM ? null : 'Needs hatched farmland';
      case 'gold_mine': return t === T.GOLD ? null : 'Needs a gold vein';
      case 'oil_rig': return t === T.OIL ? null : 'Needs a sea oil slick';
      case 'harbor': return map.harborOk(i) ? null : 'Needs shallow water beside a beach';
      case 'naval_mine': return (map.pass[i] & 2) && t !== T.BRIDGE && t !== T.OIL ? null : 'Needs open water';
      case 'anti_tank_mine': return (map.pass[i] & 1) ? null : 'Needs walkable ground';
      case 'vehicle_factory': return map.buildable(i) && t !== T.GOLD ? null : 'Cannot build here';
      default: return map.buildable(i) ? null : 'Cannot build here';
    }
  }
  // Returns null when valid, or a short reason.
  check(p, type, i, ignoreCost = false, side = -1) {
    const { sim } = this, def = STRUCTURES[type];
    if (!p.alive || i < 0 || !def || type === 'core') return 'Cannot build here';
    if (!sim.can(p, type)) return 'Not unlocked yet';
    if (type === 'radar_tower' && !sim.opts.fog) return 'Radar only matters with fog of war on';
    if (def.edge) return this.checkEdge(p, type, i, side, ignoreCost);
    const cur = sim.structAt[i], up = cur && cur.owner === p.idx && cur.done && !cur.upgrade && UPGRADES[cur.type]?.to === type ? UPGRADES[cur.type] : null;
    if (cur && !up) return 'Hex is occupied';
    const bad = this.terrainOk(type, i); if (bad && !up) return bad;
    if (this.count(p, type) >= def.limit_per_player) return 'Build limit reached';
    if (!this.inRange(p, i)) return `Too far: place within ${CFG.placeRange} hexes of something you own`;
    if (!ignoreCost && p.coins < (up ? up.cost() : def.cost)) return 'Not enough coins';
    return null;
  }
  // Walls and gates: any side of a walkable hex, whether or not something is built inside it.
  checkEdge(p, type, i, side, ignoreCost) {
    const { sim } = this, m = sim.map, def = STRUCTURES[type]; if (side < 0 || side > 5) return 'Point at the side of a hex';
    const j = m.grid.nb[i * 6 + side], land = (c) => c >= 0 && (m.pass[c] & 1); if (!land(i) && !land(j)) return 'Walls need solid ground on one side';
    const cur = sim.edgeAt[i * 6 + side], up = cur && cur.owner === p.idx && cur.done && !cur.upgrade && UPGRADES[cur.type]?.to === type ? UPGRADES[cur.type] : null;
    if (cur && !up) return `There is already a ${cur.def.name.toLowerCase()} on this side`;
    if (type === 'gate' && !(land(i) && land(j) && m.landStep(i, side))) return 'A gate needs a walkable hex on both sides';
    if (!this.inRange(p, i)) return `Too far: place within ${CFG.placeRange} hexes of something you own`;
    if (!ignoreCost && p.coins < (up ? up.cost() : def.cost)) return 'Not enough coins';
    return null;
  }
  inRange(p, i) {
    const G = this.sim.map.grid;
    for (const s of p.structs) if (!s.dead && G.dist(s.hex, i) <= CFG.placeRange) return true;
    for (const u of p.units) if (!u.dead && !u.inside && G.dist(u.hex, i) <= CFG.placeRange) return true;
    return false;
  }
  place(p, type, i, side = -1) {
    const err = this.check(p, type, i, false, side); if (err) return err;
    const { sim } = this, cur = STRUCTURES[type].edge ? sim.edgeAt[i * 6 + side] : sim.structAt[i];
    if (cur) {
      const u = UPGRADES[cur.type]; p.coins -= u.cost(); p.stats.spent += u.cost();
      cur.upgrade = { to: u.to, progress: 0, started: false, cost: u.cost() };
      sim.emit({ t: 'place', id: cur.id, hex: i, x: cur.x, y: cur.y, z: cur.z, owner: p.idx });
      this.callBuilder(p, cur); return null;
    }
    p.coins -= STRUCTURES[type].cost; p.stats.spent += STRUCTURES[type].cost;
    const s = sim.addStructure(p.idx, type, i, false, side);
    sim.emit({ t: 'place', id: s.id, hex: i, x: s.x, y: s.y, z: s.z, owner: p.idx });
    this.callBuilder(p, s); return null;
  }
  // Closest free builder heads over at once; everyone else picks work up in assignIdle().
  callBuilder(p, s) {
    let best = null, bd = 1e9;
    for (const u of p.units) if (this.canWork(u, s) && (u.proxy || 0) === (s.proxy || 0) && !u.dead && !u.inside && (!u.order || u.order.t === 'idle')) { const d = this.sim.map.grid.dist(u.hex, s.hex); if (d < bd) { bd = d; best = u; } }
    if (best) this.assign(best, s, true);
  }
  canWork(u, s) {
    if (s.kind === 'u') return u.type === 'builder' ? s.domain === 'land_vehicle' : u.type === 'builder_boat' && s.domain === 'naval' && s !== u;
    const type = s.upgrade?.to || s.type;
    if (u.type === 'builder') return !BOAT_ONLY[type];
    return u.type === 'builder_boat' && (!!BOAT_ONLY[type] || type === 'harbor' && s.done);
  }
  needsWork(s) { return s.kind === 's' && (!s.done || s.upgrade) || (s.hp < s.maxHp - 0.5); }
  assign(u, s, auto = false) { this.sim.clearOrder(u); u.order = { t: 'work', id: s.id, auto }; this.sim.goNear(u, s.hex, s.def.edge && !this.sim.structAt[s.hex] ? 0 : 1); } // walls are built from the inside
  assignIdle() {
    const { sim } = this, G = sim.map.grid;
    for (const p of sim.players) {
      if (!p.alive) continue;
      const crew = p.units.filter((u) => !u.dead && !u.inside && u.def.isBuilder); if (!crew.length) continue;
      const load = new Map();
      for (const u of crew) if (u.order?.t === 'work') load.set(u.order.id, (load.get(u.order.id) || 0) + 1);
      for (const u of crew) {
        if (u.order && u.order.t !== 'idle') continue;
        if (sim.time < (u.holdUntil || 0)) continue;
        let best = null, bs = 1e9;
        for (const s of p.structs) {
          if (s.dead || (s.proxy || 0) !== (u.proxy || 0) || s.def.mine && s.done || !this.canWork(u, s) || !this.needsWork(s)) continue;
          const building = !s.done || s.upgrade, n = load.get(s.id) || 0;
          if (n >= (building ? s.def.max_builders || 3 : 3)) continue;
          const d = G.dist(u.hex, s.hex); if (!building && d > 9) continue;
          const score = d + n * 4 + (building ? 0 : 1.5) - (s.burning ? 3 : 0);
          if (score < bs && !(u.badTask === s.id && sim.time < u.badUntil)) { bs = score; best = s; }
        }
        if (!best && !p.human) for (const o of p.units) { // bots also patch up parked vehicles nearby
          if (o.dead || o.inside || !this.canWork(u, o) || o.hp >= o.maxHp * 0.95 || o.moving) continue;
          const d = G.dist(u.hex, o.hex); if (d <= 4 && d < bs) { bs = d; best = o; }
        }
        if (best) { this.assign(u, best, true); load.set(best.id, (load.get(best.id) || 0) + 1); }
      }
    }
  }
  tick(dt) {
    const { sim } = this, G = sim.map.grid, crewOn = new Map();
    if (sim.tickNo % 10 === 0) this.assignIdle();
    for (const u of sim.ents) {
      if (u.dead || u.inside || !u.def.isBuilder) continue; u.working = 0;
      if (u.order?.t !== 'work') continue;
      const s = sim.byId.get(u.order.id);
      if (!s || s.dead || s.inside || !this.needsWork(s)) { sim.clearOrder(u); continue; }
      const max = !s.done || s.upgrade ? s.def.max_builders || 3 : 5;
      if (sim.reachTo(u.hex, s) > (s.def.edge ? 0 : 1) && !(s.def.edge && !u.moving && G.dist(u.hex, s.hex) <= 1)) {
        if (!u.moving) { u.workTry = (u.workTry || 0) + 1; if (u.workTry > 3) { u.workTry = 0; u.badTask = s.id; u.badUntil = sim.time + 12; sim.clearOrder(u); } else sim.goNear(u, s.hex, 1); }
        continue;
      }
      u.workTry = 0;
      let list = crewOn.get(s); if (!list) crewOn.set(s, list = []);
      if (list.length >= max) { if (u.order.auto) sim.clearOrder(u); continue; }
      if (u.hex === s.hex && s.kind === 's' && !s.def.mine && !s.def.edge) { sim.stepOff(u, s.hex); continue; }
      if (u.moving && (Math.hypot(u.x - s.x, u.z - s.z) > 9.5 || (u.hex !== s.hex && sim.indoors(u.hex)))) continue; // keep walking until clear of the building in between
      sim.halt(u); list.push(u); u.working = s.id; u.face = Math.atan2(s.x - u.x, s.z - u.z);
    }
    for (const [s, crew] of crewOn) {
      const p = sim.players[s.owner], n = crew.length; if (!n) continue;
      const boost = (1 + CFG.builderStack * (n - 1)) * (sim.opts.blitz ? CFG.blitz.build : 1) * p.buildMult;
      if (s.kind === 's' && !s.done) {
        if (!s.started) { s.started = true; s.hp = s.maxHp * 0.1; sim.navVersion++; sim.evict(s); }
        const f = dt * boost / s.def.build_time_sec; s.progress = Math.min(1, s.progress + f);
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.9 * f);
        if (s.progress >= 1) this.complete(s, crew);
      } else if (s.kind === 's' && s.upgrade) {
        s.upgrade.started = true; s.upgrade.progress += dt * boost / STRUCTURES[s.upgrade.to].build_time_sec;
        if (s.upgrade.progress >= 1) {
          const f = s.hp / s.maxHp, to = s.upgrade.to; s.upgrade = null; sim.setStructType(s, to); s.hp = Math.max(s.maxHp * f, s.maxHp * 0.6);
          this.complete(s, crew);
        }
      } else {
        const rate = REPAIR_PER_SEC * n * (s.def.repair_speed_multiplier || 1);
        s.hp = Math.min(s.maxHp, s.hp + rate * dt); s.repairT = sim.time;
      }
    }
    this.heal(dt);
  }
  complete(s, crew) {
    const { sim } = this; s.done = true; s.progress = 1; s.doneAt = sim.time; sim.navVersion++; sim.players[s.owner].stats.built++;
    if (s.def.mine) sim.structVersion++;
    sim.emit({ t: 'built', id: s.id, type: s.type, x: s.x, y: s.y, z: s.z, hex: s.hex, owner: s.owner });
    for (const u of crew) { sim.clearOrder(u); if (s.def.produces || s.def.mine) sim.stepOff(u, s.hex, 2); } // keep the exit clear for new units
  }
  heal(dt) {
    const { sim } = this, G = sim.map.grid;
    for (const s of sim.ents) {
      if (s.dead) continue;
      if (s.kind === 's' && s.done) {
        const a = s.def.aura_heal; s.auraOn = false;
        if (a) for (const c of G.disc(s.hex, a.radius_hex)) for (const u of sim.cell[c]) {
          if (u.dead || u.team !== s.team || u.hp >= u.maxHp) continue;
          const naval = u.domain === 'naval'; if ((a.target_domain === 'naval') !== naval || u.domain === 'air') continue;
          u.hp = Math.min(u.maxHp, u.hp + (a.flat_hp_per_sec ?? u.maxHp * a.pct_max_hp_per_sec) * dt); u.healT = sim.time; s.auraOn = true;
        }
        if (s.type === 'helipad') {
          let h = s.padUnit != null ? sim.byId.get(s.padUnit) : null;
          if (h && (h.dead || h.order?.t !== 'pad' || h.order.id !== s.id)) h = null;
          s.padUnit = h ? h.id : null; s.repairing = false;
          if (h && h.landed) {
            s.repairing = true; h.hp = Math.min(h.maxHp, h.hp + h.maxHp / s.def.landing_repair.full_heal_time_sec * dt); h.healT = sim.time; s.auraOn = true;
            if (h.hp >= h.maxHp) { h.landed = false; s.padUnit = null; sim.clearOrder(h); sim.moveTo(h, s.rally >= 0 ? s.rally : s.hex, true); }
          }
        }
      } else if (s.type === 'medic' && !s.inside) this.medic(s, dt);
    }
  }
  medic(m, dt) {
    const { sim } = this, G = sim.map.grid, H = m.def.heal; m.patient = 0;
    let best = null, bs = 0;
    for (const c of G.disc(m.hex, H.range_hex)) for (const u of sim.cell[c]) {
      if (u === m || u.dead || u.team !== m.team || u.hp >= u.maxHp || !H.targets.includes(u.armor)) continue;
      const need = 1 - u.hp / u.maxHp + (m.lastPatient === u.id ? 0.15 : 0); if (need > bs) { bs = need; best = u; }
    }
    if (best) {
      best.hp = Math.min(best.maxHp, best.hp + best.maxHp * H.pct_max_hp_per_sec * dt); best.healT = sim.time;
      m.patient = m.lastPatient = best.id; if (!m.moving) m.face = Math.atan2(best.x - m.x, best.z - m.z);
    } else if (!m.order && !m.moving && sim.tickNo % 20 === m.id % 20) { // idle medics stroll to wounded friends
      let t = null, bd = 1e9;
      for (const c of G.disc(m.hex, 5)) for (const u of sim.cell[c]) if (u !== m && !u.dead && u.team === m.team && u.hp < u.maxHp * 0.9 && H.targets.includes(u.armor)) { const d = G.dist(c, m.hex); if (d < bd) { bd = d; t = u; } }
      if (t) sim.goNear(m, t.hex, 1);
    }
  }
}
