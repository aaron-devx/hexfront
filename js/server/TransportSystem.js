// Humvees carry infantry; Barges carry infantry and land vehicles. Passengers cannot fire.
import { T } from '../shared/GameConfig.js';
export class TransportSystem {
  constructor(sim) { this.sim = sim; }
  canCarry(t, u) { const c = t.def.transport; return !!c && u !== t && u.owner === t.owner && !u.dead && !u.inside && !t.dead && c.allowed_domains.includes(u.domain) && !u.def.transport?.allowed_domains.includes('land_vehicle') && !(u.cargo?.length) && t.cargo.length < c.capacity; }
  board(t, u) {
    if (!this.canCarry(t, u)) return false; const { sim } = this;
    sim.clearOrder(u); sim.halt(u); u.inside = t.id; t.cargo.push(u); sim.emit({ t: 'board', id: u.id, x: u.x, y: u.y, z: u.z, hex: u.hex, owner: u.owner }); return true;
  }
  // Valid disembark cells around a point: walkable, low ground only for barges (no cliffs, no water).
  dropCells(t, center) {
    const { sim } = this, m = sim.map, r = t.def.transport.pickup_dropoff_range_hex, strict = !!t.def.transport.cannot_unload_on_cliff_or_water, out = [];
    for (const c of m.grid.disc(t.hex, r)) {
      if (!sim.path.open(t.team, 'infantry', c) || m.terrain[c] === T.BRIDGE) continue;
      if (strict && m.level[c] !== 0) continue;
      out.push(c);
    }
    out.sort((a, b) => m.grid.dist(a, center) - m.grid.dist(b, center)); return out;
  }
  unload(t, center) {
    const { sim } = this; if (!t.cargo.length) return 'Nothing on board';
    const cells = this.dropCells(t, center ?? t.hex); if (!cells.length) return t.type === 'barge' ? 'No beach within 2 hexes to unload on' : 'No room to unload';
    const list = t.cargo.slice(); t.cargo.length = 0;
    list.forEach((u, i) => {
      const c = cells[i % Math.min(cells.length, 4)], G = sim.map.grid, a = i * 2.4;
      u.inside = 0; u.x = G.x[c] + Math.cos(a) * 2; u.z = G.z[c] + Math.sin(a) * 2; u.hex = c; u.y = sim.map.groundY(u.x, u.z, c); sim.halt(u); u.teleport = sim.tickNo;
      if (u.thenOrder) { const f = u.thenOrder; u.thenOrder = null; f(u); }
    });
    sim.rebuildCells(); sim.emit({ t: 'unload', id: t.id, x: t.x, y: t.y, z: t.z, hex: t.hex, owner: t.owner }); return null;
  }
  tick() {
    const { sim } = this, G = sim.map.grid;
    for (const u of sim.ents) {
      if (u.kind !== 'u' || u.dead) continue;
      if (u.cargo?.length) for (const c of u.cargo) { c.x = u.x; c.y = u.y; c.z = u.z; c.hex = u.hex; }
      if (u.inside || !u.order) continue;
      if (u.order.t === 'embark') {
        const t = sim.byId.get(u.order.id); if (!t || !this.canCarry(t, u)) { sim.clearOrder(u); sim.halt(u); continue; }
        if (G.dist(u.hex, t.hex) <= t.def.transport.pickup_dropoff_range_hex) { this.board(t, u); continue; }
        if (!u.moving || (sim.tickNo + u.id) % 20 === 0) { sim.goNear(u, t.hex, t.def.transport.pickup_dropoff_range_hex); if (!u.moving) { u.order.tries = (u.order.tries || 0) + 1; if (u.order.tries > 6) sim.clearOrder(u); } }
      } else if (u.order.t === 'unload') {
        const c = u.order.hex;
        if (this.dropCells(u, c).some((x) => G.dist(x, c) <= 1) || !u.moving) { u.order.err = this.unload(u, c); sim.clearOrder(u); sim.halt(u); }
      }
    }
  }
}
