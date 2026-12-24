// "You are in a fight, and it is over there": damage events are grouped into hot spots that cool down in a few seconds.
// The hottest ones drive a faint red screen edge, a chip at the top, small edge markers that point at fights
// outside the view, and red pulses on the minimap.
import { icon } from './Icons.js';
import { KEY } from './Keymap.js';
import { view, rect } from './View.js';
const NEAR = 34, COOL = 1.5, GONE = 5, KEEP = 12; // merge radius in world units, cooling time constant, seconds until hidden, seconds Space still remembers it
const SIDE = [['r', 1, 0], ['l', -1, 0], ['b', 0, 1], ['t', 0, -1]];
// Panels the edge markers step around
const BLOCKS = '#teams,#menuBtn,#bank,#combat,#log,#bl,#prompt,#sel,#orders,#team,#build,#buildBtn', PHONE = ',#mapBtn,#spec,#tools button,#allyBtn,#act button';
const NONE = { l: 0, r: 0, t: 0, b: 0 };
const level = (s) => (s.incoming ? (s.own ? (s.kind === 'core' ? 1 : s.kind === 's' ? 0.72 : 0.5) : 0.34) : 0.16);

export class CombatAlert {
  constructor(game) {
    this.g = game; this.spots = []; this.t = 0; this.slow = 0; this.next = 0; this.rects = []; this.marks = []; const hud = document.getElementById('hud'), fl = document.getElementById('float');
    this.vig = document.createElement('div'); this.vig.id = 'vig'; this.vig.innerHTML = `<i class="all"></i>${SIDE.map(([k]) => `<i class="${k}"></i>`).join('')}`; hud.prepend(this.vig); this.chip = hud.querySelector('#combat'); this.map = hud.querySelector('#mapwrap');
    if (this.chip) this.chip.onclick = () => this.go(this.top);
    for (let i = 0; i < 3; i++) { const el = document.createElement('button'); el.className = 'mark'; el.hidden = true; el.tabIndex = -1; el.innerHTML = '<i class="arr"></i><span></span>'; el.onclick = () => this.go(this.marks[i].spot); fl.append(el); this.marks.push({ el, arr: el.firstChild, txt: el.lastChild, spot: null, x: -1 }); }
  }
  // One damage event. A spot remembers the most important thing being hurt there.
  hit({ x, z, hex, kind, name, amt = 0, incoming, own }) {
    let s = null, bd = NEAR; for (const q of this.spots) { if (q.incoming !== incoming || q.own !== own) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; s = q; } } const now = this.t;
    if (!s) { s = { x, z, hex, kind, name, incoming, own, i: 0, at: now, born: now, rankAt: now }; this.spots.push(s); if (this.spots.length > 14) this.spots.sort((a, b) => b.at - a.at).length = 14; }
    s.i = Math.min(1, Math.max(s.i, 0.22) + Math.min(0.4, amt / 420)); s.at = now; const k = 0.12; s.x += (x - s.x) * k; s.z += (z - s.z) * k; s.hex = hex; const R = { core: 3, s: 2, u: 1 }; if (R[kind] >= R[s.kind] || now - s.rankAt > 3) { s.kind = kind; s.name = name; s.rankAt = now; }
  }
  heat(s) { return s.i * level(s); }
  live() { return this.spots.filter((s) => this.t - s.at < GONE && s.i > 0.05).sort((a, b) => this.heat(b) - this.heat(a)); }
  focus() { let b = null, bs = 0; for (const s of this.spots) { const w = (0.2 + s.i) * level(s) * (1 - (this.t - s.at) / KEEP); if (w > bs) { bs = w; b = s; } } return b ? [b.x, b.z] : null; }
  go(s) { if (!s) return; this.g.audio.play('click'); this.g.cam.jump(s.x, s.z); }
  // Words: what is being hit, and whose ground it is on
  place(s) { const { sim } = this.g, G = sim.map.grid, h = G.atWorld(s.x, s.z); let b = null, bd = 8.5; if (h >= 0) for (const p of sim.players) { if (p.coreless) continue; const d = G.dist(p.core.hex, h); if (d < bd) { bd = d; b = p; } } return !b ? 'mid-map' : b.idx === 0 ? 'your base' : `${b.slot}\u2019s base`; }
  what(s) { if (!s.incoming) return this.place(s) === 'your base' ? 'Your army is fighting back' : 'Your army is attacking'; if (s.kind === 'core') return s.own ? 'Your Core is under attack' : `${s.name.replace("'", '\u2019')} is under attack`; return s.kind === 's' ? `${s.name} under attack` : 'Your units are under fire'; }
  short(s) { if (!s.incoming) return 'Your attack'; if (s.kind === 'core') return s.own ? 'Your Core' : s.name.replace("'", '\u2019'); return s.kind === 's' ? `${s.name} hit` : 'Units under fire'; }
  update(dt) {
    this.t += dt; const { g } = this, T = this.t; for (const s of this.spots) if (T - s.at > 0.35) s.i *= Math.exp(-dt / COOL); if (this.spots.length && T - this.spots[0].at > KEEP) this.spots = this.spots.filter((s) => T - s.at < KEEP);
    const L = g.sim.over || !g.sim.players[0].alive ? [] : this.live(); this.next -= dt; const tick = this.next <= 0; if (tick) this.next = 0.12; // text and opacity at most 8 times a second
    if (!L.length && !this.on) return; const off = []; let dx = 0, dy = 0;
    for (const s of L) { const d = this.dir(s); s.off = !d.seen; s.d = d; if (s.off && !off.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 60)) off.push(s); } // both sides of one fight share a marker
    if (tick) this.paint(L, off); this.markers(off);
  }
  // Direction from the middle of the view to a spot, and whether it is on screen
  dir(s) {
    const { cam, input, sim } = this.g, m = sim.map, h = m.grid.atWorld(s.x, s.z), p = input.screen(s.x, h >= 0 ? Math.max(0, m.surf[h]) : 0, s.z), W = view.w, H = view.h, seen = p[2] < 1 && p[0] > 24 && p[0] < W - 24 && p[1] > 24 && p[1] < H - 24; if (seen) return { seen, x: 0, y: 0, sx: p[0], sy: p[1] };
    const c = Math.cos(cam.yaw), n = Math.sin(cam.yaw), wx = s.x - cam.t.x, wz = s.z - cam.t.z; let x = wx * c - wz * n, y = (wx * n + wz * c) * 0.8; const l = Math.hypot(x, y) || 1; return { seen: false, x: x / l, y: y / l };
  }
  paint(L, off) {
    const top = L[0] || null; this.top = top; this.on = !!top; const H = top ? this.heat(top) : 0, st = (el, v) => { v = v < 0.01 ? '0' : v.toFixed(2); if (el._v !== v) { el._v = v; el.style.opacity = v; } };
    const own = L.filter((s) => s.incoming), h = own.length ? this.heat(own[0]) : 0; st(this.vig.children[0], Math.min(0.62, 0.1 * (H > 0.02) + h * 0.62)); SIDE.forEach(([, a, b], i) => { let v = 0; for (const s of off) if (s.incoming) v = Math.max(v, this.heat(s) * Math.max(0, s.d.x * a + s.d.y * b)); st(this.vig.children[i + 1], Math.min(0.62, v * 0.9)); });
    if (this.map) { this.map.classList.toggle('hot', h > 0.08); this.map.style.setProperty('--h', Math.min(1, 0.25 + h).toFixed(2)); } this.g.mini.heat = L.slice(0, 4).map((s) => [s.x, s.z, Math.min(1, 0.35 + s.i * 0.65), s.incoming]);
    const c = this.chip; if (!c) return; if (!top) { if (!c.hidden) { c.hidden = true; c._s = ''; } return; } const seen = top.d.seen, a = this.what(top), b = this.place(top), sig = a + b + seen + top.incoming + view.phone + view.touch; if (c._s === sig || (c._s && this.t - (c._t || 0) < 0.6)) return; c._s = sig; c._t = this.t; c.hidden = false; this.slow = -9; c.className = top.incoming ? '' : 'mine'; c.textContent = '';
    const el = (t, x) => { const e = document.createElement(t); e.textContent = x; c.append(e); return e; }; c.insertAdjacentHTML('beforeend', icon(top.incoming ? (top.kind === 'u' ? 'infantry' : 'defend') : 'attack')); el('b', a); el('span', a.includes('Core') ? '' : b === 'mid-map' ? 'mid-map' : 'at ' + b); if (seen) return; if (view.phone) c.insertAdjacentHTML('beforeend', icon('chevron').replace('class="i"', 'class="i to"')); else if (view.touch) el('small', 'Tap to go there'); else { el('kbd', KEY.alert); el('small', 'to go there'); }
  }
  markers(off) {
    const W = view.w, H = view.h, { l: il, r: ir, t: it, b: ib } = view.phone ? view.inset : NONE; if (off.length && this.t - this.slow > 0.5) { this.slow = this.t; this.rects = [...document.querySelectorAll(BLOCKS + (view.phone ? PHONE : ''))].filter((e) => !view.phone || e.id !== 'log' || e.classList.contains('show')).map(rect).filter((r) => r.width); }
    const used = []; for (let i = 0; i < 3; i++) {
      const m = this.marks[i], s = off[i]; if (!s) { if (m.spot) { m.spot = null; m.el.hidden = true; m.k = ''; } continue; } const t = this.short(s), k = t + s.kind + s.incoming; if (m.k !== k) { m.k = k; m.txt.innerHTML = icon(s.incoming ? (s.kind === 'core' ? 'core' : s.kind === 's' ? 'structure' : 'infantry') : 'attack'); m.txt.append(t); m.el.className = 'mark' + (s.incoming ? '' : ' mine'); m.el.hidden = false; m.w = m.el.offsetWidth / 2 + 16; m.h = m.el.offsetHeight / 2 + 16; } m.spot = s;
      // start on the screen edge along the direction, then step around any panel (or earlier marker) in the way, by the shortest route
      const hw = (W - il - ir) / 2, hh = (H - it - ib) / 2, cx = il + hw, cy = it + hh, { x, y } = s.d, R = Math.min(x ? (hw - m.w) / Math.abs(x) : 1e9, y ? (hh - m.h) / Math.abs(y) : 1e9); let px = cx + x * R, py = cy + y * R; const tight = view.phone ? 12 : 4, w = m.w - tight, h = m.h - tight;
      if (view.phone) { // crowded edges: come inwards along the same direction until there is room
        const hit = (q) => px + w > q.left && px - w < q.right && py + h > q.top && py - h < q.bottom; let k = 1; for (; k > 0.2; k -= 0.04) { px = cx + x * R * k; py = cy + y * R * k; if (!this.rects.some(hit) && !used.some(hit)) break; } if (k <= 0.2) px = -999;
      } else for (let n = 0; n < 6; n++) { const r = this.rects.find((q) => px + w > q.left && px - w < q.right && py + h > q.top && py - h < q.bottom) || used.find((q) => px + w > q.left && px - w < q.right && py + h > q.top && py - h < q.bottom); if (!r) break; let b = null, bd = 1e9; for (const [a, c] of [[r.left - w - 1, py], [r.right + w + 1, py], [px, r.top - h - 1], [px, r.bottom + h + 1]]) { if (a < il + m.w - 1 || a > W - ir - m.w + 1 || c < it + m.h - 1 || c > H - ib - m.h + 1) continue; const d = Math.hypot(a - px, c - py); if (d < bd) { bd = d; b = [a, c]; } } if (!b) break; [px, py] = b; if (n === 5) px = -999; }
      used.push({ left: px - m.w + 14, right: px + m.w - 14, top: py - m.h + 14, bottom: py + m.h - 14 });
      m.el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%)`; m.arr.style.transform = `rotate(${Math.atan2(y, x).toFixed(2)}rad) translateX(${(Math.min(Math.abs(x) > 0.01 ? (m.w - 12) / Math.abs(x) : 1e9, Math.abs(y) > 0.01 ? (m.h - 12) / Math.abs(y) : 1e9)).toFixed(1)}px)`;
    }
  }
  destroy() { this.vig.remove(); for (const m of this.marks) m.el.remove(); if (this.map) this.map.classList.remove('hot'); }
}
