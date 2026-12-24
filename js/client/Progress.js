// What the player has reached: story stars, medals and the counters behind them. Kept on the device, so it works offline.
// The medal ids are stable: with a Google Play account they can be mapped one to one to Play Games achievements.
import { CHAPTERS, LEVELS } from '../shared/Campaign.js';
import { MEDALS } from '../shared/Medals.js';
import { PURSE, SUMMON, skin, priceOf, summon } from '../shared/Skins.js';
const KEY = 'hexfront.progress', kept = { m: {}, medals: {}, n: {}, seen: {}, diff: 'Normal', taught: {}, all: false, gems: PURSE, coins: PURSE, skins: {}, worn: {}, dry: { legendary: 0, mythic: 0 }, pulls: 0 };
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['m', 'medals', 'n', 'seen', 'taught', 'skins', 'worn']) if (v[k] && typeof v[k] === 'object') kept[k] = v[k]; if (['Easy', 'Normal', 'Hard'].includes(v.diff)) kept.diff = v.diff; kept.all = !!v.all; for (const k of ['gems', 'coins', 'pulls']) if (v[k] >= 0) kept[k] = Math.floor(v[k]); for (const k of ['legendary', 'mythic']) if (v.dry?.[k] >= 0) kept.dry[k] = v.dry[k]; for (const k in kept.skins) if (!skin(k)) delete kept.skins[k]; for (const k in kept.worn) if (skin(kept.worn[k])?.of !== k || !kept.skins[kept.worn[k]]) delete kept.worn[k]; } catch { /* private window or a damaged save: start fresh */ } };
load();
export const P = kept;
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private window */ } };
export const starsOf = (id) => (kept.m[id]?.stars || []).filter(Boolean).length;
export const stars = (ch = 0) => (ch ? CHAPTERS[ch - 1].levels : LEVELS).reduce((a, L) => a + starsOf(L.id), 0);
export const won = (id) => !!kept.m[id]?.stars?.[0];
export const open = (id) => { const i = LEVELS.findIndex((L) => L.id === id); return i === 0 || (i > 0 && kept.all) || (i > 0 && won(LEVELS[i - 1].id)); };
// Lessons come by themselves the first time a mission is played, and only when asked for after that
export const knows = (level, lesson) => won(level) || !!kept.taught[`${level}/${lesson}`];
export const taught = (level, lesson) => { kept.taught[`${level}/${lesson}`] = 1; save(); };
export const nextLevel = () => LEVELS.find((L) => !won(L.id) && open(L.id)) || LEVELS[LEVELS.length - 1];
// ---- the purse and the wardrobe ----
export const earn = (pay) => { kept.gems += pay.gems || 0; kept.coins += pay.coins || 0; save(); return pay; };
export const owns = (id) => !!kept.skins[id];
export const wears = (id) => kept.worn[skin(id).of] === id;
export function wear(id, on = true) { const s = skin(id); if (on && owns(id)) kept.worn[s.of] = id; else if (kept.worn[s.of] === id) delete kept.worn[s.of]; save(); }
export function buy(id) { const [k, n] = priceOf(skin(id)); if (owns(id) || kept[k] < n) return false; kept[k] -= n; kept.skins[id] = 1; save(); return true; }
// One or ten summons, paid in gems or coins. Written down before anything is shown, so closing the app in the middle loses nothing
export function draw(n, cur) { const cost = SUMMON[cur][n > 1 ? 1 : 0]; if (kept[cur] < cost) return null; kept[cur] -= cost; kept.pulls += n; const out = []; for (let i = 0; i < n; i++) out.push(summon(kept)); save(); return out; }
const MEDAL_PAY = { 1: 50, 2: 100, 3: 200 }, WIN = { Easy: 100, Normal: 150, Hard: 250, Brutal: 350, Nightmare: 500 };
export const medalPay = (m) => MEDAL_PAY[m.tier];
export const wonPay = (diff, win) => (win ? { gems: WIN[diff] || 150, coins: (WIN[diff] || 150) * 20 } : { gems: 0, coins: 500 });
export function finishLevel(id, got, time, diff) { // stars add up over several tries; the best time and the hardest win stay
  const o = (kept.m[id] ||= { stars: [], best: 0, diff: '' }), rank = ['', 'Easy', 'Normal', 'Hard'], had = o.stars.filter(Boolean).length; o.stars = [0, 1, 2].map((i) => (o.stars[i] || got[i] ? 1 : 0)); if (got[0]) { o.best = o.best ? Math.min(o.best, Math.round(time)) : Math.round(time); if (rank.indexOf(diff) > rank.indexOf(o.diff)) o.diff = diff; } return earn({ gems: (o.stars.filter(Boolean).length - had) * 100, coins: got[0] ? 2000 : 500 }); // every new star is worth 100 gems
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
    const fresh = MEDALS.filter((m) => !kept.medals[m.id] && m.got({ n: kept.n, seen: kept.seen, won, starsOf, stars, hard: (ch) => (ch ? CHAPTERS[ch - 1].levels : LEVELS).filter((L) => kept.m[L.id]?.diff === 'Hard').length, now })); for (const m of fresh) { kept.medals[m.id] = Date.now(); kept.gems += medalPay(m); } save(); return fresh;
  }
}
export function mark(id) { const m = MEDALS.find((x) => x.id === id); if (!m || kept.medals[id]) return null; kept.medals[id] = Date.now(); earn({ gems: medalPay(m) }); return m; }
