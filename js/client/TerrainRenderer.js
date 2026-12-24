// Bevelled hex terrain, water, bridges, farmland rows, gold, forests, bushes, mountains, boulders. One merged mesh per material in each of 3 x 3 sectors, so only what is in view gets drawn.
import * as THREE from '../vendor/three.js';
import { HEX_R, HEX_STEP, cornerX, cornerZ } from '../shared/HexMath.js';
import { T, PALETTES } from '../shared/GameConfig.js';
import { veil, waterMaterial, solid, U } from './Materials.js';
const INSET = 0.32, GROOVE = 0.68, c = new THREE.Color();
class Buf { constructor() { this.p = []; this.c = []; this.f = []; } tri(a, b, d, r, g, bl, fa = 0, fb = 0, fd = 0) { this.p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) this.c.push(r, g, bl); this.f.push(fa, fb, fd); } quad(a, b, d, e, r, g, bl) { this.tri(a, b, d, r, g, bl); this.tri(a, d, e, r, g, bl); }
  mesh(mat, foam) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); if (foam) g.setAttribute('aFoam', new THREE.Float32BufferAttribute(this.f, 1)); g.computeVertexNormals(); return new THREE.Mesh(g, mat); } }
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

export class TerrainRenderer {
  constructor(scene, map) {
    this.group = new THREE.Group(); scene.add(this.group); this.map = map; const g = map.grid, base = PALETTES[map.palette], east = base.east ? { ...base, ...base.east } : base; this.base = base;
    U.fogTint.value.set(base.fogTint); const K = g.radius / 22, sectors = [...Array(9)].map(() => ({ land: new Buf(), water: new Buf(), glow: new Buf() })), sector = (x, z) => Math.min(2, Math.max(0, Math.floor((x / (g.radius * 18.2) + 0.5) * 3))) * 3 + Math.min(2, Math.max(0, Math.floor((z / (g.radius * 21) + 0.5) * 3))); const lin = (hex, k = 1) => { c.set(hex); return [c.r * k, c.g * k, c.b * k]; };
    const pal = (i) => (g.q[i] > 0 || (g.q[i] === 0 && g.r[i] > 0) ? east : base);
    const isW = map.isWater, wy = (i) => map.waterY(i);
    const topY = (i, x, z) => (map.terrain[i] === T.RAMP ? map.groundY(x, z, i) : map.surf[i]);
    const wallBase = (j, x, z) => (j < 0 ? -3.2 : map.terrain[j] === T.MOUNTAIN ? -0.6 : isW(j) ? wy(j) - INSET - 0.2 : topY(j, x, z) - INSET);
    const pines = [], bushes = [], rocks = [];
    for (let i = 0; i < map.n; i++) {
      const x = g.x[i], z = g.z[i], { land, water, glow } = sectors[sector(x, z)], t = map.terrain[i], P = pal(i), rnd = rng(1000 + i * 7919), jit = 0.96 + map.hash[i] * 0.08;
      const C = [...Array(6)].map((_, k) => [x + cornerX(k), z + cornerZ(k)]), I = [...Array(6)].map((_, k) => [x + cornerX(k, HEX_R - INSET * 1.155), z + cornerZ(k, HEX_R - INSET * 1.155)]);
      if (isW(i)) {
        const y = wy(i), col = lin(t === T.SHALLOW ? P.shallow : P.deep, jit), fo = [];
        for (let k = 0; k < 6; k++) { let f = 0; for (const d of [k, (k + 5) % 6]) { const j = g.nb[i * 6 + d]; if (j >= 0 && !isW(j)) f = 1; } fo.push(f); }
        for (let k = 0; k < 6; k++) { // fine fan so the foam band hugs the coast
          const n = (k + 1) % 6, j = g.nb[i * 6 + k], coast = j >= 0 && !isW(j), a = I[k], b = I[n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], fm = coast ? 1 : Math.min(fo[k], fo[n]) * 0.35;
          water.tri([x, y, z], [m[0], y, m[1]], [a[0], y, a[1]], ...col, 0, fm, fo[k]); water.tri([x, y, z], [b[0], y, b[1]], [m[0], y, m[1]], ...col, 0, fo[n], fm);
          const y2 = y - INSET * 0.45, dk = col.map((v) => v * 0.8); water.tri([a[0], y, a[1]], [b[0], y, b[1]], [C[n][0], y2, C[n][1]], ...dk, fo[k], fo[n], fo[n]); water.tri([a[0], y, a[1]], [C[n][0], y2, C[n][1]], [C[k][0], y2, C[k][1]], ...dk, fo[k], fo[n], fo[k]);
          if (j >= 0 && isW(j) && wy(j) < y) water.quad([C[k][0], y2, C[k][1]], [C[n][0], y2, C[n][1]], [C[n][0], wy(j) - 0.2, C[n][1]], [C[k][0], wy(j) - 0.2, C[k][1]], ...dk);
        }
        if (t === T.OIL) this.slick(land, glow, x, y, z, P, rnd); if (t === T.BRIDGE) this.bridge(land, i, P, lin); continue;
      }
      let col, side = P.cliff;
      const lv = map.level[i];
      if (t === T.MOUNTAIN) { (P.tree === 'cactus' ? this.butte : this.mountain).call(this, land, glow, i, P, lin, rnd, wallBase, C, rocks); continue; }
      if (t === T.SAND) { col = P.sand; side = P.sandSide || '#C9A468'; } else if (t === T.FARM) { col = P.farmGroove; } else if (t === T.GOLD) col = P.goldBase; else if (lv >= 1) col = P.highland; else if (t === T.RAMP) col = P.highland; else col = map.hash[i] > 0.5 ? P.grass1 : P.grass2;
      if (base.east && t === T.SAND) side = P.cliff;
      const cc = lin(col, jit), gv = cc.map((v) => v * GROOVE), sc = lin(side), sg = lin(side, 0.8);
      const tI = I.map((p) => [p[0], topY(i, p[0], p[1]), p[1]]), tC = C.map((p) => [p[0], topY(i, p[0], p[1]) - INSET, p[1]]);
      for (let k = 0; k < 6; k++) {
        const n = (k + 1) % 6, j = g.nb[i * 6 + k]; land.tri([x, map.surf[i], z], tI[n], tI[k], ...cc); land.quad(tI[k], tI[n], tC[n], tC[k], ...gv);
        const b0 = wallBase(j, C[k][0], C[k][1]), b1 = wallBase(j, C[n][0], C[n][1]);
        if (tC[k][1] > b0 + 0.01 || tC[n][1] > b1 + 0.01) { const h = Math.max(tC[k][1] - b0, tC[n][1] - b1), y0 = Math.min(tC[k][1], b0), y1 = Math.min(tC[n][1], b1);
          if (h > 2) { const s = 0.42, m0 = [C[k][0], tC[k][1] + (y0 - tC[k][1]) * s, C[k][1]], m1 = [C[n][0], tC[n][1] + (y1 - tC[n][1]) * s, C[n][1]]; land.quad(tC[k], tC[n], m1, m0, ...sc); land.quad(m0, m1, [C[n][0], y1, C[n][1]], [C[k][0], y0, C[k][1]], ...sg); } else land.quad(tC[k], tC[n], [C[n][0], y1, C[n][1]], [C[k][0], y0, C[k][1]], ...sc); }
      }
      const y = map.surf[i];
      if (t === T.FARM) this.farm(land, x, y, z, lin(P.farmBase), lin(P.farmBase, 0.78));
      if (t === T.GOLD) this.gold(glow, rocks, x, y, z, P, rnd);
      if (t === T.FOREST) { const kind = P.tree === 'cactus' && g.dist(i, g.at(0, 0)) < 7 * K ? 'palm' : P.tree || 'pine', n = kind === 'palm' ? 3 + Math.floor(rnd() * 2) : 4 + Math.floor(rnd() * 4), a0 = rnd() * 6.28; for (let k = 0; k < n; k++) { const a = a0 + k * 2.4, r = kind === 'palm' ? 1.6 + (k / n) * 2 : k === 0 ? 0.4 : 1.6 + (k / n) * 2.7; pines.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.78 + rnd() * 0.5, rnd() * 6.28, P, rnd(), kind]); } }
      if (t === T.BUSH) { const n = 14 + Math.floor(rnd() * 7); for (let k = 0; k < n; k++) { const a = k * 2.4 + rnd() * 0.5, r = Math.sqrt((k + 0.5) / n) * 4.5; bushes.push([x + Math.cos(a) * r, y - 0.05, z + Math.sin(a) * r, 0.75 + rnd() * 0.55, rnd() * 6.28, P, (rnd() - 0.5) * 0.7]); } }
      if (t === T.GRASS && lv === 1 && rnd() < 0.3) rocks.push([x + (rnd() - 0.5) * 6, y, z + (rnd() - 0.5) * 6, 0.35 + rnd() * 0.35, rnd() * 6, P.rock]);
    }
    const mat = veil(solid({ vertexColors: true, roughness: 0.82, metalness: 0 }), { key: 'land' });
    const wmat = waterMaterial(base), gmat = veil(solid({ vertexColors: true, roughness: 0.35, metalness: 0.1 }), { key: 'glow', fEmis: 'totalEmissiveRadiance+=diffuseColor.rgb*(.75+.2*sin(uTime*1.4+vWp.x*.6+vWp.z));\n' });
    for (const s of sectors) { if (s.land.p.length) { const m = s.land.mesh(mat); m.receiveShadow = m.castShadow = true; this.group.add(m); } if (s.water.p.length) { const m = s.water.mesh(wmat, true); m.receiveShadow = true; this.group.add(m); } if (s.glow.p.length) this.group.add(s.glow.mesh(gmat)); }
    if (base.outside) this.dunes(base, K); else {
    // Open ocean out to the horizon
    const og = new THREE.RingGeometry(1, 2600, 48, 6).rotateX(-Math.PI / 2), n = og.attributes.position.count, oc = new Float32Array(n * 3), of = new Float32Array(n); c.set(base.deep); for (let i = 0; i < n; i++) { oc[i * 3] = c.r * 0.92; oc[i * 3 + 1] = c.g * 0.92; oc[i * 3 + 2] = c.b * 0.92; } og.setAttribute('color', new THREE.BufferAttribute(oc, 3)); og.setAttribute('aFoam', new THREE.BufferAttribute(of, 1));
    const ocean = new THREE.Mesh(og, waterMaterial(base)); ocean.position.y = -2.25; this.group.add(ocean); }
    const by = (L) => { const o = [...Array(9)].map(() => []); for (const p of L) o[sector(p[0], p[2])].push(p); return o.filter((x) => x.length); };
    for (const kind of ['pine', 'cactus', 'palm', 'maple']) for (const L of by(pines.filter((p) => p[7] === kind))) this.trees(L, kind); for (const L of by(bushes)) this.bushes(L); for (const L of by(rocks)) this.rocks(L);
  }
  farm(b, x, y, z, top, side) { // hatched plough rows clipped to the hex
    const half = 5.2, r = HEX_R - 0.75; for (let s = -4; s <= 4.01; s += 1.33) { const len = Math.min(r, (half - 0.35 - Math.abs(s)) / Math.sqrt(3) + r / 2 + 0.05), w = 0.42, h = 0.3, a = [x - len, y + 0.01, z + s - w], e = [x + len, y + 0.01, z + s - w], f = [x + len, y + 0.01, z + s + w], d = [x - len, y + 0.01, z + s + w], q = 0.18; const A = [a[0] + 0.1, y + h, a[2] + q], E = [e[0] - 0.1, y + h, e[2] + q], F = [f[0] - 0.1, y + h, f[2] - q], D = [d[0] + 0.1, y + h, d[2] - q]; b.quad(D, F, E, A, ...top); b.quad(d, f, F, D, ...side); b.quad(e, a, A, E, ...side); b.quad(f, e, E, F, ...side); b.quad(a, d, D, A, ...side); }
  }
  gold(b, rocks, x, y, z, P, rnd) { c.set(P.goldVein); const g = [c.r, c.g, c.b]; for (let k = 0; k < 9; k++) { const a = k * 2.4 + rnd(), r = 0.8 + rnd() * 3.4, s = 0.3 + rnd() * 0.42, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; const T0 = [cx, y + s * 2.0, cz], q = [...Array(5)].map((_, i) => [cx + Math.cos(i * 1.257 + a) * s, y - 0.05, cz + Math.sin(i * 1.257 + a) * s]); for (let i = 0; i < 5; i++) b.tri(q[i], T0, q[(i + 1) % 5], ...g); } for (let k = 0; k < 6; k++) if (rnd() < 0.75) { const a = k * 1.047 + rnd() * 0.5; rocks.push([x + Math.cos(a) * 4.6, y, z + Math.sin(a) * 4.6, 0.55 + rnd() * 0.5, rnd() * 6, P.rock]); } }
  slick(b, gl, x, y, z, P, rnd) { c.set(P.oil); const col = [c.r, c.g, c.b], n = 14, pt = [...Array(n)].map((_, i) => { const a = i / n * 6.283, r = 3.4 + rnd() * 1.5; return [x + Math.cos(a) * r, y + 0.07, z + Math.sin(a) * r]; }); for (let i = 0; i < n; i++) b.tri([x, y + 0.09, z], pt[(i + 1) % n], pt[i], ...col); for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, r = rnd() * 2.6, s = 0.5 + rnd() * 0.7, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; for (let i = 0; i < 7; i++) b.tri([cx, y + 0.13, cz], [cx + Math.cos((i + 1) * 0.9) * s, y + 0.11, cz + Math.sin((i + 1) * 0.9) * s], [cx + Math.cos(i * 0.9) * s, y + 0.11, cz + Math.sin(i * 0.9) * s], col[0] * 3 + 0.03 * k, col[1] * 2.4, col[2] * 3.4); } }
  mountain(b, gl, i, P, lin, rnd, wallBase, C, rocks) {
    const g = this.map.grid, x = g.x[i], z = g.z[i], rock = lin(P.rock), dk = lin(P.cliff), hi = lin(P.rock, 1.25), up = [0, 1, 2, 3, 4, 5].some((d) => { const j = g.nb[i * 6 + d]; return j >= 0 && this.map.level[j] === 1; }) ? 2.2 : 0, top = 8.2 + up + rnd() * 2.6; const r1 = [], r2 = [];
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; r1.push([x + Math.cos(a) * (4.6 + rnd() * 0.8), 3.0 + up + rnd() * 1.8, z + Math.sin(a) * (4.6 + rnd() * 0.8)]); r2.push([x + Math.cos(a + 0.3) * (2.0 + rnd() * 0.9), 6.2 + up + rnd() * 1.4, z + Math.sin(a + 0.3) * (2.0 + rnd() * 0.9)]); }
    const ap = [x + (rnd() - 0.5) * 1.2, top, z + (rnd() - 0.5) * 1.2];
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6, j = g.nb[i * 6 + k], bb = (p) => { let y = 9; for (const e of [k, (k + 1) % 6, (k + 5) % 6]) { const q = g.nb[i * 6 + e]; if (q < 0 || this.map.terrain[q] !== T.MOUNTAIN) y = Math.min(y, wallBase(q, p[0], p[1]) - 0.1); else y = Math.min(y, 0.2); }; return [p[0], y, p[1]]; }, c0 = bb(C[k]), c1 = bb(C[n]); b.quad(r1[k], r1[n], c1, c0, ...dk); b.tri(r1[k], r2[k], r1[n], ...rock); b.tri(r2[k], r2[n], r1[n], ...(k % 2 ? rock : dk)); b.tri(r2[k], ap, r2[n], ...hi); }
    if (P.lava) { c.set(P.lava); const L = [c.r * 1.5, c.g * 1.5, c.b * 1.5]; for (const k of [1, 4]) { const n = (k + 1) % 6, m = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f + 0.12, p[2] + (q[2] - p[2]) * f]; const o = (p) => [p[0] + (p[0] - x) * 0.03, p[1], p[2] + (p[2] - z) * 0.03]; gl.quad(o(m(r2[k], r2[n], 0.35)), o(m(r2[k], r2[n], 0.6)), o(m(r1[k], r1[n], 0.62)), o(m(r1[k], r1[n], 0.4)), ...L); } }
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.28; rocks.push([x + Math.cos(a) * 3.2, 4.6 + up + rnd(), z + Math.sin(a) * 3.2, 0.7 + rnd() * 0.7, rnd() * 6, P.rock]); }
  }
  bridge(b, i, P, lin) {
    const { map } = this, g = map.grid, ax = map.axis[i], an = Math.PI / 6 + ax * Math.PI / 3, dx = Math.cos(an), dz = Math.sin(an), nx = -dz, nz = dx, x = g.x[i], z = g.z[i], h = HEX_STEP / 2, W = 4.4, deck = lin(P.deck), cu = lin(P.curb), un = lin(P.curb, 0.6);
    for (const s of [-1, 1]) {
      const e = [x + dx * h * s, z + dz * h * s], y0 = map.surf[i], y1 = map.groundY(e[0], e[1], i), pt = (o, w, y) => (o ? [e[0] + nx * w, y1 + y, e[1] + nz * w] : [x + nx * w, y0 + y, z + nz * w]); const q = (a, d, f, k, ...col) => (s > 0 ? b.quad(a, d, f, k, ...col) : b.quad(k, f, d, a, ...col));
      q(pt(0, W, 0.02), pt(1, W, 0.02), pt(1, -W, 0.02), pt(0, -W, 0.02), ...deck); q(pt(0, -W, -0.7), pt(1, -W, -0.7), pt(1, W, -0.7), pt(0, W, -0.7), ...un);
      for (const t of [-1, 1]) { const a = t * W, a2 = t * (W + 0.55), qq = (A, B, D, E, ...col) => (t > 0 ? q(A, B, D, E, ...col) : q(E, D, B, A, ...col)); qq(pt(0, a2, 0.75), pt(1, a2, 0.75), pt(1, a, 0.75), pt(0, a, 0.75), ...cu); qq(pt(0, a, 0.75), pt(1, a, 0.75), pt(1, a, 0), pt(0, a, 0), ...cu); qq(pt(0, a2, -0.9), pt(1, a2, -0.9), pt(1, a2, 0.75), pt(0, a2, 0.75), ...cu); }
      q(pt(0, 0.12, 0.05), pt(1, 0.12, 0.05), pt(1, -0.12, 0.05), pt(0, -0.12, 0.05), 0.85, 0.72, 0.25);
    }
    for (const w of [-3.1, 3.1]) { const cx = x + nx * w, cz = z + nz * w, y0 = map.surf[i] - 0.6, y1 = -3; for (let k = 0; k < 8; k++) { const a = k * 0.7854, a2 = a + 0.7854, r = 0.62; b.quad([cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r], [cx + Math.cos(a2) * r, y0, cz + Math.sin(a2) * r], [cx + Math.cos(a2) * r, y1, cz + Math.sin(a2) * r], [cx + Math.cos(a) * r, y1, cz + Math.sin(a) * r], ...cu); } }
  }
  inst(geo, mat, list, f, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.rotation.set(0, 0, 0); f(o, p, i, m); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m); return m; }
  // Instanced trees. Every kind is built from the same three tones: -1 trunk, 0 dark leaf, 1 light leaf.
  trees(list, kind) {
    const P = [], tone = []; const tri = (a, b, d, t) => { P.push(...a, ...b, ...d); tone.push(t, t, t); }, ring = (r, y, n, o = 0, x = 0, z = 0) => [...Array(n)].map((_, k) => { const a = (k + o) / n * 6.283; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
    const tube = (lo, hi, t) => { const n = lo.length; for (let k = 0; k < n; k++) { const m = (k + 1) % n; tri(lo[k], hi[k], lo[m], t); tri(lo[m], hi[k], hi[m], t); } }, cap = (r, top, t) => { const n = r.length; for (let k = 0; k < n; k++) tri(r[k], top, r[(k + 1) % n], t); };
    if (kind === 'cactus') { // ribbed column with two arms
      tube(ring(0.62, 0, 6), ring(0.6, 3.9, 6), 0.2); cap(ring(0.6, 3.9, 6), [0, 4.5, 0], 1); for (const [s, y, h] of [[1, 1.5, 1.7], [-1, 2.1, 1.3]]) { tube(ring(0.34, 0, 5).map(([a, , b]) => [s * 0.45, y + a, b]), ring(0.34, 0, 5).map(([a, , b]) => [s * 1.35, y + 0.15 + a, b]), 0.1); tube(ring(0.36, y - 0.2, 5, 0, s * 1.35), ring(0.34, y + h, 5, 0, s * 1.35), 0.35); cap(ring(0.34, y + h, 5, 0, s * 1.35), [s * 1.35, y + h + 0.4, 0], 1); }
    } else if (kind === 'palm') { // leaning trunk and drooping fronds
      const at = (y) => 0.05 * y * y, seg = [0, 1.7, 3.3, 4.8]; for (let k = 0; k < 3; k++) tube(ring(0.34 - k * 0.05, seg[k], 5, 0, at(seg[k])), ring(0.29 - k * 0.05, seg[k + 1], 5, 0, at(seg[k + 1])), -1);
      const x = at(4.8); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.2, ca = Math.cos(a), sa = Math.sin(a), q = (r, y, w) => [x + ca * r - sa * w, 4.8 + y, sa * r + ca * w], t = k % 2 ? 0.25 : 0.9; const up = k % 2 ? 0.25 : 0.55; tri(q(0, 0, 0), q(1.5, up, 0.62), q(1.5, up + 0.12, 0), t); tri(q(0, 0, 0), q(1.5, up + 0.12, 0), q(1.5, up, -0.62), t * 0.7); tri(q(1.5, up, 0.62), q(3, up - 1.15, 0), q(1.5, up + 0.12, 0), t); tri(q(1.5, up + 0.12, 0), q(3, up - 1.15, 0), q(1.5, up, -0.62), t * 0.7); }
    } else if (kind === 'maple') { // round low-poly crown on a short trunk
      tube(ring(0.36, 0, 5), ring(0.24, 2.1, 5), -1); const b = (x, z, y, r, h, t) => { const lo = ring(r * 0.62, y, 6, 0, x, z), mi = ring(r, y + h * 0.42, 6, 0.5, x, z), hi = ring(r * 0.62, y + h * 0.82, 6, 0, x, z), n = 6; for (let k = 0; k < n; k++) { const m = (k + 1) % n; tri(lo[k], mi[k], lo[m], t * 0.4); tri(lo[m], mi[k], mi[m], t * 0.6); tri(mi[k], hi[m], mi[m], t); tri(mi[k], hi[k], hi[m], t * 0.85); } cap(hi, [x, y + h, z], Math.min(1, t + 0.3)); cap(lo.slice().reverse(), [x, y, z], 0); }; b(0, 0, 1.5, 1.7, 3.2, 0.6); b(0.95, 0.5, 1.9, 1.05, 2, 0.95);
    } else { // stacked cones: 3 * 6 sides + trunk keeps a forest hex under 220 triangles
      tube(ring(0.28, 0, 5), ring(0.22, 1.5, 5), -1); cap(ring(1.75, 1.1, 6), [0, 3.6, 0], 0); cap(ring(1.35, 2.6, 6), [0, 4.8, 0], 0.5); cap(ring(0.9, 4.0, 6), [0, 5.9, 0], 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aTone', new THREE.BufferAttribute(new Float32Array(tone), 1)); g.computeVertexNormals();
    const A = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3), B = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3), Tk = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3), wide = kind === 'maple' ? 1 : 0; // maples turn at different times: each tree sits somewhere between dark red and gold
    list.forEach((p, i) => { const k = 0.85 + p[6] * 0.3, h = wide * ((p[6] * 7.3) % 1); const D = new THREE.Color(p[5].treeDark), L = new THREE.Color(p[5].treeLight), d = D.clone().lerp(L, h), l = wide ? d.clone().multiplyScalar(1.35).lerp(L, 0.15) : L; if (wide) d.multiplyScalar(0.8); A.setXYZ(i, d.r * k, d.g * k, d.b * k); B.setXYZ(i, l.r * k, l.g * k, l.b * k); c.set(p[5].trunk); Tk.setXYZ(i, c.r, c.g, c.b); }); g.setAttribute('iA', A); g.setAttribute('iB', B); g.setAttribute('iT', Tk);
    const sway = kind === 'cactus' ? '' : 'float ph=instanceMatrix[3][0]*.21+instanceMatrix[3][2]*.17; transformed.xz+=vec2(sin(uTime*1.1+ph),cos(uTime*.9+ph))*.018*position.y*position.y*.35;\n';
    const m = veil(solid({ roughness: 0.85, side: kind === 'palm' ? THREE.DoubleSide : THREE.FrontSide }), { key: 'tree' + kind, vHead: 'attribute float aTone; attribute vec3 iA,iB,iT; varying vec3 vCol;\n', vBegin: 'vCol=aTone<-.5?iT:mix(iA,iB,aTone*.62);\n' + sway, fHead: 'varying vec3 vCol;\n', fColor: 'diffuseColor.rgb=vCol;\n' }); m.flatShading = true;
    this.inst(g, m, list, (o, p) => { const k = { palm: 1.12, cactus: 0.92, maple: 1.32 }[kind] || 1; o.position.set(p[0], p[1], p[2]); o.scale.set(p[3] * k, p[3] * k * (0.9 + p[6] * 0.25), p[3] * k); o.rotation.y = p[4]; });
  }
  // Desert mesa: a flat-topped butte in coloured layers. Neighbours join into a canyon wall.
  butte(b, gl, i, P, lin, rnd, wallBase, C, rocks) {
    const m = this.map, g = m.grid, x = g.x[i], z = g.z[i], at = [0, 1, 2, 3, 4, 5].map((d) => g.nb[i * 6 + d]), rim = at.some((j) => j < 0), wall = at.filter((j) => j >= 0 && m.terrain[j] === T.MOUNTAIN).length, up = at.some((j) => j >= 0 && m.level[j] === 1) ? 1.8 : 0, H = (j) => { const h = m.hash[j], w = [0, 1, 2, 3, 4, 5].filter((d) => { const q = g.nb[j * 6 + d]; return q < 0 || m.terrain[q] === T.MOUNTAIN; }).length; return 5.4 + h * 2.4 + (w >= 5 ? 1.6 + h * 2.2 : 0); }, top = H(i) + up;
    void rim; void rnd; const lay = [[0, 1, P.cliff, 1], [0.34, 0.96, P.rock, 1], [0.5, 0.95, P.cliff, 1.18], [0.72, 0.9, P.rock, 1.12], [1, 0.86, P.rock, 1]], cen = lin(P.highland, 1.06), p = (k, f, y) => [x + (C[k][0] - x) * f, y, z + (C[k][1] - z) * f], solo = wall >= 4 ? 0.05 : 0;
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6, j = at[k], b0 = Math.min(0, wallBase(j, C[k][0], C[k][1])), b1 = Math.min(0, wallBase(j, C[n][0], C[n][1])); for (let e = 0; e < 4; e++) { const [f0, r0, co, sh] = lay[e], [f1, r1] = lay[e + 1], y = (f, base) => (f === 0 ? base - 0.1 : top * f); b.quad(p(k, r1 + solo, y(f1, b0)), p(n, r1 + solo, y(f1, b1)), p(n, e ? r0 + solo : 1, y(f0, b1)), p(k, e ? r0 + solo : 1, y(f0, b0)), ...lin(co, sh)); } b.tri([x, top, z], p(n, 0.86 + solo, top), p(k, 0.86 + solo, top), ...cen); }
    if (m.hash[i] > 0.72) rocks.push([x + (m.hash[i] - 0.85) * 12, top, z + 1.2, 0.6 + m.hash[i] * 0.4, m.hash[i] * 6, P.rock]);
  }
  // Rolling sand out to the horizon for maps with no sea
  dunes(base, K = 1) {
    const R = [175, 215, 262, 330, 440, 640, 1000, 1700, 2600].map((r) => r * K), N = 72, pos = [], col = [], idx = [], c0 = new THREE.Color(base.outside), h = (x, z) => Math.sin(x * 0.021 + z * 0.011) * 3.2 + Math.sin(z * 0.034 - x * 0.013) * 2.2 + Math.sin(x * 0.07 + 1) * Math.sin(z * 0.06) * 1.3;
    R.forEach((r, a) => { for (let k = 0; k < N; k++) { const t = (k + (a % 2) * 0.5) / N * 6.2832, x = Math.cos(t) * r, z = Math.sin(t) * r, f = a === 0 ? 0 : Math.min(1, a / 2), y = -2.6 + h(x, z) * f, s = 0.9 + (h(x, z) + 6) / 12 * 0.2; pos.push(x, y, z); col.push(c0.r * s, c0.g * s, c0.b * s); } });
    for (let a = 0; a < R.length - 1; a++) for (let k = 0; k < N; k++) { const n = (k + 1) % N, i0 = a * N + k, i1 = a * N + n, j0 = i0 + N, j1 = i1 + N; if (a % 2) idx.push(i0, i1, j1, i0, j1, j0); else idx.push(i0, i1, j0, i1, j1, j0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const f = g.toNonIndexed(); g.dispose(); f.computeVertexNormals(); const m = new THREE.Mesh(f, veil(solid({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { key: 'dune' })); m.receiveShadow = true; this.group.add(m);
  }
  bushes(list) { // tall spiky angled blades
    const v = []; for (let k = 0; k < 3; k++) { const a = k * 2.094, ca = Math.cos(a), sa = Math.sin(a), w = 0.42, L = 0.75, h = 2.9 - k * 0.35; const P = (x, y, z) => [x * ca - z * sa, y, x * sa + z * ca]; v.push(...P(-w, 0, 0.1), ...P(w, 0, 0.1), ...P(0, h, L + 0.2), ...P(w, 0, 0.1), ...P(-w, 0, 0.1), ...P(0, h, L + 0.2)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals(); const A = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); list.forEach((p, i) => { c.set(p[5].bush); const k = 0.95 + p[6] * 0.35; A.setXYZ(i, c.r * k, c.g * k, c.b * k); }); g.setAttribute('iA', A);
    const m = veil(solid({ roughness: 0.9 }), { key: 'bush', vHead: 'attribute vec3 iA; varying vec3 vCol;\n', vBegin: 'vCol=iA*(.55+position.y*.28); float ph=instanceMatrix[3][0]*.3+instanceMatrix[3][2]*.25; transformed.xz+=vec2(sin(uTime*1.7+ph),cos(uTime*1.4+ph))*.06*position.y;\n', fHead: 'varying vec3 vCol;\n', fColor: 'diffuseColor.rgb=vCol;\n' });
    this.inst(g, m, list, (o, p) => { o.position.set(p[0], p[1], p[2]); o.scale.setScalar(p[3]); o.rotation.y = p[4]; });
  }
  rocks(list) { const g = new THREE.IcosahedronGeometry(1, 0), m = veil(solid({ roughness: 0.9, flatShading: true }), { key: 'rock' }); const im = this.inst(g, m, list, (o, p, i, mesh) => { o.position.set(p[0], p[1] + p[3] * 0.25, p[2]); o.scale.set(p[3] * 1.2, p[3] * 0.85, p[3]); o.rotation.set(p[4], p[4] * 2, 0); mesh.setColorAt(i, c.set(p[5])); }); im.instanceColor.needsUpdate = true; }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.group.removeFromParent(); }
}
