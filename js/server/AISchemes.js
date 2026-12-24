// Plans on the side, next to the main army: quick strikes that leave before help arrives, troops that ride in Humvees, a hidden
// camp behind the enemy's base, a second group around the flank, ships that hit the coast and slip away, and an answer to every attack.
// A ploy owns its units (u.ai === 'ploy', u.ploy === the ploy) until it is over, and only goes by what its team has seen.
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { T } from '../shared/GameConfig.js';

// By difficulty: Easy leaves you alone, Normal does everything now and then, Nightmare does it all the time. Seconds.
const POKE = [0, 135, 85, 65, 50], POKES = [0, 1, 2, 3, 4];                       // first jab, how many early ones
const RAID = [0, 250, 170, 135, 110], RAID_GAP = [0, 120, 70, 45, 30];
const CAMP = [0, 230, 190, 160, 135], CAMP_GAP = [0, 260, 170, 120, 90], CAMP_SQUAD = [0, 4, 5, 6, 6];
const SEA = [0, 280, 220, 180, 150], SEA_GAP = [0, 90, 55, 40, 28], MOST = [0, 2, 3, 4, 5]; // ploys at the same time
const PRIZE = { oil_pump: -6, gold_mine: -6, farm: -3, house: -2, radar_tower: -2, helipad: -4, training_camp: -1, vehicle_factory: -2, hospital: -1, harbor: -3, oil_rig: -7, missile_defense: -1, air_defense: -1 };
const FAST = { humvee: 3, light_tank: 2, gunner: 1, shotgunner: 1, scout: 0 }, TROOPS = { rocketeer: 3, gunner: 2, shotgunner: 2, sniper: 1 };
const worth = (u) => (u.def.cost || 300) * (0.35 + 0.65 * u.hp / u.maxHp);

export class AISchemes {
  constructor(bot) { this.bot = bot; this.list = []; this.no = 0; this.next = { poke: POKE[bot.tier] + bot.sim.rnd() * 25, raid: RAID[bot.tier] + bot.sim.rnd() * 40, camp: CAMP[bot.tier] + bot.sim.rnd() * [0, 90, 50, 30, 20][bot.tier], sea: SEA[bot.tier] + bot.sim.rnd() * 30 }; this.pokes = 0; this.peak = 0; this.foe = -1; this.mapAt = -9; this.saidAt = -99; }
  get t() { return this.bot.sim.time; }
  // ---- once per decision ----
  run(c, threat) {
    const { bot } = this, { tier } = bot; if (!tier) return; this.c = c;
    this.strays(); this.answer(threat); this.intruders(c);
    for (const P of this.list.slice()) { const g = this.crew(P); if (!g.length || this[P.kind](P, g) === false) this.end(P); }
    if (this.list.length >= MOST[tier] || bot.p.pop < 4) return;
    const calm = !threat?.own || tier >= 3; if (!calm) return;
    // The main army comes first: only a part of it may be away on errands, and none leaves right before the big push
    let away = 0; for (const u of bot.p.units) if (u.ploy && u.def.weapons.length && !u.fromCamp && u.domain !== 'naval') away += u.def.housing; const spare = c.milPop * [0, 0.2, 0.26, 0.3, 0.32][tier] - away, soon = bot.mode === 'gather' && bot.nextWave - this.t < 25 && this.t > 100; if (this.t > this.next.sea) this.startSea(c);
    if (this.t > 150 && (spare < 2 || soon)) return;
    if (this.pokes < POKES[tier] && this.t > this.next.poke) this.startPoke(c);
    if (this.t > this.next.raid) this.startRaid(c);
    if (this.t > this.next.camp) this.startCamp(c);
  }
  // ---- owning units ----
  crew(P) { const { sim } = this.bot; return P.ids.map((i) => sim.byId.get(i)).filter((u) => u && !u.dead && u.ai === 'ploy' && u.ploy === P); }
  take(P, units) { for (const u of units) { u.ai = 'ploy'; u.ploy = P; u.pace = 0; P.ids.push(u.id); } }
  drop(u) { u.ploy = null; u.proxy = 0; u.holdUntil = 0; if (u.ai === 'ploy') u.ai = 'main'; }
  start(kind, units, x) { const P = { id: ++this.no, kind, ids: [], at: this.t, since: this.t, st: 'load', ...x }; this.take(P, units); this.list.push(P); const { sim } = this.bot; (sim.ploys ||= {})[x.tag || kind] = (sim.ploys[x.tag || kind] || 0) + 1; return P; }
  go(P, st) { P.st = st; P.since = this.t; }
  end(P) { const { bot } = this, { sim } = bot, g = this.crew(P); this.list.splice(this.list.indexOf(P), 1); for (const u of g) this.drop(u); const far = P.camp && !sim.byId.get(P.camp)?.dead && sim.byId.get(P.camp) ? [] : g.filter((u) => !u.inside && !u.def.isBuilder && u.domain !== 'naval' && !u.engaged); if (far.length) bot.do({ type: 'move', ids: far.map((u) => u.id), hex: bot.staging }); }
  strays() { // nobody stays locked in a parked Humvee
    const { bot } = this; for (const h of bot.p.units) if (h.type === 'humvee' && h.cargo?.length && !h.ploy && h.ai !== 'shuttle' && h.ai !== 'ploy' && !h.moving && !h.engaged) { for (const u of h.cargo) if (!u.ploy) u.ai = 'main'; bot.do({ type: 'unload', ids: [h.id] }); }
  }
  say(msg) { const { sim, p } = this.bot; if (p.team || !sim.players[0].human || this.t < this.saidAt + 30) return; this.saidAt = this.t; sim.emit({ t: 'chat', from: p.idx, msg }); }
  // ---- reading the field ----
  power(list) { return list.reduce((a, u) => a + (u.def.weapons.length ? worth(u) : 0) + (u.cargo || []).reduce((b, x) => b + worth(x), 0), 0); }
  mid(g) { const G = this.bot.sim.map.grid; let x = 0, z = 0; for (const u of g) { x += u.x; z += u.z; } const h = G.atWorld(x / g.length, z / g.length); return h < 0 ? g[0].hex : h; }
  // Guns we know of around a place: what is in sight now, and remembered turrets and Cores
  guard(hex, r = 5) { const { sim, board } = this.bot, G = sim.map.grid; let v = board.enemyPower(hex, r); for (const k of board.known.values()) if (G.dist(k.hex, hex) <= r) { const e = sim.byId.get(k.id); if (e && e.vis[this.bot.p.team]) continue; if (STRUCTURES[k.type].weapon) v += k.type === 'core' ? 6000 : 3000; } return v; }
  // A map of where not to be seen: turrets and Cores are deadly, other buildings have eyes, and crowds are bad news
  danger() {
    if (this.t - this.mapAt < 2.5) return this.map; this.mapAt = this.t; const { sim, board, p } = this.bot, G = sim.map.grid, d = this.map ||= new Float32Array(sim.map.n); for (let i = 0; i < d.length; i++) d[i] = Math.min(8, board.heat[i] * 0.5) + (sim.map.terrain[i] === T.BRIDGE ? 0.4 : 0);
    for (const k of board.known.values()) { const W = STRUCTURES[k.type].weapon; if (STRUCTURES[k.type].mine) continue; for (const c of G.disc(k.hex, W ? W.range_hex + 1 : 4)) d[c] += W ? 7 : 1.2; }
    for (const e of sim.foes[p.team]) if (e.kind === 'u' && !e.dead && e.vis[p.team] && e.def.weapons.length) for (const c of G.disc(e.hex, Math.min(6, e.def.weapons[0].range_hex + 2))) d[c] += 3; // whoever is in sight right now
    for (const q of sim.players) if (q.team !== p.team && q.alive) for (const c of G.disc(q.core.hex, 6)) d[c] += 6; return d;
  }
  // Walk or sail around trouble instead of through it
  sneak(units, hex, within = 1) {
    const { sim, p } = this.bot, danger = this.danger(); let ok = false;
    for (const u of units) { if (u.inside) continue; const r = sim.path.find(p.team, u.nav, u.hex, hex, { within, danger }); if (!r.reached && u.type !== 'builder') continue; ok ||= r.reached; sim.clearOrder(u); const a = u.id * 2.4, k = u.domain === 'infantry' ? 2.2 : 0; sim.setPath(u, r, Math.cos(a) * k, Math.sin(a) * k); if (u.moving) u.order = { t: 'move', hex: r.end }; u.holdUntil = this.t + 30; } return ok;
  }
  // The softest valuable building. null: nothing known is worth it.
  target(from, sea = false, home = false, pow = 1e9) { // pow: our strength. Whatever is held by more than that is left alone
    const { bot } = this, { sim, board, p } = bot, G = sim.map.grid, L = [];
    for (const k of board.known.values()) {
      if (!sim.players[k.owner].alive || STRUCTURES[k.type].mine || !(k.type in PRIZE) || (!sea && (k.type === 'oil_rig' || k.type === 'harbor'))) continue;
      const held = this.guard(k.hex); if (held > pow * 1.1 + 800) continue; const core = G.dist(k.hex, sim.map.cores[k.owner]) <= 6, s = G.dist(k.hex, from) * (sea ? 0.5 : 0.3) + PRIZE[k.type] + held / 1300 + (core && !home ? 7 : 0) - (k.owner === this.foe && this.t < this.angry ? 5 : 0) + sim.rnd() * 3; if (s < 13) L.push([s, k]);
    }
    L.sort((a, b) => a[0] - b[0]); if (!sea) return L[0]?.[1] || null;
    for (const [, k] of L.slice(0, 5)) if (sim.path.find(p.team, 'naval', from, k.hex, { within: 4 }).reached) return k; return null;
  }
  // Nothing seen yet: their outer farmland is always worth a look
  guess(from) { const { bot } = this, { sim } = bot, G = sim.map.grid, far = (h) => Math.min(...bot.enemyCores.filter((q) => sim.players[q.idx].alive).map((q) => G.dist(q.hex, h))); const L = [...bot.farmland, ...bot.gold].filter((h) => { const d = far(h); return d > 5 && d < 13 * bot.K && G.dist(h, bot.home) > d; }).sort((a, b) => G.dist(a, from) - G.dist(b, from)); return L.length ? { hex: L[Math.floor(sim.rnd() * Math.min(4, L.length))], id: 0 } : null; }
  // A free place next to the target to jump from
  door(hex, dom = 'infantry') { const { sim, p } = this.bot, G = sim.map.grid, d = this.danger(); let b = -1, bs = 1e9; for (const h of G.disc(hex, dom === 'naval' ? 4 : 3)) { if (h === hex || sim.structAt[h] || !sim.path.open(p.team, dom, h)) continue; const s = d[h] + G.dist(h, hex) * 0.7 + G.dist(h, this.bot.home) * 0.05; if (s < bs) { bs = s; b = h; } } return b; }
  hit(P, g) { const { bot } = this, e = P.tid && bot.sim.byId.get(P.tid), can = e && !e.dead ? g.filter((u) => u.weapons.some((w) => bot.sim.combat.canHit(w, e))) : [], rest = g.filter((u) => !can.includes(u) && u.def.weapons.length); if (can.length) bot.do({ type: 'attack', ids: can.map((u) => u.id), target: e.id }); if (rest.length) bot.do({ type: 'amove', ids: rest.map((u) => u.id), hex: P.hex }); }
  aim(P, k) { P.hex = k.hex; P.tid = k.id; }
  gone(P) { const { sim, p } = this.bot; const e = P.tid ? sim.byId.get(P.tid) : null; return P.tid ? !e || e.dead : sim.fog.vis[p.team][P.hex] && !sim.structAt[P.hex]; }

  // ---- hit and run: in, a few seconds of fire, out before the answer comes, breathe, again ----
  startPoke(c) {
    const { bot } = this, G = bot.sim.map.grid, g = bot.free(c.army).filter((u) => (u.type in FAST) && G.dist(u.hex, bot.home) < 12).sort((a, b) => FAST[b.type] - FAST[a.type]).slice(0, this.t < 170 ? 2 : [0, 3, 3, 4, 5][bot.tier]); if (g.length < 2 || bot.free(c.army).length < [0, 6, 6, 5, 5][bot.tier]) return; // never at the cost of the home guard
    const k = this.target(g[0].hex, false, false, this.power(g)) || this.guess(g[0].hex); if (!k || !bot.act()) return; this.pokes++; this.next.poke = this.t + 45; const P = this.start('strike', g, { tag: 'poke', st: 'in', runs: 2 }); this.aim(P, k); this.approach(P, g); this.say('Sending a small squad to test their defenses.');
  }
  approach(P, g) { const sea = g[0].domain === 'naval', d = this.door(P.hex, sea ? 'naval' : 'infantry'); if (d < 0 || !this.sneak(g, d, 1)) return false; P.door = d; this.go(P, 'in'); return true; }
  strike(P, g) {
    const { bot } = this, { sim } = bot, G = sim.map.grid, m = this.mid(g), mine = this.power(g), foe = this.guard(m, 5), hurt = g.reduce((a, u) => a + u.hp / u.maxHp, 0) / g.length, age = this.t - P.since; P.most = Math.max(P.most || 0, mine);
    if (P.st === 'in') {
      if (foe > mine * 1.7 && G.dist(m, P.hex) > 3) return this.leave(P, g); // spotted: they are ready for us
      if (G.dist(m, P.hex) <= 4 || g.some((u) => u.engaged) || age > 60 * bot.K) { this.go(P, 'hit'); this.hit(P, g); } else if (g.every((u) => !u.moving)) { if (P.lost = (P.lost || 0) + 1, P.lost > 3) return false; this.approach(P, g); } return;
    }
    if (P.st === 'hit') {
      if (this.gone(P)) { const k = foe < mine && hurt > 0.55 && this.target(m, g[0].domain === 'naval', false, mine); if (k && G.dist(k.hex, m) < 9) { this.aim(P, k); this.go(P, 'hit'); this.hit(P, g); return; } return this.leave(P, g); }
      if (age > 3 && (foe > mine * 1.15 || hurt < 0.5 || mine < P.most * 0.55 || age > 26)) return this.leave(P, g);
      const idle = g.filter((u) => !u.engaged && !u.moving); if (idle.length) this.hit(P, idle); return;
    }
    if (P.st === 'out') { // out of their sight: patch up, wait for them to walk home, come back
      if (g.some((u) => u.moving) && age < 14) return; if (P.runs-- <= 0 || hurt < 0.5 || g.length < 2) return false; if (age < 7) { P.runs++; return; }
      const k = this.target(m, g[0].domain === 'naval', false, mine) || (P.runs > 0 ? this.guess(m) : null); if (!k) return false; this.aim(P, k); if (!this.approach(P, g)) return false;
    }
  }
  leave(P, g) {
    const { bot } = this, { sim } = bot, G = sim.map.grid, camp = P.camp && sim.byId.get(P.camp), sea = g[0].domain === 'naval', m = this.mid(g), d = this.danger(); let b = -1, bs = 1e9;
    if (sea) { const hb = bot.p.structs.find((s) => s.type === 'harbor' && s.done); b = hb ? sim.freeNear('naval', bot.p.team, hb.hex) : -1; }
    else for (const h of G.disc(m, 8)) { const r = G.dist(h, m); if (r < 5 || !sim.path.open(bot.p.team, 'infantry', h) || sim.structAt[h]) continue; const s = d[h] * 2 + G.dist(h, bot.home) * 0.5 - (sim.map.terrain[h] === T.BUSH ? 3 : 0) + sim.rnd(); if (s < bs) { bs = s; b = h; } }
    if (camp && !camp.dead) b = sim.freeNear('infantry', bot.p.team, camp.hex); if (b < 0 || !this.sneak(g, b, 1)) return false; this.go(P, 'out');
  }

  // ---- motor raid: troops ride a Humvee past the front, jump out beside something valuable, wreck it, climb back in and go ----
  startRaid(c) {
    const { bot } = this, { sim, tier } = bot, G = sim.map.grid, free = bot.free(c.army), cars = free.filter((u) => u.type === 'humvee' && u.hp > u.maxHp * 0.65 && !u.cargo.length).slice(0, tier >= 3 ? 2 : 1); this.next.raid = this.t + 8; if (!cars.length) return;
    const men = free.filter((u) => u.type in TROOPS && u.hp > u.maxHp * 0.6 && G.dist(u.hex, cars[0].hex) < 9 && !u.engaged).sort((a, b) => TROOPS[b.type] - TROOPS[a.type] || G.dist(a.hex, cars[0].hex) - G.dist(b.hex, cars[0].hex)).slice(0, cars.length * (tier >= 2 ? 4 : 3)), k = this.target(cars[0].hex, false, false, this.power([...cars, ...men])) || (tier >= 2 || !this.raids ? this.guess(cars[0].hex) : null); if (!k) return; this.raids = 1;
    this.next.raid = this.t + RAID_GAP[tier] * (0.8 + sim.rnd() * 0.5);
    if (men.length < 2) { const pack = free.filter((u) => u.type === 'humvee' || u.type === 'light_tank').slice(0, 4); if (pack.length < 2 || !bot.act()) return; const P = this.start('strike', pack, { tag: 'pack', st: 'in', runs: 3 }); this.aim(P, k); this.approach(P, pack); return; }
    if (!bot.act(2)) return; const P = this.start('raid', [...cars, ...men], { runs: tier >= 3 ? 3 : 2 }); this.aim(P, k); this.board(P, cars, men); this.say(`Taking ${men.length} soldiers behind their lines by Humvee.`);
  }
  board(P, cars, men) { const { bot } = this; cars.forEach((h, i) => { bot.sim.clearOrder(h); bot.sim.halt(h); const m = men.slice(i * 4, i * 4 + 4); if (m.length) bot.do({ type: 'embark', ids: m.map((u) => u.id), target: h.id }); }); this.go(P, 'load'); }
  raid(P, g) {
    const { bot } = this, { sim } = bot, G = sim.map.grid, cars = g.filter((u) => u.type === 'humvee'), men = g.filter((u) => u.type !== 'humvee'), out = men.filter((u) => !u.inside), age = this.t - P.since; if (!cars.length || !men.length) return false;
    const m = this.mid(P.st === 'hit' && out.length ? out : cars), mine = this.power([...cars, ...out]), foe = this.guard(m, 5), hurt = cars.reduce((a, u) => a + u.hp / u.maxHp, 0) / cars.length;
    if (P.st === 'load') { if (out.length && age < 16) { for (const u of out) if (!u.order) { const h = cars.find((x) => x.cargo.length < 4); if (h) bot.do({ type: 'embark', ids: [u.id], target: h.id }); } return; } for (const u of out) { this.drop(u); sim.clearOrder(u); } if (out.length === men.length) return false; return this.drive(P, cars) ? undefined : false; }
    if (P.st === 'drive') {
      if (foe > mine * 2 && G.dist(m, P.hex) > 5 && !P.turned) { P.turned = true; const k = this.target(m, false, false, mine); if (k && k.hex !== P.hex) { this.aim(P, k); this.drive(P, cars); return; } }
      if (hurt < 0.6 && G.dist(m, P.hex) > 3) { if (!this.sneak(cars, bot.staging, 2)) return false; this.go(P, 'home'); return; } // shot up on the way: turn round
      if (cars.some((h) => G.dist(h.hex, P.door) <= 1) || (cars.every((h) => !h.moving) && age > 2) || hurt < 0.45 || age > 80 * bot.K) { cars.forEach((h) => { sim.clearOrder(h); sim.halt(h); }); bot.do({ type: 'unload', ids: cars.map((h) => h.id) }); this.go(P, 'hit'); this.hit(P, this.crew(P).filter((u) => !u.inside)); } return;
    }
    if (P.st === 'hit') {
      P.most = Math.max(P.most || 0, mine); const won = this.gone(P); if (won && foe < mine * 0.8) { const k = this.target(m, false, false, mine); if (k && G.dist(k.hex, m) < 6) { this.aim(P, k); this.go(P, 'hit'); this.hit(P, g); return; } }
      if (won || (age > 4 && (foe > mine * 1.2 || mine < P.most * 0.6 || age > 24))) { this.board(P, cars, out); P.st = 'back'; return; }
      const idle = [...cars, ...out].filter((u) => !u.engaged && !u.moving); if (idle.length) this.hit(P, idle); return;
    }
    if (P.st === 'back') { // everyone in, then away
      if (out.length && age < 9) { for (const u of out) if (!u.order) { const h = cars.find((x) => x.cargo.length < 4); if (h) bot.do({ type: 'embark', ids: [u.id], target: h.id }); } return; }
      for (const u of out) { this.drop(u); bot.do({ type: 'move', ids: [u.id], hex: bot.staging }); }
      const k = --P.runs > 0 && hurt > 0.5 && men.length - out.length >= 2 ? this.target(m, false, false, mine) : null; if (k && k.hex !== P.hex) { this.aim(P, k); P.turned = false; if (this.drive(P, cars)) return; } if (!this.sneak(cars, bot.staging, 2)) return false; this.go(P, 'home'); return;
    }
    if (P.st === 'home' && (cars.every((h) => !h.moving) || age > 70 * bot.K)) { bot.do({ type: 'unload', ids: cars.map((h) => h.id) }); return false; }
  }
  drive(P, cars) { const d = this.door(P.hex); if (d < 0 || !this.sneak(cars, d, 1)) return false; P.door = d; this.go(P, 'drive'); return true; }

  // ---- backdoor: a builder slips past the front and puts up a camp or factory out of sight behind or beside a base ----
  hideout() {
    const { bot } = this, { sim, board, p } = bot, G = sim.map.grid, m = sim.map, d = this.danger(), foes = bot.enemyCores.filter((q) => sim.players[q.idx].alive), human = foes.find((q) => sim.players[q.idx].human), v = human && sim.rnd() < 0.5 ? human : foes[Math.floor(sim.rnd() * foes.length)]; if (!v) return -1; const L = [], deep = sim.rnd() < 0.3; // now and then right behind them, mostly off to the side where nobody walks
    for (const h of G.disc(v.hex, Math.round(15 * bot.K))) {
      const r = G.dist(h, v.hex); if (r < 7 || sim.structAt[h] || !m.buildable(h) || m.terrain[h] === T.FARM || m.terrain[h] === T.GOLD || bot.crowd(h) > 2 || d[h] > 4) continue;
      let trees = 0; for (const c of G.disc(h, 2)) if (m.terrain[c] === T.FOREST || m.terrain[c] === T.MOUNTAIN || m.terrain[c] === T.BUSH) trees++;
      const behind = (G.x[h] - G.x[v.hex]) * bot.side / 17.3, lane = Math.min(...bot.lanes.map((l) => G.dist(l.head, h))); L.push([Math.abs(r - 10) * 0.5 - (deep ? behind * 0.7 : -G.dist(h, bot.home) * 0.35) - Math.min(5, trees) * 0.7 - Math.min(7, lane) * 0.8 + d[h] * 2 + sim.rnd() * 3, h]);
    }
    L.sort((a, b) => a[0] - b[0]); const from = bot.home; for (const [, h] of L.slice(0, 6)) if (sim.path.find(p.team, 'infantry', from, h, { within: 1 }).reached && !board.claims.has(h)) return h; return -1;
  }
  startCamp(c) {
    const { bot } = this, { sim, p, tier } = bot, G = sim.map.grid; this.next.camp = this.t + 12; const crew = c.builders.filter((u) => !u.inside && !u.ploy && u !== sim.byId.get(bot.expedition?.id)); if (crew.length < 2 || c.milPop < [0, 7, 9, 9, 9][tier] || p.coins < (this.camps ? 3200 : 900) || this.list.some((P) => P.kind === 'camp') || bot.mode === 'defend' || this.t < (bot.board.campAt || 0)) return;
    const near = (u) => G.dist(u.hex, crew[0].hex) < 10, car = bot.free(c.army).find((u) => u.type === 'humvee' && !u.cargo.length && u.hp > u.maxHp * 0.6 && near(u)); if (this.camps && !car) return; // the first one walks while the map is still empty, later ones ride with guards
    const hex = this.hideout(); if (hex < 0) { this.next.camp = this.t + 40; return; } if (!bot.act(2)) return; this.next.camp = this.t + CAMP_GAP[tier] * (0.8 + sim.rnd() * 0.5); bot.board.campAt = this.t + CAMP_GAP[tier] * 0.45; // one at a time for the whole team
    const [b, b2] = crew.sort((x, y) => (x.order ? 1 : 0) - (y.order ? 1 : 0)), pair = tier >= 2 && crew.length >= 3 ? [b, b2] : [b], guards = car ? bot.free(c.army).filter((u) => u !== car && u.type in FAST && u.type !== 'scout' && near(u)).sort((x, y) => y.def.speed - x.def.speed).slice(0, tier) : []; this.camps = (this.camps || 0) + 1;
    const P = this.start('camp', [...pair, ...(car ? [car, ...guards] : [])], { hex, tid: 0 }); pair.forEach((u) => { u.proxy = P.id; sim.clearOrder(u); }); bot.board.claims.set(hex, { owner: p.idx, at: this.t });
    if (car) { sim.clearOrder(car); sim.halt(car); bot.do({ type: 'embark', ids: pair.map((u) => u.id), target: car.id }); } else this.sneak(pair, hex, 1); this.go(P, car ? 'load' : 'walk'); this.say('Sneaking a builder behind their base.');
  }
  camp(P, g) {
    const { bot } = this, { sim, p, tier } = bot, G = sim.map.grid, crew = g.filter((u) => u.def.isBuilder), b = crew[0], car = P.sid ? null : g.find((u) => u.type === 'humvee'), age = this.t - P.since, S = P.sid ? sim.byId.get(P.sid) : null, letOut = () => { if (car?.cargo.length) { sim.clearOrder(car); sim.halt(car); bot.do({ type: 'unload', ids: [car.id], hex: car.hex }); } };
    if (P.st === 'load') { if (!b) return false; const out = crew.filter((u) => !u.inside); if (out.length && age < 14 && car) { for (const u of out) if (!u.order) bot.do({ type: 'embark', ids: [u.id], target: car.id }); return; } if (!this.sneak([...out, ...g.filter((u) => u !== car && !u.inside && !u.def.isBuilder), ...(crew.some((u) => u.inside) ? [car] : [])], P.hex, 1)) { letOut(); return false; } this.go(P, 'walk'); return; }
    if (P.st === 'walk') {
      if (!b) return false; crew.forEach((u) => { u.holdUntil = this.t + 20; }); const way = crew.some((u) => u.inside) ? [car, ...crew.filter((u) => !u.inside)] : crew, guards = g.filter((u) => u !== car && !u.def.isBuilder && !u.inside), near = way.filter((u) => G.dist(u.hex, P.hex) <= 2);
      if (near.length) {
        if (near[0] === car) { letOut(); return; } const type = tier >= 2 && p.coins > 9000 ? 'vehicle_factory' : 'training_camp'; if (p.coins < STRUCTURES[type].cost) return age < 90 * bot.K ? undefined : false;
        if (bot.do({ type: 'build', btype: type, hex: P.hex })) return false; const s = sim.structAt[P.hex]; P.sid = s.id; this.ours(P, s, crew); if (car) { this.drop(car); bot.do({ type: 'move', ids: [car.id], hex: bot.staging }); } this.go(P, 'build'); return;
      }
      if (this.t > (P.look || 0)) { // somebody with a gun ahead: go around them
        P.look = this.t + 2.5; const seen = way.some((u) => sim.foes[p.team].some((e) => e.kind === 'u' && e.vis[p.team] && e.def.weapons.length && G.dist(e.hex, u.hex) <= 8)); if (seen || way.every((u) => !u.moving)) { if (!seen) P.lost = (P.lost || 0) + 1; if (P.lost > 5 || !this.sneak([...way, ...guards.filter((u) => !u.engaged)], P.hex, 1)) { letOut(); return false; } }
      }
      return age > 130 * bot.K ? (letOut(), false) : undefined;
    }
    if (!S || S.dead) { const men = g.filter((u) => !u.def.isBuilder); if (men.length >= 2 && P.st !== 'last') { this.go(P, 'last'); const k = this.target(this.mid(men), false, true); if (k) { this.aim(P, k); this.hit(P, men); } return; } if (P.st === 'last' && men.length && this.t - P.since < 35) return; return false; }
    if (P.st === 'build') { if (S.done) { this.go(P, 'muster'); if (b && tier >= 2 && p.coins > 5500) this.tower(P, b); return; } if (!b) return false; for (const u of crew) if (!u.order && !u.moving) sim.build.assign(u, S); if (age > 90) return false; return; }
    // The camp stands: whoever comes out of it waits in the trees until there are enough, then hits the soft side of the base
    for (const u of p.units) if (u.fromPad === S.id && !u.ploy && !u.def.isBuilder && (!u.ai || u.ai === 'main') && !P.ids.includes(u.id)) { u.fromCamp = true; this.take(P, [u]); }
    crew.forEach((u) => { u.holdUntil = this.t + 20; }); const men = this.crew(P).filter((u) => !u.def.isBuilder), wait = men, alarm = S.lastHit > this.t - 4 || this.guard(S.hex, 5) > 3000, big = bot.mode === 'attack' && bot.atk && bot.atk.leg >= (bot.atk.legs?.length || 0);
    S.full = wait.length >= CAMP_SQUAD[tier];
    if (alarm) { const idle = wait.filter((u) => !u.engaged && !u.moving); if (idle.length) { this.aim(P, { hex: S.hex, id: 0 }); this.hit(P, idle); } }
    else if (S.full || (wait.length >= 2 && (big || age > 70))) { // out they go: one quick strike at something soft, then back into the trees
      const k = this.target(S.hex, false, big, big ? 1e9 : this.power(wait) * 1.2); this.go(P, 'muster'); if (!k || !bot.act()) return; P.ids = P.ids.filter((i) => !wait.some((u) => u.id === i)); const Q = this.start('strike', wait, { tag: 'backdoor', st: 'in', runs: 1, camp: S.id }); this.aim(Q, k); if (!this.approach(Q, wait)) { this.go(Q, 'hit'); this.hit(Q, wait); }
    }
    if (this.t - P.at > 420) return false;
  }
  tower(P, b) { const { bot } = this, { sim, p } = bot, S = sim.byId.get(P.sid), G = sim.map.grid, L = [...G.disc(S.hex, 2)].filter((h) => G.dist(h, S.hex) === 2 && !sim.build.check(p, 'gatling_turret', h) && bot.crowd(h) < 3); if (!L.length) return; const h = L[Math.floor(sim.rnd() * L.length)]; if (bot.do({ type: 'build', btype: 'gatling_turret', hex: h })) return; this.ours(P, sim.structAt[h], [b]); }
  ours(P, s, crew) { const { sim, p } = this.bot; s.proxy = P.id; for (const u of p.units) if (u.order?.id === s.id && !u.proxy) sim.clearOrder(u); for (const u of crew) { u.holdUntil = 0; sim.build.assign(u, s); } } // only the crew that went there works on it

  // ---- pincer: part of a big attack takes the long way round and hits from behind when the front line has their attention ----
  flank(g, hex) {
    const { bot } = this, { sim, tier } = bot, G = sim.map.grid; if (tier < 2 || g.length < 9 || this.list.length >= MOST[tier] || sim.rnd() < [1, 1, 0.45, 0.25, 0.15][tier]) return g;
    const fast = g.filter((u) => u.type in FAST && u.type !== 'scout').sort((a, b) => FAST[b.type] - FAST[a.type]).slice(0, Math.floor(g.length * 0.33)); if (fast.length < 3) return g; const d = this.danger(); let b = -1, bs = 1e9;
    for (const h of G.disc(hex, 9)) { const r = G.dist(h, hex); if (r < 7 || !sim.path.open(bot.p.team, 'infantry', h) || sim.structAt[h]) continue; const s = d[h] * 1.5 - (G.x[h] - G.x[hex]) * bot.side / 17.3 * 0.7 + sim.rnd() * 2; if (s < bs) { bs = s; b = h; } }
    if (b < 0) return g; const P = this.start('round', fast, { hex, tid: sim.structAt[hex]?.id && bot.board.known.has(sim.structAt[hex].id) ? sim.structAt[hex].id : 0, door: b }); if (!this.sneak(fast, b, 1)) { this.list.splice(this.list.indexOf(P), 1); fast.forEach((u) => this.drop(u)); return g; } this.go(P, 'round'); this.say('Part of my army goes around the side. Hold their attention!'); return g.filter((u) => !fast.includes(u));
  }
  round(P, g) {
    const { bot } = this, A = bot.atk, age = this.t - P.since, m = this.mid(g);
    if (P.st === 'round') { const front = A && A.hex === P.hex && A.leg >= (A.legs?.length || 0); if (front || age > 110 * bot.K || (g.some((u) => u.engaged) && this.guard(m) > this.power(g) * 0.6)) { this.go(P, 'hit'); this.hit(P, g); } else if (!A && age > 15) { P.kind = 'strike'; P.runs = 1; const k = this.target(m); if (!k) return false; this.aim(P, k); return this.approach(P, g) ? undefined : false; } return; }
    if (age > 60 || g.length < 2 || (!A && this.guard(m) > this.power(g) * 1.4)) return false; const idle = g.filter((u) => !u.engaged && !u.moving); if (idle.length) { if (this.gone(P)) { const k = this.target(m, false, true); if (!k) return false; this.aim(P, k); } this.hit(P, idle); }
  }

  // ---- the sea: fast boats and destroyers shell what stands on the coast and are gone before the fleet arrives ----
  startSea(c) {
    const { bot } = this, { tier } = bot; this.next.sea = this.t + 10; const g = c.ships.filter((u) => (!u.ai || u.ai === 'main') && u.type !== 'submarine' && u.hp > u.maxHp * 0.6).sort((a, b) => b.def.speed - a.def.speed).slice(0, tier + 1); if (!g.length || (g.length < 2 && g[0].type !== 'destroyer' && tier < 3)) return;
    const k = this.target(g[0].hex, true, false, this.power(g)); if (!k || !bot.act()) return; this.next.sea = this.t + SEA_GAP[tier] * (0.8 + bot.sim.rnd() * 0.5); const P = this.start('strike', g, { tag: 'sea', st: 'in', runs: 2 }); this.aim(P, k); if (this.approach(P, g)) this.say(`Shelling their coast with ${g.length} ship${g.length > 1 ? 's' : ''}.`);
  }

  // ---- revenge: whoever breaks an attack strikes back at once, at the one who sent it, while that army is gone ----
  answer(threat) {
    const { bot } = this, { sim, tier } = bot; if (threat?.e && threat.own) { this.peak = Math.max(this.peak, bot.board.enemyPower(threat.hex, 6)); this.foe = threat.e.owner; this.angry = this.t + 100; this.hitAt = this.t; if (tier >= 3 && this.peak > 7000) this.next.raid = Math.min(this.next.raid, this.t); return; }
    if (!this.peak || this.t - this.hitAt < 5) return; const big = this.peak > [0, 6000, 5000, 4000, 3500][tier]; this.peak = 0; if (!big || !sim.players[this.foe].alive) return; bot.counter = this.t + 30; bot.nextWave = Math.min(bot.nextWave, this.t + 2); this.next.raid = Math.min(this.next.raid, this.t + 6); (sim.ploys ||= {}).answer = (sim.ploys.answer || 0) + 1; this.say(`Their attack is broken. Striking back at ${sim.players[this.foe].slot} now!`);
  }
  // An enemy camp near our own base: warn everybody and clear it out
  intruders(c) {
    const { bot } = this, { sim, board, p } = bot, G = sim.map.grid; board.told ||= new Set();
    for (const k of board.known.values()) {
      if (k.type === 'core' || STRUCTURES[k.type].mine || !sim.players[k.owner].alive) continue; const near = sim.players.filter((q) => q.team === p.team && q.alive && G.dist(q.core.hex, k.hex) <= 14 * bot.K).sort((a, b) => G.dist(a.core.hex, k.hex) - G.dist(b.core.hex, k.hex))[0]; if (!near) continue; if (sim.players.some((q) => q.team !== p.team && G.dist(sim.map.cores[q.idx], k.hex) <= 12)) continue;
      if (!board.told.has(k.id)) { board.told.add(k.id); if (p.team === 0 && sim.players[0].human) { sim.emit({ t: 'chat', from: p.idx, msg: `Watch out: an enemy ${STRUCTURES[k.type].name} near ${near.human ? 'your' : `${near.slot}'s`} base!` }); sim.emit({ t: 'ping', kind: 'attack', hex: k.hex, team: 0, owner: p.idx }); } }
      const own = near === p || (near.human && G.dist(bot.home, k.hex) < 26 * bot.K); if (!own || this.list.some((P) => P.tag === 'hunt')) continue; const g = bot.free(c.army).filter((u) => u.def.weapons.length && !u.engaged && G.dist(u.hex, k.hex) < 26 * bot.K).slice(0, 7); if (g.length < 3 || !bot.act()) continue; const P = this.start('hunt', g, { tag: 'hunt' }); this.aim(P, k); this.hit(P, g);
    }
  }
  hunt(P, g) { if (this.gone(P) || this.t - P.at > 60) return false; const idle = g.filter((u) => !u.engaged && !u.moving); if (idle.length) this.hit(P, idle); }
}
