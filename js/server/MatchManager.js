// The authoritative match: fixed 20 Hz tick, commands in, events + snapshots out. No rendering code in here.
import { CFG, SLOTS, STORY_SLOTS, T } from '../shared/GameConfig.js';
import { HEX_STEP } from '../shared/HexMath.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { TIERS, profileFor } from '../shared/Balance.js';
import { AI_PROFILES } from '../shared/AIDifficultyProfiles.js';
import { generateMap } from './MapGenerator.js';
import { PathfindingService } from './PathfindingService.js';
import { FogOfWarServer } from './FogOfWarServer.js';
import { EconomySystem } from './EconomySystem.js';
import { BuildAndRepairSystem } from './BuildAndRepairSystem.js';
import { CombatAndProjectileSystem } from './CombatAndProjectileSystem.js';
import { TransportSystem } from './TransportSystem.js';
import { Blackboard, AIStrategist } from './AIStrategist.js';
import { StoryDirector } from './StoryDirector.js';

UNITS.builder.isBuilder = UNITS.builder_boat.isBuilder = true;
STRUCTURES.anti_tank_mine.mine = STRUCTURES.naval_mine.mine = true;
STRUCTURES.wall.edge = STRUCTURES.gate.edge = true; // built on one side of a hex, so the hex itself stays free
STRUCTURES.anti_tank_mine.placement_rule = 'walkable_ground_including_bushes_and_bridges';
const UNIT_NAMES = { builder: 'Builder', scout: 'Scout', medic: 'Medic', gunner: 'Gunner', sniper: 'Sniper', rocketeer: 'Rocketeer', shotgunner: 'Shotgunner', humvee: 'Humvee', light_tank: 'Light Tank', heavy_tank: 'Heavy Tank', missile_truck: 'Missile Truck', builder_boat: 'Builder Boat', speedboat: 'Speedboat', barge: 'Barge', destroyer: 'Destroyer', submarine: 'Submarine', light_helicopter: 'Light Helicopter', motorcycle: 'Motorcycle', flamethrower: 'Flamethrower', mortar: 'Mortar Team', aa_truck: 'Anti-Air Truck', missile_cruiser: 'Missile Cruiser', bomber: 'Bomber' };
for (const u of Object.values(UNITS)) u.name = UNIT_NAMES[u.id];
export const RADIUS = { infantry: 0.95, land_vehicle: 2.3, naval: 3.4, air: 3.6 }; // vehicle radii kept tight so bridges and barge landings never jam
const TURN = { infantry: 12, land_vehicle: 4.5, naval: 2.4, air: 4 };
const NOFX = { blitz: false, fog: true, peace: 0, sharedCore: true, allyRepair: true, allyDemolish: true, sharedPings: true, spectateCommand: true };

export class Match {
  constructor(o = {}) {
    this.opts = { ...NOFX, ...o }; this.time = 0; this.tickNo = 0; this.events = []; this.ents = []; this.byId = new Map(); this.nextId = 1;
    this.navVersion = 1; this.structVersion = 1; this.over = null; this.rngS = o.seed ?? 1234567;
    this.map = generateMap(o.story || o.palette, o.mapScale); const n = this.map.n; this.story = o.story ? new StoryDirector(this, o.story, o.difficulty) : null;
    this.structAt = new Array(n).fill(null); this.edgeAt = new Array(n * 6).fill(null); this.cell = Array.from({ length: n }, () => []); this.foes = [[], []]; this.mineList = [];
    this._los = new Map();
    this.path = new PathfindingService(this); this.fog = new FogOfWarServer(this, this.opts.fog !== false);
    this.eco = new EconomySystem(this); this.build = new BuildAndRepairSystem(this); this.combat = new CombatAndProjectileSystem(this); this.trans = new TransportSystem(this);
    this.players = (this.story ? STORY_SLOTS : SLOTS).map((s, idx) => {
      const human = !!s.human && !o.soak, diff = this.story?.bot(idx) || o.difficulties?.[idx] || o.difficulty || 'Normal', foe = s.team === 1 && !o.soak ? TIERS[diff] : null, prof = profileFor(diff, foe);
      return { idx, slot: s.slot, full: s.full, team: s.team, color: s.color, human, role: o.roles?.[idx] || (s.role === 'human' ? 'skirmish_harass' : s.role), diff: human ? null : diff,
        coins: human ? TIERS[o.difficulty || 'Normal'].coins : CFG.startingCoins, dmg: foe ? foe.dmg : 1, alive: true, structs: [], units: [], pop: 0, popCap: CFG.pop.core, combatAt: -99, focus: 0,
        incomeMult: human ? 1 : prof.economy_income_multiplier, buildMult: human ? 1 : prof.build_speed_multiplier,
        stats: { earned: 0, spent: 0, kills: 0, lost: 0, razed: 0, razedOwn: 0, built: 0, damage: 0, bounty: 0, coresKilled: 0 }, core: null };
    });
    this.board = [new Blackboard(this, 0), new Blackboard(this, 1)];
    const st = this.story; for (const p of this.players) {
      const c = this.map.cores[p.idx]; if (st && !this.map.core(p.idx)) { p.absent = !st.has(p.idx); p.alive = !p.absent; p.coreless = true; p.dmg = st.D.dmg; p.core = { ...this.base(p.idx, 's', 'core', STRUCTURES.core, c), dead: true, hp: 0 }; continue; } // nobody there, or a camp without a Core
      if (st) { if (p.human) p.coins = st.L.coins; else if (p.team) { p.dmg = st.D.dmg * (st.L.hit || 1); p.incomeMult *= st.L.rich || 1; } }
      p.core = this.addStructure(p.idx, 'core', c, true); p.core.rally = -1; if (p.team === 1 && !this.opts.soak) { p.core.maxHp = Math.round(p.core.maxHp * TIERS[p.diff].core); p.core.hp = p.core.maxHp; }
      if (st && p.team === 1 && st.L.core) { p.core.maxHp = Math.round(STRUCTURES.core.hp * st.L.core); p.core.hp = p.core.maxHp; } if (st && !p.human && !st.L.bots) continue;
      this.addStructure(p.idx, 'farm', this.map.farms[p.idx][0], true);
      const b = this.spawnUnit(p.idx, 'builder', this.freeNear('infantry', p.team, c)); b.yaw = p.team ? -Math.PI / 2 : Math.PI / 2;
    }
    st?.setup(); this.bots = this.players.map((p) => (p.human || (st && !st.bot(p.idx)) ? null : new AIStrategist(this, p, this.board[p.team])));
    this.rebuildCells(); this.eco.tick(0); this.fog.update(); this.events.length = 0;
  }
  rnd() { let t = (this.rngS += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  emit(e) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }

  // ---- entities -----------------------------------------------------------------------------------------------
  base(owner, kind, type, def, hex) {
    const g = this.map.grid, team = this.players[owner].team;
    return { id: this.nextId++, kind, type, def, owner, team, hex, x: g.x[hex], z: g.z[hex], y: 0, yaw: 0, hp: def.hp, maxHp: def.hp, dead: false, vis: [false, false], seenAt: [-99, -99], seenHex: [hex, hex], lastFire: -99, lastHit: -99, healT: -99, repairT: -99, tgt: [], cd: [], focus: 0, inside: 0, burning: false, hidden: false, inBush: false, aim: 0, engaged: 0, pending: 0, lockedAt: -99, born: this.time };
  }
  addStructure(owner, type, hex, done, side = -1) {
    const def = STRUCTURES[type], s = this.base(owner, 's', type, def, hex), edge = def.edge; if (edge && side < 0) side = 0;
    s.y = type === 'harbor' || type === 'oil_rig' || type === 'naval_mine' ? this.map.waterY(hex) : this.map.surf[hex];
    s.yaw = this.players[owner].team ? Math.PI : 0; s.done = done; s.started = done; s.progress = done ? 1 : 0; if (!done) s.hp = 1;
    s.queue = []; s.qProg = 0; s.rally = -1; s.upgrade = null; this.setStructType(s, type);
    if (edge) { // stand on the shared side, turned to face across it
      const g = this.map.grid, j = g.nb[hex * 6 + side], a = Math.PI / 6 + side * Math.PI / 3, r = HEX_STEP / 2; s.side = side; s.hex2 = j; s.x = g.x[hex] + Math.cos(a) * r; s.z = g.z[hex] + Math.sin(a) * r; s.yaw = Math.PI / 2 - a;
      const top = (c) => (c >= 0 && (this.map.pass[c] & 1) && this.map.terrain[c] !== T.BRIDGE ? this.map.groundY(s.x, s.z, c) : -9); s.y = Math.max(top(hex), top(j)); if (s.y < -5) s.y = this.map.surf[hex];
      this.edgeAt[hex * 6 + side] = s; if (j >= 0) this.edgeAt[j * 6 + (side + 3) % 6] = s;
    } else this.structAt[hex] = s;
    this.ents.push(s); this.byId.set(s.id, s); this.players[owner].structs.push(s); this.navVersion++; this.structVersion++;
    if (def.mine) this.mineList.push(s);
    if (type === 'harbor') { const g = this.map.grid; for (let d = 0; d < 6; d++) { const j = g.nb[hex * 6 + d]; if (j >= 0 && this.map.terrain[j] === T.SAND) { s.yaw = Math.PI / 2 - (Math.PI / 6 + d * Math.PI / 3) + Math.PI; break; } } }
    return s;
  }
  setStructType(s, type) {
    const def = STRUCTURES[type]; s.type = type; s.def = def; s.maxHp = def.hp; if (s.done) s.hp = Math.min(s.hp, def.hp) || def.hp;
    s.armor = 'structure'; s.domain = 'structure'; s.vision = def.vision_radius_hex || (def.mine ? 1 : 2);
    s.weapons = def.weapon ? [def.weapon] : []; s.cd = s.weapons.map(() => 0); s.tgt = s.weapons.map(() => 0);
    if (def.intercept_system) { s.ammo = def.intercept_system.max_ammo; s.reloadT = 0; s.icd = 0; }
    if (type === 'gate') { s.open = 0; s.locked = false; s.hold = -9; s.swing = 0; }
    this.structVersion++; this.navVersion++;
  }
  spawnUnit(owner, type, hex) {
    const def = UNITS[type], u = this.base(owner, 'u', type, def, hex), g = this.map.grid;
    u.domain = def.domain; u.nav = def.isBuilder ? (def.domain === 'naval' ? 'workboat' : 'worker') : def.domain; u.thru = false; u.armor = def.armor_class; u.vision = def.vision_hex; u.weapons = def.weapons; u.cd = def.weapons.map(() => 0); u.tgt = def.weapons.map(() => 0); u.rad = RADIUS[def.domain];
    u.cargo = def.transport ? [] : null; u.order = null; u.cells = null; u.pi = 0; u.ox = 0; u.oz = 0; u.moving = false; u.face = null; u.stuck = 0; u.vx = 0; u.vz = 0;
    const a = this.rnd() * 6.28; u.x = g.x[hex] + Math.cos(a) * 1.4; u.z = g.z[hex] + Math.sin(a) * 1.4; u.y = this.unitY(u);
    u.yaw = this.players[owner].team ? -Math.PI / 2 : Math.PI / 2; u.aim = u.yaw;
    this.ents.push(u); this.byId.set(u.id, u); this.players[owner].units.push(u); this.cell[hex].push(u); return u;
  }
  spawnUnitFrom(s, type, p) {
    const def = UNITS[type]; let hex;
    if (def.domain === 'air') hex = s.hex; else hex = this.freeNear(def.domain, s.team, s.hex, s.rally);
    const u = this.spawnUnit(p.idx, type, hex); u.fromPad = s.id;
    if (def.domain === 'air') { u.x = s.x; u.z = s.z; u.y = s.y + 3; }
    if (s.rally >= 0 && s.owner === p.idx) this.moveTo(u, s.rally, false); return u;
  }
  freeNear(domain, team, hex, toward = -1) {
    const g = this.map.grid; let best = -1, bs = 1e9;
    for (const c of g.disc(hex, 4)) {
      if (c === hex || !this.path.open(team, domain, c)) continue;
      const s = g.dist(c, hex) * 3 + this.cell[c].length + (toward >= 0 ? g.dist(c, toward) * 0.4 : 0); if (s < bs) { bs = s; best = c; }
    }
    return best >= 0 ? best : hex;
  }
  kill(e, by) {
    if (e.dead) return; const owner = this.players[e.owner];
    const bounty = this.eco.bounty(by, e) || 0; if (e.kind === 'u') owner.stats.lost++; else if (!e.def.mine && !e.def.edge) owner.stats.razedOwn++;
    this.emit({ t: 'die', id: e.id, kind: e.kind, type: e.type, domain: e.domain, x: e.x, y: e.y, z: e.z, hex: e.hex, owner: e.owner, yaw: e.yaw, by, bounty, vis: e.vis.slice(), seen: [e.vis[0], e.vis[1]] });
    for (const c of e.cargo || []) { c.inside = 0; this.eco.bounty(by, c); owner.stats.lost++; this.remove(c, 'cargo'); }
    this.remove(e, 'killed');
    if (e.type === 'core') this.eliminate(owner, by);
  }
  remove(e, why) {
    if (e.dead) return; e.dead = true; e.why = why; const p = this.players[e.owner];
    if (e.kind === 's') { p.structs.splice(p.structs.indexOf(e), 1); if (e.def.edge) { this.edgeAt[e.hex * 6 + e.side] = null; if (e.hex2 >= 0) this.edgeAt[e.hex2 * 6 + (e.side + 3) % 6] = null; } else if (this.structAt[e.hex] === e) this.structAt[e.hex] = null; this.navVersion++; this.structVersion++; for (const q of e.queue) if (why === 'sold') this.players[q.owner].coins += UNITS[q.type].cost; if (e.def.mine) this.mineList.splice(this.mineList.indexOf(e), 1); }
    else p.units.splice(p.units.indexOf(e), 1);
    if (why === 'sold') this.emit({ t: 'sold', id: e.id, kind: e.kind, type: e.type, x: e.x, y: e.y, z: e.z, hex: e.hex, owner: e.owner, yaw: e.yaw, seen: [e.vis[0], e.vis[1]] });
    this.gc = true;
  }
  // Story missions hand out buildings and units one by one; bots and Creative matches have everything
  can(p, type) { return !this.story || (p.idx === 0 ? this.story.allow.has(type) : !this.story.later.has(type)); }
  eliminate(p, by) {
    p.alive = false; p.elimAt = this.time; if (by != null) this.players[by].stats.coresKilled++;
    this.emit({ t: 'elim', owner: p.idx, by, x: p.core.x, y: p.core.y, z: p.core.z, hex: p.core.hex });
    p.collapse = [...p.structs.filter((s) => !s.def.edge), ...p.units]; // everything they own falls apart over the next two seconds, except walls and gates: those have to be broken one by one
    if (this.story) return; const alive = [0, 1].map((t) => this.players.some((q) => q.team === t && q.alive));
    if (!alive[0] || !alive[1]) this.finish(alive[0] ? 0 : 1, 'cores');
  }
  finish(winner, why) { if (this.over) return; this.over = { winner, why, time: this.time }; this.emit({ t: 'over', winner, why }); }

  // ---- movement -----------------------------------------------------------------------------------------------
  unitY(u) {
    const m = this.map; if (u.domain === 'air') return Math.max(m.surf[u.hex], -1.2) + CFG.airAltitude;
    if (u.domain === 'naval') return m.waterY(u.hex);
    return m.groundY(u.x, u.z, u.hex);
  }
  halt(u) { u.moving = false; u.cells = null; u.stuck = 0; u.vx = u.vz = 0; }
  clearOrder(u) { u.order = null; u.focus = 0; u.guard = -1; if (u.landed) u.landed = false; }
  setPath(u, res, ox = 0, oz = 0) {
    if (!res.cells.length) { u.cells = null; if (ox || oz) { u.cells = Int16Array.of(u.hex); u.pi = 0; u.ox = ox; u.oz = oz; u.moving = true; } else this.halt(u); return res.reached; }
    u.cells = res.cells; u.pi = 0; u.ox = ox; u.oz = oz; u.moving = true; u.stuck = 0; u.pathV = this.navVersion; u.dest = res.end; return res.reached;
  }
  // How this unit is moving right now: its own way, or squeezing through its team's buildings
  nav(u) { return u.thru ? (u.domain === 'naval' ? 'squeezeboat' : 'squeeze') : u.nav; }
  // The one place that plans a ground or sea route. If the way is closed off by friendly buildings, go through them.
  route(u, hex, opt) {
    u.thru = false; const r = this.path.find(u.team, u.nav, u.hex, hex, opt); if (r.reached || u.nav !== u.domain || u.domain === 'air') return r;
    const q = this.path.find(u.team, u.domain === 'naval' ? 'squeezeboat' : 'squeeze', u.hex, hex, opt), g = this.map.grid; if (q.reached || (q.cells.length && g.dist(q.end, hex) < g.dist(r.end, hex))) { u.thru = true; return q; } return r;
  }
  moveTo(u, hex, order = true, ox = 0, oz = 0, breach = false) {
    if (order) { this.clearOrder(u); u.order = { t: 'move', hex }; }
    if (u.domain === 'air') { u.cells = Int16Array.of(hex); u.pi = 0; u.ox = ox; u.oz = oz; u.moving = true; u.dest = hex; return true; }
    let r = this.route(u, hex);
    if (!r.reached && breach && u.domain !== 'naval') { // every lane is barricaded: walk up to the obstacle and shoot it down
      const b = this.path.find(u.team, 'squeeze', u.hex, hex, { breach: true });
      if (b.reached) { u.thru = true; const f = this.path.firstBlock(u.team, 'squeeze', u.hex, b.cells); if (f) { const k = f.k; u.wall = f.s?.id || 0; r = { cells: b.cells.slice(0, k), reached: false, end: k ? b.cells[k - 1] : u.hex }; if (!k) { this.halt(u); return false; } } }
    }
    return this.setPath(u, r, ox, oz);
  }
  goNear(u, hex, within, los = false, breach = false) {
    if (u.domain === 'air') { if (this.map.grid.dist(u.hex, hex) <= within) { this.halt(u); return true; } return this.moveTo(u, hex, false, 0, 0); }
    const r = this.route(u, hex, { within, los, breach }); this.setPath(u, r); return r.reached;
  }
  stepOff(u, hex, n = 1) {
    const g = this.map.grid; let best = -1, bs = 1e9; const home = this.players[u.owner].core.hex;
    for (const c of g.disc(hex, n + 1)) { if (c === hex || !this.path.open(u.team, u.domain, c) || g.dist(c, hex) < n || this.structAt[c]) continue; const s = g.dist(c, u.hex) * 2 + g.dist(c, home) * 0.3; if (s < bs) { bs = s; best = c; } }
    if (best >= 0) this.setPath(u, this.route(u, best));
  }
  evict(s) { // push units off a footprint when construction starts
    if (s.def.mine || s.def.edge) return; for (const u of this.cell[s.hex].slice()) if (u.domain !== 'air' && !u.dead && this.path.blocked(u.team, s.hex, 1)) { u.evict = s.hex; this.setPath(u, this.route(u, this.freeNear(u.domain, u.team, s.hex))); }
  }
  indoors(h) { const s = this.structAt[h]; return !!s && !s.def.mine && (s.done || s.started); }
  reachTo(from, e) { const g = this.map.grid, d = g.dist(from, e.hex); return e.hex2 >= 0 ? Math.min(d, g.dist(from, e.hex2)) : d; } // a wall counts from whichever side is nearer
  losClear(a, b, air, tall = false) {
    const key = (a * this.map.n + b) * 4 + (air ? 1 : 0) + (tall ? 2 : 0); let v = this._los.get(key); if (v !== undefined) return v;
    const line = this.map.grid.line(a, b), tr = this.map.terrain; v = true;
    for (let k = 1; k < line.length - 1; k++) { const t = tr[line[k]]; if ((t === T.MOUNTAIN && !air) || (t === T.FOREST && !air && !tall)) { v = false; break; } }
    if (this._los.size > 200000) this._los.clear(); this._los.set(key, v); return v;
  }
  move(u, dt) {
    const m = this.map, g = m.grid; u.speedNow = 0;
    if (u.moving && u.cells && !u.landed) {
      const last = u.pi >= u.cells.length - 1, c = u.cells[u.pi], lane = m.terrain[c] === T.BRIDGE || m.terrain[c] === T.RAMP ? 0.45 : 1;
      const tx = g.x[c] + u.ox * lane, tz = g.z[c] + u.oz * lane, dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
      const near = last ? 0.35 : lane < 1 ? 1.5 : u.domain === 'naval' ? 3.4 : 2.6;
      if (d <= near) { if (last) { this.arrive(u); return; } u.pi++; u.bestD = 1e9; }
      else {
        const v = u.pace && !u.engaged ? Math.min(u.pace, u.def.speed) : u.def.speed, want = Math.atan2(dx, dz); let da = want - u.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
        const tr = TURN[u.domain] * dt; u.yaw += Math.max(-tr, Math.min(tr, da));
        const slow = u.domain === 'infantry' ? 1 : Math.max(0.25, Math.cos(Math.min(1.4, Math.abs(da)))), st = Math.min(d, v * dt * slow);
        if (u.domain !== 'air' && u.domain !== 'naval' && this.shutGate(u)) u.gateWait = this.tickNo; const went = u.gateWait !== this.tickNo && this.tryMove(u, u.x + dx / d * st, u.z + dz / d * st); if (!went && u.gateWait === this.tickNo) { u.stuck = 0; u.bestD = 1e9; u.vx = u.vz = 0; return; } // stand at the gate until it is open
        if (!went) this.slide(u, c, st); u.speedNow = v * slow; u.vx = dx / d * v; u.vz = dz / d * v;
        if (d < (u.bestD ?? 1e9) - 0.05) { u.bestD = d; u.stuck = 0; } else if ((u.stuck += dt) > 0.6 && last && d < (u.domain === 'infantry' ? 4.5 : u.domain === 'naval' ? 9 : 7) && !this.indoors(u.hex)) { this.arrive(u); return; } // the exact spot is taken: close enough
        else if (u.stuck > 1.5) { u.stuck = 0; u.bestD = 1e9; this.repath(u); }
      }
      if (u.moving && u.pathV !== this.navVersion && u.domain !== 'air') { u.pathV = this.navVersion; if (this.path.firstBlock(u.team, this.nav(u), u.pi ? u.cells[u.pi - 1] : u.hex, u.cells.subarray(u.pi, u.pi + 6))) this.repath(u); }
    } else if (u.face != null || u.engaged) {
      const want = u.engaged && u.domain === 'infantry' ? u.aim : u.face; if (want != null) { let da = want - u.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); const tr = TURN[u.domain] * dt; u.yaw += Math.max(-tr, Math.min(tr, da)); if (Math.abs(da) < 0.05) u.face = null; }
    }
    const ty = this.unitY(u); u.y += (ty - u.y) * (u.domain === 'air' ? Math.min(1, dt * 2.2) : 1);
  }
  // ---- gates: doors that swing open for the team, take a moment to do it, and close behind the last one through ----
  gateBetween(a, b) { const nb = this.map.grid.nb; for (let d = 0; d < 6; d++) if (nb[a * 6 + d] === b) { const s = this.edgeAt[a * 6 + d]; return s && s.type === 'gate' && s.done && !s.dead ? s : null; } return null; }
  crosses(u, s) { let a = u.hex; for (let k = u.pi; u.cells && k < Math.min(u.cells.length, u.pi + 2); k++) { const b = u.cells[k]; if ((a === s.hex && b === s.hex2) || (a === s.hex2 && b === s.hex)) return true; a = b; } return false; }
  gateGap(u, s) { const a = Math.PI / 2 - s.yaw; return Math.abs((u.x - s.x) * Math.cos(a) + (u.z - s.z) * Math.sin(a)); } // how far from the line of the doors
  // The shut gate this unit is about to walk into, if it is close enough to have to stop
  shutGate(u) { const c = u.cells[u.pi], h = c === u.hex ? u.cells[u.pi + 1] : c; if (h === undefined || h === u.hex) return null; const G = this.gateBetween(u.hex, h); return G && G.team === u.team && G.open < 0.8 && !(G.locked && u.def.isBuilder) && this.gateGap(u, G) < 1.35 + u.rad * 0.55 ? G : null; }
  gates(dt) {
    for (const p of this.players) for (const s of p.structs) {
      if (s.type !== 'gate' || !s.done) continue; let want = false;
      for (const h of [s.hex, s.hex2]) if (h >= 0) for (const u of this.cell[h]) { if (u.team !== s.team || u.domain === 'air' || u.dead) continue; const d = this.gateGap(u, s); if ((d < 0.9 + u.rad * 0.45 && s.open > 0.3 && Math.hypot(u.x - s.x, u.z - s.z) < 4) || (!s.locked && u.moving && d < 3 + u.rad * 0.8 && this.crosses(u, s))) { want = true; break; } }
      if (want) s.hold = this.time + 0.7; const dir = this.time < s.hold ? 1 : -1, o = s.open; s.open = Math.max(0, Math.min(1, o + dir * dt / (dir > 0 ? CFG.gate.open : CFG.gate.close)));
      if (s.open !== o) { if (s.swing !== dir) { s.swing = dir; this.emit({ t: 'gate', id: s.id, open: dir > 0, x: s.x, y: s.y, z: s.z, hex: s.hex, owner: s.owner }); } } else s.swing = 0;
    }
  }
  // The straight line would clip the corner of a hex we may not enter: go by the middle of the side we want to cross, or back through our own centre
  slide(u, c, st) {
    const g = this.map.grid, h = u.hex, go = (x, z) => { const a = x - u.x, b = z - u.z, d = Math.hypot(a, b); if (d < 0.15) return false; const k = Math.min(1, st / d); return this.tryMove(u, u.x + a * k, u.z + b * k); };
    if (g.dist(h, c) > 1) { u.stuck = Math.max(u.stuck, 1.2); return go(g.x[h], g.z[h]); } // pushed off the route: plan again soon
    const mx = (g.x[h] + g.x[c]) / 2, mz = (g.z[h] + g.z[c]) / 2; return go(mx, mz) || go(g.x[h] * 0.5 + mx * 0.5, g.z[h] * 0.5 + mz * 0.5) || go(g.x[h], g.z[h]);
  }
  tryMove(u, x, z, nudge = false) { // a nudge from a neighbour never pushes anyone into a building
    const h = this.map.grid.atWorld(x, z); if (h < 0) return false;
    if (h !== u.hex && u.domain !== 'air') {
      const nav = nudge ? u.domain : this.nav(u); let ok = this.path.open(u.team, nav, h);
      if (ok && u.domain !== 'naval' && this.path.between(u.team, u.hex, h, nav !== u.domain)) ok = false;
      if (ok && u.domain !== 'naval') { const G = this.gateBetween(u.hex, h); if (G && G.team === u.team && G.open < 0.8 && !(G.locked && u.def.isBuilder)) { if (!nudge) u.gateWait = this.tickNo; ok = false; } }
      if (ok && u.domain !== 'naval' && Math.abs(this.map.level[h] - this.map.level[u.hex]) > 0.5) ok = false;
      if (!ok) return false;
    }
    u.x = x; u.z = z; u.hex = h; return true;
  }
  repath(u) {
    if (!u.cells) return; const dest = u.cells[u.cells.length - 1]; u.tries = (u.tries || 0) + 1;
    if (u.tries > 4) { u.tries = 0; this.arrive(u); return; }
    if (u.domain === 'air') return;
    const r = this.route(u, dest); this.setPath(u, r, u.ox * 0.5, u.oz * 0.5);
  }
  arrive(u) { this.halt(u); u.tries = 0; u.evict = 0; if (u.order?.t === 'move' || (u.order?.t === 'amove' && u.hex === u.order.hex)) { if (u.order.next) this.order(u, u.order.next); else { u.guard = u.hex; u.order = null; } } }
  separate(dt) {
    const g = this.map.grid;
    for (const u of this.ents) {
      if (u.kind !== 'u' || u.dead || u.inside || u.landed) continue;
      let px = 0, pz = 0; const cells = g.disc(u.hex, 1);
      for (const c of cells) for (const o of this.cell[c]) {
        if (o === u || o.dead || o.inside || o.landed || (o.domain === 'air') !== (u.domain === 'air')) continue;
        const dx = u.x - o.x, dz = u.z - o.z, min = u.rad + o.rad, d2 = dx * dx + dz * dz; if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01, push = (min - d) / d * (o.rad / min) * (o.moving || !u.moving ? 1 : 1.4); px += (dx || (u.id - o.id) * 0.01) * push; pz += dz * push;
      }
      if (px || pz) { const l = Math.hypot(px, pz), mx = 5.5 * dt; const k = Math.min(1, mx / l); if (!this.tryMove(u, u.x + px * k, u.z + pz * k, true) && !this.tryMove(u, u.x + px * k, u.z, true)) this.tryMove(u, u.x, u.z + pz * k, true); }
    }
  }
  rebuildCells() {
    for (const c of this.cell) if (c.length) c.length = 0; this.foes[0].length = this.foes[1].length = 0;
    for (const e of this.ents) { if (e.dead) continue; if (e.kind === 'u' && !e.inside) this.cell[e.hex].push(e); if (!e.inside) this.foes[1 - e.team].push(e); }
  }

  // ---- orders -------------------------------------------------------------------------------------------------
  order(u, o) {
    if (u.dead || u.inside) return; this.clearOrder(u); u.order = o; u.holdUntil = 0;
    if (o.t === 'attack') u.focus = o.id;
    if (o.t === 'pad') u.order = { ...o };
    this.think(u, true);
  }
  think(u, now) {
    const o = u.order, g = this.map.grid;
    if (!u.moving && u.domain !== 'air' && (this.tickNo + u.id) % 20 === 0 && (!o || o.t !== 'work') && this.indoors(u.hex)) { this.stepOff(u, u.hex); return; } // never park inside a building
    if (!o) { // idle: hold position, step toward threats that are just out of reach, then return
      if (u.weapons.length && !u.moving && u.domain !== 'naval' && (this.tickNo + u.id) % 10 === 0 && !u.engaged && this.players[u.owner].human && !u.def.isBuilder && u.type !== 'missile_truck') {
        const w = u.weapons[0]; let best = null, bd = w.range_hex + 2;
        for (const e of this.foes[u.team]) if (e.vis[u.team] && e.kind === 'u' && this.combat.canHit(w, e)) { const d = g.dist(u.hex, e.hex); if (d <= bd) { bd = d - 0.01; best = e; } }
        if (best && (u.guard < 0 || u.guard == null)) u.guard = u.hex;
        if (best && g.dist(u.guard, best.hex) <= w.range_hex + 3) this.goNear(u, best.hex, w.range_hex, true);
        else if (u.guard >= 0 && u.guard != null && u.hex !== u.guard) this.moveTo(u, u.guard, false);
      }
      return;
    }
    if (!now && (this.tickNo + u.id) % 6) return;
    switch (o.t) {
      case 'move': if (now) this.moveTo(u, o.hex, false, o.ox, o.oz); break;
      case 'amove': {
        if (u.engaged && u.type !== 'medic') { const e = this.byId.get(u.engaged); if (e && (e.kind === 'u' || e.def.weapon || !o.hunt)) { if (u.moving && u.domain !== 'air') this.halt(u); return; } }
        if (!u.moving) { if (u.hex === o.hex || (o.tries = (o.tries || 0) + 1) > 8) { this.arrive(u); u.order = null; u.guard = u.hex; } else { u.wall = 0; this.moveTo(u, o.hex, false, o.ox, o.oz, true); const W = u.wall && this.byId.get(u.wall); if (W && !W.dead && g.dist(W.hex, u.hex) <= 3 && u.weapons.some((w) => this.combat.canHit(w, W))) { this.order(u, { t: 'attack', id: W.id, next: { ...o, tries: 0 } }); return; } } } break;
      }
      case 'attack': {
        const e = this.byId.get(o.id); if (!e || e.dead || e.inside || e.team === u.team) { this.halt(u); this.clearOrder(u); if (o.next) this.order(u, o.next); return; }
        const seen = e.vis[u.team]; if (!seen && e.kind === 'u' && this.time - e.seenAt[u.team] > 5) { this.clearOrder(u); return; }
        const w = u.weapons.find((x) => this.combat.canHit(x, e)); if (!w) { this.clearOrder(u); return; }
        const th = seen ? e.hex : e.seenHex[u.team];
        if (seen && this.combat.inReach(u, w, e)) { if (u.moving && (u.domain !== 'air' || g.dist(u.hex, th) <= Math.max(1, w.range_hex - 1))) this.halt(u); if (!u.moving) u.face = Math.atan2(e.x - u.x, e.z - u.z); return; }
        if (now || !u.moving || (this.tickNo + u.id) % 18 === 0) {
          const los = w.projectile_class !== 'siege_missile' && w.projectile_class !== 'torpedo';
          if (!this.goNear(u, th, w.range_hex, los) && !u.moving && u.domain !== 'air' && u.domain !== 'naval') { // walled in: break through whatever is in the way
            const r = this.path.find(u.team, 'squeeze', u.hex, th, { within: w.range_hex, breach: true });
            const s = this.path.firstBlock(u.team, 'squeeze', u.hex, r.cells)?.s; if (s && s.team !== u.team && s !== e) { this.order(u, { t: 'attack', id: s.id, next: { t: 'attack', id: e.id } }); return; }
          }
          if (!u.moving) o.fail = (o.fail || 0) + 1; if (o.fail > 12) this.clearOrder(u);
        } break;
      }
      case 'pad': {
        const s = this.byId.get(o.id); if (!s || s.dead || !s.done) { this.clearOrder(u); return; }
        const d = Math.hypot(s.x - u.x, s.z - u.z); if (s.padUnit != null && s.padUnit !== u.id) { if (d > 16 && !u.moving) this.moveTo(u, s.hex, false, 9, 0); else if (d <= 16) this.halt(u); return; }
        if (d < 1.2) { s.padUnit = u.id; u.landed = true; this.halt(u); } else if (!u.landed) { s.padUnit = d < 14 ? u.id : s.padUnit; this.moveTo(u, s.hex, false, 0, 0); } break;
      }
      case 'unload': case 'embark': if (now) { if (o.t === 'unload') this.goNear(u, o.hex, u.def.transport.pickup_dropoff_range_hex); else { const t = this.byId.get(o.id); if (t) this.goNear(u, t.hex, t.def.transport.pickup_dropoff_range_hex); } } break;
    }
  }
  // Spread a group over cells around the destination: 3 infantry or 1 vehicle per hex, sharing one path per origin.
  groupMove(units, hex, kind = 'move', extra = {}) {
    const g = this.map.grid, use = new Map(), by = units.slice().sort((a, b) => (b.rad - a.rad) || g.dist(a.hex, hex) - g.dist(b.hex, hex));
    for (const u of by) {
      const cap = u.domain === 'infantry' ? 3 : 1, layer = u.domain === 'air' ? 'a' : 'g'; let slot = hex, k = 0;
      for (const c of g.disc(hex, 7)) { if (u.domain !== 'air' && (!this.path.open(u.team, u.domain, c) || (this.structAt[c] && !this.structAt[c].def.mine))) continue; if (u.domain !== 'air' && u.domain !== 'naval' && c !== hex && Math.abs(this.map.level[c] - this.map.level[hex]) > 0.5) continue; const key = layer + c, n = use.get(key) || 0, load = u.domain === 'infantry' ? 1 : 3; if (n + load > 3) continue; use.set(key, n + load); slot = c; k = n; break; }
      const a = k * 2.094 + 0.5, rr = cap === 3 ? 2.6 : 0; this.order(u, { t: kind, hex: slot, ox: Math.cos(a) * rr, oz: Math.sin(a) * rr, ...extra });
    }
  }

  // ---- the command API shared by the HUD and the AI -------------------------------------------------------------
  cmd(pi, c) {
    const p = this.players[pi], own = (id) => { const e = this.byId.get(id); return e && !e.dead && (e.owner === pi || (c.asAlly && e.team === p.team)) ? e : null; };
    const units = (c.ids || []).map(own).filter((e) => e && e.kind === 'u' && !e.inside);
    if (this.over || (!p.alive && c.type !== 'ping' && !c.asAlly && c.type !== 'surrender')) return 'You have been eliminated';
    switch (c.type) {
      case 'move': case 'amove': { if (c.type === 'move') units.forEach((u) => { u.holdUntil = this.time + 1; }); this.groupMove(units, c.hex, c.type === 'move' ? 'move' : 'amove'); units.forEach((u) => { if (u.def.isBuilder) u.holdUntil = this.time + 6; }); return null; }
      case 'attack': { const e = this.byId.get(c.target); if (!e) return 'Target is gone'; let n = 0; for (const u of units) if (u.weapons.some((w) => this.combat.canHit(w, e))) { this.order(u, { t: 'attack', id: e.id }); n++; } return n ? null : 'Selected units cannot damage that'; }
      case 'work': { const s = this.byId.get(c.target); let n = 0; for (const u of units) if (u.def.isBuilder && s && this.build.canWork(u, s) && (s.owner === pi || (this.opts.allyRepair && s.team === p.team)) && this.build.needsWork(s)) { this.build.assign(u, s); n++; } return n ? null : 'Nothing for builders to do there'; }
      case 'embark': { const t = own(c.target); let n = 0; if (t) for (const u of units) if (this.trans.canCarry(t, u) && n < t.def.transport.capacity - t.cargo.length) { this.order(u, { t: 'embark', id: t.id }); n++; } return n ? null : 'No room on board'; }
      case 'unload': { let err = 'Nothing on board'; for (const t of units) if (t.cargo?.length) { if (c.hex == null || this.map.grid.dist(t.hex, c.hex) <= 1) err = this.trans.unload(t, c.hex ?? t.hex); else { this.order(t, { t: 'unload', hex: c.hex }); err = null; } } return err; }
      case 'pad': { const s = this.byId.get(c.target); for (const u of units) if (u.domain === 'air' && s?.type === 'helipad' && s.team === p.team) this.order(u, { t: 'pad', id: s.id }); return null; }
      case 'stop': units.forEach((u) => { this.clearOrder(u); this.halt(u); u.guard = u.hex; u.holdUntil = this.time + 6; }); return null;
      case 'build': return this.build.place(p, c.btype, c.hex, c.side);
      case 'queue': { const s = this.byId.get(c.sid); let err = null, n = 0; for (let i = 0; i < (c.n || 1); i++) { err = this.eco.enqueue(p, s, c.utype); if (err) break; n++; } return n ? null : err; }
      case 'cancel': return this.eco.cancel(p, this.byId.get(c.sid), c.i);
      case 'rally': { const s = own(c.sid); if (!s) return 'Not your building'; s.rally = c.hex; return null; }
      case 'sell': { let err = null; for (const id of c.ids) err = this.eco.sell(p, own(id)) || err; return err; }
      case 'gate': { const s = own(c.target); if (!s || s.type !== 'gate' || !s.done) return 'Not your gate'; s.locked = !s.locked; return null; }
      case 'demolish': { const s = this.byId.get(c.target); if (!s || s.dead || s.team !== p.team || !s.def.teammate_can_demolish || !this.opts.allyDemolish) return 'Cannot demolish that'; this.remove(s, 'sold'); return null; }
      case 'ping': if (this.opts.sharedPings) this.board[p.team].addPing(p, c.kind, c.hex); this.emit({ t: 'ping', kind: c.kind, hex: c.hex, team: p.team, owner: pi }); return null;
      case 'surrender': this.finish(1 - p.team, 'surrender'); return null;
    }
    return 'Unknown command';
  }

  // ---- main loop ----------------------------------------------------------------------------------------------
  tick() {
    const dt = 1 / CFG.tickHz; if (this.over && this.time > this.over.time + 6) return; this.time += dt; this.tickNo++;
    this.rebuildCells();
    this.eco.tick(dt);
    if (!this.over) for (const b of this.bots) if (b && b.p.alive) b.tick(dt);
    if (this.tickNo % 20 === 0) { for (const b of this.board) b.update(); this.story?.tick(); }
    this.gates(dt);
    for (const u of this.ents) if (u.kind === 'u' && !u.dead && !u.inside) { this.think(u, false); this.move(u, dt); }
    this.separate(dt); this.trans.tick(); this.rebuildCells(); this.build.tick(dt); this.combat.tick(dt);
    for (const p of this.players) if (p.collapse?.length && this.tickNo % 2 === 0) for (let i = 0; i < 3 && p.collapse.length; i++) { const e = p.collapse.shift(); if (!e.dead) this.kill(e, null); }
    if (this.gc) { this.ents = this.ents.filter((e) => { if (e.dead) this.byId.delete(e.id); return !e.dead; }); this.gc = false; }
    if (this.tickNo % 4 === 0) this.fog.update();
  }
}
