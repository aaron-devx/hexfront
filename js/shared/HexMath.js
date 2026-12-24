// Flat-top axial hex maths. x/z are world studs, +z is "south" on the minimap.
export const HEX_R = 6.0;
export const SQ3 = Math.sqrt(3);
export const HEX_STEP = HEX_R * SQ3;            // centre-to-centre distance of neighbours
export const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]; // edge normals at 30,90,150,210,270,330 deg
export const hexX = (q) => HEX_R * 1.5 * q;
export const hexZ = (q, r) => HEX_STEP * (r + q / 2);
export const hexDist = (q1, r1, q2, r2) => {
  const dq = q1 - q2, dr = r1 - r2;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
};
export function worldToAxial(x, z) {
  const fq = x / (HEX_R * 1.5), fr = z / HEX_STEP - fq / 2, fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr), s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
  return [q, r];
}
export const cornerX = (i, rad = HEX_R) => rad * Math.cos(Math.PI / 3 * i);
export const cornerZ = (i, rad = HEX_R) => rad * Math.sin(Math.PI / 3 * i);

// Hexagon-shaped board with dense integer cell indices.
export class HexGrid {
  constructor(radius) {
    this.radius = radius; this.w = radius * 2 + 1;
    this.lookup = new Int16Array(this.w * this.w).fill(-1);
    const qs = [], rs = [];
    for (let q = -radius; q <= radius; q++)
      for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
        this.lookup[(q + radius) * this.w + r + radius] = qs.length; qs.push(q); rs.push(r);
      }
    const n = this.n = qs.length;
    this.q = Int8Array.from(qs); this.r = Int8Array.from(rs);
    this.x = new Float32Array(n); this.z = new Float32Array(n);
    this.nb = new Int16Array(n * 6).fill(-1);
    for (let i = 0; i < n; i++) {
      this.x[i] = hexX(qs[i]); this.z[i] = hexZ(qs[i], rs[i]);
      for (let d = 0; d < 6; d++) this.nb[i * 6 + d] = this.at(qs[i] + DIRS[d][0], rs[i] + DIRS[d][1]);
    }
    this._disc = new Map();
  }
  at(q, r) {
    const R = this.radius;
    if (q < -R || q > R || r < -R || r > R) return -1;
    return this.lookup[(q + R) * this.w + r + R];
  }
  atWorld(x, z) { const [q, r] = worldToAxial(x, z); return this.at(q, r); }
  dist(a, b) { return hexDist(this.q[a], this.r[a], this.q[b], this.r[b]); }
  // Cells within `rad` of i, nearest first (cached).
  disc(i, rad) {
    const key = i * 64 + rad; let d = this._disc.get(key);
    if (d) return d;
    const out = [], q0 = this.q[i], r0 = this.r[i];
    for (let q = -rad; q <= rad; q++)
      for (let r = Math.max(-rad, -q - rad); r <= Math.min(rad, -q + rad); r++) {
        const j = this.at(q0 + q, r0 + r); if (j >= 0) out.push(j);
      }
    out.sort((a, b) => this.dist(i, a) - this.dist(i, b));
    d = Int16Array.from(out); this._disc.set(key, d); return d;
  }
  // Cells on the straight line a -> b (inclusive), cube-lerped with a small nudge to break ties.
  line(a, b) {
    const n = this.dist(a, b), out = [a]; if (!n) return out;
    const ax = this.x[a] + 0.013, az = this.z[a] + 0.021, bx = this.x[b] + 0.013, bz = this.z[b] + 0.021;
    for (let k = 1; k < n; k++) { const j = this.atWorld(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (j >= 0) out.push(j); }
    out.push(b); return out;
  }
}
