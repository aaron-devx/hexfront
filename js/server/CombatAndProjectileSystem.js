// Weapons, projectiles, splash with wall shielding, mines, missile defence, SAM lock-on, burning.
import { CFG, T } from '../shared/GameConfig.js';
import { armorMult } from '../shared/ArmorMatrix.js';
import { beamHeat } from '../shared/Balance.js';
import { HEX_STEP } from '../shared/HexMath.js';

const SPEED = { tank_cannon: 95, turret_cannon: 105, naval_cannon: 85, rocket_at_aa: 62, siege_missile: 34, aa_flak_or_sam: 74, heli_missile: 52, torpedo: 22, mortar_shell: 30, howitzer: 46, bomb: 14 };
const ARC = { tank_cannon: 0.04, turret_cannon: 0.03, naval_cannon: 0.1, rocket_at_aa: 0.03, siege_missile: 0.42, torpedo: 0, aa_flak_or_sam: 0.05, heli_missile: 0.02, mortar_shell: 0.38, howitzer: 0.34, bomb: 0 };
const INSTANT = { small_arms_rifle: 1, shotgun_cone: 1, sniper_high_caliber: 1, hmg_humvee: 1, destroyer_flak: 1, gatling: 1, core_beam: 1, flame: 1 };
const LOB = { siege_missile: 1, torpedo: 1, mortar_shell: 1, howitzer: 1 }; // fly over, or under, whatever stands in between
const CONE = { shotgun_cone: 1, flame: 1 };
const PICKY = { turret_cannon: 2.4, gatling: 2.4 }; // turrets look for the kind of target they are built for before taking the closest

export class CombatAndProjectileSystem {
  constructor(sim) { this.sim = sim; this.shots = []; this.fuses = []; this.nextShot = 1; }

  canHit(w, e) { return w.targets.includes(e.armor) && armorMult(w.projectile_class, e.armor) > 0; }
  valid(a, e) { return e && !e.dead && !e.inside && e.team !== a.team && e.vis[a.team]; }
  inReach(a, w, e) {
    const { sim } = this, wd = sim.reachTo(a.hex, e); if (wd > w.range_hex) return false; if (e.hex2 >= 0 && wd <= 1) return true;
    if (LOB[w.projectile_class]) return true;
    return sim.losClear(a.hex, e.hex, a.domain === 'air' || e.domain === 'air', a.type === 'core');
  }
  score(a, w, e) {
    const { sim } = this, d = sim.reachTo(a.hex, e), m = armorMult(w.projectile_class, e.armor);
    if (a.kind === 's') return d + (e.kind === 's' ? 4 : 0) - m * (PICKY[w.projectile_class] || 0.4) + (e.id === a.tgt[0] ? -0.5 : 0); // other emplacements shoot whatever is closest
    let s = d * 1.0 - m * 2.2;
    if (e.kind === 's') { s += e.def.weapon ? 1.2 : 3.2; if (e.type === 'wall' || e.type === 'gate') s += 3; }
    else if (!e.def.weapons.length && !e.def.heal) s += 0.6;
    const smart = sim.players[a.owner].focus; // AI micro tier 0..4
    if (smart >= 2 && e.kind === 'u') { s -= Math.min(2.4, (w.damage * m) / Math.max(1, e.hp)) * 1.2 + (e.def.cost / 4000); if (smart >= 3 && e.pending >= e.hp) s += 6; }
    return s;
  }
  acquire(a, w) {
    let best = null, bs = 1e9;
    for (const e of this.sim.foes[a.team]) {
      if (!e.vis[a.team] || e.dead || e.inside || !this.canHit(w, e)) continue;
      const dx = e.x - a.x, dz = e.z - a.z, r = (w.range_hex + 1) * HEX_STEP; if (dx * dx + dz * dz > r * r) continue;
      if (!this.inReach(a, w, e)) continue;
      const s = this.score(a, w, e); if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  tick(dt) {
    const { sim } = this; const peace = sim.time < sim.opts.peace;
    for (const a of sim.ents) {
      if (a.dead || a.inside) continue;
      if (a.pending > 0) a.pending = Math.max(0, a.pending - dt * 400);
      const ws = a.weapons; if (!ws.length || (a.kind === 's' && !a.done)) continue;
      a.engaged = 0;
      for (let k = 0; k < ws.length; k++) {
        const w = ws[k]; if (a.cd[k] > 0) a.cd[k] -= dt;
        if (peace) continue;
        let t = a.tgt[k] ? sim.byId.get(a.tgt[k]) : null;
        const f = a.focus ? sim.byId.get(a.focus) : null;
        if (f && this.valid(a, f) && this.canHit(w, f) && this.inReach(a, w, f)) t = f;
        else if (!this.valid(a, t) || !this.inReach(a, w, t)) t = null;
        if ((!t || (t !== f && (sim.tickNo + a.id) % 12 === 0)) && (sim.tickNo + a.id + k) % 4 === 0) t = this.acquire(a, w) || t;
        if (a.landed) t = null;
        a.tgt[k] = t ? t.id : 0; if (!t) { a.lock = 0; continue; }
        if (!a.engaged) a.engaged = t.id;
        if ((w.projectile_class === 'siege_missile' || w.projectile_class === 'mortar_shell') && a.moving && a.domain !== 'naval') continue;          // artillery deploys before firing
        if (w.lock_on_warning_sec) { this.samLogic(a, w, k, t, dt); continue; }
        if (w.continuous) { this.burnBeam(a, w, t, dt); continue; }
        if (a.cd[k] <= 0) { a.cd[k] = w.reload_sec; this.fire(a, w, k, t); }
      }
      const m = a.engaged ? sim.byId.get(a.engaged) : null;
      if (m) a.aim = Math.atan2(m.x - a.x, m.z - a.z);
    }
    this.moveShots(dt); this.runFuses(); this.mines(); this.missileDefense(dt); this.burn(dt);
  }
  // The Core's laser: always on while something is in reach. It hits harder the longer it stays on one target (BEAM_HEAT) and starts over on the next
  burnBeam(a, w, t, dt) {
    const { sim } = this; if (a.beamId !== t.id || sim.time - (a.beamT ?? -9) > 0.2) { a.beamId = t.id; a.beamFrom = sim.time; a.beamAcc = 0; a.beamHit = sim.time; }
    a.beamT = sim.time; a.lastFire = sim.time; sim.players[a.owner].combatAt = sim.time; a.beamAcc += dt; if (a.beamAcc < 0.099) return;
    const show = sim.time - a.beamHit >= 0.5; if (show) a.beamHit = sim.time; const dps = beamHeat(t.armor, sim.time - a.beamFrom); this.damage(t, dps * a.beamAcc, w.projectile_class, a, show ? dps * 0.5 : 0); a.beamAcc = 0;
  }
  samLogic(a, w, k, t, dt) {
    const { sim } = this;
    if (a.cd[k] > 0) { a.lock = 0; return; }
    if (a.lockId !== t.id || !a.lock) { a.lock = 1e-6; a.lockId = t.id; t.lockedAt = sim.time; t.lockedBy = a.id; sim.emit({ t: 'lock', id: a.id, target: t.id, owner: t.owner, team: t.team, hex: t.hex, x: t.x, y: t.y, z: t.z }); }
    a.lock += dt; t.lockedAt = sim.time; t.lockedBy = a.id;
    if (a.lock >= w.lock_on_warning_sec) { a.lock = 0; a.cd[k] = w.reload_sec; this.fire(a, w, k, t); }
  }
  fire(a, w, k, t) {
    const { sim } = this, pc = w.projectile_class; a.lastFire = sim.time; a.fireNo = (a.fireNo || 0) + 1; a.lastShotSlot = k;
    const p = sim.players[a.owner]; p.combatAt = sim.time;
    if (INSTANT[pc]) {
      sim.emit({ t: 'shot', pc, id: a.id, k, target: t.id, x: a.x, y: a.y, z: a.z, hex: a.hex, thex: t.hex, tx: t.x, ty: t.y, tz: t.z });
      if (CONE[pc]) {
        const dir = Math.atan2(t.x - a.x, t.z - a.z), half = (w.cone_angle_deg || 55) * Math.PI / 360, R = w.range_hex * HEX_STEP + 3;
        for (const e of sim.foes[a.team]) {
          if (e.dead || e.inside || !this.canHit(w, e) || (e.def.edge && e !== t)) continue; const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz);
          if (d > R || (e !== t && !e.vis[a.team])) continue; let da = Math.atan2(dx, dz) - dir; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (e === t || Math.abs(da) <= half) this.damage(e, w.damage, pc, a);
        }
      } else this.damage(t, w.damage, pc, a);
      return;
    }
    const d = Math.hypot(t.x - a.x, t.z - a.z), air = t.domain === 'air';
    const s = { id: this.nextShot++, pc, team: a.team, owner: a.owner, src: a.id, x0: a.x, z0: a.z, y0: a.y + (a.kind === 's' ? 4 : a.domain === 'air' ? -0.6 : a.domain === 'infantry' ? 1.7 : 2.2), tgt: t.id,
      tx: t.x, tz: t.z, ty: t.y + (air ? 0.4 : 1.2), thex: t.hex, p: 0, dur: Math.max(pc === 'bomb' ? 0.6 : 0.12, d / SPEED[pc]), arc: ARC[pc] * d, dmg: w.damage, blast: (w.blast_radius_hex || 0) * HEX_STEP,
      homing: air || pc === 'heli_missile' || pc === 'rocket_at_aa' || pc === 'torpedo' || pc === 'siege_missile', x: a.x, y: a.y, z: a.z, dead: false, slot: k, inter: !!w.interceptable_by_missile_defense, born: sim.time };
    if (pc === 'torpedo') { s.y0 = -1.7; s.ty = -1.7; }
    s.y = s.y0; this.shots.push(s); t.pending = (t.pending || 0) + w.damage * armorMult(pc, t.armor);
    sim.emit({ t: 'launch', pc, id: a.id, k, shot: s.id, tgt: t.id, dur: s.dur, arc: s.arc, homing: s.homing, tx: s.tx, ty: s.ty, tz: s.tz, x: a.x, y: a.y, z: a.z, hex: a.hex, thex: t.hex });
  }
  moveShots(dt) {
    const { sim } = this, G = sim.map.grid;
    for (const s of this.shots) {
      const t = s.homing ? sim.byId.get(s.tgt) : null;
      if (t && !t.dead && !t.inside) {
        const nd = Math.hypot(t.x - s.tx, t.z - s.tz); if (nd > 0.01) s.dur += nd / SPEED[s.pc] * 0.5 * (1 - s.p); // homing shots stretch their flight to follow
        s.tx = t.x; s.tz = t.z; s.ty = s.pc === 'torpedo' ? -1.7 : t.y + (t.domain === 'air' ? 0.4 : 1.2); s.thex = t.hex;
        if (s.pc === 'aa_flak_or_sam') { const a = sim.byId.get(s.src); if (a && G.dist(a.hex, t.hex) > 9) { s.dead = true; sim.emit({ t: 'fizzle', shot: s.id, x: s.x, y: s.y, z: s.z, hex: t.hex }); continue; } }
      }
      s.p += dt / s.dur; const p = Math.min(1, s.p);
      s.x = s.x0 + (s.tx - s.x0) * p; s.z = s.z0 + (s.tz - s.z0) * p; s.y = s.y0 + (s.ty - s.y0) * p + s.arc * 4 * p * (1 - p);
      if (s.p >= 1) { s.dead = true; this.impact(s, t); }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }
  impact(s, t) {
    const { sim } = this, hit = sim.byId.get(s.tgt), src = { owner: s.owner, team: s.team, id: s.src };
    const cell = sim.map.grid.atWorld(s.tx, s.tz);
    sim.emit({ t: 'impact', shot: s.id, pc: s.pc, x: s.tx, y: s.ty, z: s.tz, hex: cell, blast: s.blast, air: hit?.domain === 'air', water: sim.map.isWater(Math.max(0, cell)) });
    const close = hit && !hit.dead && !hit.inside && Math.hypot(hit.x - s.tx, hit.z - s.tz) < (hit.def.edge ? 4 : hit.kind === 's' ? 6 : 3.2);
    if (close) this.damage(hit, s.dmg, s.pc, src);
    if (s.blast) this.splash(s.tx, s.tz, s.blast, s.dmg, s.pc, src, close ? hit.id : 0);
  }
  // Splash: a raycast from the detonation centre; an enemy or neutral wall in between shields the target.
  splash(x, z, rad, dmg, pc, src, except = 0) {
    const { sim } = this;
    for (const e of sim.foes[src.team]) {
      if (e.dead || e.inside || e.id === except || e.domain === 'air' || e.def.edge) continue; // walls and gates only take what is aimed at them, so they fall one at a time
      const d = Math.hypot(e.x - x, e.z - z); if (d > rad) continue;
      if (this.wallBetween(x, z, e, src.team)) { sim.emit({ t: 'shielded', id: e.id, x: e.x, y: e.y, z: e.z, hex: e.hex }); continue; }
      this.damage(e, dmg, pc, src);
    }
  }
  wallBetween(x, z, e, team) { // walk the ray hex by hex and look at each side it crosses
    const { sim } = this, G = sim.map.grid, d = Math.hypot(e.x - x, e.z - z), n = Math.max(2, Math.ceil(d / 0.4)); let c0 = G.atWorld(x, z);
    for (let k = 1; k <= n; k++) {
      const c = G.atWorld(x + (e.x - x) * k / n, z + (e.z - z) * k / n); if (c < 0 || c === c0) continue;
      if (c0 >= 0) for (let q = 0; q < 6; q++) if (G.nb[c0 * 6 + q] === c) { const s = sim.edgeAt[c0 * 6 + q]; if (s && s !== e && !s.dead && s.done && s.type === 'wall' && s.team !== team) return true; }
      c0 = c;
    }
    return false;
  }
  damage(e, base, pc, src, report = base) { // report: what to show for this hit; a beam only reports twice a second
    const { sim } = this; if (e.dead || e.team === src.team) return 0; // friendly fire is off
    const amt = base * armorMult(pc, e.armor) * sim.players[src.owner].dmg * (e.kind === 's' && sim.story ? sim.story.wear : 1); if (amt <= 0) return 0;
    e.hp -= amt; e.lastHit = sim.time; e.lastHitBy = src.id; e.lastHitOwner = src.owner; e.lastHitHex = sim.byId.get(src.id)?.hex ?? -1;
    sim.players[e.owner].combatAt = sim.time; sim.players[src.owner].stats.damage += Math.min(amt, Math.max(0, e.hp + amt));
    if (report) sim.emit({ t: 'dmg', id: e.id, amt: amt * report / base, hex: e.hex, x: e.x, y: e.y, z: e.z });
    if (sim.time - (e.alertAt ?? -99) > 6) { e.alertAt = sim.time; sim.emit({ t: 'alert', id: e.id, owner: e.owner, team: e.team, kind: e.type === 'core' ? 'core' : e.kind, hex: e.hex, x: e.x, y: e.y, z: e.z, name: e.def.name || e.type }); }
    if (e.hp <= 0) sim.kill(e, src.owner);
    return amt;
  }
  mines() {
    const { sim } = this;
    for (const s of sim.mineList) {
      if (s.dead || !s.done || s.fused) continue;
      for (const u of sim.cell[s.hex]) if (!u.dead && !u.inside && u.team !== s.team && s.def.trigger_targets.includes(u.armor) && Math.hypot(u.x - s.x, u.z - s.z) < 4.6) { this.fuse(s, 0); break; }
    }
  }
  fuse(s, delay) { if (s.fused || s.dead) return; s.fused = true; this.fuses.push({ s, at: this.sim.time + delay }); }
  runFuses() {
    const { sim } = this; if (!this.fuses.length) return;
    const due = this.fuses.filter((f) => f.at <= sim.time); this.fuses = this.fuses.filter((f) => f.at > sim.time);
    for (const { s } of due) {
      if (s.dead) continue; const D = s.def.detonation, rad = D.blast_radius_hex * HEX_STEP;
      sim.emit({ t: 'mine', naval: s.type === 'naval_mine', x: s.x, y: s.y, z: s.z, hex: s.hex, blast: rad });
      sim.remove(s, 'detonated');
      for (const o of sim.mineList) if (!o.dead && !o.fused && o.done && Math.hypot(o.x - s.x, o.z - s.z) <= rad + 0.5) this.fuse(o, CFG.minChainDelay);
      this.splash(s.x, s.z, rad, D.damage, D.projectile_class, { owner: s.owner, team: s.team, id: s.id });
    }
  }
  missileDefense(dt) {
    const { sim } = this;
    for (const s of sim.ents) {
      if (s.type !== 'missile_defense' || s.dead || !s.done) continue;
      const I = s.def.intercept_system; if (s.icd > 0) s.icd -= dt;
      if (s.reloadT > 0) { s.reloadT -= dt; if (s.reloadT <= 0) s.ammo = I.max_ammo; continue; }
      if (s.icd > 0) continue;
      for (const m of this.shots) {
        if (!m.inter || m.team === s.team || m.dead || m.p < 0.12) continue;
        const c = sim.map.grid.atWorld(m.x, m.z); if (c < 0 || sim.map.grid.dist(c, s.hex) > I.range_hex) continue;
        m.dead = true; s.ammo--; s.icd = 0.3; s.lastFire = sim.time; s.aim = Math.atan2(m.x - s.x, m.z - s.z);
        sim.emit({ t: 'intercept', shot: m.id, id: s.id, x: m.x, y: m.y, z: m.z, sx: s.x, sy: s.y + 4, sz: s.z, hex: c });
        if (s.ammo <= 0) s.reloadT = I.empty_reload_sec; break;
      }
    }
    this.shots = this.shots.filter((x) => !x.dead);
  }
  burn(dt) {
    for (const e of this.sim.ents) {
      if (e.dead || e.domain === 'infantry' || e.def.mine || (e.kind === 's' && !e.done)) { e.burning = false; continue; }
      e.burning = e.hp / e.maxHp < CFG.burn.threshold;
      if (e.burning && !e.inside) { e.hp -= CFG.burn.dps * dt; if (e.hp <= 0) this.sim.kill(e, e.lastHitOwner); }
    }
  }
}
