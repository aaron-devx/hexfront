// What skinned units and buildings leave in the air: muzzle flashes, shots, trails, hits, arrivals and falls, one family per style.
// Works on the ordinary particle system, so it costs what ordinary effects cost, and only the player's own skins use it.
import { CELL } from './Batches.js';
import { K } from './ParticleAndBeamFX.js';
import { callOf } from './SkinSounds.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import * as THREE from '../vendor/three.js';
const C = new THREE.Color(), rgb = (h) => { C.set(h); return [C.r, C.g, C.b]; }, rnd = (a, b) => a + Math.random() * (b - a), pick = (L) => L[Math.floor(Math.random() * L.length)], TAU = Math.PI * 2;
const PARTY = ['#FF4D6D', '#FFD84D', '#4DE1FF', '#8DFF6B', '#C77BFF', '#FFFFFF'].map(rgb), SWEET = ['#FF7EB6', '#7DE8D0', '#FFD84D', '#9EC5FF', '#FFFFFF'].map(rgb);
// bit: what flies off a hit. c: its colours (default: the skin's glow). s size, g weight, up/out speed, spin turns, em how much it shines, smoke: colour of the cloud
const LOOK = {
  neon: { bit: 'sq', s: 0.5, g: 6, up: 9, out: 9, em: 1, smoke: null }, storm: { bit: 'spark', s: 0.7, g: 0, up: 9, out: 13, em: 1, smoke: '#5B6B8F' }, lava: { bit: 'blob', s: 0.75, g: 24, up: 13, out: 7, em: 0.9, smoke: '#241815', c: ['#FF6A1A', '#FFC23D', '#E23A0E'] }, spirit: { bit: 'wisp', s: 1.1, g: -5, up: 4, out: 3, em: 0.8, smoke: '#7BE0C0' },
  abyss: { bit: 'bubble', s: 0.7, g: -3, up: 6, out: 6, em: 0.5, smoke: '#0E3F5C' }, sakura: { bit: 'petal', s: 0.62, g: 3, up: 6, out: 6, em: 0.35, spin: 5, smoke: '#FFE3EC', c: ['#FF9EC4', '#FFC9DD', '#FF6FA8'] }, void: { bit: 'feather', s: 0.95, g: 2, up: 5, out: 6, em: 0.15, spin: 4, smoke: '#2A1746', c: ['#4B3785', '#8A5BE0', '#1F1436'] }, fire: { bit: 'flame', s: 1.1, g: -2, up: 7, out: 5, em: 0.9, smoke: '#2B2320' },
  stone: { bit: 'blob', s: 0.5, g: 30, up: 12, out: 9, em: 0, smoke: '#B9A48A', c: ['#8A8F98', '#6B6258', '#C9B79A'] }, ice: { bit: 'flake', s: 0.7, g: 5, up: 7, out: 8, em: 0.6, spin: 3, smoke: '#E6F6FF', c: ['#FFFFFF', '#BDEBFF', '#8FD8FF'] }, fireworks: { bit: 'spark4', s: 0.75, g: 9, up: 12, out: 11, em: 1, smoke: '#6B5A78' }, water: { bit: 'drop', s: 0.6, g: 24, up: 14, out: 7, em: 0.2, smoke: '#D8F3FF', c: ['#FFFFFF', '#9BE4FF'] },
  bluefire: { bit: 'flame', s: 1.05, g: -3, up: 7, out: 5, em: 1, smoke: '#24345C' }, holy: { bit: 'spark4', s: 0.7, g: -4, up: 5, out: 4, em: 1, smoke: '#FFF3C9', c: ['#FFFFFF', '#FFE27A'] }, toxic: { bit: 'bubble', s: 0.6, g: 6, up: 8, out: 6, em: 0.5, smoke: '#4E7A2A' }, gold: { bit: 'spark4', s: 0.7, g: 10, up: 11, out: 7, em: 0.9, smoke: '#C9A24A', c: ['#FFE39A', '#FFD24A', '#FFFFFF'] },
  bubbles: { bit: 'bubble', s: 0.9, g: -4, up: 5, out: 6, em: 0.3, smoke: null, c: ['#FFFFFF', '#BDEBFF', '#FFE94D'] }, candy: { bit: 'dot', s: 0.6, g: 16, up: 12, out: 8, em: 0.2, smoke: '#FFD9E8' }, steam: { bit: 'spark', s: 0.45, g: 26, up: 12, out: 8, em: 0.9, smoke: '#F3F1EC', c: ['#FFCB6B', '#FFE9B8'] }, leaf: { bit: 'leaf', s: 0.65, g: 3, up: 7, out: 6, em: 0.05, spin: 4, smoke: '#CBE8A0', c: ['#8CC152', '#5E9A35', '#E0D25A'] },
};
const SHAPE = { sq: CELL.shard, spark: CELL.spark, blob: CELL.puff, wisp: CELL.soft, bubble: CELL.bubble, petal: CELL.petal, feather: CELL.feather, flame: CELL.flame, flake: CELL.flake, spark4: CELL.twinkle, drop: CELL.puff, dot: CELL.disc, leaf: CELL.leaf };
const FLAMES = { fire: ['#FFF0A0', '#FF9A1F', '#D8260F'], bluefire: ['#E6F7FF', '#4FA8FF', '#2436C8'], lava: ['#FFE08A', '#FF6A1A', '#8E1B0A'] };
const looks = new Map();
export const lookOf = (sk) => { let L = looks.get(sk.id); if (!L) { const b = LOOK[sk.style], g = rgb(sk.glow); L = { ...b, id: sk.id, style: sk.style, glow: g, pale: g.map((v) => v + (1 - v) * 0.6), cols: sk.style === 'fireworks' ? PARTY : sk.style === 'candy' ? SWEET : b.c ? b.c.map(rgb) : [g, g.map((v) => v + (1 - v) * 0.5)], cloud: b.smoke && rgb(b.smoke), flames: FLAMES[sk.style]?.map(rgb), cell: SHAPE[b.bit] }; looks.set(sk.id, L); } return L; };

export class SkinFX {
  constructor(fx, er, audio) { this.fx = fx; this.er = er; this.audio = audio; this.last = {}; this.lead = new Map(); }
  of(e) { return e && e.owner === 0 ? this.er.skins[e.type] : undefined; }
  // The style's own sound over a quieter original; never more than a few a second, however fast the gun is
  sound(sk, k, p, v = 1, gap = 0.11) { const n = `sk_${sk.style}_${k}`, t = performance.now() / 1000; if (t - (this.last[n] || 0) < gap) return; this.last[n] = t; this.audio.play(n, p, v, sk.rate); }
  call(sk, p, v = 1) { const t = performance.now() / 1000; if (t - (this.last['c' + sk.id] || -9) < 3) return; this.last['c' + sk.id] = t; this.audio.play(callOf(sk), p, v, sk.rate); }
  bits(L, x, y, z, n, k = 1, dir = null) {
    const fx = this.fx; for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), o = L.out * k * rnd(0.3, 1), s = L.s * rnd(0.7, 1.3), fl = L.bit === 'flame', p = { x, y, z, vx: Math.cos(a) * o + (dir ? dir[0] : 0), vy: L.up * k * rnd(0.25, 1), vz: Math.sin(a) * o + (dir ? dir[1] : 0), life: rnd(0.6, 1.25), s0: s, s1: L.bit === 'petal' || L.bit === 'feather' || L.bit === 'leaf' ? s : s * 0.35, c0: pick(L.cols), a0: 1, a1: L.g > 8 ? 0.7 : 0, cell: L.cell, em: L.em, zo: 0.5, g: L.g, dr: L.spin ? 2.4 : 1.6, l: L.em > 0.6 ? 1 : 2, rot: rnd(0, 6), sp: L.spin ? rnd(-L.spin, L.spin) : 0 };
      p.c1 = p.c0; if (L.bit === 'spark') { p.st = 0.05; p.life *= 0.5; } if (fl) { p.fl = 1; p.k = s; p.ph = Math.floor(rnd(0, 16)); p.fc = L.flames; p.life *= 0.7; p.dr = 1.4; p.rot = 0; } if (L.bit === 'wisp') { p.s1 = s * 2; p.a0 = 0.7; } fx.add(p);
    }
  }
  cloud(L, x, y, z, n, s = 1, life = 0.9) { if (L.cloud) this.fx.puff(x, y, z, n, L.cloud, s, 2.4, life, 2.4); }
  glowAt(x, y, z, L, s, life = 0.18) { this.fx.add({ x, y, z, vx: 0, vy: 0, vz: 0, life, s0: s, s1: s * 1.7, c0: K.white, c1: L.glow, a0: 1, a1: 0, cell: CELL.flare, em: 1, zo: 0.7, g: 0, dr: 0, l: 1 }); }
  bolt(a, b, c, w = 0.5, life = 0.22) { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3)); let p = a; for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : 1.5, q = [a[0] + (b[0] - a[0]) * t + rnd(-j, j), a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + rnd(-j, j)]; this.fx.beam(p, q, w * 2.6, c, 0.5, life, 1, 1); this.fx.beam(p, q, w * 0.6, K.white, 1, life, 1, 0.2); p = q; } }

  // ---- firing ----
  muzzle(sk, p, s = 1) { const L = lookOf(sk), fx = this.fx; fx.muzzle(p, null, s * 1.1, L.pale); this.glowAt(p[0], p[1], p[2], L, 1.5 * s, 0.09); if (Math.random() < 0.6) this.bits(L, p[0], p[1], p[2], s > 1.4 ? 5 : 1, 0.35); }
  bullet(sk, a, b, w) { const L = lookOf(sk); if (sk.style === 'storm' || sk.id === 'watching_eye') this.bolt(a, b, L.glow, 0.22, 0.12); else this.fx.tracer(a, b, w * 1.7, L.pale); }
  nick(sk, p) { const L = lookOf(sk); this.glowAt(p[0], p[1], p[2], L, 0.9, 0.1); this.bits(L, p[0], p[1], p[2], 2, 0.45); }
  flame(sk, a, b) { const L = lookOf(sk), f = L.flames || [K.white, L.glow, L.glow]; this.fx.flame(a, b, f[0], f[1]); if (Math.random() < 0.5) this.bits(L, b[0], b[1] - 0.5, b[2], 1, 0.3); }
  // ---- in flight. true: the ball of light takes the place of the shell ----
  shot(sk, s, dt) {
    const L = lookOf(sk), fx = this.fx, ball = /_cannon$|mortar|howitzer|^bomb/.test(s.pc), big = /siege|aa_|bomb|howitzer/.test(s.pc) ? 1.5 : 1; if (!dt) return ball;
    fx.add({ x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, life: 0.05, s0: (ball ? 2.3 : 1.5) * big, s1: 1.6 * big, c0: K.white, c1: L.glow, a0: 1, a1: 1, cell: CELL.flare, em: 1, zo: 0.5, g: 0, dr: 0, l: 1 }); if (ball) fx.add({ x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, life: 0.05, s0: 1.1 * big, s1: 1.1 * big, c0: L.glow, c1: L.glow, a0: 1, a1: 1, cell: CELL.puff, em: 1, zo: 0.4, g: 0, dr: 0, l: 1, rot: rnd(0, 6) });
    const e = fx.em(s, 'sk'); e.a += dt * 26; while (e.a > 1) { e.a--; const r = Math.random(), x = s.x - (s.vx || 0) * r * dt, z = s.z - (s.vz || 0) * r * dt; fx.add({ x, y: s.y, z, vx: rnd(-0.4, 0.4), vy: rnd(0, 0.6), vz: rnd(-0.4, 0.4), life: 0.6, s0: 0.9 * big, s1: 0.15, c0: L.pale, c1: L.glow, a0: 0.85, a1: 0, cell: CELL.soft, em: 0.9, zo: 0.3, g: 0, dr: 1, l: 1 }); if (r < 0.4) this.bits(L, x, s.y, z, 1, 0.2); }
    return ball;
  }
  // ---- landing ----
  hit(sk, x, y, z, R = 3, water = false) {
    const L = lookOf(sk), fx = this.fx, S = sk.style, g = Math.max(-1.4, y - 1.2), k = Math.min(1.7, 0.7 + R / 9); fx.sphere(x, y, z, R * 0.9, 0.2, L.glow); this.glowAt(x, y, z, L, R * 1.1, 0.24); fx.decal(x, g, z, R * 0.5, R * 3.4, L.glow, 0.95, 0.45, CELL.ring, 0.9); if (!water) fx.decal(x, g - 0.05, z, R * 1.2, R * 1.3, K.soot, 0.45, 9, CELL.scorch, 0, rnd(0, 6)); this.bits(L, x, y, z, Math.round(8 + R * 1.6), k); this.cloud(L, x, y, z, 5 + Math.round(R * 0.5), 0.9 + R * 0.09);
    if (S === 'storm') this.bolt([x + rnd(-5, 5), y + 34, z + rnd(-5, 5)], [x, g, z], L.glow, 0.45 + R * 0.05, 0.3); else if (S === 'neon') { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; fx.beam([x, g + 0.4, z], [x + Math.cos(a) * R * 2, g + 0.4, z + Math.sin(a) * R * 2], 0.35, L.glow, 1, 0.3, 1, 0.5); } fx.decal(x, g + 0.05, z, R * 2.6, R * 2.6, L.glow, 0.8, 0.7, CELL.hexring, 1); }
    else if (S === 'lava') { fx.decal(x, g + 0.03, z, R * 1.3, R * 1.7, L.glow, 0.85, 3.6, CELL.scorch, 0.85, rnd(0, 6)); fx.shards(x, y, z, 6, 0.8); } else if (S === 'toxic') fx.decal(x, g + 0.03, z, R * 1.2, R * 1.9, L.glow, 0.6, 3.6, CELL.scorch, 0.35, rnd(0, 6)); else if (S === 'ice') { fx.decal(x, g + 0.03, z, R * 0.8, R * 2, L.pale, 0.7, 3, CELL.scorch, 0.2, rnd(0, 6)); for (let i = 0; i < 7; i++) { const a = rnd(0, TAU); fx.add({ x: x + Math.cos(a) * R * 0.5, y: g + 0.7, z: z + Math.sin(a) * R * 0.5, vx: 0, vy: 0.3, vz: 0, life: 1.1, s0: 0.3, s1: 1.7, c0: K.white, c1: L.glow, a0: 1, a1: 0.2, cell: CELL.shard, em: 0.6, zo: 0.3, g: 0, dr: 2, l: 2, rot: rnd(-0.5, 0.5) }); } }
    else if (S === 'void') { for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), d = R * rnd(1.2, 2); fx.add({ x: x + Math.cos(a) * d, y: y + rnd(-0.5, 2), z: z + Math.sin(a) * d, vx: -Math.cos(a) * d * 3.4, vy: 0, vz: -Math.sin(a) * d * 3.4, life: 0.3, s0: 0.9, s1: 0.2, c0: L.glow, c1: L.pale, a0: 1, a1: 0.6, cell: CELL.soft, em: 1, zo: 0.4, g: 0, dr: 0, l: 1 }); } } else if (S === 'holy') this.pillar(L, x, g, z, 1.1 + R * 0.15); else if (S === 'gold' && R > 2) fx.coins(x, y + 1, z, 1);
    else if (S === 'fireworks') for (let j = 0; j < 2; j++) { const c = pick(PARTY), n = 16, h = y + 4 + j * 3, ox = rnd(-2, 2), oz = rnd(-2, 2); for (let i = 0; i < n; i++) { const a = i / n * TAU, e = rnd(-1, 1); fx.add({ x: x + ox, y: h, z: z + oz, vx: Math.cos(a) * Math.cos(e) * 10, vy: Math.sin(e) * 10, vz: Math.sin(a) * Math.cos(e) * 10, life: 0.95, s0: 0.75, s1: 0.2, c0: K.white, c1: c, a0: 1, a1: 0.2, cell: CELL.twinkle, em: 1, zo: 0.6, g: 5, dr: 1.6, l: 1, rot: rnd(0, 6), delay: 0.05 + j * 0.16 }); } }
    else if (S === 'spirit' || S === 'abyss') fx.decal(x, g + 0.04, z, R * 2.4, R * 0.6, L.glow, 0.8, 0.8, CELL.ring, 0.9); if (water && S !== 'lava') fx.splashRing(x, -1.5, z, 8);
  }
  pillar(L, x, y, z, w = 2, h = 26, life = 0.5) { this.fx.beam([x, y, z], [x, y + h, z], w * 2, L.glow, 0.5, life, 0.9, 1); this.fx.beam([x, y, z], [x, y + h, z], w * 0.6, K.white, 0.9, life * 0.8, 1, 0.6); }
  // ---- arriving and falling ----
  arrive(sk, x, y, z, R = 2.5) { const L = lookOf(sk), my = sk.tier === 'mythic'; if (sk.style === 'storm') this.bolt([x, y + 36, z], [x, y, z], L.glow, 0.6, 0.4); else this.pillar(L, x, y, z, R * (my ? 0.75 : 0.45), my ? 34 : 18, my ? 0.9 : 0.55); this.fx.decal(x, y, z, R * 0.6, R * 4, L.glow, 0.95, 0.7, CELL.ring, 1); if (my) this.fx.decal(x, y + 0.04, z, R * 3.4, R * 3.4, L.glow, 0.9, 1.3, CELL.hexring, 1, 0, 0.8); this.bits(L, x, y + 0.6, z, my ? 26 : 14, 1); this.call(sk, [x, z], 0.9); }
  fall(sk, x, y, z, R = 2.5) { const L = lookOf(sk); this.hit(sk, x, y + 1.2, z, R); this.bits(L, x, y + 1, z, 14, 1.2); this.sound(sk, 'h', [x, z], 1); }
  // A building with a skin greets what it makes: the dragon on the pad roars and breathes fire
  made(b, sk, p) {
    const L = lookOf(sk), y = b.y + Math.min(6, this.er.height(b.type) * 0.7); if (sk.id === 'red_dragon') { const a = Math.atan2(p[0] - b.x, p[1] - b.z), h = [b.x + Math.sin(a) * 1.5, y + 2, b.z + Math.cos(a) * 1.5], t = [b.x + Math.sin(a) * 12, b.y + 9, b.z + Math.cos(a) * 12]; for (let i = 0; i < 7; i++) setTimeout(() => this.fx.flame(h, t, L.flames[0], L.flames[1]), i * 90); this.call(sk, [b.x, b.z], 1); return; }
    this.fx.decal(b.x, b.y, b.z, 5, 14, L.glow, 0.9, 0.8, CELL.hexring, 1); this.bits(L, b.x, y, b.z, 14, 0.9); if (sk.tier !== 'uncommon') this.call(sk, [b.x, b.z], 0.6); else this.sound(sk, 'c', [b.x, b.z], 0.5, 1);
  }
  // ---- every frame, for each skinned thing in view: what it leaves behind and what it gives off standing still ----
  live(e, sk, dt, now) {
    const fx = this.fx, L = lookOf(sk), r = e._r, unit = e.kind === 'u', moving = unit && r?.speed > 1; if (!unit && !e.done) return;
    if (sk.trail === 'ribbon') this.ribbon(e, L, r, moving, now);
    else if (sk.trail && moving && dt) { const s = fx.em(e, 'st'), air = e.domain === 'air', y = e.ry + (air ? 0 : 0.5); s.a += dt * 13; while (s.a > 1) { s.a--; const bx = e.rx - Math.sin(r.yaw) * (air ? 3 : 0.9) + rnd(-0.5, 0.5), bz = e.rz - Math.cos(r.yaw) * (air ? 3 : 0.9) + rnd(-0.5, 0.5), t = sk.trail; if (t === 'glow') fx.add({ x: bx, y, z: bz, vx: 0, vy: 0.4, vz: 0, life: 0.9, s0: 1.3, s1: 0.2, c0: L.glow, c1: L.glow, a0: 0.55, a1: 0, cell: CELL.soft, em: 0.9, zo: 0.2, g: 0, dr: 1, l: 1 }); else if (t === 'smoke') fx.puff(bx, y, bz, 1, L.cloud || K.s1, 0.7, 0.9, 0.8, 0.4); else if (t === 'embers') this.bits(L, bx, y, bz, 1, 0.3); else if (Math.random() < 0.4) this.bits(L, bx, y + 0.6, bz, 1, 0.25); } }
    if (!dt) return; if (sk.tier === 'mythic' && unit && !moving) { const s = fx.em(e, 'si'); s.a += dt * 1.8; while (s.a > 1) { s.a--; const a = rnd(0, TAU); fx.add({ x: e.rx + Math.cos(a) * 1.3, y: e.ry + 0.3, z: e.rz + Math.sin(a) * 1.3, vx: 0, vy: rnd(1.2, 2.2), vz: 0, life: 1.1, s0: 0.45, s1: 0.1, c0: L.pale, c1: L.glow, a0: 0.9, a1: 0, cell: CELL.twinkle, em: 1, zo: 0.4, g: 0, dr: 0.4, l: 1, rot: rnd(0, 6) }); } }
    if (!unit && sk.idle) this.idle(e, sk, L, dt, now);
  }
  idle(e, sk, L, dt, now) {
    const fx = this.fx, s = fx.em(e, 'si'), H = Math.min(8, this.er.height(e.type)), k = sk.idle, rate = { embers: 5, stars: 2.4, drip: 3, void: 5, sparks: 2, bubbles: 3, snow: 4, petals: 2.2, glint: 2.4, steam: 3 }[k] || 2; s.a += dt * rate; while (s.a > 1) {
      s.a--; const a = rnd(0, TAU), d = rnd(0.6, 3.6), x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d, add = (o) => fx.add({ x, y: e.y + H * rnd(0.3, 0.9), z, vx: 0, vy: 0, vz: 0, life: 1.6, s0: 0.5, s1: 0.2, c0: L.pale, c1: L.glow, a0: 1, a1: 0, cell: CELL.twinkle, em: 1, zo: 0.4, g: 0, dr: 0.3, l: 1, rot: rnd(0, 6), ...o });
      if (k === 'embers') add({ vy: rnd(1.6, 3.2), vx: rnd(-0.5, 0.5), s0: 0.38, cell: CELL.soft, c0: pick(L.cols) }); else if (k === 'stars' || k === 'glint') add({ vy: k === 'glint' ? 0 : 0.8, s0: 0.1, s1: 0.95, life: 0.7, a1: 0 }); else if (k === 'drip') add({ cell: CELL.soft, g: 9, s0: 0.45, s1: 0.3, life: 0.8 }); else if (k === 'void') add({ y: e.y + 0.6, vx: -Math.cos(a) * 1.3, vz: -Math.sin(a) * 1.3, vy: 3.2, cell: CELL.soft, s0: 0.9, s1: 0.1 });
      else if (k === 'sparks') { const p = [e.x + rnd(-1.5, 1.5), e.y + H * 0.8, e.z + rnd(-1.5, 1.5)]; this.bolt(p, [p[0] + rnd(-3, 3), p[1] - rnd(1, 4), p[2] + rnd(-3, 3)], L.glow, 0.13, 0.13); } else if (k === 'bubbles') add({ cell: CELL.bubble, vy: rnd(0.8, 1.6), s0: 0.3, s1: 0.6, em: 0.3, l: 2 }); else if (k === 'snow' || k === 'petals') add({ y: e.y + H + 2, vy: -1.4, vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), life: 2.6, cell: k === 'snow' ? CELL.flake : CELL.petal, s0: 0.5, s1: 0.5, c0: pick(L.cols), c1: pick(L.cols), em: 0.3, l: 2, sp: rnd(-2, 2), dr: 0 }); else if (k === 'steam') fx.puff(e.x + rnd(-1, 1), e.y + H * 0.85, e.z + rnd(-1, 1), 1, L.cloud, 0.8, 2.2, 1.3, 0.5);
    } void now;
  }
  // The light wall behind the Neon Cycle: it stands where the rider was and fades from the far end
  ribbon(e, L, r, moving, now) {
    let T = this.lead.get(e.id); if (!T) this.lead.set(e.id, T = { p: [], seen: now }); T.seen = now; const p = T.p, x = r.x - Math.sin(r.yaw) * 1.2, z = r.z - Math.cos(r.yaw) * 1.2, q = p[p.length - 1]; if (moving && (!q || Math.hypot(x - q[0], z - q[2]) > 0.8)) p.push([x, r.y, z, now]); while (p.length && now - p[0][3] > 2.4) p.shift(); const ln = this.fx.lines; let a = null;
    for (const b of [...p, ...(moving ? [[x, r.y, z, now]] : [])]) { if (a && Math.hypot(b[0] - a[0], b[2] - a[2]) < 9) { const k = Math.max(0, 1 - (now - b[3]) / 2.4); for (let i = 0; i < 6; i++) ln.seg(a[0], a[1] + 0.2 + i * 0.23, a[2], b[0], b[1] + 0.2 + i * 0.23, b[2], i === 5 ? 0.2 : 0.27, ...(i === 5 ? L.pale : L.glow), (i === 5 ? 1 : 0.42) * k, { em: 1, soft: 0.2 }); } a = b; }
    if (this.lead.size > 40) for (const [id, t] of this.lead) if (now - t.seen > 5) this.lead.delete(id);
  }
  // Which skinned building made this unit?
  maker(sim, u) { let best = null, bd = 400; for (const s of sim.players[0].structs) { if (!s.done || !this.er.skins[s.type] || !STRUCTURES[s.type].produces?.includes(u.type)) continue; const d = (s.x - u.x) ** 2 + (s.z - u.z) ** 2; if (d < bd) { bd = d; best = s; } } return best; }
}
