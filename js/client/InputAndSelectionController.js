// Mouse, keyboard and touch: selection, smart orders, placement, pings, production hotkeys, camera.
import * as THREE from '../vendor/three.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { UPGRADES } from '../server/BuildAndRepairSystem.js';
import { T } from '../shared/GameConfig.js';
import { KEYS } from './Keymap.js';
import { view, pt, finger } from './View.js';
import { TouchController } from './TouchController.js';
const V = new THREE.Vector3(), R = new THREE.Raycaster(), N = new THREE.Vector2();
export class InputController {
  constructor(game, cv) {
    this.g = game; this.cv = cv; this.keys = new Set(); this.sel = new Set(); this.placing = null; this.mode = null; this.tool = null; this.canPlace = false; this.side = 0; this.mx = view.w / 2; this.my = view.h / 2; this.hex = -1; this.over = null; this.ptr = new Map(); this.inside = false; this.touch = view.touch; this.peek = null; this.tc = new TouchController(this); this.ab = new AbortController(); const o = { signal: this.ab.signal }, L = (t, e, f, x = o) => t.addEventListener(e, f, x);
    L(cv, 'pointerdown', (e) => this.down(e)); L(window, 'pointermove', (e) => this.move(e)); L(window, 'pointerup', (e) => this.up(e)); L(window, 'pointercancel', (e) => { if (finger(e)) { this.tc.cancel(e); return; } this.ptr.delete(e.pointerId); this.drag = null; }); L(cv, 'contextmenu', (e) => e.preventDefault()); L(cv, 'wheel', (e) => { e.preventDefault(); game.cam.zoom(Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0014)); }, { ...o, passive: false }); L(cv, 'auxclick', (e) => e.preventDefault()); L(cv, 'pointerleave', () => { this.inside = false; }); L(cv, 'pointerenter', (e) => { if (!finger(e)) this.inside = true; }); L(document, 'visibilitychange', () => { if (document.hidden) this.tc.reset(); }); L(cv, 'touchend', (e) => { if (view.touch && e.cancelable) e.preventDefault(); }, { ...o, passive: false }); // no late click on a panel that opened under the finger
    L(window, 'keydown', (e) => this.key(e)); L(window, 'keyup', (e) => { this.keys.delete(e.code); clearTimeout(this.kh); }); L(window, 'blur', () => { this.keys.clear(); clearTimeout(this.kh); });
  }
  ground(x, y) { // screen -> world on the visible surface
    const c = this.g.cam.cam; N.set(x / view.w * 2 - 1, -(y / view.h) * 2 + 1); R.setFromCamera(N, c); const { origin: o, direction: d } = R.ray; if (d.y > -0.02) return null; const m = this.g.sim.map; let h = 3.5, p = null; for (let i = 0; i < 4; i++) { const t = (h - o.y) / d.y; p = [o.x + d.x * t, o.z + d.z * t]; const k = m.grid.atWorld(p[0], p[1]); h = k < 0 ? 0 : m.terrain[k] === T.MOUNTAIN ? 4 : m.surf[k] < 0 ? m.waterY(k) : m.surf[k]; } return p;
  }
  screen(x, y, z) { V.set(x, y, z).project(this.g.cam.cam); return [(V.x + 1) / 2 * view.w, (1 - V.y) / 2 * view.h, V.z]; }
  pick(x, y, pad = 0) { // units win over buildings; pad = smallest reach in px, for fingers
    let best = null, bs = 1e9; const { g } = this; for (const e of g.sim.ents) { if (e.dead || e.inside || !e.vis[0] || e.rx === undefined) continue; const h = e.kind === 's' ? Math.min(4, g.er.height(e.type) * 0.45) : e.domain === 'infantry' ? 1.4 : 1.5, p = this.screen(e.rx, e.ry + h, e.rz); if (p[2] > 1) continue; const q = this.screen(e.rx + 1, e.ry + h, e.rz), k = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const k2 = Math.max(k, view.h / (g.cam.d * 0.69)); const r = Math.max(e.kind === 's' ? 14 : 11, pad, (e.kind === 's' ? (e.def.mine || e.def.edge ? 2.5 : 4.6) : e.domain === 'infantry' ? 1.5 : g.er.radius(e.type)) * k2), d = Math.hypot(p[0] - x, p[1] - y); if (d > r) continue; const s = d / r + (e.kind === 's' ? 1.2 : 0) + (e.team === 0 ? 0 : -0.05); if (s < bs) { bs = s; best = e; } } return best;
  }
  mine(e) { return e && this.g.canCommand(e); }
  // ---- pointer ----
  down(e) {
    this.touch = finger(e); if (this.touch) { this.tc.down(e); return; }
    const [X, Y] = pt(e); this.g.audio.unlock(); this.cv.focus({ preventScroll: true }); this.mx = X; this.my = Y; this.ptr.set(e.pointerId, [X, Y]); try { this.cv.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (e.button === 1) { e.preventDefault(); this.drag = { x: X, y: Y, k: 'pan' }; return; }
    if (e.button === 0) { if (e.altKey) { this.smartPing(); return; } if (this.mode) { this.useMode(); return; } if (this.placing) { this.placeHere(e.shiftKey); if (this.placing && STRUCTURES[this.placing].edge) this.drag = { x: X, y: Y, k: 'wall', last: this.hex * 6 + this.side }; return; } this.drag = { x: X, y: Y, k: 'sel', add: e.shiftKey || this.tool === 'box' }; }
    if (e.button === 2) { if (this.placing || this.mode) { this.cancelPlacing(); return; } this.order(e.ctrlKey || e.metaKey); }
  }
  move(e) {
    if (finger(e)) { this.tc.move(e); return; } if (this.touch && !this.tc.p.size) this.touch = false; // a mouse on a touch laptop takes over again
    const [X, Y] = pt(e), old = this.ptr.get(e.pointerId); if (old) this.ptr.set(e.pointerId, [X, Y]); this.mx = X; this.my = Y; if (e.target === this.cv) this.inside = true; const c = this.g.cam, u = c.d * 0.69 / view.h;
    const d = this.drag; if (!d) return; if (d.k === 'wall') { this.hover(); const at = this.hex * 6 + this.side; if (this.placing && this.hex >= 0 && at !== d.last) { d.last = at; if (!this.g.sim.build.check(this.g.sim.players[0], this.placing, this.hex, false, this.side)) this.placeHere(true); } return; } // hold and drag to lay a run of walls
    const far = Math.hypot(X - d.x, Y - d.y) > 7;
    if (d.k === 'pan') { d.moved = true; if (old) c.pan(-(X - old[0]) * u, (Y - old[1]) * u * 1.3); } else if (d.k === 'sel' && far) { d.moved = true; const b = this.g.hud.f('#box'); b.hidden = false; b.style.left = Math.min(d.x, X) + 'px'; b.style.top = Math.min(d.y, Y) + 'px'; b.style.width = Math.abs(X - d.x) + 'px'; b.style.height = Math.abs(Y - d.y) + 'px'; }
  }
  up(e) {
    if (finger(e)) { this.tc.up(e); return; }
    const [X, Y] = pt(e); this.ptr.delete(e.pointerId); const d = this.drag; if (!d) return; this.drag = null; this.g.hud.f('#box').hidden = true; if (d.k === 'pan' || d.k === 'wall') return;
    if (d.k === 'sel' && d.moved) { this.boxSelect(d.x, d.y, X, Y, d.add); return; } if (d.moved) return; this.click(this.pick(X, Y), d.add);
  }
  click(t, add) {
    const now = this.touch ? this.stamp : performance.now(); if (!t) { if (!add) this.clear(); return; } if (this.lastC && this.lastC.t === t.type && now - this.lastC.at < 340 && this.mine(t)) { this.sel.clear(); for (const e of this.g.sim.ents) if (e.type === t.type && e.owner === t.owner && !e.dead && !e.inside) { const p = this.screen(e.x, e.y, e.z); if (p[0] > 0 && p[1] > 0 && p[0] < view.w && p[1] < view.h) this.sel.add(e.id); } this.lastC = null; this.g.audio.play('click'); return; }
    this.lastC = { t: t.type, at: now }; if (!add) this.sel.clear(); else if (t.kind === 's' || [...this.sel].some((i) => this.g.sim.byId.get(i)?.kind === 's')) this.sel.clear(); if (add && this.sel.has(t.id)) this.sel.delete(t.id); else { this.sel.add(t.id); if (t.kind === 'u' && this.mine(t)) this.g.audio.voice(t, 'sel'); else if (t.kind === 's' && t.done && this.mine(t)) this.g.audio.building(t.type, null, 0.9); } this.g.audio.play('click');
  }
  boxSelect(x0, y0, x1, y1, add) { const [a, b, c, d] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]; if (!add) this.sel.clear(); const hit = []; for (const e of this.g.sim.ents) if (e.kind === 'u' && this.mine(e) && !e.dead && !e.inside && e.rx !== undefined) { const p = this.screen(e.rx, e.ry + 1.2, e.rz); if (p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d) hit.push(e); } const army = hit.filter((e) => !e.def.isBuilder); if (hit.length && add) for (const id of this.sel) if (this.g.sim.byId.get(id)?.kind === 's') this.sel.delete(id); // units and buildings never mix, or Sell would take both
    for (const e of army.length ? army : hit) this.sel.add(e.id); if (hit.length) { this.g.audio.play('click'); this.speak('sel'); } }
  speak(what) { const S = this.g.selected().filter((e) => e.kind === 'u' && this.mine(e)); if (S.length) this.g.audio.voice(S[Math.floor(Math.random() * S.length)], what); }
  clear() { this.sel.clear(); }
  selectArmy(k) { this.cancelPlacing(); this.sel.clear(); for (const e of this.g.sim.ents) if (e.kind === 'u' && !e.dead && !e.inside && this.mine(e) && !e.def.isBuilder && (k === 'all' || (k === 'ground' && (e.domain === 'infantry' || e.domain === 'land_vehicle')) || e.domain === k)) this.sel.add(e.id); if (this.sel.size) this.speak('sel'); if (!this.sel.size) this.g.hud.toast(k === 'all' ? 'No army yet' : `No ${k} units yet`); }
  cardClick(type, id, shift) { if (+id) { if (shift) this.sel.delete(+id); else { this.sel.clear(); this.sel.add(+id); } } else { const keep = this.g.selected().filter((e) => (e.type === type) !== shift); this.sel.clear(); keep.forEach((e) => this.sel.add(e.id)); } this.g.audio.play('click'); }
  // ---- smart order: attack / repair / embark / unload / rally / move, by what is under the cursor ----
  order(amove) {
    const { g } = this, { sim } = g, S = g.selected().filter((e) => this.mine(e)), U = S.filter((e) => e.kind === 'u'); if (!S.length) return; const w = this.ground(this.mx, this.my), hex = w ? sim.map.grid.atWorld(w[0], w[1]) : -1, t = this.pick(this.mx, this.my, this.touch ? 26 : 0), ids = U.map((e) => e.id);
    if (!U.length) { const p = S.find((e) => e.def.produces); if (p && hex >= 0) this.setRally(p, hex); return; }
    const ok = (r, x, c) => { if (r) { g.hud.toast(r); g.audio.play('error'); return; } g.audio.play('blip'); this.speak(c === '#EF4444' ? 'att' : 'go'); if (x >= 0) g.marker(x, c); };
    if (t && t.team !== 0) { const R = g.cmd({ type: 'attack', ids, target: t.id }, true); if (!R) { const rest = U.filter((u) => !u.weapons.some((q) => sim.combat.canHit(q, t))); if (rest.length) g.cmd({ type: 'move', ids: rest.map((u) => u.id), hex: t.hex }, true); } return ok(R, t.hex, '#EF4444'); }
    if (t && t.owner === 0 && t.cargo && U.some((u) => sim.trans.canCarry(t, u))) return ok(g.cmd({ type: 'embark', ids, target: t.id }, true), t.hex, '#FACC15');
    if (t && t.type === 'helipad' && U.some((u) => u.type === 'light_helicopter')) return ok(g.cmd({ type: 'pad', ids: U.filter((u) => u.type === 'light_helicopter').map((u) => u.id), target: t.id }, true), t.hex, '#4ADE80');
    const site = t || (hex >= 0 ? sim.structAt[hex] : null); if (site && site.team === 0 && U.some((u) => u.def.isBuilder && sim.build.canWork(u, site)) && sim.build.needsWork(site)) { const b = U.filter((u) => u.def.isBuilder); return ok(g.cmd({ type: 'work', ids: b.map((u) => u.id), target: site.id }, true), site.hex, '#F59E0B'); }
    if (hex < 0) return; const barge = U.filter((u) => u.type === 'barge' && u.cargo.length); if (barge.length && (sim.map.pass[hex] & 1) && !(sim.map.pass[hex] & 2)) { const r = g.cmd({ type: 'unload', ids: barge.map((u) => u.id), hex }, true); const rest = U.filter((u) => !barge.includes(u)); if (rest.length) g.cmd({ type: 'move', ids: rest.map((u) => u.id), hex }, true); return ok(r, hex, '#FACC15'); }
    ok(g.cmd({ type: amove ? 'amove' : 'move', ids, hex }, true), hex, amove ? '#EF4444' : '#38BDF8');
  }
  setRally(p, hex) { if (hex === p.hex) { if (!this.g.cmd({ type: 'rally', sid: p.id, hex: -1 }, true)) { this.g.audio.play('blip'); this.g.hud.toast('Rally point removed'); } return; } if (p.def.produces) hex = this.g.route(p, hex).end; const r = this.g.cmd({ type: 'rally', sid: p.id, hex }, true); if (!r) { this.g.audio.play('blip'); this.g.marker(hex, '#FFFFFF'); this.g.hud.toast('Rally point set'); } }
  action(a) {
    const { g } = this, S = g.selected(), ids = S.filter((e) => e.kind === 'u' && this.mine(e)).map((e) => e.id), st = S.find((e) => e.kind === 's');
    switch (a) {
      case 'build': if (g.hud.buildOpen && st?.def.produces) { this.clear(); g.audio.play('click'); } else g.hud.toggleBuild(); break; // with a camp selected, B hands the number keys back to the build menu
      case 'prevTab': case 'nextTab': if (!g.hud.buildOpen) g.hud.toggleBuild(); g.hud.stepTab?.(a === 'nextTab' ? 1 : -1); break;
      case 'military': this.selectArmy('all'); g.audio.play('click'); break; case 'deselect': this.cancelPlacing(); this.clear(); break; case 'cancel': this.cancel(); break;
      case 'box': this.tool = this.tool === 'box' ? null : 'box'; g.audio.play('click'); break; case 'confirm': if (this.placing) { if (this.touch) this.tc.confirm(); else this.placeHere(false); } break; case 'army': this.selectArmy('all'); break;
      case 'stop': if (ids.length) { g.cmd({ type: 'stop', ids }); g.audio.play('blip'); } break;
      case 'amove': if (this.touch && this.mode === 'amove') { this.cancelPlacing(); break; } if (ids.length) { this.placing = null; this.mode = 'amove'; g.hud.updCards(); g.audio.play('click'); } else g.hud.toast('Select some units first'); break;
      case 'rally': if (!st?.def.produces || !this.mine(st)) { g.hud.toast('Select a building that trains units first'); break; } if (this.mode === 'rally' && this.touch) { this.cancelPlacing(); break; } if (this.mode === 'rally' && this.inside && this.hex >= 0) { this.useMode(); break; } this.cancelPlacing(); this.mode = 'rally'; g.audio.play('click'); break;
      case 'idle': this.idleBuilder(); break; case 'home': { const c = g.cam, x = c.g.x, z = c.g.z; g.jumpCore(0); if (this.touch && Math.hypot(c.g.x - x, c.g.z - z) < 6) { c.gy = Math.round(c.gy / (2 * Math.PI)) * 2 * Math.PI; c.gt = 0; c.gd = view.phone ? 66 : 95; } break; } /* a second tap also undoes turning, tilting and zooming */ case 'flip': g.cam.invert(); break;
      case 'alert': { const f = g.alertFx.focus(); if (f) g.cam.jump(f[0], f[1]); else g.jumpCore(0); break; }
      case 'lock': if (st?.type === 'gate' && st.done && this.mine(st)) { g.cmd({ type: 'gate', target: st.id }); g.audio.play('latch'); g.hud.toast(st.locked ? 'Gate locked. Units wait here until you unlock it' : 'Gate unlocked'); g.hud.update(); } else g.hud.toast('Select one of your gates first'); break;
      case 'load': this.load(ids); break; case 'sell': { const r = g.cmd({ type: 'sell', ids: S.map((e) => e.id) }); if (!r) { this.sel.clear(); g.audio.play('coin'); } break; }
      case 'upgrade': if (st && !UPGRADES[st.type]) g.hud.toast('Nothing to upgrade here'); else if (st) { const r = g.cmd({ type: 'build', btype: UPGRADES[st.type].to, hex: st.hex, side: st.side }); if (!r) g.audio.play('place'); } break; case 'demolish': if (st) g.cmd({ type: 'demolish', target: st.id }); break;
    }
  }
  // C: back out of whatever is going on, one step at a time
  cancel() {
    const { g } = this; if (this.placing || this.mode) { this.cancelPlacing(); g.audio.play('click'); return; }
    const S = g.selected(), st = S.length === 1 && S[0].kind === 's' && S[0].owner === 0 ? S[0] : null;
    if (st?.queue.length) { const i = st.queue.length - 1, n = UNITS[st.queue[i].type].name; if (!g.cmd({ type: 'cancel', sid: st.id, i })) { g.hud.toast(`${n} cancelled, coins refunded`); g.audio.play('coin'); g.hud.update(); } return; }
    if (st && !st.done) { if (!g.cmd({ type: 'sell', ids: [st.id] })) { g.hud.toast(`${st.def.name} cancelled`); g.audio.play('coin'); this.sel.clear(); } return; }
    if (this.sel.size) { this.clear(); g.audio.play('click'); } else if (g.hud.buildOpen) g.hud.toggleBuild(false);
  }
  idleBuilder() {
    const { g } = this, L = this.idleBuilders(); if (!L.length) { g.hud.toast(g.sim.players[0].units.some((u) => u.def.isBuilder) ? 'All Builders are busy' : 'You have no Builders'); return; }
    this.cancelPlacing(); this.idleN = ((this.idleN ?? -1) + 1) % L.length; const u = L[this.idleN]; this.sel.clear(); this.sel.add(u.id); g.cam.jump(u.x, u.z); g.audio.play('click');
  }
  idleBuilders() { return this.g.sim.players[0].units.filter((u) => u.def.isBuilder && !u.dead && !u.inside && !u.order && !u.moving); }
  load(ids) { // F: unload if anything is aboard, otherwise call nearby soldiers in
    const { g } = this, { sim } = g, tr = ids.map((i) => sim.byId.get(i)).filter((e) => e?.cargo); if (!tr.length) { g.hud.toast('Select a Humvee or Barge first'); return; } const full = tr.filter((t) => t.cargo.length); if (full.length) { const r = g.cmd({ type: 'unload', ids: full.map((t) => t.id) }); if (!r) g.audio.play('blip'); return; }
    let n = 0; for (const t of tr) { const near = sim.players[0].units.filter((u) => !u.def.isBuilder && sim.trans.canCarry(t, u) && (!u.order || u.order.t !== 'embark') && sim.map.grid.dist(u.hex, t.hex) <= 5).sort((a, b) => sim.map.grid.dist(a.hex, t.hex) - sim.map.grid.dist(b.hex, t.hex)).slice(0, t.def.transport.capacity); if (near.length) { g.cmd({ type: 'embark', ids: near.map((u) => u.id), target: t.id }); n += near.length; } } g.hud.toast(n ? `Loading ${n} units` : 'No soldiers close enough to load');
  }
  // ---- placement ----
  startPlacing(id) { this.mode = null; if (this.placing === id) return this.cancelPlacing(); this.placing = id; this.targets = null; const { g } = this, p = g.sim.players[0]; if (p.coins < STRUCTURES[id].cost && !UPGRADES.wall) { /* preview is still useful while saving up */ } this.sel.clear(); this.tool = null; if (this.touch) this.tc.begin(); g.hud.updCards(); }
  cancelPlacing() { this.placing = null; this.mode = null; this.g.hud.why(null); this.g.hud.updCards(); }
  placeHere(keep) { const { g } = this; if (this.hex < 0) return false; const id = this.placing, r = g.cmd({ type: 'build', btype: id, hex: this.hex, side: this.side }); if (r) return false; g.audio.play('place', null, 0.9); const d = STRUCTURES[id], more = keep || ['wall', 'anti_tank_mine', 'naval_mine'].includes(id); if (!more || g.sim.players[0].coins < d.cost) this.cancelPlacing(); if (g.sim.players[0].units.every((u) => !g.sim.build.canWork(u, { kind: 's', type: id }))) g.hud.toast(id === 'oil_rig' || id === 'naval_mine' ? 'You need a Builder Boat for this. Train one at a Harbor.' : 'You have no Builder. Train one at your Core.'); return true; }
  // ---- pings ----
  pingMode(k) { this.cancelPlacing(); if (k === 'help') { this.g.ping('help', this.g.sim.players[0].core.hex); return; } this.mode = 'ping-' + k; if (!this.touch) this.g.hud.toast(k === 'attack' ? 'Click where an ally should attack' : 'Click what your allies should defend'); }
  useMode() { const m = this.mode; this.mode = null; if (this.hex < 0) return; if (m === 'rally') { const p = this.g.selected().find((e) => e.def.produces); if (p) this.setRally(p, this.hex); } else if (m === 'amove') { if (this.g.selected().some((e) => e.kind === 'u')) this.order(true); } else this.g.ping(m.slice(5), this.hex); }
  smartPing() { const { g } = this, { sim } = g; if (this.hex < 0) return; const s = sim.structAt[this.hex], me = sim.players[0]; if (s === me.core && s.hp < s.maxHp * 0.7) return g.ping('help', this.hex); let own = 99; for (const p of sim.players) if (p.team === 0) for (const x of p.structs) own = Math.min(own, sim.map.grid.dist(x.hex, this.hex)); g.ping(own <= 2 ? 'defend' : 'attack', this.hex); }
  // ---- keyboard ----
  key(e) {
    const { g } = this, c = e.code; if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '') && c !== 'Escape') return; if (g.paused && c !== 'Escape') return; const F = /^F([1-6])$/.exec(e.key); if (F) { e.preventDefault(); g.jumpCore(+F[1] - 1); return; } if (e.ctrlKey || e.metaKey) return; if (c === 'Tab') { e.preventDefault(); if (!e.repeat) { const s = g.hud.$('#score'); g.hud.score(s.hidden); } return; }
    if (/^(Space|Arrow|Tab|Backspace)/.test(c)) e.preventDefault(); this.keys.add(c); if (e.repeat) return;
    const D = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    if (D) { const n = +D[1], pr = g.selected().find((x) => x.kind === 's' && x.def.produces); if (pr) { g.queue(n, 1); clearTimeout(this.kh); this.kh = setTimeout(() => g.queue(n, 99), 420); } else { if (!g.hud.buildOpen) g.hud.toggleBuild(true); const b = g.hud.list[n - 1]; if (b) this.startPlacing(b.id); } return; }
    if (c === 'Escape') { if (this.placing || this.mode) this.cancelPlacing(); else g.menu(); return; }
    if (KEYS[c]) this.action(KEYS[c]);
  }
  hover() {
    const w = this.ground(this.mx, this.my), G = this.g.sim.map.grid; this.hex = w ? G.atWorld(w[0], w[1]) : -1;
    if (this.hex >= 0) this.side = ((Math.round((Math.atan2(w[1] - G.z[this.hex], w[0] - G.x[this.hex]) - Math.PI / 6) / (Math.PI / 3)) % 6) + 6) % 6; // hex side nearest the cursor
    this.over = this.inside && !this.drag?.moved && !this.placing ? this.pick(this.mx, this.my) : null;
  }
  update(dt) {
    const k = this.keys, c = this.g.cam, s = c.d * 0.95 * dt, on = (a, b) => (k.has(a) || k.has(b) ? 1 : 0), x = on('KeyD') - on('KeyA'), y = on('KeyW') - on('KeyS'), z = on('Equal', 'NumpadAdd') - on('Minus', 'NumpadSubtract'); // WASD moves, arrows turn and tilt
    if (x || y) c.pan(x * s, y * s); const t = on('ArrowLeft') - on('ArrowRight'), l = on('ArrowUp') - on('ArrowDown'); if (t) c.rotate(t * dt * 1.7); if (l) c.lean(l * dt * 0.9); if (z) c.zoom(1 - z * dt * 1.5);
    for (const id of this.sel) { const e = this.g.sim.byId.get(id); if (!e || e.dead || e.inside || !e.vis[0]) this.sel.delete(id); } if (this.touch) this.tc.update(dt); else if (this.inside || this.placing) this.hover(); else this.over = null; this.cv.style.cursor = this.placing ? 'copy' : this.mode ? 'crosshair' : this.over ? (this.over.team ? 'crosshair' : 'pointer') : 'default';
  }
  destroy() { this.ab.abort(); clearTimeout(this.kh); this.tc.destroy(); }
}
