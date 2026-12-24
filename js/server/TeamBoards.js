// The boards of chapters 2 to 8, for teams of two to four. Each one is a kind of land (KINDS) shaped by a seed and a few numbers, so
// every mission gets its own ground. The land itself is the same for both sides, turned by 180 degrees; only `fort` gives red the high ground.
// board({ kind, look, name, blue, red, seed, ... }) returns the same data as a hand-made board in StoryMaps.js.
import { HexGrid } from '../shared/HexMath.js';
import { T } from '../shared/GameConfig.js';
const RADIUS = [0, 15, 17, 20, 23], BLUE = [0, 1, 2, 6], RED = [3, 4, 5, 7], WET = 1, ROCK = 2, WOOD = 3, HIGH = 4;
const dist0 = (q, v) => Math.max(Math.abs(q), Math.abs(q) / 2 + Math.abs(v)), oval = (q, v, x, y, rx, ry) => ((q - x) / rx) ** 2 + ((v - y) / ry) ** 2;
// What lies at column q, row v: nothing (open ground), WET, ROCK, WOOD or HIGH. R: size of the board, p: its numbers, w: a wave that is the same on both sides
const KINDS = {
  river: (q, v, R, p) => (Math.abs(q - p.bend * Math.sin(v * p.f)) <= p.w ? WET : 0),
  delta: (q, v, R, p) => (Math.abs(Math.abs(q) - R * 0.27 - Math.cos(v * p.f) * 1.2) <= p.w * 0.8 ? WET : 0),
  lake: (q, v, R, p) => { const o = oval(q, v, 0, 0, R * 0.36, R * 0.34); return o <= 1 && o >= 0.17 ? WET : 0; },
  lakes: (q, v, R) => (oval(q, v, 0, R * 0.47, R * 0.3, R * 0.22) <= 1 || oval(q, v, 0, -R * 0.47, R * 0.3, R * 0.22) <= 1 ? WET : oval(q, v, 0, 0, 2.2, 1.7) <= 1 ? HIGH : 0),
  canyon: (q, v, R, p) => { const n = p.lanes || 2, s = R * 0.92 / n, m = Math.abs(((v + Math.sin(q * 0.5) * 0.7) / s + (n % 2 ? 0.5 : 0)) % 1); return Math.abs(q) < R * 0.42 && Math.min(m, 1 - m) * s <= 1.05 && Math.abs(v) < R * 0.86 && Math.abs(q) > 1.4 * (p.gap ?? 1) ? ROCK : 0; },
  mesa: (q, v, R) => (oval(q, v, 0, 0, R * 0.3, R * 0.42) <= 1 ? HIGH : 0),
  woods: (q, v, R, p) => { const s = R * 0.92 / (p.lanes || 3), m = ((v + Math.sin(q * 0.4) * 1.4) / s + ((p.lanes || 3) % 2 ? 0 : 0.5)), d = Math.abs(m - Math.round(m)) * s; return Math.abs(q) < R * 0.46 && d > 1.7 && Math.abs(q) > 1.8 ? WOOD : 0; },
  maze: (q, v, R, p) => { const k = Math.round(q / 5), c = k * 5; if (Math.abs(k) > 1 || Math.abs(q - c) > 0.6 || Math.abs(v) > R * 0.8) return 0; const g = R * 0.32; return k === 0 ? (Math.abs(Math.abs(v) - g) <= 2 ? 0 : ROCK) : Math.abs(v) <= 2 || Math.abs(Math.abs(v) - R * 0.6) <= 1.8 ? 0 : ROCK; },
  ridge: (q, v, R) => (Math.abs(Math.abs(q) - R * 0.24) <= 1.6 ? HIGH : oval(q, v, 0, 0, 1.6, 2.2) <= 1 ? WET : 0),
  waist: (q, v, R, p) => (oval(q, v, 0, R * 0.85, R * 0.5, R * (p.pinch || 0.5)) <= 1 || oval(q, v, 0, -R * 0.85, R * 0.5, R * (p.pinch || 0.5)) <= 1 ? WET : 0),
  isles: (q, v, R, p) => { const a = Math.abs(q); if (a <= R * 0.17) return Math.abs(v) <= R * 0.62 ? 0 : WET; if (a <= R * 0.17 + 2.4) return WET; return p.cuts.some((c) => Math.abs(v - c) <= 0.8) ? WET : 0; },
  open: (q, v, R) => (Math.abs(q) < R * 0.42 && oval(q, v, 0, 0, 2.6, 2) > 1 ? WET : 0), // one bridge over a small rock in the middle, and a lot of water
  fort: (q, v, R) => (q > R * 0.24 ? HIGH : Math.abs(q + R * 0.1) < 1.1 && Math.abs(Math.abs(v) - R * 0.4) > 2.2 && Math.abs(v) > 2 ? ROCK : 0),
};
export function board(o) {
  const N = Math.max(o.blue, o.red), R = o.radius || RADIUS[N], g = new HexGrid(R), n = g.n, vOf = (i) => g.r[i] + g.q[i] / 2; let s = o.seed * 7919 + 13; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const p = { bend: 1 + rnd() * 2.2, f: 0.2 + rnd() * 0.12, w: 1.5, cuts: [], ...o }, land = KINDS[o.kind], rim = o.rim ?? (/canyon|maze/.test(o.kind) ? 'rock' : 'sea'), a = rnd() * 6, b = 0.6 + rnd() * 0.4;
  // Core places: spread along each side, the outer ones a little nearer to the middle
  const row = (k) => { const reach = R * (k === 1 ? 0 : k === 2 ? 0.34 : k === 3 ? 0.5 : 0.555); return Array.from({ length: k }, (_, i) => { const v = k === 1 ? 0 : -reach + 2 * reach * i / (k - 1), q = Math.round(R * 0.77 - Math.max(0, Math.abs(v) - R * 0.3) * 0.62); return [q, Math.round(v - q / 2) + q / 2]; }); };
  const cores = {}; row(o.blue).forEach(([q, v], i) => { cores[BLUE[i]] = [-q, -v]; }); row(o.red).forEach(([q, v], i) => { cores[RED[i]] = [q, v]; });
  if (o.kind === 'isles') { const V = row(N).map((c) => c[1]).sort((x, y) => x - y); for (let i = 1; i < V.length; i++) p.cuts.push((V[i] + V[i - 1]) / 2); }
  const at = ([q, v]) => g.at(q, Math.round(v - q / 2)), spin = (i) => g.at(-g.q[i], -g.r[i]), C = Object.values(cores).map(at), t = new Uint8Array(n), lv = new Float32Array(n), first = (i) => g.q[i] < 0 || (g.q[i] === 0 && g.r[i] <= 0), put = (i, type, l = lv[i]) => { t[i] = type; lv[i] = l; }, both = (i, type, l) => { put(i, type, l); put(spin(i), type, l); };
  // 1. the land
  const set = (i) => { const q = g.q[i], v = vOf(i), coast = R - 1.5 + (Math.sin(q * b + a) + Math.sin(v * b * 1.3 + a * 2)) * 0.45, k = dist0(q, v) > coast ? (rim === 'rock' ? ROCK : WET) : land(q, v, R, p); return k === WET ? [T.DEEP, -1] : k === ROCK ? [T.MOUNTAIN, 2] : k === WOOD ? [T.FOREST, 0] : k === HIGH ? [T.GRASS, 1] : [T.GRASS, 0]; };
  for (let i = 0; i < n; i++) if (first(i) || o.kind === 'fort') { const [x, l] = set(i); if (o.kind === 'fort') put(i, x, l); else both(i, x, l); }
  // 2. room around every Core, with its first fields
  const home = new Set(); for (const c of C) { const up = o.kind === 'fort' && g.q[c] > 0 ? 1 : 0; for (const j of g.disc(c, 3)) { home.add(j); if (dist0(g.q[j], vOf(j)) < R - 1) put(j, T.GRASS, up); } }
  for (const c of C) { const side = g.q[c] < 0 ? 0 : 3, back = g.nb[c * 6 + (side + 3) % 6], x = g.nb[c * 6 + (side + 2) % 6], y = g.nb[c * 6 + (side + 4) % 6]; for (const h of [x, g.nb[x * 6 + (side + 2) % 6], g.nb[y * 6 + (side + 4) % 6], back]) if (h >= 0) put(h, T.FARM, lv[h]); const far = g.nb[g.nb[g.nb[c * 6 + (side + 1) % 6] * 6 + (side + 1) % 6] * 6 + (side + 1) % 6]; if (far >= 0 && t[far] === T.GRASS) put(far, T.GOLD, lv[far]); }
  // 3. ramps up every cliff: as many places as asked for, spread out, two hexes wide
  const dry = (i) => i >= 0 && t[i] !== T.DEEP && t[i] !== T.MOUNTAIN && t[i] !== T.FOREST && t[i] !== T.RAMP, slope = (i) => { if (!dry(i) || lv[i] !== 0 || t[i] !== T.GRASS || home.has(i)) return -1; for (let d = 0; d < 6; d++) { const u = g.nb[i * 6 + d], w = g.nb[i * 6 + (d + 3) % 6]; if (dry(u) && dry(w) && lv[u] === 1 && lv[w] === 0) return d; } return -1; };
  const ramps = [], S = []; for (let i = 0; i < n; i++) if ((first(i) || o.kind === 'fort') && slope(i) >= 0) S.push(i); S.sort((x, y) => Math.abs(vOf(x)) - Math.abs(vOf(y))); const wish = o.ramps || 3, vs = Array.from({ length: wish }, (_, i) => (wish === 1 ? 0 : (i / (wish - 1) * 2 - 1) * R * 0.42));
  for (const v of vs) for (const side of o.kind === 'ridge' ? [-1, -0.3] : [-1]) { const i = S.filter((x) => slope(x) >= 0 && !ramps.some((r) => g.dist(r, x) < 3)).sort((x, y) => Math.abs(vOf(x) - v) + Math.abs(g.q[x] - side * R * 0.33) * 0.5 - Math.abs(vOf(y) - v) - Math.abs(g.q[y] - side * R * 0.33) * 0.5)[0]; if (i === undefined) continue; const d = slope(i), m = [1, 5].map((k) => g.nb[i * 6 + (d + k) % 6]).find((x) => x >= 0 && slope(x) === d); for (const x of [i, m]) if (x !== undefined) { ramps.push(x); if (o.kind === 'fort') put(x, T.RAMP, 0.5); else both(x, T.RAMP, 0.5); } }
  // 4. bridges over every stretch of water between west and east (and between home islands)
  const bridges = [], wet = (i) => i >= 0 && t[i] === T.DEEP, spans = new Set(), span = (from, d, max) => { let c = from; const L = []; while (wet(c) && L.length <= max) { L.push(c); c = g.nb[c * 6 + d]; } return L.length && L.length <= max && c >= 0 && !wet(c) && t[c] !== T.MOUNTAIN && lv[c] === 0 && t[c] !== T.RAMP ? L : null; };
  const lay = (L, d) => { if (!L || L.some((c) => spans.has(c) || g.nb.slice(c * 6, c * 6 + 6).some((j) => spans.has(j) && !L.includes(j) && !L.some((x) => spans.has(x))))) return false; for (const M of o.kind === 'fort' ? [L] : [L, L.map(spin)]) { if (M.some((c) => spans.has(c))) continue; M.forEach((c) => spans.add(c)); bridges.push({ cells: M.map((c) => [g.q[c], vOf(c)]) }); for (const c of [M[0], M[M.length - 1]]) for (let k = 0; k < 6; k++) { const j = g.nb[c * 6 + k]; if (j >= 0 && (k === d || k === (d + 3) % 6) && !M.includes(j) && t[j] !== T.DEEP && t[j] !== T.GOLD) put(j, T.GRASS, 0); } } return true; };
  {
    const want = o.kind === 'open' ? 1 : o.bridges ?? N, opts = []; for (let i = 0; i < n; i++) if (first(i) && !wet(i) && t[i] !== T.MOUNTAIN && t[i] !== T.FOREST && lv[i] === 0) for (const d of [0, 5]) { const L = span(g.nb[i * 6 + d], d, 6); if (L) opts.push({ i, d, L }); }
    const zones = o.kind === 'isles' || o.kind === 'delta' ? [row(Math.max(2, N)).map((c) => c[1])] : [Array.from({ length: want }, (_, i) => (want === 1 ? 0 : (i / (want - 1) * 2 - 1) * R * (o.kind === 'waist' ? 0.1 : 0.5)))];
    for (const v of zones[0]) { const O = opts.filter((x) => !x.L.some((c) => spans.has(c)) && Math.abs(vOf(x.i) - v) < R * 0.2).sort((x, y) => x.L.length * 0.8 + Math.abs(vOf(x.i) - v) - y.L.length * 0.8 - Math.abs(vOf(y.i) - v))[0]; if (O && lay(O.L, O.d)) { const m = [1, 2, 4].map((k) => span(g.nb[g.nb[O.i * 6 + k] * 6 + O.d], O.d, 6)).find((x) => x && !x.some((c) => spans.has(c))); if (m && o.wide !== 0) lay(m, O.d); } }
    for (const v of p.cuts) for (const q of [-Math.round(R * 0.62)]) { let best = null; for (let i = 0; i < n; i++) if (first(i) && !wet(i) && Math.abs(g.q[i] - q) < 5 && vOf(i) < v && v - vOf(i) < 2.6) { const L = span(g.nb[i * 6 + 1], 1, 4); if (L && (!best || Math.abs(g.q[i] - q) < best.s)) best = { s: Math.abs(g.q[i] - q), L }; } if (best) lay(best.L, 1); }
  }
  // 5. things to fight over, in pairs, and cover
  const free = (i, l) => i >= 0 && t[i] === T.GRASS && !home.has(i) && !spans.has(i) && (l === undefined || lv[i] === l) && !ramps.some((r) => g.dist(r, i) < 2 || g.dist(spin(r), i) < 2) && ![0, 1, 2, 3, 4, 5].some((d) => spans.has(g.nb[i * 6 + d])), sow = (type, count, ok, gap) => { const L = []; for (let k = 0, tries = 0; k < count && tries < 700; tries++) { const i = Math.floor(rnd() * n); if (!first(i) || !ok(i) || L.some((x) => g.dist(x, i) < gap)) continue; L.push(i); if (o.kind === 'fort') { put(i, type); const j = spin(i); if (type !== T.FARM && free(j)) put(j, type); else if (type === T.FARM && free(j)) put(j, type); } else both(i, type, lv[i]); k++; } };
  const mid = g.at(0, 0); if (t[mid] === T.GRASS && o.heart !== 0) { put(mid, T.GOLD); for (const d of [0, 3]) if (t[g.nb[mid * 6 + d]] === T.GRASS) put(g.nb[mid * 6 + d], T.GOLD); }
  sow(T.GOLD, o.gold ?? N + 1, (i) => free(i) && C.every((c) => g.dist(c, i) > 4), 4); sow(T.FARM, N + 1, (i) => free(i, 0) && C.every((c) => g.dist(c, i) > 4), 4);
  sow(T.OIL, o.oil ?? 3, (i) => wet(i) && !spans.has(i) && [0, 1, 2, 3, 4, 5].every((d) => wet(g.nb[i * 6 + d]) && !spans.has(g.nb[i * 6 + d])), 4); // oil lies in open water
  sow(T.BUSH, N * 5, (i) => free(i), 2); sow(T.FOREST, N * 5, (i) => free(i, 0) && [0, 1, 2, 3, 4, 5].every((d) => t[g.nb[i * 6 + d]] === T.GRASS || t[g.nb[i * 6 + d]] === T.FOREST), 3); if (o.kind !== 'canyon' && o.kind !== 'maze') sow(T.MOUNTAIN, N, (i) => free(i, 0) && [0, 1, 2, 3, 4, 5].every((d) => t[g.nb[i * 6 + d]] === T.GRASS), 5);
  // 6. the roads of the commanders: from each blue Core to the red one across from it
  const lanes = []; for (let i = 0; i < N; i++) { const x = cores[BLUE[Math.min(o.blue - 1, Math.round(i * (o.blue - 1) / Math.max(1, N - 1)))]], y = cores[RED[Math.min(o.red - 1, Math.round((N - 1 - i) * (o.red - 1) / Math.max(1, N - 1)))]]; if (!lanes.some((l) => l[0] === x && l[1] === y)) lanes.push([x, y]); }
  return { name: o.name, look: o.look, radius: R, cores, front: lanes[0], lanes, bridges, baseQ: Math.round(R * 0.32), cell: (q, v) => { const i = g.at(q, Math.round(v - q / 2)); return [t[i], lv[i]]; } };
}
