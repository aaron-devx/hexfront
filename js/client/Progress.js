// What the player has reached: story stars, medals and the counters behind them. Kept on the device, so it works offline.
// The medal ids are stable: with a Google Play account they can be mapped one to one to Play Games achievements.
import { CHAPTERS, LEVELS } from '../shared/Campaign.js';
import { MEDALS } from '../shared/Medals.js';
const KEY = 'hexfront.progress', kept = { m: {}, medals: {}, n: {}, seen: {}, diff: 'Normal', lessons: true, all: false };
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['m', 'medals', 'n', 'seen']) if (v[k] && typeof v[k] === 'object') kept[k] = v[k]; if (['Easy', 'Normal', 'Hard'].includes(v.diff)) kept.diff = v.diff; kept.lessons = v.lessons !== false; kept.all = !!v.all; } catch { /* private window or a damaged save: start fresh */ } };
load();
export const P = kept;
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private window */ } };
export const starsOf = (id) => (kept.m[id]?.stars || []).filter(Boolean).length;
export const stars = (ch = 0) => (ch ? CHAPTERS[ch - 1].levels : LEVELS).reduce((a, L) => a + starsOf(L.id), 0);
export const won = (id) => !!kept.m[id]?.stars?.[0];
export const open = (id) => { const i = LEVELS.findIndex((L) => L.id === id); return i === 0 || (i > 0 && kept.all) || (i > 0 && won(LEVELS[i - 1].id)); };
export const nextLevel = () => LEVELS.find((L) => !won(L.id) && open(L.id)) || LEVELS[LEVELS.length - 1];
export function finishLevel(id, got, time, diff) { // stars add up over several tries; the best time and the hardest win stay
  const o = (kept.m[id] ||= { stars: [], best: 0, diff: '' }), rank = ['', 'Easy', 'Normal', 'Hard']; o.stars = [0, 1, 2].map((i) => (o.stars[i] || got[i] ? 1 : 0)); if (got[0]) { o.best = o.best ? Math.min(o.best, Math.round(time)) : Math.round(time); if (rank.indexOf(diff) > rank.indexOf(o.diff)) o.diff = diff; } save();
}
// ---- one match's share of the counters ----
const bump = (k, v) => { kept.n[k] = (kept.n[k] || 0) + v; };
export class Tally {
  constructor(game) { this.g = game; this.last = {}; this.types = new Set(); this.trained = new Set(); this.t = 0; }
  // Adds what is new since the last call, then hands out medals. Returns the new ones.
  update(over) {
    const { sim } = this.g, p = sim.players[0], s = p.stats, add = (k, v) => { const d = v - (this.last[k] || 0); if (d > 0) bump(k, d); this.last[k] = Math.max(v, this.last[k] || 0); };
    add('kills', s.kills); add('cores', s.coresKilled); add('earned', Math.round(s.earned)); let walls = 0; for (const x of p.structs) if (x.done) { this.types.add(x.type); if (x.def.edge) walls++; } add('walls', walls); for (const u of p.units) { if (!this.trained.has(u.id)) { this.trained.add(u.id); this.types.add(u.type); if (sim.time > 1) { bump('trained', 1); if (u.domain === 'naval') bump('ships', 1); if (u.domain === 'air') bump('helis', 1); } } } for (const t of this.types) kept.seen[t] = 1;
    const now = { ipm: sim.eco.ipm(p), coins: p.coins, pop: p.pop, story: sim.story?.L.id || '', diff: this.g.opts.difficulty, map: this.g.opts.palette, over: !!over, win: !!over && sim.over?.winner === 0, time: sim.time, lostBuildings: s.razedOwn, core: p.core.dead ? 0 : p.core.hp / p.core.maxHp };
    if (now.win && !now.story) { bump('w_' + now.diff, 1); bump('m_' + now.map, 1); }
    const fresh = MEDALS.filter((m) => !kept.medals[m.id] && m.got({ n: kept.n, seen: kept.seen, won, starsOf, stars, hard: (ch) => (ch ? CHAPTERS[ch - 1].levels : LEVELS).filter((L) => kept.m[L.id]?.diff === 'Hard').length, now })); for (const m of fresh) kept.medals[m.id] = Date.now(); save(); return fresh;
  }
}
export function mark(id) { const m = MEDALS.find((x) => x.id === id); if (!m || kept.medals[id]) return null; kept.medals[id] = Date.now(); save(); return m; }
