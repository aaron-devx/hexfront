// Fingers on the battlefield. One finger drags the ground, two fingers zoom, turn and tilt, a tap selects or orders,
// hold and drag draws a selection box. A building being placed has an outline that stays on its hex until it is dragged,
// moved with a tap, or confirmed, so a fat finger never builds in the wrong place.
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { T } from '../shared/GameConfig.js';
import { HEX_STEP } from '../shared/HexMath.js';
import { view, pt, onView } from './View.js';
const SLOP = 9, HOLD = 340, GRAB = 50, PAD = 26, EDGE = 34; // px a tap may wander, ms until a press is a hold, reach around the outline, smallest reach around a unit, edge zone that scrolls
const AGAIN = new Set(['farm', 'oil_pump', 'gold_mine', 'oil_rig', 'house', 'wall', 'anti_tank_mine', 'naval_mine', 'cannon_turret', 'gatling_turret']); // usually built in numbers: keep the outline up for the next one
const RICH = new Set(['gold_mine', 'oil_rig', 'farm', 'oil_pump']), RUN = new Set(['wall', 'gate', 'anti_tank_mine', 'naval_mine']), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class TouchController {
  constructor(input) { this.i = input; this.g = input.g; this.p = new Map(); this.k = null; this.off = onView(() => this.reset()); }
  // ---- fingers ----
  down(e) {
    if (e.isPrimary && this.p.size) this.reset(); /* a first finger means no other is down: one was lost */ const { i, g } = this, [x, y] = pt(e); g.audio.unlock(); g.cam.stop(); if (this.p.size >= 2) return; try { i.cv.setPointerCapture(e.pointerId); } catch { /* finger already gone */ }
    this.p.set(e.pointerId, { x, y, x0: x, y0: y }); i.inside = false; i.over = null; g.cam.fast = true; if (this.p.size === 2) { this.drop(); this.k = 'two'; this.kind = null; this.s2 = this.q2 = this.pin(); this.twist = 0; this.turning = false; for (const f of this.p.values()) { f.x0 = f.x; f.y0 = f.y; } return; }
    this.vel = []; this.x0 = x; this.y0 = y; i.mx = x; i.my = y; this.k = 'press'; if (i.placing) { const q = this.spot(); if (q && Math.hypot(q[0] - x, q[1] - y) < GRAB) { this.k = 'ghost'; this.lift = [q[0] - x, q[1] - y]; this.far = false; } } else if (i.tool === 'box') this.k = 'hold';
    clearTimeout(this.lp); this.lp = setTimeout(() => this.held(), HOLD);
  }
  held() { // the finger stayed put
    const { i } = this; if (this.k !== 'press' && !(this.k === 'ghost' && !this.far && RUN.has(i.placing))) return; if (i.placing) { if (!RUN.has(i.placing)) return; this.k = 'paint'; navigator.vibrate?.(12); this.last = -1; this.paint(); return; } if (i.mode) return; this.k = 'hold'; navigator.vibrate?.(12);
  }
  move(e) {
    const f = this.p.get(e.pointerId); if (!f) return; const { i, g } = this, [x, y] = pt(e), ox = f.x, oy = f.y; f.x = x; f.y = y; if (this.k === 'two') { if (this.p.size === 2) this.two(); return; } i.mx = x; i.my = y; const far = Math.hypot(x - this.x0, y - this.y0) > SLOP;
    if (this.k === 'press' && far) { this.k = 'pan'; clearTimeout(this.lp); this.vel = [[e.timeStamp, 0, 0]]; }
    if (this.k === 'pan') { const d = this.slide(ox, oy, x, y); this.vel.push([e.timeStamp, d[0], d[1]]); if (this.vel.length > 12) this.vel.shift(); }
    else if (this.k === 'ghost' && (far || this.far)) { this.far = true; this.aim(x + this.lift[0], y + this.lift[1]); }
    else if (this.k === 'paint') this.paint();
    else if ((this.k === 'hold' && far) || this.k === 'box') { this.k = 'box'; const b = g.hud.f('#box'); b.hidden = false; b.style.left = Math.min(this.x0, x) + 'px'; b.style.top = Math.min(this.y0, y) + 'px'; b.style.width = Math.abs(x - this.x0) + 'px'; b.style.height = Math.abs(y - this.y0) + 'px'; }
  }
  up(e) {
    const f = this.p.get(e.pointerId); if (!f) return; this.p.delete(e.pointerId); const { i, g } = this, [x, y] = pt(e), k = this.k; i.stamp = e.timeStamp; clearTimeout(this.lp); if (this.p.size) { this.k = 'pan'; this.vel = []; return; } this.k = null; g.cam.fast = false; g.hud.f('#box').hidden = true; // the finger that stays after a pinch keeps dragging
    if (k === 'pan') { const now = e.timeStamp, A = this.vel, n = A.length, k = n > 2 ? Math.min(120, (A[n - 1][0] - A[Math.max(1, n - 4)][0]) / (n - 1 - Math.max(1, n - 4))) : 16, L = A.filter((v) => now - v[0] < Math.max(110, k * 4)); /* k: ms between moves, longer on a slow phone */ if (L.length > 1 && now - L[L.length - 1][0] < Math.max(45, k * 1.7)) { const T = Math.max(0.03, (now - L[0][0]) / 1000); g.cam.fling(L.reduce((a, v) => a + v[1], 0) / T, L.reduce((a, v) => a + v[2], 0) / T); } return; }
    if (k === 'box') { const n = i.sel.size; i.boxSelect(this.x0, this.y0, x, y, i.tool === 'box'); if (i.sel.size > (i.tool === 'box' ? n : 0)) i.tool = null; return; }
    if (k === 'hold') { if (i.tool === 'box') return this.tap(x, y); const t = i.pick(x, y, PAD); if (t) i.peek = { e: t, x, y, t: performance.now() + 2600 }; return; } if (k === 'paint') { if (i.placing) this.next(i.hex, i.side); return; } if (k === 'ghost') { if (!this.far) { if (this.same(x, y)) this.confirm(); else this.tap(x, y); } return; }
    if (k === 'press') this.tap(x, y);
  }
  cancel(e) { if (!this.p.delete(e.pointerId)) return; clearTimeout(this.lp); this.drop(); this.k = this.p.size ? 'pan' : null; this.vel = []; if (!this.p.size) this.g.cam.fast = false; }
  drop() { clearTimeout(this.lp); this.g.hud?.f?.('#box') && (this.g.hud.f('#box').hidden = true); } // forget a half-drawn box
  reset() { this.p.clear(); this.k = null; this.g.cam.fast = false; this.drop(); }
  // Drag the ground so the point under the finger stays under it
  slide(x0, y0, x1, y1) { const { i, g } = this, a = i.ground(x0, y0), b = i.ground(x1, y1); let dx, dz; if (a && b) { dx = a[0] - b[0]; dz = a[1] - b[1]; const l = Math.hypot(dx, dz), m = g.cam.d * 0.5; if (l > m) { dx *= m / l; dz *= m / l; } } else { const u = g.cam.d * 0.69 / view.h, s = Math.sin(g.cam.yaw), c = Math.cos(g.cam.yaw), r = (x0 - x1) * u, f = (y1 - y0) * u * 1.3; dx = r * c - f * s; dz = -r * s - f * c; } g.cam.shift(dx, dz); return [dx, dz]; }
  pin() { const [a, b] = [...this.p.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  two() {
    const { i, g } = this, q = this.pin(), s = this.s2, c = g.cam; if (!this.kind) { // decide once: both fingers sliding up or down together tilt, everything else moves, zooms and turns
      const [a, b] = [...this.p.values()], ax = a.x - a.x0, ay = a.y - a.y0, bx = b.x - b.x0, by = b.y - b.y0; if (Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) < 11) return; const par = ay * by > 0 && Math.min(Math.abs(ay), Math.abs(by)) > 6 && Math.abs(ay) > 1.7 * Math.abs(ax) && Math.abs(by) > 1.7 * Math.abs(bx) && Math.abs(q.d - s.d) < 14; if (!par && Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) < 3 && Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) < 20) return; this.kind = par ? 'tilt' : 'free'; if (par) { this.q2 = q; return; }
    }
    const p = this.q2; this.q2 = q; if (this.kind === 'tilt') { c.lean((q.y - p.y) * 0.0052); return; }
    this.slide(p.x, p.y, q.x, q.y); const A = i.ground(q.x, q.y) || [c.g.x, c.g.z]; c.zoomAt(p.d / q.d, A[0], A[1]); const da = wrap(q.a - p.a); if (!this.turning) { this.twist += da; if (Math.abs(this.twist) > 0.15) this.turning = true; } else c.turnAt(da, A[0], A[1]);
  }
  // ---- taps ----
  tap(x, y) {
    const { i, g } = this, { sim } = g; i.mx = x; i.my = y; i.hover(); i.over = null; i.peek = null; g.hudT = 0; if (view.phone) { const open = g.hud.buildOpen || g.hud.el.classList.contains('allies'); if (g.hud.buildOpen) g.hud.shut(); g.hud.allies(false); if (open && i.sel.size) return; } /* the tap only closed a menu: no order */ if (i.placing) { if (view.touch) this.aim(x, y, true); else i.placeHere(false); return; } /* a touch laptop has no Place button */ if (i.mode) return i.useMode();
    const t = i.pick(x, y, PAD), U = g.selected().filter((e) => e.kind === 'u' && i.mine(e)); if (i.tool === 'box') { if (t && t.kind === 'u' && i.mine(t)) i.click(t, true); else { i.tool = null; g.audio.play('click'); } return; } // a tap beside the units leaves the Select tool
    if (!U.length) { if (t) i.click(t, false); else i.clear(); return; } // with a building selected, tapping the ground only lets go of it: rally points have their own button
    if (t && i.mine(t)) { const B = U.filter((u) => u.def.isBuilder), use = (t.cargo && U.some((u) => u !== t && sim.trans.canCarry(t, u))) || (t.kind === 's' && B.some((u) => sim.build.canWork(u, t)) && sim.build.needsWork(t)) || (t.type === 'helipad' && U.some((u) => u.type === 'light_helicopter')); if (!use || i.sel.has(t.id)) return i.click(t, false); }
    i.order(false);
  }
  // ---- placing ----
  check(h, s, free) { return this.g.sim.build.check(this.g.sim.players[0], this.i.placing, h, free, s); }
  spot() { const { i, g } = this, G = g.sim.map.grid, h = i.hex; if (h < 0) return null; let x = G.x[h], z = G.z[h]; if (STRUCTURES[i.placing].edge) { const a = Math.PI / 6 + i.side * Math.PI / 3; x += Math.cos(a) * HEX_STEP / 2; z += Math.sin(a) * HEX_STEP / 2; } return i.screen(x, Math.max(g.gy(h), -1.8) + 0.4, z); }
  // Is this point on the very hex (or side) the outline is on? A side is shared by two hexes
  same(x, y) {
    const { i, g } = this, G = g.sim.map.grid, w = i.ground(x, y), h = w ? G.atWorld(w[0], w[1]) : -1; if (h < 0 || i.hex < 0) return false; if (!STRUCTURES[i.placing].edge) return h === i.hex;
    const mid = (q, s) => { const a = Math.PI / 6 + s * Math.PI / 3; return [G.x[q] + Math.cos(a) * HEX_STEP / 2, G.z[q] + Math.sin(a) * HEX_STEP / 2]; }, s = Math.round((Math.atan2(w[1] - G.z[h], w[0] - G.x[h]) - Math.PI / 6) / (Math.PI / 3)), a = mid(h, s), b = mid(i.hex, i.side); return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  }
  // Nearest legal place to a world point. Sides count for walls and gates.
  near(x, z, rad, skip = -1) {
    const G = this.g.sim.map.grid, c = G.atWorld(x, z), edge = STRUCTURES[this.i.placing].edge, rich = RICH.has(this.i.placing), ter = this.g.sim.map.terrain; if (c < 0) return null; let b = null, bd = 1e9; for (const h of G.disc(c, rad)) { const d0 = Math.hypot(G.x[h] - x, G.z[h] - z); if (d0 - HEX_STEP > bd) continue; if (!edge) { if (!rich && (ter[h] === T.GOLD || ter[h] === T.OIL || ter[h] === T.FARM)) continue; /* never suggest wasting a gold vein, oil or farmland on something else */ if (h !== skip && d0 < bd && !this.check(h, 0, true)) { bd = d0; b = [h, 0]; } continue; } for (let s = 0; s < 6; s++) { const a = Math.PI / 6 + s * Math.PI / 3, d = Math.hypot(G.x[h] + Math.cos(a) * HEX_STEP / 2 - x, G.z[h] + Math.sin(a) * HEX_STEP / 2 - z); if (h * 6 + s !== skip && d < bd - 0.01 && !this.check(h, s, true)) { bd = d; b = [h, s]; } } } return b && { hex: b[0], side: b[1], d: bd };
  }
  begin() { // put the outline on the nearest good hex to the middle of the view, and bring it into view
    const { i, g } = this, G = g.sim.map.grid, w = i.ground(view.w / 2, view.h * 0.5) || [g.cam.g.x, g.cam.g.z], core = g.sim.players[0].core; let n = this.near(w[0], w[1], 7) || this.near(core.x, core.z, 9); if (!n) { const h = G.atWorld(w[0], w[1]); n = { hex: h >= 0 ? h : core.hex, side: 0 }; } i.hex = n.hex; i.side = n.side; const q = this.spot(); if (q && (q[0] < view.w * 0.2 || q[0] > view.w * 0.76 || q[1] < view.h * 0.24 || q[1] > view.h * 0.74)) g.cam.jump(G.x[n.hex], G.z[n.hex]);
  }
  aim(x, y, snap) { // outline to the hex (and side) under a point; a tap that just misses a legal hex snaps to it
    const { i } = this, a = i.hex, b = i.side; i.mx = x; i.my = y; i.hover(); i.over = null; if (i.hex < 0) { i.hex = a; i.side = b; return; } if (!snap) { if (i.hex !== a || i.side !== b) navigator.vibrate?.(4); return; } this.g.audio.play('click'); if (!this.check(i.hex, i.side, true)) return; const w = i.ground(x, y), n = w && this.near(w[0], w[1], 2); if (n && n.d < HEX_STEP * (STRUCTURES[i.placing].edge ? 0.7 : 1.15)) { i.hex = n.hex; i.side = n.side; }
  }
  confirm() {
    const { i, g } = this, id = i.placing; if (!id || i.hex < 0) return; const h = i.hex, s = i.side, G = g.sim.map.grid, q = this.spot(); if (!q || q[0] < 0 || q[1] < 0 || q[0] > view.w || q[1] > view.h) { g.cam.jump(G.x[h], G.z[h]); g.hud.toast('Your outline was out of view. Tap Place to build here'); return; } if (!i.placeHere(AGAIN.has(id))) return; if (!i.placing || !this.check(h, s, true)) return; if (g.sim.build.count(g.sim.players[0], id) >= STRUCTURES[id].limit_per_player) { i.cancelPlacing(); return; } this.next(h, s);
  }
  next(h, s) { // the outline moves on to the next free place beside the last one
    const { i, g } = this, G = g.sim.map.grid, edge = STRUCTURES[i.placing].edge; if (h < 0) return; let x = G.x[h], z = G.z[h]; if (edge) { const a = Math.PI / 6 + s * Math.PI / 3; x += Math.cos(a) * HEX_STEP / 2; z += Math.sin(a) * HEX_STEP / 2; } const n = this.near(x, z, 6, edge ? h * 6 + s : h); if (n) { i.hex = n.hex; i.side = n.side; } else i.cancelPlacing(); // ready for the next one, right beside it
  }
  paint() { const { i } = this; const [f] = this.p.values(); if (!f) return; i.mx = f.x; i.my = f.y; i.hover(); i.over = null; const at = i.hex * 6 + i.side; if (i.hex < 0 || at === this.last) return; this.last = at; if (!this.check(i.hex, i.side, false)) i.placeHere(true); if (!i.placing) this.k = 'pan'; }
  // ---- every frame ----
  update(dt) {
    const { i, g } = this; i.over = null; if (i.placing) { const q = this.spot(); if (q) { i.mx = q[0]; i.my = q[1]; } i.canPlace = i.hex >= 0 && !this.check(i.hex, i.side, false); if ((this.k === 'ghost' && this.far) || this.k === 'paint') { const [f] = this.p.values(); if (f) { const k = g.cam.d * 0.55 * dt, x = f.x < EDGE + view.inset.l ? -1 : f.x > view.w - EDGE - view.inset.r ? 1 : 0, y = f.y < EDGE ? 1 : f.y > view.h - EDGE ? -1 : 0; if (x || y) { g.cam.pan(x * k, y * k); if (this.k === 'ghost') this.aim(f.x + this.lift[0], f.y + this.lift[1]); else this.paint(); } } } return; }
    i.canPlace = false; if (i.mode && this.k === 'press') i.hover(); else i.hex = -1; i.over = null;
  }
  destroy() { this.off(); this.reset(); }
}
