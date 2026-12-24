// RTS camera: pan, yaw, zoom with altitude-dependent pitch, inertia. The view never shakes.
import * as THREE from '../vendor/three.js';
import { view } from './View.js';
export class CameraController {
  constructor(aspect) { this.cam = new THREE.PerspectiveCamera(38, aspect, 2, 3200); this.t = new THREE.Vector3(); this.g = new THREE.Vector3(); this.yaw = this.gy = 0; this.d = this.gd = 95; this.min = 34; this.max = 330; this.bx = 205; this.bz = 225; this.off = 0; this.menu = 0; this.tilt = 0; this.gt = 0; this.vx = this.vz = 0; this.fast = false; if (view.phone) this.min = 27; }
  get pitch() { const k = Math.min(1, Math.max(0, (this.d - this.min) / 190)); return Math.max(0.42, Math.min(1.5, (43 + 21 * k) * Math.PI / 180 + this.tilt)); }
  jump(x, z, d) { this.stop(); this.g.set(x, 0, z); if (d) this.gd = d; } snap() { this.t.copy(this.g); this.yaw = this.gy; this.d = this.gd; }
  pan(rx, fz) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.g.x += rx * c - fz * s; this.g.z += -rx * s - fz * c; this.clamp(); }
  // Touch: move by a world offset, keep gliding after a flick, zoom and turn around the point between two fingers
  shift(dx, dz) { this.g.x += dx; this.g.z += dz; this.clamp(); } stop() { this.vx = this.vz = 0; }
  fling(x, z) { const l = Math.hypot(x, z), m = this.d * 3; if (l < this.d * 0.25) return; const k = Math.min(1, m / l); this.vx = x * k; this.vz = z * k; }
  zoomAt(f, x, z) { const o = this.gd; this.zoom(f); const k = this.gd / o; this.g.x = x - (x - this.g.x) * k; this.g.z = z - (z - this.g.z) * k; this.clamp(); }
  turnAt(a, x, z) { this.gy += a; const c = Math.cos(a), s = Math.sin(a), dx = x - this.g.x, dz = z - this.g.z; this.g.x = x - (dx * c + dz * s); this.g.z = z - (-dx * s + dz * c); this.clamp(); }
  fit(grid) { this.bx = grid.radius * 9 + 7; this.bz = grid.radius * 10.4 - 4; this.max = 330 * grid.radius / 22; } // how far the view may go on this board
  clamp() { this.g.x = Math.max(-this.bx, Math.min(this.bx, this.g.x)); this.g.z = Math.max(-this.bz, Math.min(this.bz, this.g.z)); }
  zoom(f) { this.gd = Math.max(this.min, Math.min(this.max, this.gd * f)); } rotate(a) { this.gy += a; } lean(a) { this.gt = Math.max(-0.42, Math.min(0.62, this.gt + a)); } invert() { this.gy += Math.PI; }
  update(dt) {
    if (this.vx || this.vz) { this.g.x += this.vx * dt; this.g.z += this.vz * dt; this.clamp(); const q = Math.exp(-dt * 4.2); this.vx *= q; this.vz *= q; if (Math.hypot(this.vx, this.vz) < this.d * 0.03) this.stop(); }
    const F = this.fast ? 2.4 : 1, k = 1 - Math.exp(-dt * 13 * F); this.t.lerp(this.g, k); this.yaw += (this.gy - this.yaw) * (1 - Math.exp(-dt * 9 * F)); this.d += (this.gd - this.d) * (1 - Math.exp(-dt * 10 * F)); this.tilt += (this.gt - this.tilt) * (1 - Math.exp(-dt * 9)); const p = this.menu ? 0.5 : this.pitch, c = this.cam, h = Math.sin(p) * this.d, r = Math.cos(p) * this.d;
    c.position.set(this.t.x + Math.sin(this.yaw) * r, h, this.t.z + Math.cos(this.yaw) * r); c.lookAt(this.t.x, 0, this.t.z); if (this.off) { const a = c.view ? c.view.fullWidth : c.aspect; c.setViewOffset(a, 1, this.off * a, 0, a, 1); } else if (c.view) c.clearViewOffset(); c.updateMatrixWorld();
  }
}
