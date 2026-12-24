// Fog veil: one texel map of hex visibility, faded over 0.35 s, sampled by every world material.
import * as THREE from '../vendor/three.js';
import { U } from './Materials.js';
import { view } from './View.js';
const UNEXPLORED = 0.72, EXPLORED = 0.46, FADE = 0.35;
export class FogRenderer {
  constructor(map) {
    const N = view.touch ? 176 : 352; // a quarter of the work on phones, where the shader also looks only once
    this.map = map; this.a = new Float32Array(map.n).fill(UNEXPLORED); this.data = new Uint8Array(N * N).fill(UNEXPLORED * 255); this.cell = new Int16Array(N * N); const g = map.grid, S = U.fogSpan.value = 480 * g.radius / 22;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let x = ((i + 0.5) / N - 0.5) * S, z = ((j + 0.5) / N - 0.5) * S, c = g.atWorld(x, z); for (let k = 0; c < 0 && k < 40; k++) { x *= 0.97; z *= 0.97; c = g.atWorld(x, z); } this.cell[j * N + i] = Math.max(0, c); }
    this.tex = new THREE.DataTexture(this.data, N, N, THREE.RedFormat, THREE.UnsignedByteType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true; U.fogTex.value = this.tex; this.dirty = true;
  }
  target(fog, team, i) { return fog.vis[team][i] ? 0 : fog.explored[team][i] ? EXPLORED : UNEXPLORED; }
  update(dt, fog, team, on) {
    U.fogOn.value = on ? 1 : 0; if (!on) return; let ch = false; const st = dt / FADE * UNEXPLORED, a = this.a;
    for (let i = 0; i < a.length; i++) { const t = this.target(fog, team, i), d = t - a[i]; if (d) { a[i] = Math.abs(d) <= st ? t : a[i] + Math.sign(d) * st; ch = true; } }
    if (ch) { const { data, cell } = this; for (let k = 0; k < data.length; k++) data[k] = a[cell[k]] * 255; this.tex.needsUpdate = true; }
  }
  dispose() { this.tex.dispose(); }
}
