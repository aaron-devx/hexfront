// Hex A* with elevation + domain bitmasks, and a shared cache so a whole command batch reuses one result.
import { DOMAIN_MASK, T } from '../shared/GameConfig.js';

// Ways of moving on top of the plain domains. Builders walk straight through their own team's buildings and walls.
// Everyone else only squeezes through when there is no other way out (see Match.route). Enemy buildings stop everybody.
const MASK = { ...DOMAIN_MASK, worker: DOMAIN_MASK.infantry, squeeze: DOMAIN_MASK.infantry, workboat: DOMAIN_MASK.naval, squeezeboat: DOMAIN_MASK.naval };
const GHOST = { worker: 0.4, workboat: 0.4, squeeze: 2.5, squeezeboat: 2.5 }; // extra cost per building walked through
const boat = (d) => d === 'naval' || d === 'workboat' || d === 'squeezeboat';

export class PathfindingService {
  constructor(sim) {
    this.sim = sim; const n = sim.map.n;
    this.g = new Float32Array(n); this.f = new Float32Array(n); this.from = new Int16Array(n);
    this.stamp = new Int32Array(n); this.closed = new Int32Array(n); this.gen = 0;
    this.heap = new Int16Array(n * 6 + 8); this.cache = new Map(); this.version = -1; this.calls = 0; this.hits = 0;
  }
  // Is a cell blocked by a structure for this team?
  blocked(team, j, mask, ghost = false) {
    const s = this.sim.structAt[j]; if (ghost && s && s.team === team) return false;
    if (!s || s.def.mine || (!s.done && !s.started && !this.solid)) return false;
    if (s.type === 'gate' && (s.done || this.solid) && s.team === team && (mask & 1)) return false;
    return true;
  }
  // Walls and gates stand on the side between two hexes. Is that side shut for this team?
  shut(team, i, d, ghost = false) {
    const s = this.sim.edgeAt[i * 6 + d]; if (ghost && s && s.team === team) return null;
    if (!s || s.dead || (!s.done && !s.started && !this.solid)) return null;
    if (s.type === 'gate' && (s.done || this.solid) && s.team === team) return null;
    return s;
  }
  between(team, a, b, ghost = false) { const nb = this.sim.map.grid.nb; for (let d = 0; d < 6; d++) if (nb[a * 6 + d] === b) return this.shut(team, a, d, ghost); return null; }
  // First thing in the way along a route: {k, s} = index of the cell that cannot be entered and the building or wall to blame
  firstBlock(team, domain, from, cells) {
    let a = from; for (let k = 0; k < cells.length; k++) { const c = cells[k], w = boat(domain) || domain === 'air' ? null : this.between(team, a, c, domain in GHOST); if (w) return { k, s: w }; if (!this.open(team, domain, c)) return { k, s: this.sim.structAt[c] }; a = c; } return null;
  }
  canStep(team, domain, i, d) {
    const m = this.sim.map, j = m.grid.nb[i * 6 + d]; if (j < 0) return false;
    if (domain === 'air') return true;
    const gh = domain in GHOST; if (boat(domain)) return !!(m.pass[j] & 2) && !this.blocked(team, j, 2, gh);
    return m.landStep(i, d) && !this.blocked(team, j, 1, gh) && !this.shut(team, i, d, gh);
  }
  open(team, domain, j) {
    if (j < 0) return false; const m = this.sim.map;
    if (domain === 'air') return true;
    const mask = MASK[domain];
    return !!(m.pass[j] & mask) && !this.blocked(team, j, mask, domain in GHOST);
  }
  // Returns {cells, reached}. `within`: stop at that hex distance. `los`: require a clear shot there. `breach`: route through enemy buildings at a cost.
  find(team, domain, from, to, { within = 0, los = false, breach = false, danger = null, block = -1 } = {}) {
    const sim = this.sim;
    if (this.version !== sim.navVersion) { this.cache.clear(); this.version = sim.navVersion; }
    const key = danger || block !== -1 || breach === 'own' || this.solid ? null : `${team}|${domain}|${from}|${to}|${within}|${los ? 1 : 0}${breach ? 1 : 0}`;
    this.calls++;
    if (key) { const c = this.cache.get(key); if (c) { this.hits++; return c; } }
    // Someone passing through buildings should still end up standing in the open if there is any open spot in reach
    let res = this._astar(team, domain, from, to, within, los, breach, danger, block, domain in GHOST); if (domain in GHOST && !res.reached) res = this._astar(team, domain, from, to, within, los, breach, danger, block);
    if (key) { if (this.cache.size > 1500) this.cache.clear(); this.cache.set(key, res); }
    return res;
  }
  _astar(team, domain, from, to, within, los, breach, danger, block = -1, outside = false) {
    const sim = this.sim, m = sim.map, G = m.grid, nb = G.nb, gen = ++this.gen, { g, f, from: par, stamp, closed, heap } = this;
    let hn = 0;
    const push = (i) => { let c = hn++; heap[c] = i; while (c > 0) { const p = (c - 1) >> 1; if (f[heap[p]] <= f[heap[c]]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } };
    const pop = () => { const top = heap[0]; heap[0] = heap[--hn]; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= hn) break; if (c + 1 < hn && f[heap[c + 1]] < f[heap[c]]) c++; if (f[heap[p]] <= f[heap[c]]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; p = c; } return top; };
    g[from] = 0; f[from] = G.dist(from, to); par[from] = -1; stamp[from] = gen; push(from);
    let best = from, bestH = G.dist(from, to), goal = -1;
    const gc = GHOST[domain] || 0, gh = gc > 0, isBoat = boat(domain), indoors = (i) => { const s = sim.structAt[i]; return !!s && !s.def.mine && (s.done || s.started || i === to); };
    const mask = MASK[domain], destBlocked = domain !== 'air' && !this.open(team, domain, to);
    const w = within || (destBlocked ? 1 : 0);
    while (hn) {
      const i = pop(); if (closed[i] === gen) continue; closed[i] = gen;
      const h = G.dist(i, to);
      if (h < bestH && !(outside && i !== from && indoors(i))) { bestH = h; best = i; }
      if (h <= w && !(outside && i !== from && indoors(i)) && (!los || sim.losClear(i, to, domain === 'air')) && (i !== to || !destBlocked || i === from)) { goal = i; break; }
      for (let d = 0; d < 6; d++) {
        const j = nb[i * 6 + d]; if (j < 0 || closed[j] === gen || j === block) continue;
        let c = 1;
        if (isBoat) { if (!(m.pass[j] & 2)) continue; }
        else if (domain !== 'air') { if (!m.landStep(i, d)) continue; if (m.terrain[j] === T.RAMP) c = 1.2;
          const w = this.shut(team, i, d, gh); if (w) { if (!breach || (w.team === team && breach !== 'own')) continue; c += 1.5 + w.hp / 500; } else { const G = sim.edgeAt[i * 6 + d]; if (G && G.locked && G.team === team && !gh) c += 14; } }
        if (gh && sim.structAt[j] && sim.structAt[j].team === team && !sim.structAt[j].def.mine) c += gc;
        if (domain !== 'air' && this.blocked(team, j, mask, gh)) {
          const s = sim.structAt[j]; if (!breach || (s.team === team && breach !== 'own')) continue; c += 1.5 + s.hp / 500;
        }
        if (danger) c += danger[j];
        const ng = g[i] + c;
        if (stamp[j] !== gen || ng < g[j] - 1e-4) { g[j] = ng; f[j] = ng + Math.max(0, G.dist(j, to) - w) * 1.001; par[j] = i; stamp[j] = gen; push(j); }
      }
    }
    const end = goal >= 0 ? goal : best, cells = [];
    for (let i = end; i >= 0 && i !== from; i = par[i]) cells.push(i);
    cells.reverse();
    return { cells: Int16Array.from(cells), reached: goal >= 0, end };
  }
}
