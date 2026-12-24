// Shapes the skins are made of: bent tubes for dragons and tentacles, wings, horns, crystals, heads. Built on the small modelling kit.
import * as THREE from '../vendor/three.js';
import { Kit, GLOW } from './ModelKit.js';
const V = (a) => new THREE.Vector3(...a), PI = Math.PI, H = PI / 2;
// Another kit's shape, moved, turned and scaled into this one
export function place(k, f, o = {}) {
  const s = new Kit(); f(s); const M = new THREE.Matrix4().compose(V([o.x || 0, o.y || 0, o.z || 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), V([(o.s || 1) * (o.mx ? -1 : 1), o.s || 1, o.s || 1])), v = new THREE.Vector3(), n = s.p.length / 3;
  for (let i = 0; i < n; i++) { const q = o.mx ? i - (i % 3) + 2 - (i % 3) : i; v.set(s.p[q * 3], s.p[q * 3 + 1], s.p[q * 3 + 2]).applyMatrix4(M); k.p.push(v.x, v.y, v.z); k.c.push(s.c[q * 3], s.c[q * 3 + 1], s.c[q * 3 + 2]); k.m.push(s.m[q]); k.u.push(s.u[q]); } return k;
}
// A flat shape seen from both sides
export const plate = (k, P, col, m = 0) => { for (let i = 1; i < P.length - 1; i++) { k.tri(P[0], P[i], P[i + 1], col, m); k.tri(P[0], P[i + 1], P[i], col, m); } return k; };
// A tube through the points, r thick at each. belly: another colour underneath
export function tube(k, P, r, n, col, { m = 0, belly = null, flat = 1 } = {}) {
  const R = (i) => (Array.isArray(r) ? r[Math.min(i, r.length - 1)] : r), rings = P.map((p, i) => { const a = V(P[Math.max(0, i - 1)]), b = V(P[Math.min(P.length - 1, i + 1)]), t = b.sub(a).normalize(), up = Math.abs(t.y) > 0.95 ? V([0, 0, 1]) : V([0, 1, 0]), s = new THREE.Vector3().crossVectors(up, t).normalize(), u = new THREE.Vector3().crossVectors(t, s); return [...Array(n)].map((_, j) => { const q = (j + 0.5) / n * PI * 2, c = Math.cos(q) * R(i), d = Math.sin(q) * R(i) * flat; return [p[0] + s.x * c + u.x * d, p[1] + s.y * c + u.y * d, p[2] + s.z * c + u.z * d]; }); });
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const q = (j + 1) % n, low = belly && Math.sin((j + 1) / n * PI * 2) < -0.5; k.quad(rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j], low ? belly : col, low ? 0 : m); }
  for (let j = 1; j < n - 1; j++) { const a = rings[0], b = rings[P.length - 1]; k.tri(a[0], a[j + 1], a[j], col, m); k.tri(b[0], b[j], b[j + 1], col, m); } return k;
}
// Points on a smooth curve through the given ones
export const curve = (P, n) => new THREE.CatmullRomCurve3(P.map(V)).getPoints(n).map((p) => [p.x, p.y, p.z]);
export const taper = (n, a, b, bulge = 0) => [...Array(n + 1)].map((_, i) => { const t = i / n; return a + (b - a) * t + bulge * Math.sin(PI * t); });
export const horn = (k, x, y, z, dx, dy, dz, r, col, bend = 0.4, m = 0) => tube(k, [[x, y, z], [x + dx * 0.5, y + dy * (0.5 - bend * 0.4), z + dz * (0.5 + bend * 0.3)], [x + dx, y + dy, z + dz]], [r, r * 0.68, 0.01], 5, col, { m });
export const spikes = (k, P, h, r, col, step = 2, m = 0) => { for (let i = step; i < P.length - 1; i += step) k.cyl(r, 0, h * (1 - 0.5 * i / P.length), 4, col, { x: P[i][0], y: P[i][1], z: P[i][2], m }); return k; };
export const crystal = (k, x, y, z, h, r, col, o = {}) => place(k, (q) => { q.cyl(r * 0.6, r, h * 0.62, 5, col, { m: GLOW }); q.cyl(r, 0, h * 0.38, 5, o.tip || col, { y: h * 0.62, m: GLOW }); }, { x, y, z, rx: o.rx || 0, rz: o.rz || 0, ry: o.ry || 0 });
export const flame = (k, x, y, z, h, r, c0, c1) => { k.cyl(r, 0, h, 5, c0, { x, y, z, m: GLOW }); k.cyl(r * 0.55, 0, h * 0.7, 5, c1, { x: x + r * 0.2, y: y + h * 0.05, z: z + r * 0.75, m: GLOW }); };
export const gem = (k, x, y, z, r, col, sy = 1.4) => { k.cyl(r, 0, r * sy, 6, col, { x, y, z, m: GLOW }); k.cyl(0, r, r * sy * 0.8, 6, col, { x, y: y - r * sy * 0.8, z, m: GLOW }); };
export const star = (k, x, y, z, r, col, o = {}) => place(k, (q) => { const P = [...Array(10)].map((_, i) => { const a = i / 10 * PI * 2 + H, d = i % 2 ? r * 0.45 : r; return [Math.cos(a) * d, Math.sin(a) * d, 0]; }), f = [0, 0, r * 0.3], b = [0, 0, -r * 0.3]; for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; q.tri(P[i], P[j], f, col, GLOW); q.tri(P[j], P[i], b, col, GLOW); } }, { x, y, z, ...o });
// A wing to the side s (+1 or -1): three fingers with skin between them. feather: long blades instead
export function wing(k, s, o) {
  const { x = 0, y = 0, z = 0, span = 3, lift = 1, back = 2, bone, skin, m = 0, bm = 0, w = 0.1 } = o, R = [x * s, y, z], E = [(x + span * 0.42) * s, y + lift, z + back * 0.05], T = [(x + span) * s, y + lift * 0.45, z - back * 0.35], A = [(x + span * 0.74) * s, y + lift * 0.05, z - back], B = [(x + span * 0.4) * s, y, z - back * 1.02], C = [(x + span * 0.08) * s, y - lift * 0.05, z - back * 0.75], dip = (p, q, u) => [0, 1, 2].map((i) => (p[i] + q[i]) / 2 * (1 - u) + E[i] * u);
  plate(k, [E, T, dip(T, A, 0.24)], skin, m); plate(k, [E, dip(T, A, 0.24), A], skin, m); plate(k, [E, A, dip(A, B, 0.22)], skin, m); plate(k, [E, dip(A, B, 0.22), B], skin, m); plate(k, [E, B, dip(B, C, 0.2)], skin, m); plate(k, [E, dip(B, C, 0.2), C], skin, m); plate(k, [E, C, R], skin, m);
  tube(k, [R, E], [w * 1.5, w], 4, bone, { m: bm }); for (const p of [T, A, B]) tube(k, [E, p], [w * 0.9, w * 0.3], 4, bone, { m: bm }); k.cyl(w * 1.1, 0, w * 5, 4, bone, { x: E[0], y: E[1], z: E[2], m: bm }); return k;
}
export function feathers(k, s, o) {
  const { x = 0, y = 0, z = 0, span = 3, lift = 1.4, back = 1, n = 6, c0, c1, m = 0 } = o; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = 0.95 - t * 1.75, L = span * (1 - 0.34 * t), r0 = [(x + 0.1 * t) * s, y - 0.12 * i * 0.6, z - 0.05 * i], tip = [(x + Math.cos(a) * L) * s, y + Math.sin(a) * L * (lift / 2) + lift * 0.2, z - back * (0.35 + t * 0.6)], mid = [r0[0] + (tip[0] - r0[0]) * 0.55, r0[1] + (tip[1] - r0[1]) * 0.6 + 0.18, r0[2] + (tip[2] - r0[2]) * 0.5]; const w = 0.17 * span / 2; plate(k, [r0, [mid[0], mid[1] + w, mid[2]], tip, [mid[0], mid[1] - w, mid[2]]], i % 2 ? c1 : c0, m); } return k;
}
// A dragon's head at the origin, looking along +z, about 2.4 long
export function dragonHead(k, { c0, c1, eye, horn: hc, fire = null, jaw = 0.32, frill = true, whisk = true }) {
  k.box(1.0, 0.72, 1.0, c0, { y: -0.3, z: 0, t: [0.8, 0.86] }); k.box(0.74, 0.4, 1.15, c0, { y: -0.14, z: 0.95, t: [0.72, 0.9] }); k.box(0.3, 0.14, 1.2, c1, { y: 0.24, z: 0.8, t: [0.6, 0.9] }); k.box(0.62, 0.17, 1.1, c1, { y: -0.44, z: 0.8, rx: jaw });
  for (const s of [-1, 1]) { k.box(0.1, 0.17, 0.32, eye, { x: s * 0.44, y: 0.14, z: 0.3, m: GLOW, ry: s * 0.2 }); k.box(0.2, 0.14, 0.52, c1, { x: s * 0.4, y: 0.32, z: 0.28, rx: 0.2 }); k.cyl(0.1, 0.06, 0.12, 5, c1, { x: s * 0.2, y: 0.24, z: 1.4 }); for (const z of [0.75, 1.05, 1.36]) k.cyl(0.075, 0, 0.24, 4, '#FFF7E6', { x: s * 0.3, y: -0.12, z, rx: PI }); for (const z of [0.95, 1.25]) k.cyl(0.06, 0, 0.2, 4, '#FFF7E6', { x: s * 0.24, y: -0.4 - Math.sin(jaw) * (z - 0.8), z }); horn(k, s * 0.34, 0.34, -0.2, s * 0.42, 0.75, -1.25, 0.17, hc, 0.7); if (frill) for (const [a, l] of [[0.25, 0.85], [-0.25, 0.75], [-0.7, 0.6]]) plate(k, [[s * 0.44, 0.1 + a * 0.4, -0.05], [s * (0.44 + l), 0.15 + a, -0.75], [s * 0.46, -0.05 + a * 0.4, -0.45]], c1); if (whisk) tube(k, [[s * 0.3, -0.05, 1.4], [s * 0.85, 0.0, 1.55], [s * 1.25, 0.35, 1.05]], [0.05, 0.035, 0.01], 3, hc); }
  if (fire) k.box(0.36, 0.1, 0.7, fire, { y: -0.2, z: 0.85, m: GLOW }); return k;
}
export const eye = (k, r, white, iris, pupil = '#0A0612') => { k.ico(r, white, {}); k.cyl(r * 0.62, r * 0.56, r * 0.2, 9, iris, { z: r * 0.76, rx: H, m: GLOW }); k.box(r * 0.2, r * 0.95, r * 0.1, pupil, { z: r * 0.98, c: 1, t: [1, 1] }); };
export { PI, H };
