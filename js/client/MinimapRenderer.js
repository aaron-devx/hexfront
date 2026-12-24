// Tactical map: biome colours, fog shroud, dots, camera trapezoid, ping ripples. Click or drag to move the camera.
// Everything is laid out on a 210 unit square. On phones the canvas is drawn at the size it is shown (small in the corner, large on demand),
// markers keep a readable size, and a finger gets a crosshair; holding a finger on the large map sends the selected units there; when the HUD sets data-pick on the canvas, the spot counts on release.
import { HEX_R, HEX_STEP } from '../shared/HexMath.js';
import { view, pt, rect } from './View.js';
const S = 210;
export const cellColor = (m, i) => { const p = m.palAt(i); return [p.deep, p.shallow, p.sand, m.level[i] ? p.highland : p.grass1, p.highland, p.cliff, p.treeDark, p.bush, '#C49A3A', p.goldVein, p.oil, p.deck][m.terrain[i]]; }; // indexed by terrain type
export class MinimapRenderer {
  constructor(cv, map, onMove) {
    this.cv = cv; this.map = map; this.span = HEX_STEP * (map.grid.radius * 2 + 1) + 6; this.x = cv.getContext('2d'); this.pings = []; this.heat = []; this.bases = new Map(); this.fog = document.createElement('canvas'); this.aim = null; this.fit(); let down = false, held = false;
    const at = (e) => { const r = rect(cv), [X, Y] = pt(e), c = (v) => Math.max(-0.5, Math.min(0.5, v)); return view.phone ? [c((X - r.left) / r.width - 0.5) * this.span, c((Y - r.top) / r.height - 0.5) * this.span] : [((X - r.left) / r.width - 0.5) * this.span, ((Y - r.top) / r.height - 0.5) * this.span]; };
    const go = (e) => onMove(...at(e), e), finger = (e) => view.phone && e.pointerType !== 'mouse', look = (e) => { this.aim = at(e); if (this.last) this.draw(...this.last); }; this.ab = new AbortController(); const o = { signal: this.ab.signal };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); down = true; held = finger(e) && !!cv.dataset.pick; cv.setPointerCapture(e.pointerId); if (finger(e)) look(e); if (!held) go(e); clearTimeout(this.lp); if (finger(e) && cv.dataset.send) { const p = pt(e), w = at(e); this.lpAt = p; this.lp = setTimeout(() => { if (!down) return; navigator.vibrate?.(12); onMove(...w, { type: 'pointerdown', buttons: 2 }); }, 450); } }, o); cv.addEventListener('pointermove', (e) => { if (!down) return; if (this.lpAt) { const p = pt(e); if (Math.hypot(p[0] - this.lpAt[0], p[1] - this.lpAt[1]) > 10) { clearTimeout(this.lp); this.lpAt = null; } } if (finger(e)) look(e); if (!held) go(e); }, o);
    cv.addEventListener('pointerup', (e) => { clearTimeout(this.lp); if (!down) return; down = false; if (!finger(e)) return; this.aim = null; if (held) onMove(...at(e), { type: 'pointerdown', buttons: 1, altKey: false }); held = false; cv.dispatchEvent(new CustomEvent('mapdone', { bubbles: true })); }, o); cv.addEventListener('pointercancel', () => { clearTimeout(this.lp); down = held = false; this.aim = null; }, o); cv.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }
  // Match the drawing to the size on screen: k = canvas pixels per map unit, u = how much bigger than usual the markers are drawn
  fit() {
    const w = view.phone ? this.cv.clientWidth || 92 : S, k = w / S * Math.min(view.phone ? 3 : 2, window.devicePixelRatio || 1); if (k === this.k) return; this.k = k; this.u = view.phone ? Math.max(0.85, Math.min(1.7, 150 / w)) : 1;
    this.cv.width = this.cv.height = Math.round(S * k); const f = view.phone ? k : 1; this.fog.width = this.fog.height = Math.round(S * f); this.fog.getContext('2d').scale(f, f); this.fv = -1; const key = Math.round(S * k); this.base = this.bases.get(key); if (!this.base) { this.base = document.createElement('canvas'); this.base.width = this.base.height = key; this.paint(); if (this.bases.size > 3) this.bases.clear(); this.bases.set(key, this.base); } if (this.last) this.draw(...this.last);
  }
  px(v) { return (v / this.span + 0.5) * S; }
  hexPath(x, i, r) { const g = this.map.grid, a = this.px(g.x[i]), b = this.px(g.z[i]); x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(a + Math.cos(k * Math.PI / 3) * r, b + Math.sin(k * Math.PI / 3) * r); x.closePath(); }
  paint() { const x = this.base.getContext('2d'), m = this.map, r = HEX_R / this.span * S * 1.03; x.scale(this.k, this.k); for (let i = 0; i < m.n; i++) { x.fillStyle = cellColor(m, i); this.hexPath(x, i, r); x.fill(); } }
  ping(hex, color) { this.pings.push({ hex, color, t: performance.now() }); }
  draw(sim, team, cam, fogOn) {
    const { x, map, u } = this, d = this.k; this.last = [sim, team, cam, fogOn]; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S * d, S * d); x.drawImage(this.base, 0, 0); x.setTransform(d, 0, 0, d, 0, 0); const r = HEX_R / this.span * S * 1.12;
    if (fogOn) { const f = sim.fog; if (this.fv !== f.version) { this.fv = f.version; const c = this.fog.getContext('2d'); c.clearRect(0, 0, S, S); for (let i = 0; i < map.n; i++) if (!f.vis[team][i]) { c.fillStyle = f.explored[team][i] ? 'rgba(12,18,32,.46)' : 'rgba(12,18,32,.72)'; this.hexPath(c, i, r); c.fill(); } } x.drawImage(this.fog, 0, 0, S, S); }
    for (const e of sim.ents) { if (e.dead || e.inside || !e.vis[team]) continue; const a = this.px(e.x), b = this.px(e.z), c = sim.players[e.owner]; x.fillStyle = c.color; if (e.kind === 's') { const s = (e.type === 'core' ? 8 : e.def.mine || e.def.edge ? 2 : 4) * u; if (e.type === 'core') { x.strokeStyle = '#fff'; x.lineWidth = 1.5 * u; x.strokeRect(a - s / 2, b - s / 2, s, s); } x.fillRect(a - s / 2, b - s / 2, s, s); } else { x.beginPath(); x.arc(a, b, (c.idx === 0 ? 2.1 : 1.8) * u, 0, 7); x.fill(); if (c.idx === 0) { x.lineWidth = 0.7 * u; x.strokeStyle = '#fff'; x.stroke(); } } }
    // fights: a soft red glow that breathes, stronger while damage is still coming in
    const now = performance.now(); for (const [hx, hz, k, inc] of this.heat) { const a = this.px(hx), b = this.px(hz), R = (13 + 3 * Math.sin(now / 420)) * u, g = x.createRadialGradient(a, b, 1, a, b, R); g.addColorStop(0, `rgba(239,68,68,${0.6 * k * (inc ? 1 : 0.6)})`); g.addColorStop(1, 'rgba(239,68,68,0)'); x.fillStyle = g; x.beginPath(); x.arc(a, b, R, 0, 7); x.fill(); if (inc) { x.strokeStyle = `rgba(254,202,202,${0.85 * k})`; x.lineWidth = 1.3 * u; x.beginPath(); x.arc(a, b, 6 * u, 0, 7); x.stroke(); } }
    if (cam) { x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 1.4 * u; x.beginPath(); for (const p of cam) x.lineTo(this.px(p[0]), this.px(p[1])); x.closePath(); x.stroke(); }
    this.pings = this.pings.filter((p) => now - p.t < 3200); for (const p of this.pings) { const a = this.px(map.grid.x[p.hex]), b = this.px(map.grid.z[p.hex]); for (let k = 0; k < 3; k++) { const t = ((now - p.t) / 900 + k / 3) % 1; x.strokeStyle = p.color; x.globalAlpha = 1 - t; x.lineWidth = 2 * u; x.beginPath(); x.arc(a, b, (3 + t * 15) * u, 0, 7); x.stroke(); } x.globalAlpha = 1; }
    if (this.aim) { const a = this.px(this.aim[0]), b = this.px(this.aim[1]); x.strokeStyle = '#FACC15'; x.lineWidth = 1.1 * u; x.beginPath(); x.moveTo(a, 0); x.lineTo(a, S); x.moveTo(0, b); x.lineTo(S, b); x.moveTo(a + 7 * u, b); x.arc(a, b, 7 * u, 0, 7); x.stroke(); } // reaches past the fingertip
  }
  dispose() { this.ab.abort(); clearTimeout(this.lp); }
}
