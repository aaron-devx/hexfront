// Turns decoded snapshots into posed, instanced low-poly models. One draw call per model part, whatever the unit count.
import * as THREE from '../vendor/three.js';
import { model, INFANTRY } from './Models.js';
import { unitMaterial, outlineMaterial, hologramMaterial } from './Materials.js';
import { UNIT_LIST } from '../shared/UnitsRegistry.js';
import { STRUCTURE_LIST } from '../shared/StructuresRegistry.js';
import { skinModel } from './SkinModels.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
const M = new THREE.Matrix4(), B = new THREE.Matrix4(), L = new THREE.Matrix4(), X = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const isInf = Object.fromEntries(INFANTRY.map((k) => [k, 1]));

class PartInst {
  constructor(scene, geo, mat, cap, h) {
    this.cap = cap; const g = geo.clone(); this.team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('iTeam', this.team); g.setAttribute('iFx', this.fx); this.m = new THREE.InstancedMesh(g, mat, cap); this.m.castShadow = true; this.m.receiveShadow = true; this.m.frustumCulled = false; this.m.count = 0; this.m.visible = false; scene.add(this.m);
    const mk = (mt, n, ord) => { const gg = geo.clone(), col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); gg.setAttribute('iCol', col); const m = new THREE.InstancedMesh(gg, mt, n); m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = ord; m.userData.col = col; scene.add(m); return m; };
    this.o = mk(PartInst.out, Math.min(cap, 90), 1); this.hg = mk(PartInst.holo, 40, 6); void h;
  }
  begin() { this.m.count = this.o.count = this.hg.count = 0; }
  add(mat, col, fx) { const i = this.m.count; if (i >= this.cap) return; mat.toArray(this.m.instanceMatrix.array, i * 16); this.team.array.set(col, i * 3); this.fx.array.set(fx, i * 4); this.m.count++; }
  line(mat, col) { const m = this.o, i = m.count; if (i >= m.instanceMatrix.count) return; mat.toArray(m.instanceMatrix.array, i * 16); m.userData.col.array.set(col, i * 3); m.count++; }
  ghost(mat, col) { const m = this.hg, i = m.count; if (i >= m.instanceMatrix.count) return; mat.toArray(m.instanceMatrix.array, i * 16); m.userData.col.array.set(col, i * 3); m.count++; }
  drop() { for (const m of [this.m, this.o, this.hg]) { m.geometry.dispose(); m.removeFromParent(); m.dispose(); } }
  end() { const u = (a, n, s) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; }; const m = this.m; m.visible = m.count > 0; if (m.count) { u(m.instanceMatrix, m.count, 16); u(this.team, m.count, 3); u(this.fx, m.count, 4); } for (const x of [this.o, this.hg]) { x.visible = x.count > 0; if (x.count) { u(x.instanceMatrix, x.count, 16); u(x.userData.col, x.count, 3); } } }
}

export class EntityRenderer {
  constructor(scene, players, fx, skins = {}, bare = false) { // skins: what the player's own units and buildings wear, { light_tank: 'frost_fang' }. bare: nothing but skins (the stage in the shop)
    this.scene = scene; this.fx = fx; this.group = new THREE.Group(); scene.add(this.group); PartInst.out = outlineMaterial(); PartInst.holo = hologramMaterial(); this.types = {}; this.corpses = []; this.state = new Map();
    this.cols = players.map((p) => { C.set(p.color); return [C.r, C.g, C.b]; }); const capOf = (id) => (id === 'light_helicopter' || id === 'bomber' ? 40 : isInf[id] ? 150 : UNIT_LIST.some((u) => u.id === id) ? 90 : id === 'wall' ? 240 : ['gate', 'anti_tank_mine', 'naval_mine', 'house', 'farm', 'oil_pump'].includes(id) ? 90 : id === 'core' ? 8 : 48);
    for (const d of bare ? [] : [...UNIT_LIST, ...STRUCTURE_LIST]) { const mdl = model(d.id), mat = unitMaterial(mdl.h); this.types[d.id] = { mdl, parts: mdl.parts.map((p) => new PartInst(this.group, p.geo, mat, capOf(d.id), mdl.h)) }; }
    this.skins = {}; this.capOf = capOf; for (const of in skins) this.wear(of, skins[of]);
    // Rotor discs: translucent ring up close, blurred radial disc when zoomed out
    const rg = new THREE.RingGeometry(2.6, 4.1, 28).rotateX(-Math.PI / 2), dg = new THREE.CircleGeometry(4.1, 24).rotateX(-Math.PI / 2); const tm = (o) => new THREE.MeshBasicMaterial({ color: '#CBD5E1', transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }); this.ring = new THREE.InstancedMesh(rg, tm(0.13), 80); this.disc = new THREE.InstancedMesh(dg, tm(0.3), 80); for (const m of [this.ring, this.disc]) { m.frustumCulled = false; m.count = 0; this.group.add(m); }
    this.WHITE = [1, 1, 1]; C.set('#FEF08A'); this.SEL = [C.r, C.g, C.b]; C.set('#EF4444'); this.RED = [C.r * 0.9, C.g, C.b]; C.set('#22D3EE'); this.CYAN = [C.r, C.g, C.b]; C.set('#38BDF8'); this.HOLO = [C.r, C.g, C.b]; C.set('#EF4444'); this.BAD = [C.r, C.g, C.b];
  }
  // Skinned models sit beside the normal ones under '~light_tank'; only what is really worn is built
  wear(of, id) { const k = '~' + of, old = this.types[k]; if (old) { for (const p of old.all) p.drop(); delete this.types[k]; delete this.skins[of]; } if (!id) return; const mdl = skinModel(id), mat = unitMaterial(mdl.h), mk = (p) => new PartInst(this.group, p.geo, mat, this.capOf(of), mdl.h); C.set(mdl.sk.glow); const parts = mdl.parts.map(mk), live = mdl.live.map((x) => ({ ...x, inst: mk(x) })); this.types[k] = { mdl, parts, live, all: [...parts, ...live.map((x) => x.inst)], line: [C.r, C.g, C.b] }; this.skins[of] = mdl.sk; }
  key(type, owner) { return owner === 0 && this.skins[type] ? '~' + type : type; }
  st(e, now) { let s = this.state.get(e.id); if (!s) { s = { aim: e.yaw, ph: (e.id * 1.37) % 6.28, sp: 0, scroll: 0, roll: 0, pitch: 0, shown: now, y: e.y, rec: [0, 0, 0], fire: -9, spin: e.id, flash: 0, lastYaw: e.yaw, seen: now, open: 0 }; this.state.set(e.id, s); } return s; }
  put(id, i, mat, col, fx, line, ghost) {
    const T = this.types[id], p = T.parts[i]; if (ghost) p.ghost(mat, ghost); else { p.add(mat, col, fx); if (line) p.line(mat, line); } if (!T.live) return;
    for (const x of T.live) { // wings, tails, rings: they hang on a part and move by themselves
      if (x.on !== i) continue; const t = this.now * x.v + mat.elements[12] * 0.3, s = Math.sin(t) * x.amp, a = x.a; E.set(a === 'nod' ? s : 0, a === 'spin' ? t : a === 'wag' ? s : 0, a === 'flap' ? s : a === 'roll' ? t : 0); X.compose(P.set(x.piv[0], x.piv[1] + (a === 'bob' ? s : 0), x.piv[2]), Q.setFromEuler(E), ONE).premultiply(mat); if (ghost) x.inst.ghost(X, ghost); else { x.inst.add(X, col, fx); if (line) x.inst.line(X, line); }
    }
  }
  local(piv, rx, ry, rz, ox = 0, oy = 0, oz = 0) { E.set(rx, ry, rz); L.compose(P.set(piv[0], piv[1], piv[2]), Q.setFromEuler(E), ONE); if (ox || oy || oz) L.multiply(B.makeTranslation(ox, oy, oz)); return L; }
  // Fired weapon: start recoil (0.45 studs back in 0.06 s, home over 0.28 s)
  recoil(id, slot, now) { const s = this.state.get(id); if (s) { s.fire = now; s.slot = slot; } }
  flash(id) { const s = this.state.get(id); if (s) s.flash = Math.min(0.5, s.flash + 0.28); }
  begin(now = 0) { this.now = now; for (const k in this.types) for (const p of this.types[k].all || this.types[k].parts) p.begin(); this.ring.count = this.disc.count = 0; }
  drawUnit(e, r, now, dt, line, camD) {
    const key = this.key(e.type, e.owner), T = this.types[key], col = this.cols[e.owner], s = this.st(e, now), D = e.domain; const sp = r.speed; s.sp += (sp - s.sp) * Math.min(1, dt * 10); s.flash = Math.max(0, s.flash - dt * 4); s.seen = now;
    const engaged = e.engaged && !e.dead; const want = engaged ? e.aim : r.yaw, aimT = D === 'infantry' ? 11 : 5; s.aim += wrap(want - s.aim) * Math.min(1, dt * aimT); const f = now - s.fire, rec = f < 0.06 ? f / 0.06 : f < 0.34 ? Math.pow(1 - (f - 0.06) / 0.28, 2) : 0; const skin = e.id % 5, fx = [s.flash, 2, s.scroll, skin];
    if (T.line && line === this.WHITE) line = T.line; if (D === 'infantry') {
      const limp = e.hp / e.maxHp <= 0.4, run = Math.min(1, s.sp / 4), rate = limp ? 6.2 : 10.5; s.ph += dt * (run > 0.05 ? rate * (0.6 + 0.4 * run) : 1.7); const w = Math.sin(s.ph), bob = run > 0.05 ? Math.abs(Math.cos(s.ph)) * 0.1 * run : Math.sin(s.ph) * 0.025, lean = run > 0.05 ? (limp ? 0.36 : 0.24) * run : limp ? 0.16 : 0; const roll = limp ? 0.1 + Math.sin(s.ph) * 0.09 * run : 0; const work = e.working && !r.moving;
      M.compose(P.set(r.x, r.y + bob, r.z), Q.setFromEuler(E.set(0, r.yaw, 0)), ONE); const swing = 0.95 * run, A = w * swing, Bk = limp ? -Math.max(-0.25, w * 0.35) * run - 0.2 * run : -A; // limp: one leg drags
      const base = M.clone(); this.put(key, 2, M.multiply(this.local(T.mdl.parts[2].piv, A, 0, 0)), col, fx, line); M.copy(base); this.put(key, 3, M.multiply(this.local(T.mdl.parts[3].piv, Bk, 0, limp ? 0.12 : 0)), col, fx, line);
      const tw = Math.max(-1.9, Math.min(1.9, wrap(s.aim - r.yaw))); const scan = !engaged && run < 0.05 && !work ? Math.sin(now * 0.55 + e.id) * 0.3 : 0; M.copy(base).multiply(this.local([0, 0, 0], lean, tw + scan, roll)); const torso = M.clone(); this.put(key, 0, M, col, fx, line);
      const arm = work ? -0.35 + Math.sin(now * 13.9) * 0.55 : engaged ? 0.12 - rec * 0.32 : run > 0.05 ? 0.5 + w * 0.22 : 0.42 + Math.sin(s.ph) * 0.03; M.copy(torso).multiply(this.local(T.mdl.parts[1].piv, e.patient ? -0.28 : arm, 0, 0, 0, 0, -rec * 0.22)); this.put(key, 1, M, col, fx, line); return;
    }
    if (D === 'air') {
      const turn = wrap(r.yaw - s.lastYaw) / Math.max(dt, 0.001); s.lastYaw = r.yaw; const mv = Math.min(1, s.sp / 8); s.roll += (Math.max(-1, Math.min(1, -turn * 0.55)) * 18 * Math.PI / 180 - s.roll) * Math.min(1, dt * 3); s.pitch += (mv * 12 * Math.PI / 180 - s.pitch) * Math.min(1, dt * 2.5); const landed = e.landed; s.land = (s.land || 0) + ((landed ? 1 : 0) - (s.land || 0)) * Math.min(1, dt * 2); const y = r.y - (s.land * (9.5 - 2.4)) + Math.sin(now * 1.9 + e.id) * 0.35 * (1 - s.land); r.vy = y; s.spin += dt * (landed ? 9 : 34);
      M.compose(P.set(r.x, y, r.z), Q.setFromEuler(E.set(s.pitch * (1 - s.land), r.yaw, s.roll)), ONE); const base = M.clone(); this.put(key, 0, M.multiply(this.local(T.mdl.parts[0].piv, 0, 0, 0)), col, fx, line); const ty = Math.max(-1.2, Math.min(1.2, wrap(s.aim - r.yaw))); M.copy(base).multiply(this.local(T.mdl.parts[1].piv, engaged ? 0.35 : 0, ty, 0)); this.put(key, 1, M, col, fx, line);
      const near = camD < 150; M.copy(base).multiply(this.local(T.mdl.parts[2].piv, 0, s.spin, 0)); if (near) { this.put(key, 2, M, col, fx, null); this.ring.setMatrixAt(this.ring.count++, M); } else this.disc.setMatrixAt(this.disc.count++, M); const two = e.type === 'bomber'; M.copy(base).multiply(two ? this.local(T.mdl.parts[3].piv, 0, -s.spin, 0) : this.local(T.mdl.parts[3].piv, s.spin * 1.7, 0, 0)); if (!two || near) this.put(key, 3, M, col, fx, null); if (two) { const d = near ? this.ring : this.disc; if (d.count < 80) d.setMatrixAt(d.count++, M); } return;
    }
    s.scroll = (s.scroll + s.sp * dt * 0.8) % 100; fx[2] = s.scroll; const naval = D === 'naval'; const y = r.y + (naval ? Math.sin(now * 1.3 + e.id) * 0.1 + (e.type === 'submarine' ? -0.25 : 0) : 0); E.set(naval ? Math.sin(now * 0.9 + e.id) * 0.018 - s.sp * 0.006 : r.pitch || 0, r.yaw, naval ? Math.sin(now * 1.1 + e.id * 2) * 0.03 : 0); M.compose(P.set(r.x, y, r.z), Q.setFromEuler(E), ONE); const base = M.clone(); const rel = wrap(s.aim - r.yaw);
    T.mdl.parts.forEach((p, i) => { M.copy(base); if (p.role === 'turret') { M.multiply(this.local(p.piv, 0, e.type === 'builder_boat' ? (e.working ? Math.sin(now * 1.4) * 0.8 : 0) : rel, 0)); } else if (p.role === 'turret2') M.multiply(this.local(p.piv, 0, engaged ? rel : Math.PI, 0)); else if (p.role === 'barrel') { const t = T.mdl.parts.find((q) => q.role === 'turret').piv, d = [p.piv[0] - t[0], p.piv[1] - t[1], p.piv[2] - t[2]]; M.multiply(this.local(t, 0, rel, 0)).multiply(B.makeTranslation(d[0], d[1], d[2] - rec * 0.45)); } else if (p.role === 'launcher') M.multiply(this.local(p.piv, -(s.up = (s.up || 0) + ((engaged && !r.moving ? 0.75 : 0.06) - (s.up || 0)) * Math.min(1, dt * 2.5)), engaged && !r.moving ? rel : 0, 0, 0, 0, -rec * 0.45)); this.put(key, i, M, col, fx, line); });
  }
  drawStructure(e, now, dt, line) {
    const key = this.key(e.type, e.owner), T = this.types[key], col = this.cols[e.owner], s = this.st(e, now); s.flash = Math.max(0, s.flash - dt * 4); s.seen = now; let sc = 1; const age = now - (s.done || -9); if (e.done && !s.wasDone) { s.wasDone = true; if (now - s.shown > 0.3) s.done = now; } if (age < 0.22) { const k = age / 0.22; sc = k < 0.45 ? 0.92 + 0.14 * (k / 0.45) : 1.06 - 0.06 * ((k - 0.45) / 0.55); }
    const ghost = !e.done && !e.started ? this.HOLO : null, prog = e.done ? 2 : Math.max(0.03, e.progress); this.pose(key, e.x, e.y, e.z, e.yaw, sc, e, s, now, dt, (i, m) => { this.put(key, i, m, col, [s.flash, prog, 0, prog < 1 ? e.y : 0], line, ghost); if (!ghost && prog < 1) this.put(key, i, m, col, null, null, this.HOLO); });
    if (e.upgrade) { const u = e.upgrade, to = this.key(u.to, e.owner); this.pose(to, e.x, e.y, e.z, e.yaw, 1, e, s, now, dt, (i, m) => { if (u.started) this.put(to, i, m, col, [0, Math.max(0.03, u.progress * 0.98), 0, e.y], null); this.put(to, i, m, col, null, null, this.HOLO); }); }
  }
  preview(type, x, y, z, yaw, ok, now) { const s = this.pv || (this.pv = { aim: 0, spin: 0, flash: 0, rec: 0, fire: -9 }); type = this.key(type, 0); this.pose(type, x, y, z, yaw, 1, { done: true, aim: 0, queue: [] }, s, now, 0, (i, m) => this.put(type, i, m, null, null, null, ok ? this.HOLO : this.BAD)); }
  pose(type, x, y, z, yaw, sc, e, s, now, dt, emit) {
    const T = this.types[type]; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, /core$/.test(type) ? 0 : yaw, 0)), S.setScalar(sc)); const base = M.clone(); const f = now - s.fire, rec = f < 0.06 ? f / 0.06 : f < 0.34 ? Math.pow(1 - (f - 0.06) / 0.28, 2) : 0; const idle = yaw + Math.sin(now * 0.4 + x) * 0.9, w = e.engaged || (type.endsWith('missile_defense') && now - (s.md || -9) < 2) ? e.aim : idle; s.aim += wrap(w - s.aim) * Math.min(1, dt * 5); const rel = wrap(s.aim - yaw); const on = e.done;
    T.mdl.parts.forEach((p, i) => {
      M.copy(base); const v = p.piv; switch (p.role) {
        case 'spin': M.multiply(this.local(v, 0, now * 0.9, 0, 0, Math.sin(now * 1.6) * 0.18, 0)); break; case 'spin2': M.multiply(this.local(v, 0, -now * 0.6, 0)); break;
        case 'wheel': M.multiply(this.local(v, 0, 0, on ? now * 1.3 : 0)); break; case 'pump': M.multiply(this.local(v, 0, 0, on ? Math.sin(now * 2.1 + x) * 0.24 : 0)); break; case 'drill': M.multiply(this.local(v, 0, now * 3, 0, 0, on ? Math.sin(now * 1.2) * 0.8 : 0, 0)); break;
        case 'dish': M.multiply(this.local(v, 0, on ? now * 0.8 : 0, 0)); break; case 'flag': M.multiply(this.local(v, 0, Math.sin(now * 1.6 + z) * 0.16, 0)); break; case 'crane': M.multiply(this.local(v, 0, e.queue?.length ? Math.sin(now * 0.8) * 1.1 : 0.5, 0)); break;
        case 'sign': M.multiply(this.local(v, 0, now * 0.9, 0)); break; case 'bob': M.multiply(this.local(v, Math.sin(now + x) * 0.12, now * 0.2, Math.cos(now * 0.8 + z) * 0.12, 0, Math.sin(now * 1.5 + x) * 0.16, 0)); break;
        case 'leafL': case 'leafR': { const o = s.open = (s.open || 0) + ((e.open || 0) - (s.open || 0)) * Math.min(1, dt * 16), k = o * o * (3 - 2 * o); M.multiply(this.local(v, 0, (p.role === 'leafL' ? -1 : 1) * k * 1.72, 0)); break; } // doors swing on their posts
        case 'bar': if (!e.locked) return; M.multiply(this.local(v, 0, 0, 0)); break;
        case 'turret': M.multiply(this.local(v, 0, rel, 0)); break; case 'barrel': { const t = T.mdl.parts.find((q) => q.role === 'turret').piv; M.multiply(this.local(t, 0, rel, 0)).multiply(B.makeTranslation(v[0] - t[0], v[1] - t[1], v[2] - t[2] - rec * 0.45)); break; }
        case 'gatL': case 'gatR': { if (p.role === 'gatL') { s.rev = Math.max(0, Math.min(1, (s.rev || 0) + (f < 0.45 ? dt * 5 : -dt * 0.9))); s.spin = (s.spin || 0) + s.rev * dt * 30; } const t = T.mdl.parts.find((q) => q.role === 'turret').piv; M.multiply(this.local(t, 0, rel, 0)).multiply(B.makeTranslation(v[0] - t[0], v[1] - t[1], v[2] - t[2])).multiply(this.local([0, 0, 0], 0, 0, (p.role === 'gatL' ? 1 : -1) * (s.spin || 0))); break; } // twin guns spin up while firing and coast down after
        default: M.multiply(this.local(v, 0, 0, 0));
      } emit(i, M);
    });
  }
  // Deaths: soldiers topple, vehicles settle and burn, buildings sink and tilt over half a second.
  die(ev, now) { this.corpses.push({ ...ev, t: now, dur: ev.kind === 's' ? 0.55 : ev.domain === 'infantry' ? 1.5 : ev.domain === 'air' ? 1.0 : 1.7, dir: (ev.id * 2.3) % 6.28 }); this.state.delete(ev.id); }
  drawCorpses(now) {
    this.corpses = this.corpses.filter((c) => now - c.t < c.dur); for (const c of this.corpses) { const k = (now - c.t) / c.dur, key = this.key(c.type, c.owner), T = this.types[key], col = this.cols[c.owner].map((v) => v * (c.kind === 's' ? 0.8 : 0.45)); let y = c.y, rx = 0, rz = 0; if (c.kind === 's') { y -= k * k * T.mdl.h * 0.9; rx = Math.sin(c.dir) * 0.3 * k; rz = Math.cos(c.dir) * 0.3 * k; } else if (c.domain === 'infantry') { rx = -Math.min(1, k * 4.5) * 1.5; y += 0.15 - Math.max(0, k - 0.6) * 2.2; } else if (c.domain === 'air') { y -= k * k * 9; rz = k * 1.4; rx = k * 0.6; } else if (c.domain === 'naval') { y -= k * k * 4.5; rx = -k * 0.5; rz = k * 0.25; } else { y -= Math.max(0, k - 0.55) * 4; rz = 0.06; }
      M.compose(P.set(c.x, y, c.z), Q.setFromEuler(E.set(rx, c.yaw + (c.domain === 'air' ? k * 5 : 0), rz)), ONE); const base = M.clone(); T.mdl.parts.forEach((p, i) => { M.copy(base).multiply(this.local(p.piv, 0, 0, 0)); this.put(key, i, M, col, [0, 2, 0, c.id % 5]); }); }
  }
  end(now) { for (const k in this.types) for (const p of this.types[k].all || this.types[k].parts) p.end(); for (const m of [this.ring, this.disc]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } if (Math.random() < 0.005) for (const [id, s] of this.state) if (now - s.seen > 30) this.state.delete(id); }
  of(type) { return (this.types[type] || this.types['~' + type]).mdl; } height(type) { return this.of(type).h; } radius(type) { return this.of(type).r; }
  dispose() { this.group.traverse((o) => o.geometry?.dispose()); this.group.removeFromParent(); } static STRUCT = STRUCTURES;
}
