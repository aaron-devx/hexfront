// Batches only units that moved or turned since the last packet, and only ones the receiving team can see.
import { encodeSnapshot } from '../shared/BinarySnapshotCodec.js';
export class ReplicationBatcher {
  constructor(sim, team) { this.sim = sim; this.team = team; this.last = new Map(); this.bytes = 0; this.window = []; this.kbps = 0; }
  encode() {
    const out = [], { sim, last, team } = this;
    for (const u of sim.ents) { if (u.kind !== 'u' || u.inside || u.dead) { continue; } if (!u.vis[team]) { last.delete(u.id); continue; } const l = last.get(u.id), k = Math.round(u.x * 128) * 1e6 + Math.round(u.z * 128) + Math.round(u.yaw * 40) * 1e-3 + Math.round(u.y * 12) * 1e-6; if (l === k) continue; last.set(u.id, k); out.push(u); }
    const b = encodeSnapshot(sim.tickNo, out); this.window.push([sim.time, b.byteLength]); while (this.window.length && this.window[0][0] < sim.time - 1) this.window.shift(); this.kbps = this.window.reduce((a, w) => a + w[1], 0) / 1024; return b;
  }
}
