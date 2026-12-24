// Every playable map: 3v3, with exact 180-degree rotation so both sides are equal.
// Layouts are authored on a 22-radius board (1,519 hexes) and enlarged to MAP_SCALE when a match starts (2,977 hexes).
import { HexGrid, DIRS, HEX_STEP } from '../shared/HexMath.js';
import { T, PASS, CFG, PALETTES } from '../shared/GameConfig.js';
import { STORY_MAPS } from './StoryMaps.js';

export const MAP_SCALE = 31 / 22;
const k = (a, b) => a + ',' + b;
const set = (...p) => new Set(p.map(([a, b]) => k(a, b)));
const G_ = T.GRASS, dist0 = (a, b) => Math.max(a, a / 2 + b); // hex distance from the centre, from |q| and |row|
const ripple = (q, v, f, p = 0) => Math.sin(q * f + p) * 0.6 + Math.sin(v * f * 1.31 + p * 1.7) * 0.6; // soft coast noise

// ---------------------------------------------------------------------------------------------------------------
// A map is data: `cell(q, v)` gives [terrain, level] for column q and row v (v = r + q/2, so v is a half on odd columns).
// Beaches, shallows, ramp directions and bridge arches are worked out afterwards, the same way for every map.
//   cores   the three blue ones, north to south; the red side is always the exact 180-degree rotation
//   bridges either a list of cells, or {from, d}: walk from a land hex in direction d, over the first water, until the far shore
//   lanes   routes for the west team, from home to the enemy: exit (way out of the base), legs (regroup points), head (enemy beachhead)
//   landing the hex per core where its lane reaches the base, for gates and mines (null = none)
// ---------------------------------------------------------------------------------------------------------------

// ---- Twin Channel Atoll: authored in one quadrant and mirrored ----
const WEST_COAST = { 10: 10, 11: 11.5, 12: 12, 13: 12.5, 14: 12, 15: 11.5, 16: 12, 17: 11.5, 18: 11, 19: 10.5, 20: 9 }; // |q| -> how far (in rows) land extends from the centre line
const MID_COAST = { 0: 9, 1: 9.5, 2: 9, 3: 8.5, 4: 8, 5: 7.5 };
const COVES = set([10, 0], [10, 1], [14, 12], [14, 11], [15, 11.5], [10, 10], [13, 12.5]);
const BRIDGE = [[9, 7.5], [8, 7], [7, 6.5], [6, 6]];
const FARMS = set([17, 0.5], [17, 8.5], [17, 9.5], [3, 4.5]);
const GOLD = set([12, 0], [12, 7], [0, 0], [0, 6]);
const OIL = set([5, 14.5]);
const MOUNTAIN = set([17, 4.5], [18, 4], [18, 5], [19, 4.5], [19, 3.5], [19, 5.5], [1, 1.5], [2, 2], [10, 5], [10, 12.0]);
const PLATEAU = set([10, 4], [10, 5], [11, 3.5], [11, 4.5], [11, 5.5], [12, 4], [12, 5]);
const RAMPS = set([13, 4.5], [11, 6.5], [3, 0.5], [0, 3]);
const FOREST = set([16, 4], [16, 5], [14, 6], [14, 2], [15, 2.5], [18, 2], [18, 7], [13, 9.5], [12, 10], [12, 11], [11, 10.5], [18, 11],
  [1, 7.5], [1, 8.5], [2, 8], [4, 7], [5, 3.5], [0, 15]);
const BUSH = set([11, 8.5], [11, 9.5], [13, 6.5], [13, 1.5], [11, 2.5], [14, 4], [11, 4.5], [15, 7.5],
  [4, 2], [4, 3], [5, 1.5], [2, 5], [1, 4.5], [5, 6.5], [2, 1], [3, 6.5]);
const ISLET = set([0, 14], [0, 15], [1, 14.5]);
function twinChannel(a, b) {
  const id = k(a, b);
  let land = false;
  if (a >= 10 && a <= 20) land = b <= WEST_COAST[a]; else if (a <= 5) land = b <= MID_COAST[a];
  if (COVES.has(id)) land = false;
  if (ISLET.has(id)) land = true;
  if (!land) return OIL.has(id) ? [T.OIL, -1] : [T.DEEP, -1];
  const high = PLATEAU.has(id) || Math.max(a, a / 2 + b) <= 3;
  if (MOUNTAIN.has(id)) return [T.MOUNTAIN, 2];
  if (RAMPS.has(id)) return [T.RAMP, 0.5];
  const lv = high ? 1 : 0;
  if (GOLD.has(id)) return [T.GOLD, lv];
  if (FARMS.has(id)) return [T.FARM, 0];
  if (FOREST.has(id)) return [T.FOREST, lv];
  if (BUSH.has(id)) return [T.BUSH, lv];
  if (a >= 19 && a <= 20 && b <= WEST_COAST[a] - 1) return [T.FOREST, 0];
  return [T.GRASS, lv];
}
const TWIN = {
  name: 'Twin Channel Atoll', cell: (q, v) => twinChannel(Math.abs(q), Math.abs(v)), cores: [[-16, -9], [-16, 0], [-16, 9]],
  bridges: [-1, 1].flatMap((sq) => [-1, 1].map((sv) => ({ cells: BRIDGE.map(([a, b]) => [sq * a, sv * b]) }))),
  lanes: [-1, 1].map((s) => ({ exit: [-10, s * 8], legs: [[-12, s * 9], [-3, s * 6.5], [4, s * 6], [10, s * 7]], head: [12, s * 9] })), landing: [[-10, -8], null, [-10, 8]],
};

// ---- Red Mesa Canyon: one dry basin ringed by cliffs. Two long mesas split it into three lanes around an oasis. ----
const RC = {
  farm: set([17, 0.5], [16, 9], [15, 10.5], [13, 5.5], [5, 11.5]), gold: set([12, 0], [11, 8.5], [0, 7], [18, 5], [6, 7]), oil: set([0, 1]),
  ramp: set([4, 5], [4, 9], [10, 7]), peak: set([9, 6.5], [2, 7], [14, 4], [15, 4.5], [16, 5], [17, 5.5], [13, 4.5], [8, 13], [7, 12.5], [0, 12], [1, 12.5], [12, 13], [11, 2.5], [7, 2.5]),
  tree: set([4, 0], [4, 1], [3, 3.5], [2, 4], [19, 1.5], [13, 11.5], [18, 8], [19, 6.5], [10, 12], [3, 13.5]), bush: set([1, 4.5], [6, 1], [6, 4], [8, 4], [9, 3.5], [10, 4], [13, 2.5], [14, 7], [9, 10.5], [2, 10], [3, 10.5], [5, 7.5], [1, 6.5], [7, 7.5], [12, 11], [16, 6], [10, 1]),
};
const CANYON = {
  name: 'Red Mesa Canyon', cores: [[-15, -9.5], [-16, 0], [-15, 9.5]], bridges: [],
  cell(q, v) {
    const a = Math.abs(q), b = Math.abs(v), id = k(a, b), d = dist0(a, b);
    if (d <= 2.6 || id === '3,0.5' || id === '3,1.5') return RC.oil.has(id) ? [T.OIL, -1] : [T.DEEP, -1];
    const wall = a <= 13 ? 13.6 + 0.9 * Math.sin(a * 0.9) : 21 - a / 2; if (d >= 21 || b >= wall + 0.4) return [T.MOUNTAIN, 2];
    if (RC.ramp.has(id)) return [T.RAMP, 0.5]; if (RC.peak.has(id)) return [T.MOUNTAIN, 2];
    const lv = a <= 9 && b >= 6 && b <= 8 ? 1 : 0;
    if (RC.gold.has(id)) return [T.GOLD, lv]; if (RC.farm.has(id)) return [T.FARM, 0]; if (RC.tree.has(id)) return [T.FOREST, lv]; if (RC.bush.has(id)) return [T.BUSH, lv];
    return [G_, lv];
  },
  lanes: [{ exit: [-10, -10], legs: [[-11, -10.5], [-4, -10], [4, -10], [9, -10.5]], head: [12, -10] }, { exit: [-10, 0], legs: [[-11, 0.5], [-6, 0], [6, 0], [10, 0]], head: [12, 0] }, { exit: [-10, 10], legs: [[-11, 10.5], [-4, 10], [4, 10], [9, 10.5]], head: [12, 10] }],
  landing: [null, null, null], chokes: [[-10, -10], [-10, 2], [-10, 10]],
};

// ---- Coral Ring: three home islands a side, chained by short bridges, around a ring reef with a treasure islet. ----
const CR = {
  farm: set([18, 0], [18, 1], [18, 10], [18, 11], [14, 8], [7, 1.5]), gold: set([14, 1], [13, 9.5], [0, 0], [0, 7], [7, 3.5]), oil: set([11, 5.5], [3, 13.5], [8, 12]),
  peak: set([19, 2.5], [20, 9], [15, 12.5]), tree: set([19, 0.5], [20, 0], [15, 2.5], [19, 7.5], [16, 13], [14, 12], [6, 6], [1, 5.5], [2, 8], [8, 4], [12, 11]), bush: set([13, 0.5], [16, 2], [13, 8.5], [15, 7.5], [17, 12.5], [5, 4.5], [3, 6.5], [7, 0.5], [6, 2], [1, 7.5], [12, 1], [4, 7]),
};
const CORAL = {
  name: 'Coral Ring', cores: [[-17, -10.5], [-17, 0.5], [-17, 10.5]],
  cell(q, v) {
    const a = Math.abs(q), b = Math.abs(v), id = k(a, b), d = dist0(a, b); let land = false;
    if (d <= 8.4 && d >= 4.6) land = true; if (d <= 1) land = true;                          // the ring reef and its islet
    if (a >= 3 && a <= 4 && q * v < 0) land = false;                                         // two cuts let ships into the lagoon
    const e = (x, y, rx, ry) => ((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 <= 1;               // home islands
    if (e(16, 0, 5.4, 4.2) || e(16.1, 10.6, 5.4, 4.3)) land = true; if (d > 21) land = false;
    if (!land) return CR.oil.has(id) ? [T.OIL, -1] : [T.DEEP, -1];
    if (CR.peak.has(id)) return [T.MOUNTAIN, 2]; if (CR.gold.has(id)) return [T.GOLD, 0]; if (CR.farm.has(id)) return [T.FARM, 0]; if (CR.tree.has(id)) return [T.FOREST, 0]; if (CR.bush.has(id)) return [T.BUSH, 0];
    return [G_, 0];
  },
  bridges: [{ from: [-15, -7.5], d: 1 }, { from: [-15, 7.5], d: 4 }, { from: [-12, 1], d: 5 }, { from: [-13, -8.5], d: 0 }, { from: [-13, 8.5], d: 5 }, { from: [0, -6], d: 1 }, { from: [1, -6.5], d: 0 }],
  lanes: [{ exit: [-12, -8], legs: [[-13, -8.5], [-6, -4], [6, -5], [12, -8]], head: [13, -9] }, { exit: [-11, 0.5], legs: [[-12, 0], [-7, 0.5], [7, 0.5], [12, -1]], head: [13, 0] }, { exit: [-12, 8], legs: [[-13, 8.5], [-6, 5], [6, 4], [12, 8]], head: [13, 9] }],
  landing: [[-12, -8], [-11, 0.5], [-12, 8]],
};

// ---- Maple River: a winding river from sea to sea, three crossings, and forest belts with narrow passes. ----
const MR = { // authored for the west half; the east half is the 180-degree rotation
  farm: set([-16, -10], [-16, -9], [-17, -0.5], [-17, 0.5], [-16, 9], [-16, 10], [-12, -4], [-12, 4], [-5, -8.5], [-4, 9]), gold: set([-12, -7], [-12, 7], [-12, 0], [0, 0], [-10, -5], [-5, 4.5], [-19, 5.5]), oil: set([-14, -14], [-14, 14], [-21, 1.5], [-3, -17.5]),
  peak: set([-14, -5], [-15, 5.5], [-19, -5.5], [-9, 13.5], [-8, -14], [-20, 3]), tree: set([-15, -5.5], [-16, -5], [-17, -5.5], [-14, 5], [-16, 5], [-17, 5.5], [-19, -8.5], [-19, 8.5], [-18, -11], [-18, 11], [-19, 2.5], [-19, -2.5], [-13, -13.5], [-14, 12], [-20, 0], [-11, 12.5], [-10, -13]),
  bush: set([-14, -7], [-14, 7], [-13, 1.5], [-13, -1.5], [-10, -8], [-10, 9], [-9, 0.5], [-9, -1.5], [-5, -5.5], [-6, -11], [-3, 9.5], [-7, 9.5], [-4, 1], [-11, -11.5], [-2, 12], [-16, 7], [-16, -7]), ramp: set([-13, -4.5], [-8, -5], [-8, 5], [-2, 5]),
};
const river = (v) => 2.8 * Math.sin(v * 0.3);
const MAPLE = {
  name: 'Maple River', cores: [[-15, -9.5], [-16, 0], [-15, 9.5]],
  cell(q0, v0) {
    const f = q0 > 0 || (q0 === 0 && v0 > 0) ? -1 : 1, q = q0 * f, v = v0 * f, id = k(q, v), a = -q, b = Math.abs(v), d = dist0(a, b), w = q - river(v), hw = 1.9 + 2.5 * Math.exp(-((v / 3.2) ** 2)) + Math.max(0, b - 13) * 0.75;
    const sea = d > 20.4 + ripple(q, v, 0.8) * 0.55; if (MR.oil.has(id)) return [T.OIL, -1]; if (d <= 1) return d ? [G_, 0] : [T.GOLD, 0]; if (sea || Math.abs(w) <= hw) return [T.DEEP, -1];
    if (MR.ramp.has(id)) return [T.RAMP, 0.5]; const hill = ((w + 8) / 2.7) ** 2 + ((b - 5) / 2.1) ** 2 <= 1, lv = hill ? 1 : 0;
    if (MR.gold.has(id)) return [T.GOLD, lv]; if (MR.farm.has(id)) return [T.FARM, 0]; if (MR.peak.has(id)) return [T.MOUNTAIN, 2]; if (MR.tree.has(id)) return [T.FOREST, lv]; if (MR.bush.has(id)) return [T.BUSH, lv];
    const belt = w <= -5.4 && w >= -9.6, pass = b <= 1.6 || (b >= 8.6 && b <= 11.1); if (belt && !hill && !pass) return [T.FOREST, 0];
    return [G_, lv];
  },
  bridges: [{ from: [-7, -3.5], d: 0 }, { from: [-6, -12], d: 0 }],
  lanes: [{ exit: [-10, -10], legs: [[-11, -10.5], [-4, -10], [4, -7], [9, -9.5]], head: [12, -9] }, { exit: [-10, -1], legs: [[-11, -0.5], [-6, -2], [6, 2], [10, 0]], head: [12, 0] }, { exit: [-10, 10], legs: [[-11, 10.5], [-4, 7], [4, 10], [9, 9.5]], head: [12, 9] }],
  landing: [null, null, null], chokes: [[-9, -10], [-9, 0], [-8, 10]],
};

export const LAYOUTS = { temperate_island_3v3: TWIN, arctic_volcanic_split: TWIN, red_mesa_canyon: CANYON, coral_ring: CORAL, maple_river: MAPLE };

// ---- Enlarging a layout ----
// Coasts, hills, forests and bush are stretched. Things that must keep their shape are placed one by one afterwards:
//   the ground around each Core and every resource near it keep their exact offsets, so bases feel the same as before;
//   resources out in the field move apart with the land and come in pairs, because there is more field to fight over;
//   ramps and bridges are fitted to the new cliffs and shores, two lanes wide, so armies do not queue in single file.
function enlarge(D, g) {
  const g0 = new HexGrid(22), K = g.radius / 22, n = g.n, terrain = new Uint8Array(n), level = new Float32Array(n), S = HEX_STEP;
  const at0 = ([q, v]) => g0.at(q, Math.round(v - q / 2)), spin = (c) => (c < 0 ? -1 : g.at(-g.q[c], -g.r[c])), west = (G, i) => G.q[i] < 0 || (G.q[i] === 0 && G.r[i] < 0);
  const t0 = new Uint8Array(g0.n), l0 = new Float32Array(g0.n); for (let i = 0; i < g0.n; i++) { const [t, l] = D.cell(g0.q[i], g0.r[i] + g0.q[i] / 2); t0[i] = t; l0[i] = l; }
  const grow = (i) => g.atWorld(g0.x[i] * K, g0.z[i] * K), wet = (t) => t === T.DEEP || t === T.OIL || t === T.BRIDGE, SPOT = (t) => t === T.FARM || t === T.GOLD || t === T.OIL || t === T.RAMP;
  const put = (c, t, l) => { if (c < 0) return; terrain[c] = t; level[c] = l; const j = spin(c); terrain[j] = t; level[j] = l; };
  // 1. stretch the land, one half, and rotate it for the other
  for (let i = 0; i < n; i++) if (west(g, i) || (!g.q[i] && !g.r[i])) { let x = g.x[i] / K, z = g.z[i] / K, j = g0.atWorld(x, z); while (j < 0) { x *= 0.98; z *= 0.98; j = g0.atWorld(x, z); } const t = t0[j]; put(i, t === T.OIL ? T.DEEP : SPOT(t) ? T.GRASS : t, t === T.OIL ? -1 : t === T.RAMP ? 0 : l0[j]); }
  // 2. bases keep their ground
  const c0 = D.cores.map(at0), c1 = c0.map(grow), shift = (i, b) => g.at(g.q[c1[b]] + g0.q[i] - g0.q[c0[b]], g.r[c1[b]] + g0.r[i] - g0.r[c0[b]]), taken = new Set();
  c0.forEach((c, b) => { for (const j of g0.disc(c, 3)) if (!wet(t0[j]) && t0[j] !== T.RAMP) { const h = shift(j, b); put(h, t0[j], l0[j]); taken.add(h); } });
  // 3. resources
  const fits = (c, t, lv) => c >= 0 && !taken.has(c) && !taken.has(spin(c)) && (t === T.OIL ? terrain[c] === T.DEEP && [...g.disc(c, 1)].every((j) => terrain[j] === T.DEEP) : !wet(terrain[c]) && terrain[c] !== T.MOUNTAIN && !SPOT(terrain[c]) && level[c] === lv);
  for (let i = 0; i < g0.n; i++) {
    const t = t0[i]; if (!SPOT(t) || t === T.RAMP || !(west(g0, i) || (!g0.q[i] && !g0.r[i]))) continue; let b = -1, bd = 7; c0.forEach((c, q) => { const d = g0.dist(c, i); if (d < bd) { bd = d; b = q; } }); if (b >= 0 && bd <= 3) continue; // already part of the base
    const home = b >= 0 && t !== T.OIL, want = home ? shift(i, b) : grow(i), lv = t === T.OIL ? -1 : t === T.FARM ? 0 : l0[i]; let left = !home ? 2 : 1; if (want < 0) continue; if (!g.q[want] && !g.r[want]) { put(want, t, lv); taken.add(want); put(g.nb[want * 6 + 3], t, lv); taken.add(g.nb[want * 6 + 3]); continue; }
    for (const c of g.disc(want, 3)) if (left && fits(c, t, lv)) { put(c, t, lv); taken.add(c); left--; }
  }
  // 4. ramps: the nearest spot at the foot of a cliff with room above and below, plus a second lane beside it
  const slope = (c, d) => { const up = g.nb[c * 6 + d], dn = g.nb[c * 6 + (d + 3) % 6], ok = (x) => x >= 0 && !wet(terrain[x]) && terrain[x] !== T.MOUNTAIN && terrain[x] !== T.RAMP; return c >= 0 && ok(c) && !SPOT(terrain[c]) && level[c] === 0 && ok(up) && ok(dn) && level[up] === 1 && level[dn] === 0; }, clear = (c) => { if (terrain[c] === T.FOREST) put(c, T.GRASS, level[c]); };
  for (let i = 0; i < g0.n; i++) if (t0[i] === T.RAMP && west(g0, i)) {
    let best = null; for (const c of g.disc(grow(i), 4)) for (let d = 0; d < 6; d++) if (slope(c, d)) { const s = g.dist(c, grow(i)) + (slope(g.nb[c * 6 + (d + 1) % 6], d) || slope(g.nb[c * 6 + (d + 2) % 6], d) || slope(g.nb[c * 6 + (d + 4) % 6], d) || slope(g.nb[c * 6 + (d + 5) % 6], d) ? 0 : 1.5); if (!best || s < best.s) best = { s, c, d }; }
    if (!best) continue; const { c, d } = best, lay = (x) => { clear(g.nb[x * 6 + d]); clear(g.nb[x * 6 + (d + 3) % 6]); put(x, T.RAMP, 0.5); }, mate = [1, 5, 2, 4].map((q) => g.nb[c * 6 + (d + q) % 6]).find((x) => slope(x, d)); lay(c); if (mate !== undefined && slope(mate, d)) lay(mate);
  }
  // 5. bridges: walk every authored one again on the new shores
  const spans = [], used = new Set(), solid = (c) => c >= 0 && !wet(terrain[c]) && terrain[c] !== T.MOUNTAIN && terrain[c] !== T.RAMP, walk = (from, d) => { if (!solid(from)) return null; let c = from, shore = from, s = 0; while (c >= 0 && solid(c) && s++ < 5) { shore = c; c = g.nb[c * 6 + d]; } const cells = []; while (c >= 0 && wet(terrain[c]) && cells.length < 9) { if (used.has(c)) return null; cells.push(c); c = g.nb[c * 6 + d]; } return cells.length && solid(c) && level[shore] === 0 && level[c] === 0 ? { cells, shore, end: c, d } : null; };
  const old = []; for (const b of D.bridges) { if (b.cells) { const c = b.cells.map(at0); let d = 0; while (g0.nb[c[0] * 6 + d] !== c[1]) d++; if (west(g0, c[0])) old.push([g0.nb[c[0] * 6 + (d + 3) % 6], d, g0.nb[c[c.length - 1] * 6 + d]]); } else { const a = at0(b.from); let c = a, w = 0; do { c = g0.nb[c * 6 + b.d]; if (c >= 0 && wet(t0[c])) w++; } while (c >= 0 && (!w || wet(t0[c]))); old.push([a, b.d, c]); } }
  for (const [a, d, e] of old) {
    const A = grow(a), E = e >= 0 ? grow(e) : A; let best = null; for (const s of g.disc(A, 3)) { const w = walk(s, d); if (!w) continue; const v = w.cells.length + g.dist(w.shore, A) * 0.5 + g.dist(w.end, E) * 0.5 + ([1, 2, 4, 5].some((q) => walk(g.nb[w.shore * 6 + (d + q) % 6], d)) ? 0 : 1.5); if (!best || v < best.v) best = { v, w }; }
    if (!best) continue; const lay = (w) => { for (const c of w.cells) { used.add(c); used.add(spin(c)); } spans.push(w.cells, w.cells.map(spin)); for (const x of [w.shore, w.end]) if (terrain[x] !== T.GOLD) put(x, T.GRASS, 0); }; lay(best.w);
    const beside = [1, 5, 2, 4].map((q) => walk(g.nb[best.w.shore * 6 + (d + q) % 6], d)).filter((w) => w && w.cells.length <= best.w.cells.length + 2 && w.cells.some((c) => best.w.cells.some((x) => g.dist(c, x) === 1))).sort((x, y) => x.cells.length - y.cells.length)[0]; if (beside) lay(beside);
  }
  return { terrain, level, spans, cores: c1 };
}
const ARCH = { 1: [1.2], 2: [1.7, 1.7], 3: [1.7, 2.9, 1.7], 4: [1.7, 3.5, 3.5, 1.7], 5: [1.7, 3.4, 3.8, 3.4, 1.7], 6: [1.7, 3.4, 3.9, 3.9, 3.4, 1.7] };

export function generateMap(palette = 'temperate_island_3v3', scale = MAP_SCALE) {
  const D = LAYOUTS[palette] || STORY_MAPS[palette] || TWIN, story = !!D.radius, look = D.look || palette, g = new HexGrid(D.radius || Math.round(22 * scale)), n = g.n, K = story ? 1 : g.radius / 22, cellAt = ([q, v]) => (K === 1 ? g.at(q, Math.round(v - q / 2)) : g.atWorld(q * 9 * K, v * HEX_STEP * K)), big = K === 1 ? null : enlarge(D, g);
  const terrain = big ? big.terrain : new Uint8Array(n), level = big ? big.level : new Float32Array(n), surf = new Float32Array(n), axis = new Int8Array(n).fill(-1);
  const pass = new Uint8Array(n), hash = new Float32Array(n);
  const v = (i) => g.r[i] + g.q[i] / 2;
  for (let i = 0; i < n; i++) {
    if (!big) { const [t, l] = D.cell(g.q[i], v(i)); terrain[i] = t; level[i] = l; }
    let h = Math.sin(g.q[i] * 127.1 + g.r[i] * 311.7) * 43758.5453; hash[i] = h - Math.floor(h);
  }
  const isWater = (i) => terrain[i] === T.DEEP || terrain[i] === T.SHALLOW || terrain[i] === T.OIL || terrain[i] === T.BRIDGE;
  // Lay the bridges first: both shores stay clear of anything but beach
  const spans = big ? big.spans : []; if (!big) for (const b of D.bridges || []) {
    if (b.cells) { spans.push(b.cells.map(cellAt)); continue; }
    for (const [from, d] of [[cellAt(b.from), b.d], [cellAt(b.from.map((x) => -x)), (b.d + 3) % 6]].slice(0, story ? 1 : 2)) { // each authored bridge has a rotated twin, except on story maps
      const span = []; let c = g.nb[from * 6 + d], shore = from; for (let s = 0; s < 6 && c >= 0 && !isWater(c); s++) { shore = c; c = g.nb[c * 6 + d]; } while (c >= 0 && isWater(c) && span.length < 7) { span.push(c); c = g.nb[c * 6 + d]; }
      if (!span.length || c < 0 || isWater(c) || terrain[span[0]] === T.BRIDGE) continue; for (const x of [shore, c]) if (terrain[x] !== T.GOLD) { terrain[x] = T.GRASS; level[x] = 0; } spans.push(span);
    }
  }
  for (const s of spans) for (const c of s) { terrain[c] = T.BRIDGE; level[c] = 0; }
  // Beaches and shallows follow the coastline.
  for (let i = 0; i < n; i++) {
    let coast = false;
    for (let d = 0; d < 6; d++) { const j = g.nb[i * 6 + d]; if (j >= 0 && isWater(i) !== isWater(j)) coast = true; }
    if (coast && terrain[i] === T.GRASS && level[i] === 0) terrain[i] = T.SAND;
    if (coast && terrain[i] === T.DEEP) { terrain[i] = T.SHALLOW; level[i] = -0.5; }
  }
  for (let i = 0; i < n; i++) surf[i] = CFG.levelY[level[i]];
  // Ramps: uphill direction must lead to a plateau and downhill to open low ground.
  for (let i = 0; i < n; i++) if (terrain[i] === T.RAMP) {
    const twin = story ? i : g.at(-g.q[i], -g.r[i]);
    if (twin < i && axis[twin] >= 0) { axis[i] = (axis[twin] + 3) % 6; continue; }  // keep rotational fairness exact
    let best = -1;
    for (const d of g.q[i] === 0 ? [1, 4, 0, 2, 3, 5] : [0, 1, 2, 3, 4, 5]) {
      const up = g.nb[i * 6 + d], dn = g.nb[i * 6 + (d + 3) % 6];
      if (up < 0 || dn < 0) continue;
      if (level[up] === 1 && level[dn] === 0 && (PASS[terrain[up]] & 1) && (PASS[terrain[dn]] & 1) && terrain[dn] !== T.BRIDGE) { best = d; if (terrain[up] !== T.GOLD) break; }
    }
    axis[i] = best;
  }
  // Bridges: straight spans, decks arch over the channel so ships pass beneath.
  for (const cells of spans) {
    let dir = -1; for (let d = 0; d < 6; d++) if (cells.length > 1 && g.nb[cells[0] * 6 + d] === cells[1]) dir = d;
    if (dir < 0) for (let d = 0; d < 3; d++) if (!isWater(g.nb[cells[0] * 6 + d]) && !isWater(g.nb[cells[0] * 6 + d + 3])) dir = d;
    cells.forEach((c, j) => { axis[c] = dir; const L = cells.length; surf[c] = ARCH[L]?.[j] ?? Math.min(3.9, 1.7 + Math.min(j, L - 1 - j) * 1.5); level[c] = 0; });
  }
  for (let i = 0; i < n; i++) pass[i] = PASS[terrain[i]];
  // Spawns: blue north to south on the west side; red is the exact 180-degree rotation.
  // Story maps name the slots that exist; the others get an empty corner of the board.
  const blue = big ? big.cores : story ? [] : D.cores.map(cellAt);
  const cores = story ? [0, 1, 2, 3, 4, 5, 6, 7].map((s) => (D.cores[s] ? cellAt(D.cores[s]) : 0)) : [...blue, ...blue.map((c) => g.at(-g.q[c], -g.r[c]))];
  const farms = cores.map((c) => {
    const adj = []; for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && terrain[j] === T.FARM) adj.push(j); }
    return adj;
  });
  const map = { name: D.name, palette: look, story, grid: g, n, terrain, level, surf, axis, pass, hash, cores, farms, isWater: (i) => isWater(i), core: (s) => !story || !!D.cores[s] };
  // Colours for a cell; some maps change palette from one half to the other
  const P = PALETTES[look], E = P.east ? { ...P, ...P.east } : P; map.pal = P; map.palAt = (i) => (g.q[i] > 0 ? E : P);
  // Routes for the bots, per team. Waypoints settle on the nearest open ground; red uses the rotated copy.
  const open = (c) => c >= 0 && (pass[c] & 1) && terrain[c] !== T.BRIDGE, settle = (p) => { const c = cellAt(p); if (c < 0 || open(c)) return c; for (const j of g.disc(c, 4)) if (open(j) && level[j] !== 0.5) return j; return c; }, spin = (c) => (c < 0 ? -1 : g.at(-g.q[c], -g.r[c]));
  if (story) { map.landStep = (i, d) => landStep(map, i, d); const lane = (F) => { const [a, b] = F.map((p) => cellAt(p)), road = walkRoad(map, a, b), pick = (t) => { const c = road[Math.round(t * (road.length - 1))]; return open(c) ? c : [...g.disc(c, 4)].find(open) ?? c; }, L = Math.max(1, road.length - 1), near = Math.min(0.3, 6 / L); return { exit: pick(near), legs: [near, 0.4, 0.6, 1 - near].map(pick), head: pick(1 - near) }; }, L = (D.lanes || [D.front]).map(lane); map.lanes = [L, L.map((l) => ({ exit: l.head, legs: [...l.legs].reverse(), head: l.exit }))]; map.landing = map.chokes = cores.map(() => -1); map.landings = cores.map(() => []); map.baseQ = D.baseQ ?? 5; map.scale = Math.max(1, D.radius / 22); map.at = cellAt; }
  else {
  const west = D.lanes.map((l) => ({ exit: settle(l.exit), legs: l.legs.map(settle), head: settle(l.head) })); map.lanes = [west, west.map((l) => ({ exit: spin(l.exit), legs: l.legs.map(spin), head: spin(l.head) }))];
  const land = D.landing.map((p) => (p ? cellAt(p) : -1)), choke = (D.chokes || D.landing).map((p) => (p ? settle(p) : -1)); map.landing = [...land, ...land.map(spin)]; map.chokes = [...choke, ...choke.map(spin)]; map.baseQ = (D.baseQ ?? 9.5) * K; map.scale = K;
  // Every land hex that opens onto a bridge at a base entrance: one per lane
  const door = (c) => { if (c < 0) return []; const o = []; for (const h of g.disc(c, big ? 4 : 1)) if (open(h) && [0, 1, 2, 3, 4, 5].some((d) => terrain[g.nb[h * 6 + d]] === T.BRIDGE && landStep(map, h, d))) o.push(h); const f = o[0]; return f === undefined ? [] : o.filter((h) => g.dist(h, f) <= 1).slice(0, 2); }; map.landings = map.landing.slice(0, 3).map(door); map.landings.push(...map.landings.map((L) => L.map(spin))); if (big) map.landing = map.landings.map((L) => L[0] ?? -1);
  }
  map.landStep = (i, d) => landStep(map, i, d);
  map.groundY = (x, z, i) => groundY(map, x, z, i);
  map.waterY = (i) => (terrain[i] === T.SHALLOW ? -1.2 : -1.8);
  map.harborOk = (i) => {
    if (terrain[i] !== T.SHALLOW) return false;
    for (let d = 0; d < 6; d++) { const j = g.nb[i * 6 + d]; if (j >= 0 && terrain[j] === T.SAND && level[j] === 0) return true; }
    return false;
  };
  map.buildable = (i) => { const t = terrain[i]; return t === T.SAND || t === T.GRASS || t === T.FARM || t === T.GOLD; };
  // Which body of water each hex belongs to, and how big it is: a harbor on a pond is no use to a navy
  const sea = new Int16Array(n).fill(-1), seaSize = []; for (let i = 0; i < n; i++) if ((pass[i] & 2) && sea[i] < 0) { const q = [i], id = seaSize.length; let m = 0; sea[i] = id; while (q.length) { const c = q.pop(); m++; for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && (pass[j] & 2) && sea[j] < 0) { sea[j] = id; q.push(j); } } } seaSize.push(m); } map.sea = sea; map.seaSize = seaSize;
  return map;
}

// The shortest way on foot between two hexes, or a straight line where only a ship gets there
function walkRoad(m, a, b) {
  const g = m.grid, from = new Int32Array(m.n).fill(-2), q = [a]; from[a] = -1;
  for (let i = 0; i < q.length && from[b] === -2; i++) for (let d = 0; d < 6; d++) if (landStep(m, q[i], d)) { const j = g.nb[q[i] * 6 + d]; if (from[j] === -2) { from[j] = q[i]; q.push(j); } }
  if (from[b] === -2) return g.line(a, b); const o = []; for (let c = b; c >= 0; c = from[c]) o.unshift(c); return o;
}
// Can a ground unit step from cell i in direction d? Ramps and bridges are entered along their axis only.
function landStep(m, i, d) {
  const j = m.grid.nb[i * 6 + d];
  if (j < 0 || !(m.pass[j] & 1)) return false;
  const ti = m.terrain[i], tj = m.terrain[j], opp = (d + 3) % 6;
  if (Math.abs(m.level[i] - m.level[j]) > 0.5) return false;
  if (ti === T.RAMP || ti === T.BRIDGE) if (m.axis[i] !== d && m.axis[i] !== opp) return false;
  if (tj === T.RAMP || tj === T.BRIDGE) if (m.axis[j] !== d && m.axis[j] !== opp) return false;
  return true;
}
const DX = DIRS.map((_, d) => Math.cos(Math.PI / 6 + d * Math.PI / 3)), DZ = DIRS.map((_, d) => Math.sin(Math.PI / 6 + d * Math.PI / 3));
function groundY(m, x, z, i) {
  const t = m.terrain[i];
  if (t !== T.RAMP && t !== T.BRIDGE) return m.surf[i];
  const ax = m.axis[i]; if (ax < 0) return m.surf[i];
  let s = (x - m.grid.x[i]) * DX[ax] + (z - m.grid.z[i]) * DZ[ax];
  const half = HEX_STEP / 2; s = Math.max(-half, Math.min(half, s));
  if (t === T.RAMP) return 1.75 + 3.5 * s / HEX_STEP;
  const j = m.grid.nb[i * 6 + (s >= 0 ? ax : (ax + 3) % 6)];
  const h0 = m.surf[i];
  if (j >= 0 && m.terrain[j] === T.BRIDGE) return h0 + (m.surf[j] - h0) * Math.abs(s) / HEX_STEP;
  return h0 * (1 - Math.abs(s) / half);
}
