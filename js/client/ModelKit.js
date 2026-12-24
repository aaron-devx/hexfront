// Tiny flat-shaded modelling kit. Every vertex carries a colour and a mask: 0 plain, 1 team, 2 skin, 3 dark team, 4 glow, 5 tread.
import * as THREE from '../vendor/three.js';
const C = new THREE.Color(), V = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
export const TEAM = 1, SKIN = 2, TEAMD = 3, GLOW = 4, TREAD = 5;
export class Kit {
  constructor() { this.p = []; this.c = []; this.m = []; this.u = []; }
  tri(a, b, c, col, mask = 0, uv = null) {
    C.set(col); for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(C.r, C.g, C.b); this.m.push(mask); } this.u.push(...(uv || [0, 0, 0])); return this;
  }
  quad(a, b, c, d, col, mask, uv) { this.tri(a, b, c, col, mask, uv && [uv[0], uv[1], uv[2]]); return this.tri(a, c, d, col, mask, uv && [uv[0], uv[2], uv[3]]); }
  _xf(o) { S.setScalar(1); return M.compose(V.set(o.x || 0, o.y || 0, o.z || 0), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0)), S); }
  _add(pts, faces, col, o) { // faces: arrays of indices (convex, CCW seen from outside)
    this._xf(o); const w = pts.map((p) => { V.set(p[0], p[1], p[2]).applyMatrix4(M); return [V.x, V.y, V.z]; });
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) this.tri(w[f[0]], w[f[i]], w[f[i + 1]], f.col || col, o.m || 0, o.tread ? [pts[f[0]][2], pts[f[i]][2], pts[f[i + 1]][2]] : null);
    return this;
  }
  // Box centred on x/z, sitting on y. t = top taper [x,z] scale, sh = top shear in z
  box(w, h, d, col, o = {}) {
    const a = w / 2, b = d / 2, [tx, tz] = o.t || [1, 1], s = o.sh || 0, y0 = o.c ? -h / 2 : 0, y1 = y0 + h;
    return this._add([[-a, y0, -b], [a, y0, -b], [a, y0, b], [-a, y0, b], [-a * tx, y1, -b * tz + s], [a * tx, y1, -b * tz + s], [a * tx, y1, b * tz + s], [-a * tx, y1, b * tz + s]],
      [[0, 1, 2, 3], [7, 6, 5, 4], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]], col, o);
  }
  // Cylinder / cone / prism along y (use rx: Math.PI/2 to lay it along z)
  cyl(r0, r1, h, n, col, o = {}) {
    const pts = [], f = [], y0 = o.c ? -h / 2 : 0, off = o.off || 0;
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; pts.push([Math.cos(a) * r0, y0, Math.sin(a) * r0]); }
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; pts.push([Math.cos(a) * r1, y0 + h, Math.sin(a) * r1]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push([i, n + i, n + j, j]); }
    if (r0 > 0 && !o.open) f.push([...Array(n).keys()]); if (r1 > 0) { const t = [...Array(n).keys()].map((i) => n + i).reverse(); if (o.cap) t.col = o.cap; f.push(t); }
    return this._add(pts, f, col, o);
  }
  hex(r, h, col, o = {}) { return this.cyl(r, o.r1 ?? r, h, 6, col, o); }
  ico(r, col, o = {}) {
    const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t), P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const s = o.s || [1, 1, 1], j = o.j || 0; let k = o.seed || 1; const rnd = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; };
    return this._add(P.map((p) => { const q = 1 + rnd() * j; return [p[0] / l * r * s[0] * q, p[1] / l * r * s[1] * q, p[2] / l * r * s[2] * q]; }), F, col, o);
  }
  // Tracked running gear with scrolling tread uv
  treads(x, w, h, len, o = {}) {
    for (const s of [-1, 1]) {
      const a = w / 2, b = len / 2, k = h * 0.42, X = x * s, P = [[-b, h * 0.45], [-b + k, 0], [b - k, 0], [b, h * 0.45], [b - k, h], [-b + k, h]]; let L = 0;
      for (let i = 0; i < 6; i++) { const p = P[i], q = P[(i + 1) % 6], d = Math.hypot(q[0] - p[0], q[1] - p[1]); this.quad([X - a, p[1], p[0]], [X + a, p[1], p[0]], [X + a, q[1], q[0]], [X - a, q[1], q[0]], '#2A2F36', TREAD, [L, L, L + d, L + d]); L += d; }
      for (const e of [-1, 1]) { const f = P.map((p) => [X + a * e, p[1], p[0]]); if (e > 0) f.reverse(); for (let i = 1; i < 5; i++) this.tri(f[0], f[i], f[i + 1], '#343B44'); }
      const n = o.wheels || 4; for (let i = 0; i < n; i++) this.cyl(h * 0.26, h * 0.26, 0.12, 7, '#59626E', { x: X + (a + 0.02) * s - (s < 0 ? 0 : 0), y: h * 0.44, z: -b + k + (len - 2 * k) * i / (n - 1), rz: -Math.PI / 2 * s });
    }
    return this;
  }
  wheels(x, r, w, zs) { for (const z of zs) for (const s of [-1, 1]) { this.cyl(r, r, w, 9, '#22262C', { x: s * x, y: r, z, rz: Math.PI / 2, c: 1 }); this.cyl(r * 0.5, r * 0.5, w + 0.08, 7, '#7A838F', { x: s * x, y: r, z, rz: Math.PI / 2, c: 1 }); } return this; }
  build() {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(this.p); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    const mu = new Float32Array(this.m.length * 2); for (let i = 0; i < this.m.length; i++) { mu[i * 2] = this.m[i]; mu[i * 2 + 1] = this.u[i]; } g.setAttribute('aMask', new THREE.BufferAttribute(mu, 2)); g.computeVertexNormals();
    // Smooth normals for the inverted-hull outline
    const key = (i) => `${Math.round(pos[i * 3] * 50)},${Math.round(pos[i * 3 + 1] * 50)},${Math.round(pos[i * 3 + 2] * 50)}`, acc = new Map(), nr = g.attributes.normal.array, n = pos.length / 3;
    for (let i = 0; i < n; i++) { const k = key(i); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += nr[i * 3]; a[1] += nr[i * 3 + 1]; a[2] += nr[i * 3 + 2]; }
    const on = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; on[i * 3] = a[0] / l; on[i * 3 + 1] = a[1] / l; on[i * 3 + 2] = a[2] / l; }
    g.setAttribute('aOut', new THREE.BufferAttribute(on, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
