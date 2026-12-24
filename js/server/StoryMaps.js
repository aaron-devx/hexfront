// The ten boards of Chapter 1. Unlike the Creative maps they are not symmetric: each one is built around what its mission teaches.
// cell(q, v) gives [terrain, level] for column q and row v (v = r + q/2, so v is a half on odd columns), as in MapGenerator.js.
//   radius  size of the board          look    colours (a key of PALETTES)
//   cores   player slot -> [q, v]       front   [home, enemy]: the ends of the road the commanders use
import { T } from '../shared/GameConfig.js';
import { TEAM_CHAPTERS } from '../shared/TeamCampaign.js';
import { board } from './TeamBoards.js';
const { DEEP, GRASS, MOUNTAIN, FOREST, BUSH, FARM, GOLD, OIL, RAMP } = T, k = (q, v) => q + ',' + v, far = (q, v) => Math.max(Math.abs(q), Math.abs(q) / 2 + Math.abs(v));
const wave = (q, v, f, p = 0) => Math.sin(q * f + p) * 0.6 + Math.sin(v * f * 1.31 + p * 1.7) * 0.6, oval = (q, v, x, y, rx, ry) => ((q - x) / rx) ** 2 + ((v - y) / ry) ** 2;
// Single hexes by terrain; the first list that names a hex wins
const spots = (o) => { const m = new Map(); for (const [t, L] of Object.entries(o)) for (const [q, w] of L) { const v = Math.round(w - q / 2) + q / 2; if (!m.has(k(q, v))) m.set(k(q, v), { farm: FARM, gold: GOLD, oil: OIL, peak: MOUNTAIN, tree: FOREST, bush: BUSH, ramp: RAMP }[t]); } return m; };
const put = (S, q, v, lv, rest = GRASS) => { const t = S.get(k(q, v)); if (t === undefined) return [rest, rest === MOUNTAIN ? 2 : lv]; return t === MOUNTAIN ? [t, 2] : t === RAMP ? [t, 0.5] : t === OIL ? [t, -1] : t === FARM ? [t, 0] : [t, lv]; };

// 1. A small green island: home in the west, the raiders' camp in the east
const A = spots({
  farm: [[-6, 0], [-5, 2.5], [-6, 2], [-7, -0.5], [7, -4.5]], peak: [[0, -5], [1, -5.5], [1, -4.5], [-1, 5.5], [2, 6]], tree: [[-9, 0.5], [-9, 1.5], [-8, -3], [-7, -4.5], [-3, -6.5], [-2, -6], [0, -6], [2, -5], [3, 6.5], [0, 6], [-2, 7], [-5, 7.5], [9, 1.5], [9, 0.5], [8, 3], [6, 5], [4, -7]],
  bush: [[-2, 2], [0, 1], [2, 2], [3, 0.5], [1, -1.5], [-3, -2.5], [4, 3], [6, 1]],
});
const LANDFALL = { name: 'Landfall', look: 'temperate_island_3v3', radius: 11, cores: { 0: [-6, 1] }, front: [[-6, 1], [7, -3.5]], cell: (q, v) => (far(q, v) > 9.6 + wave(q, v, 0.9) * 0.7 || oval(q, v, 0, 3.5, 1.8, 1.2) <= 1 ? [DEEP, -1] : put(A, q, v, 0)) };

// 2. A desert valley with one way in
const B = spots({
  farm: [[-7, 3.5], [-6, 5], [-8, 4], [-9, 1.5]], gold: [[-3, 6.5]], peak: [[2, -1], [3, -1.5]], tree: [[-9, 5.5], [-10, 3], [-4, -1], [-3, 7.5], [8, -5], [6, 0], [4, 3]], bush: [[-2, 3], [0, 2], [3, 1.5], [1, 4.5], [5, 2.5], [-1, 0.5], [6, -3], [-4, 4]],
});
const PASS = { name: 'The Narrow Pass', look: 'red_mesa_canyon', radius: 12, cores: { 0: [-7, 4.5] }, front: [[-7, 4.5], [9, -5.5]], cell(q, v) {
  const S = B.get(k(q, v)); if (far(q, v) >= 11) return [MOUNTAIN, 2]; const home = oval(q, v, -6, 3, 5.4, 5.6) <= 1, yard = oval(q, v, 6, -2.5, 5.6, 7) <= 1, pass = q >= -2 && q <= 2 && Math.abs(v - (2.4 - q * 0.35)) <= 1.6; if (S === undefined && !home && !yard && !pass) return [MOUNTAIN, 2]; return put(B, q, v, 0);
} };

// 3. Autumn hills around a gold ridge, with fields far from home
const C = spots({
  farm: [[-7, 4.5], [-6, 6], [-8, 5], [-2, 7], [-3, 6.5], [1, 5.5], [-5, -3.5], [-4, -4]], gold: [[-4, 4], [-5, 1.5], [0, -3], [1, -2.5], [5, 2.5], [-9, 0.5]], ramp: [[-2, -1]], peak: [[2, -4], [3, -3.5], [-10, 3], [4, 6]],
  tree: [[-10, 4], [-10, 5], [-9, 6.5], [-3, 9.5], [-4, 9], [0, 8], [1, 8.5], [6, 5], [7, 4.5], [8, 0], [9, -1.5], [-6, -6], [-7, -5.5], [-2, -8], [3, -7.5], [4, -7], [-9, -2.5], [10, -4]], bush: [[-2, 4], [-1, 3.5], [2, 2], [3, 0.5], [-5, 0.5], [6, -2], [1, 1.5], [-2, -5]],
});
const HILLS = { name: 'Harvest Hills', look: 'maple_river', radius: 13, cores: { 0: [-7, 5.5] }, front: [[-7, 5.5], [9, -5.5]], cell(q, v) { if (far(q, v) > 11.6 + wave(q, v, 0.8, 1) * 0.7) return [DEEP, -1]; const hill = oval(q, v, 0.5, -2.5, 3, 2) <= 1; return put(C, q, v, hill ? 1 : 0); } };

// 4. A deep forest with clearings; three hideouts among the trees
const D = spots({
  farm: [[-10, 1], [-9, -0.5], [-9, 0.5], [-10, 3], [-3, 6.5], [3, -8.5]], gold: [[-8, -2], [-1, 0.5], [6, 5]], peak: [[-2, -4], [-1, -4.5], [4, 2], [5, 1.5], [0, 10]], bush: [[-6, 0], [-4, 1], [-3, -1.5], [0, 3], [1, -0.5], [2, -3], [3, 3.5], [6, -3], [7, 2.5], [-2, 4], [-5, -4.5], [4, 6]],
});
const WOODS = { name: 'Whisper Woods', look: 'temperate_island_3v3', radius: 14, cores: { 0: [-10, 2] }, front: [[-10, 2], [8, -5]], cell(q, v) {
  if (far(q, v) > 12.7 + wave(q, v, 0.75, 2) * 0.7) return [DEEP, -1]; const open = oval(q, v, -9, 1, 4.2, 3.6) <= 1 || oval(q, v, 0, 7.5, 3.6, 2.6) <= 1 || oval(q, v, 8, -5, 3.4, 3) <= 1 || oval(q, v, 8, 4, 3.2, 2.8) <= 1 || oval(q, v, 0, -8.5, 3.6, 2.4) <= 1 || oval(q, v, 0.5, 0, 3.6, 2.6) <= 1;
  const road = Math.abs(v - Math.sin(q * 0.45) * 1.6) <= 1.1 || Math.abs(q - Math.sin(v * 0.5) * 1.3) <= 1.2 || (q > 0 && Math.abs(v + q * 0.6) <= 1.1) || (q > 0 && Math.abs(v - q * 0.5) <= 1.1); return put(D, q, v, 0, open || road ? GRASS : FOREST);
} };

// 5. Ice and fire: a frozen river with two bridges, and tanks on the far side
const E = spots({
  farm: [[-9, -1], [-8, 0.5], [-8, 1.5], [-9, 2], [-7, 5.5], [-7, -5]], gold: [[-10, 4], [-6, 1], [-10, -3]], peak: [[-5, 0.5], [-5, 1.5], [4, 0], [5, -0.5], [7, 3]], tree: [[-11, 1.5], [-11, 0.5], [-9, 6.5], [-8, -7], [-6, 9], [4, 6], [6, -7], [9, 1], [8, 5], [3, -8.5]], bush: [[-5, -3.5], [-5, 4.5], [3, 3.5], [3, -3.5], [6, 2], [5, 5.5], [-6, -2]],
});
const frozen = (v) => Math.sin(v * 0.35) * 1.3 - 0.5;
const ICE = { name: 'Frostfire Crossing', look: 'arctic_volcanic_split', radius: 13, cores: { 0: [-9, 0.5] }, front: [[-9, 0.5], [9, -0.5]], bridges: [{ from: [-3, -4.5], d: 0 }, { from: [-3, 5.5], d: 0 }], cell(q, v) { if (far(q, v) > 11.8 + wave(q, v, 0.8, 3) * 0.6 || Math.abs(q - frozen(v)) <= 1.4) return [DEEP, -1]; return put(E, q, v, 0); } };

// 6. A wide canyon with a fast northern road and a mined southern one
const F = spots({
  farm: [[-11, 3.5], [-10, 5], [-12, 4], [-11, 1.5], [-3, 7.5], [11, -4.5], [10, -6]], gold: [[-8, 6], [-9, 1.5], [0, -6], [4, 6]], ramp: [[-4, 1], [4, -1]], peak: [[-6, 0], [-5, -0.5], [6, 0], [5, 0.5], [0, 5], [1, 4.5], [-1, 5.5]], tree: [[-13, 2.5], [-12, 0], [-7, 9.5], [3, 9.5], [8, 6], [13, -2.5], [6, -9], [-4, -9]], bush: [[-7, 3.5], [-6, -4], [-2, -5], [2, -7], [6, -4], [8, 2], [2, 7], [-4, 6], [7, -1.5]],
});
const MESA = { name: 'Mesa Run', look: 'red_mesa_canyon', radius: 15, cores: { 0: [-11, 4.5], 3: [11, -5.5] }, front: [[-11, 4.5], [11, -5.5]], cell(q, v) { if (far(q, v) >= 14 || Math.abs(v + q * 0.25) >= 10 + Math.sin(q * 0.8) * 0.8) return [MOUNTAIN, 2]; return put(F, q, v, oval(q, v, 0, 0, 3.6, 2.6) <= 1 ? 1 : 0); } };

// 7. A fortress on a high shelf of lava rock; ramps are the only way up
const H = spots({
  farm: [[-11, 1.5], [-10, 0], [-11, -0.5], [-11, 3.5], [-4, -7], [-3, 8.5]], gold: [[-8, 4], [-8, -3], [0, 0], [-1, -9.5]], ramp: [[4, -4], [4, 5]], peak: [[2, 0], [2, 1], [-5, 0.5], [-4, 0], [1, -5.5], [1, 6.5]], tree: [[-13, 1.5], [-12, -2], [-7, 7.5], [-6, -7], [2, 10], [3, -10.5], [-2, 5], [-2, -5]], bush: [[-6, 3], [-6, -3], [-1, 2.5], [0, -3], [1, 3.5], [-3, 3.5], [7, 0.5], [9, 3.5], [8, -4]],
});
const FORT = { name: 'Cinder Keep', look: 'arctic_volcanic_split', radius: 15, cores: { 0: [-11, 0.5], 3: [10, 0] }, front: [[-11, 0.5], [10, 0]], cell(q, v) { if (far(q, v) > 13.7 + wave(q, v, 0.8, 1.4) * 0.6) return [DEEP, -1]; return put(H, q, v, q >= 5 ? 1 : 0); } };

// 8. Islands without bridges: whoever wants to cross needs a ship
const I = spots({
  farm: [[-11, 3.5], [-10, 5], [-10, 3], [-12, 5], [10, -5], [11, -3.5]], gold: [[-9, 5.5], [-12, 2], [0, 0], [8, -7]], oil: [[-3, 3.5], [-4, 7], [-5, -0.5], [4, -6], [5, 5.5]], peak: [[-13, 4.5], [13, -5.5]], tree: [[-12, 7], [-9, 7.5], [-11, 0.5], [12, -7], [13, -3.5], [9, -8.5], [1, 0.5], [2, 9], [-3, -9.5]], bush: [[-8, 3], [-9, 2.5], [9, -2.5], [8, -4], [0, -1], [3, 9.5], [-2, -9]],
});
const ISLES = { name: 'Coral Straits', look: 'coral_ring', radius: 16, cores: { 0: [-11, 4.5], 3: [11, -4.5] }, front: [[-11, 4.5], [11, -4.5]], cell(q, v) { const land = far(q, v) < 15 && (oval(q, v, -11, 4, 5, 4.6) <= 1 || oval(q, v, 11, -5, 5, 4.6) <= 1 || oval(q, v, 0, 0, 2.3, 1.8) <= 1 || oval(q, v, 3, 9.5, 2.4, 1.6) <= 1 || oval(q, v, -3, -9.5, 2.4, 1.6) <= 1); return land ? put(I, q, v, 0) : [I.get(k(q, v)) === OIL ? OIL : DEEP, -1]; } };

// 9. A crescent of islands around a stormy bay; the red fleet lies in the north
const J = spots({
  farm: [[-10, 5], [-9, 6.5], [-11, 5.5], [-8, 8], [8, -8]], gold: [[-7, 7.5], [-11, 3.5], [1, 9.5], [10, -5]], oil: [[-4, 3], [3, 4.5], [-6, -4], [6, 1]], peak: [[-13, 4.5], [11, -7.5], [0, 11]], tree: [[-12, 7], [-10, 9], [3, 10.5], [-1, 11.5], [12, -4], [7, -10.5], [-8, -7]], bush: [[-8, 5], [-7, 6.5], [2, 9], [8, -5], [9, -8.5], [-9, -7.5]],
});
const STORM = { name: 'Storm Bay', look: 'temperate_island_3v3', radius: 16, cores: { 0: [-10, 6], 3: [9, -7.5] }, front: [[-10, 6], [9, -7.5]], cell(q, v) { const land = far(q, v) < 15.2 && (oval(q, v, -10, 6, 5, 4) <= 1 || oval(q, v, 1, 10.5, 4.6, 2.2) <= 1 || oval(q, v, 9, -7, 4.8, 4.2) <= 1 || oval(q, v, -8, -7, 2.6, 2) <= 1); return land ? put(J, q, v, 0) : [J.get(k(q, v)) === OIL ? OIL : DEEP, -1]; } };

// 10. The red capital: a river, three bridges, and one enemy commander with a whole coast to grow into
const L = spots({
  farm: [[-14, 5], [-13, 6.5], [-13, 4.5], [-15, 6.5], [-14, -6], [-13, -4.5], [-13, -6.5], [-15, -4.5], [14, -5], [13, -6.5], [13, -4.5], [15, -6.5], [14, 6], [13, 4.5], [13, 6.5], [15, 4.5], [-6, 0], [6, 0], [-6, 11], [6, -11]],
  gold: [[-11, 7.5], [-11, -7.5], [11, 7.5], [11, -7.5], [-9, 0.5], [9, -0.5], [-4, -10], [4, 10]], oil: [[0, 14], [0, -14], [-1, 7.5], [1, -7.5]], peak: [[-10, 3], [-10, -3], [10, 3], [10, -3], [-7, 5.5], [7, -5.5], [-7, -5.5], [7, 5.5]],
  tree: [[-16, 0], [-15, 0.5], [-16, 1], [16, 0], [15, -0.5], [16, -1], [-9, 11.5], [9, -11.5], [-9, -11.5], [9, 11.5], [-12, 0], [12, 0], [-5, 5.5], [5, -5.5], [-17, 3.5], [17, -3.5]], bush: [[-8, 2], [8, -2], [-8, -2], [8, 2], [-5, 9.5], [5, -9.5], [-5, -8.5], [5, 8.5], [-4, 2], [4, -2], [-11, 2.5], [11, -2.5]],
});
const crown = (v) => Math.sin(v * 0.32) * 1.8;
const CROWN = { name: 'The Red Crown', look: 'maple_river', radius: 19, cores: { 0: [-14, 6], 3: [14, -6] }, front: [[-14, 6], [14, -6]], bridges: [{ from: [-3, -0.5], d: 0 }, { from: [-5, -9.5], d: 0 }, { from: [-1, 9.5], d: 0 }], cell(q, v) { if (far(q, v) > 17.6 + wave(q, v, 0.7, 2) * 0.6) return [DEEP, -1]; if (Math.abs(q - crown(v)) <= 1.7) return [L.get(k(q, v)) === OIL ? OIL : DEEP, -1]; if (L.get(k(q, v)) === OIL) return [GRASS, 0]; return put(L, q, v, 0); } };

export const STORY_MAPS = { landfall: LANDFALL, narrow_pass: PASS, harvest_hills: HILLS, whisper_woods: WOODS, frostfire: ICE, mesa_run: MESA, cinder_keep: FORT, coral_straits: ISLES, storm_bay: STORM, red_crown: CROWN };
// Chapters 2 to 8: made when they are first needed
for (const c of TEAM_CHAPTERS) for (const L of c.levels) { let b = null; Object.defineProperty(STORY_MAPS, L.id, { enumerable: true, get: () => (b ||= board({ kind: L.land[0], look: L.land[1], name: L.name, blue: L.team[0], red: L.team[1], ...L.land[2] })) }); }
