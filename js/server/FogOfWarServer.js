// Per-team vision with mountain / forest line-of-sight, bush stealth and mine stealth.
import { T } from '../shared/GameConfig.js';

export class FogOfWarServer {
  constructor(sim, enabled) {
    this.sim = sim; this.enabled = enabled; const n = sim.map.n;
    this.vis = [new Uint8Array(n), new Uint8Array(n)]; this.explored = [new Uint8Array(n), new Uint8Array(n)];
    this.los = new Map(); this.version = 0;
    if (!enabled) { this.vis.forEach((v) => v.fill(1)); this.explored.forEach((v) => v.fill(1)); }
  }
  // Cells a viewer at i can see. kind 0 ground, 1 air, 2 radar (sees over everything)
  seen(i, rad, kind) {
    const key = (i * 16 + rad) * 3 + kind; let r = this.los.get(key); if (r) return r;
    const { map } = this.sim, G = map.grid, disc = G.disc(i, rad);
    if (kind === 2) r = disc;
    else {
      const out = [];
      for (const j of disc) {
        const line = G.line(i, j); let ok = true;
        for (let k = 1; k < line.length - 1; k++) {
          const t = map.terrain[line[k]];
          if (t === T.MOUNTAIN || (kind === 0 && t === T.FOREST)) { ok = false; break; }
        }
        if (ok) out.push(j);
      }
      r = Int16Array.from(out);
    }
    this.los.set(key, r); return r;
  }
  update() {
    const { sim } = this; this.version++;
    if (this.enabled) {
      for (let t = 0; t < 2; t++) this.vis[t].fill(0);
      for (const e of sim.ents) {
        if (e.dead || e.inside) continue;
        let rad = e.vision; if (e.kind === 's' && !e.done) rad = 1;
        if (!rad) continue;
        const vis = this.vis[e.team], exp = this.explored[e.team], kind = e.type === 'radar_tower' ? 2 : e.domain === 'air' || e.type === 'core' ? 1 : 0;
        const cells = this.seen(e.hex, rad, kind);
        for (let k = 0; k < cells.length; k++) { vis[cells[k]] = 1; exp[cells[k]] = 1; }
      }
    }
    const { terrain } = sim.map;
    for (const e of sim.ents) {
      if (e.dead) continue;
      const foe = 1 - e.team; e.vis[e.team] = true;
      let v = !!this.vis[foe][e.hex] || (e.hex2 >= 0 && !!this.vis[foe][e.hex2]);
      e.inBush = e.kind === 'u' && e.domain !== 'air' && e.domain !== 'naval' && terrain[e.hex] === T.BUSH;
      e.hidden = false;
      if (e.def.mine || (e.kind === 's' && !e.done && !e.started)) v = false; // mines and paper blueprints stay secret
      else if (e.inBush) {
        e.hidden = sim.time - e.lastFire > 1.6 && !this.groundEnemyNear(e, foe);
        if (e.hidden) v = false;
      }
      e.vis[foe] = v;
      if (v) { e.seenAt[foe] = sim.time; e.seenHex[foe] = e.hex; }
    }
  }
  groundEnemyNear(e, foe) {
    const { sim } = this, cells = sim.map.grid.disc(e.hex, 1);
    for (const c of cells) for (const o of sim.cell[c]) if (o.team === foe && o.domain !== 'air' && !o.dead) return true;
    return false;
  }
}
