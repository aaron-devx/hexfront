// What a phone or tablet needs around the game: a picture plan its GPU can hold, frame pacing, a screen that stays awake,
// full screen where the browser has it, and no accidental zooming. Desktop only ever gets its old numbers out of plan().
import * as THREE from '../vendor/three.js';
import { view } from './View.js';

// ---- picture plan ----
// ratio: canvas pixels per CSS pixel. msaa: samples. shadow: map size, 0 = none. every: redraw the shadow map every n-th frame. fx: see PostFX. soft: 16-tap shadow edges.
const STEPS = [
  { ratio: 1.5, msaa: 2, shadow: 1024, every: 2, fx: 'lite' }, { ratio: 1.25, msaa: 2, shadow: 1024, every: 2, fx: 'lite' }, { ratio: 1, msaa: 2, shadow: 1024, every: 2, fx: 'lite' }, // fewer pixels first: cheap to change and hard to see
  { ratio: 1, msaa: 2, shadow: 512, every: 3, fx: 'lite' }, { ratio: 1, msaa: 0, shadow: 512, every: 3, fx: 'off' }, { ratio: 0.8, msaa: 0, shadow: 0, every: 1, fx: 'off' },
];
const MOST = 1.8e6; // never more canvas pixels than this in automatic, which is what holds a tablet back
export function plan(q, { step = 0, scale = 1, menu = false } = {}) {
  const dpr = devicePixelRatio || 1; if (!view.touch) return { ratio: Math.min(dpr, q === 'low' ? 1 : q === 'high' ? 2 : 1.5) * scale, msaa: q === 'low' ? 0 : 4, shadow: q === 'low' ? 1024 : 2048, every: 1, fx: 'full', soft: true };
  if (q === 'high') return { ratio: Math.min(dpr, 2), msaa: 4, shadow: 2048, every: 1, fx: 'full', soft: true };
  const p = { soft: false, ...(q === 'low' ? { ratio: 1, msaa: 0, shadow: 0, every: 1, fx: 'off' } : STEPS[Math.min(step, STEPS.length - 1)]) }; if (menu && view.phone) { p.ratio = Math.min(1, p.ratio); p.fx = 'off'; p.every = 3; } // behind the setup sheet nobody sees the difference
  p.ratio = Math.min(dpr, p.ratio, Math.sqrt(MOST / (view.w * view.h))); return p;
}

// ---- adaptive steps ----
// The step a phone settled on is kept for the next visit, which starts one step better and so gets a chance to recover.
// Only ever steps down, after 2.5 s of slow frames, and waits for each step to settle. The one exception: iPhones in Low Power Mode draw 30 frames
// whatever we do. If two steps change nothing and the rate sits at 30, that is the phone's own limit, so the picture gets its quality back and 30 becomes the target.
export class Pace {
  constructor(step = 0) { this.step = Math.max(0, Math.min(STEPS.length - 1, step | 0)); this.slow = 0; this.rest = 0; this.cap = 60; this.seen = []; this.sum = 0; this.n = 0; }
  tick(fps, limit = 60) { // twice a second with the measured rate; true when the plan changed
    if (this.rest > 0) { this.rest--; return false; } const goal = Math.min(limit, this.cap), line = goal > 45 ? 40 : 23; if (fps >= line) { this.slow = Math.max(0, this.slow - 2); if (!this.slow) this.sum = this.n = 0; return false; }
    this.sum += fps; this.n++; if (++this.slow < 5) return false; const avg = this.sum / this.n; this.seen.push(avg); this.slow = this.sum = this.n = 0; this.rest = 4;
    if (goal > 45 && this.seen.length >= 3 && this.seen.slice(-3).every((v) => v > 27.5 && v < 32.5)) { this.cap = 30; this.step = Math.max(0, this.step - 2); this.seen = []; return true; }
    if (this.step >= STEPS.length - 1) return false; this.step = Math.min(STEPS.length - 1, this.step + (avg < 24 && goal > 45 ? 2 : 1)); return true; // far too slow: two steps at once
  }
}
// Milliseconds a frame has to be apart from the last one. 26 lets every second frame of a 60 Hz screen through, 9 every second frame of a 120 Hz one.
export const gap = ({ paused, menu, idle, fps30 }) => (menu && idle ? Infinity : paused ? 240 : menu || fps30 ? 26 : 9);

// ---- cheaper shadow edges ----
// The stock soft filter reads the shadow map 16 times for every lit pixel. This one reads it 4 times and blends, which is plenty on a small screen.
const FOUR = `vec2 sts = shadowCoord.xy * shadowMapSize - 0.5; vec2 stf = fract( sts ); vec2 stb = ( floor( sts ) + 0.5 ) / shadowMapSize; vec2 std = 1.0 / shadowMapSize;
			shadow = mix( mix( texture2DCompare( shadowMap, stb, shadowCoord.z ), texture2DCompare( shadowMap, stb + vec2( std.x, 0.0 ), shadowCoord.z ), stf.x ), mix( texture2DCompare( shadowMap, stb + vec2( 0.0, std.y ), shadowCoord.z ), texture2DCompare( shadowMap, stb + std, shadowCoord.z ), stf.x ), stf.y );`;
export function cheapShadows() { const C = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', was = C[k], now = was.replace(/(#else\s+)shadow = texture2DCompare\( shadowMap, shadowCoord\.xy, shadowCoord\.z \);/, (_, a) => a + FOUR); C[k] = now; return now !== was; }

// ---- screen stays on during a match ----
let lock = null, want = false, asking = false, barred = false;
export async function stayAwake(on) {
  if (!navigator.wakeLock || on === want) return; want = on; barred = false; if (!on) { const l = lock; lock = null; try { await l?.release(); } catch { /* already gone */ } return; } grab();
}
async function grab() { if (!want || lock || asking || barred || document.hidden) return; asking = true; try { const l = await navigator.wakeLock.request('screen'); if (!want) l.release().catch(() => {}); else { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } } catch { barred = true; /* not allowed here, or battery saver */ } asking = false; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { barred = false; grab(); } }); // the system drops the lock whenever the page is hidden

// ---- full screen (Android, iPad; iPhone has none for pages) ----
export const full = {
  bad: false, own: false, can() { return !this.own && view.touch && !this.bad && !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen; }, on: () => !!document.fullscreenElement,
  async toggle() { try { if (this.on()) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); try { await screen.orientation.lock('landscape'); } catch { /* tablets and some browsers refuse, the game turns itself */ } } return true; } catch { this.bad = true; return false; } },
};

// ---- no page zoom, no rubber band, no long-press menus ----
export function guardPage() {
  const o = { passive: false }, no = (e) => { if (view.touch && e.cancelable) e.preventDefault(); }; for (const n of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu']) document.addEventListener(n, no, o);
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || e.target.id === 'view') no(e); }, o); // sheets and lists keep their own scrolling
}

// ---- size changes ----
// iOS reports the old size for a moment after a turn, so look again shortly after. cb(sure): sure = measure even if the window size looks the same (the notch may have moved).
export function onResize(cb) {
  let W = innerWidth, H = innerHeight, t = []; const look = (sure) => { if (sure || innerWidth !== W || innerHeight !== H) { W = innerWidth; H = innerHeight; cb(sure); } };
  const go = () => { if (!view.touch) { W = innerWidth; H = innerHeight; cb(true); return; } t.forEach(clearTimeout); look(false); t = [setTimeout(look, 0, false), setTimeout(look, 120, false), setTimeout(look, 350, true)]; };
  addEventListener('resize', go); addEventListener('orientationchange', go); window.visualViewport?.addEventListener('resize', () => { if (view.touch) go(); }); document.addEventListener('fullscreenchange', () => { if (view.touch) go(); });
}

// localStorage and sessionStorage throw in some private windows and embedded pages: then things are remembered until the page closes
const kept = {};
export const once = { seen(k, s = 'localStorage') { try { return !!kept[k] || !!window[s].getItem(k); } catch { return !!kept[k]; } }, mark(k, s = 'localStorage') { kept[k] = 1; try { window[s].setItem(k, '1'); } catch { /* private window */ } } };
