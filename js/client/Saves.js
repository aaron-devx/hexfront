// Battles left half-way: one place for the Story, one for Creative. A battle is written down when it is paused, left or put
// in the background, and once a minute in between, so even a dead battery costs little.
import { freeze, thaw, SAVE_VERSION } from '../server/SaveGame.js';
const KEY = 'hexfront.saved', slot = (k) => `hexfront.battle.${k}`;
let list = null;
const read = () => { if (list) return list; try { list = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { list = {}; } for (const k of ['story', 'creative']) if (list[k] && list[k].v !== SAVE_VERSION) drop(k); return list; };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window */ } };
// What the menus show: { mission, map, difficulty, time, at, units, buildings } or undefined
export const saved = (kind) => read()[kind];
export function drop(kind) { list ||= {}; delete list[kind]; write(); try { localStorage.removeItem(slot(kind)); } catch { /* private window */ } }
export const kindOf = (g) => (g.sim.story ? 'story' : 'creative');
export function keep(g) {
  if (!g || g.demo || g.sim.over || g.ended || g.sim.time < 2) return false; const { sim } = g, me = sim.players[0], kind = kindOf(g);
  try {
    const cam = g.cam.g, L = g.lessons, data = { sim: freeze(sim), cam: [cam.x, cam.z, g.cam.gd, g.cam.gy], speed: g.speed, tally: { last: g.tally?.last || {}, types: [...(g.tally?.types || [])], trained: [...(g.tally?.trained || [])] }, tips: [...(g._tips || [])], log: g.hud.messages.slice(-30), lessons: L ? [...(L.cur ? [L.cur.id] : []), ...L.list.map((x) => x.id)] : null };
    localStorage.setItem(slot(kind), JSON.stringify(data)); read()[kind] = { v: SAVE_VERSION, mission: sim.story?.L.id || null, map: g.opts.palette, difficulty: g.opts.difficulty, time: Math.round(sim.time), at: Date.now(), units: me.units.length, buildings: me.structs.length }; write(); return true;
  } catch (e) { console.warn('not saved', e); return false; }
}
export function wake(kind) { // { sim, cam, ... } or null when there is nothing usable
  try { const d = JSON.parse(localStorage.getItem(slot(kind))); return { ...d, sim: thaw(d.sim) }; } catch (e) { console.warn('save unusable', e); drop(kind); return null; }
}
