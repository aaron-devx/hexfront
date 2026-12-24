// Freezes a running match into plain JSON and wakes it up again, so a battle can be left at any moment and continued later.
// The save holds the whole object graph (units point at buildings, bots at units, and back). Everything that never changes
// during a match (the unit and building tables, the map, the mission's data) is written as a path and looked up again on
// loading: the new match is built from the same options, which gives the same map, and then filled with the saved state.
import { UNITS } from '../shared/UnitsRegistry.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { Match } from './MatchManager.js';
import { FogOfWarServer } from './FogOfWarServer.js';
import { EconomySystem } from './EconomySystem.js';
import { BuildAndRepairSystem } from './BuildAndRepairSystem.js';
import { CombatAndProjectileSystem } from './CombatAndProjectileSystem.js';
import { TransportSystem } from './TransportSystem.js';
import { Blackboard, AIStrategist } from './AIStrategist.js';
import { AISchemes } from './AISchemes.js';
import { AITacticalMicro } from './AITacticalMicro.js';
import { StoryDirector } from './StoryDirector.js';

export const SAVE_VERSION = 1; // raise it when an older save could no longer be continued
const CLASSES = { Match, FogOfWarServer, EconomySystem, BuildAndRepairSystem, CombatAndProjectileSystem, TransportSystem, Blackboard, AIStrategist, AISchemes, AITacticalMicro, StoryDirector }, NAMES = new Map(Object.entries(CLASSES).map(([k, c]) => [c.prototype, k])); // names are written out: the build shortens the real ones
const TYPED = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array, f64: Float64Array };
// Rebuilt or refilled on demand, so never saved
const DROP = { Match: ['events', '_los'], FogOfWarServer: ['los'] };
const VIEW = new Set(['rx', 'ry', 'rz']); // where the screen last drew a unit
const ARR = 0, OBJ = 1, MAP = 2, SET = 3, NUM = 4, CLS = 5;

function fixed(m) { // every object that is the same in any match with these options: object -> path, path -> object
  const at = new Map(), of = new Map(), walk = (o, path) => { if (!o || typeof o !== 'object' || at.has(o)) return; at.set(o, path); of.set(path, o); if (ArrayBuffer.isView(o)) return; if (o instanceof Map || o instanceof Set) return; for (const k of Object.keys(o)) walk(o[k], `${path}.${k}`); };
  walk(UNITS, 'U'); walk(STRUCTURES, 'S'); walk(m.map, 'M'); if (m.story) { walk(m.story.L, 'L'); walk(m.story.D, 'D'); } at.set(m.path, 'P'); of.set('P', m.path); return { at, of };
}
const tight = (v) => (Number.isInteger(v) ? v : +v.toPrecision(9));
const runs = (a) => { const o = []; for (let i = 0; i < a.length;) { let j = i + 1; const v = a[i]; while (j < a.length && a[j] === v) j++; const t = Math.abs(v) < 1e-4 ? 0 : +v.toPrecision(5); o.push(j - i > 1 ? `${t}x${j - i}` : `${t}`); i = j; } return o.join(); };

export function freeze(m) {
  const { at } = fixed(m), ids = new Map(), nodes = [], shapes = [], shapeOf = new Map(), jobs = [];
  const shape = (keys) => { const k = keys.join(); let i = shapeOf.get(k); if (i === undefined) { i = shapes.length; shapes.push(keys); shapeOf.set(k, i); } return i; };
  const enc = (v) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v; if (typeof v === 'number') return Number.isFinite(v) ? tight(v) : [0, String(v)]; if (v === undefined) return [];
    if (typeof v === 'function') throw new Error('A function cannot be saved'); const s = at.get(v); if (s) return [s]; let i = ids.get(v); if (i === undefined) { i = ids.size; ids.set(v, i); jobs.push(v); } return [i];
  };
  enc(m); while (jobs.length) {
    const v = jobs.shift(); let n;
    if (Array.isArray(v)) n = [ARR, ...v.map(enc)]; else if (v instanceof Map) { n = [MAP]; for (const [a, b] of v) n.push(enc(a), enc(b)); } else if (v instanceof Set) n = [SET, ...[...v].map(enc)];
    else if (ArrayBuffer.isView(v)) n = [NUM, Object.keys(TYPED).find((k) => v instanceof TYPED[k]), v.length, runs(v)];
    else { const cls = NAMES.get(Object.getPrototypeOf(v)), drop = DROP[cls] || [], keys = Object.keys(v).filter((k) => !drop.includes(k) && !VIEW.has(k) && !(k[0] === '_' && !cls)); if (!cls && Object.getPrototypeOf(v) !== Object.prototype) throw new Error(`Unknown class with ${keys.slice(0, 5)}`); n = cls ? [CLS, cls, shape(keys)] : [OBJ, shape(keys)]; for (const k of keys) n.push(enc(v[k])); }
    nodes.push(n);
  }
  return { v: SAVE_VERSION, opts: m.opts, shapes, nodes };
}

export function thaw(save) {
  if (save?.v !== SAVE_VERSION) throw new Error('This save is from another version'); const m = new Match(save.opts), { of } = fixed(m), { nodes, shapes } = save;
  const made = nodes.map((n, i) => (i === 0 ? m : n[0] === ARR ? [] : n[0] === MAP ? new Map() : n[0] === SET ? new Set() : n[0] === NUM ? new TYPED[n[1]](n[2]) : n[0] === CLS ? Object.create(CLASSES[n[1]].prototype) : {}));
  const dec = (v) => { if (!Array.isArray(v)) return v; if (!v.length) return undefined; if (v.length === 2) return Number(v[1]); if (typeof v[0] === 'number') return made[v[0]]; const o = of.get(v[0]); if (!o) throw new Error(`Missing ${v[0]}`); return o; };
  nodes.forEach((n, i) => {
    const o = made[i]; switch (n[0]) {
      case ARR: for (let k = 1; k < n.length; k++) o.push(dec(n[k])); break; case MAP: for (let k = 1; k < n.length; k += 2) o.set(dec(n[k]), dec(n[k + 1])); break; case SET: for (let k = 1; k < n.length; k++) o.add(dec(n[k])); break;
      case NUM: { let p = 0; if (n[3]) for (const r of n[3].split(',')) { const [a, b] = r.split('x'), c = b ? +b : 1; o.fill(+a, p, p + c); p += c; } break; }
      default: { const c = n[0] === CLS, keys = shapes[n[c ? 2 : 1]]; keys.forEach((k, j) => { o[k] = dec(n[(c ? 3 : 2) + j]); }); }
    }
  });
  m.fog.los = new Map(); m._los = new Map(); m.events = []; return m;
}
