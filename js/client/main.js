// Boot, pre-match setup, pause and end screens, resize and adaptive quality.
import * as THREE from '../vendor/three.js';
import { DIFFICULTIES } from '../shared/AIDifficultyProfiles.js';
import { TIERS, profileFor } from '../shared/Balance.js';
import { SLOTS, ROLES, MAPS, T } from '../shared/GameConfig.js';
import { generateMap } from '../server/MapGenerator.js';
import { PostFX } from './PostFX.js';
import { AudioDirector } from './AudioDirector.js';
import { renderThumbs } from './Thumbs.js';
import { makeAtlas } from './Batches.js';
import { U } from './Materials.js';
import { Game } from './Game.js';
import { scoreTable, mmss } from './HUDController.js';
import { cellColor } from './MinimapRenderer.js';
import { KEY_HELP } from './Keymap.js';
import { view, measure, onView } from './View.js';
import { plan, Pace, gap, cheapShadows, stayAwake, full, guardPage, onResize, once } from './Device.js';
import { app, startApp, installBtn, installSheet } from './App.js';
import { phoneSetup, touchPause, pauseTab, touchEnd, toggleFold, twice, fullBtn, HELP, pickers, syncPicks, closeList, sliders, showGuide, closeGuide, turnHint, lostScreen } from './TouchSheets.js';
const $ = (s) => document.querySelector(s), modal = $('#modal'), nap = () => new Promise((r) => setTimeout(r, 20));
const store = { get() { try { return JSON.parse(localStorage.getItem('hexfront.setup') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('hexfront.setup', JSON.stringify(v)); } catch { /* private window */ } } };
const S = { difficulty: 'Normal', ally: 'match', perBot: false, bots: {}, palette: 'temperate_island_3v3', fog: true, blitz: false, sharedPings: true, allyRepair: true, allyDemolish: true, sharedCore: true, spectateCommand: true, peace: 0, sfx: 0.8, music: 0.45, voices: true, quality: 'auto', numbers: false, fps30: false, ...store.get() };
if (!DIFFICULTIES.includes(S.difficulty)) S.difficulty = 'Normal'; if (!MAPS[S.palette]) S.palette = Object.keys(MAPS)[0];
// Settings can come from an older version or another browser: anything unknown goes back to its default
if (!['auto', 'high', 'low'].includes(S.quality)) S.quality = 'auto'; if (S.ally !== 'match' && !DIFFICULTIES.includes(S.ally)) S.ally = 'match'; if (![0, 60, 120, 240].includes(+S.peace)) S.peace = 0; for (const [k, v] of [['sfx', 0.8], ['music', 0.45]]) if (!(S[k] >= 0 && S[k] <= 1)) S[k] = v;
if (!S.bots || typeof S.bots !== 'object') S.bots = {}; for (const b of Object.values(S.bots)) { if (b?.role && !ROLES[b.role]) delete b.role; if (b?.diff && !DIFFICULTIES.includes(b.diff)) delete b.diff; }
const SAY = { Easy: 'Enemies hit at half strength, their Cores are weaker and the first small attack comes after five minutes. Your allies are a level stronger. Start here.', Normal: 'Enemies hit a little softer, earn less and push down one lane at a time. A fair first challenge.', Hard: 'Combined-arms attacks by two bots at once, counters what you build and contests the middle.', Brutal: 'Three-pronged raids and sieges, early helicopters, 20% more income.', Nightmare: 'Constant pressure on land, sea and air with 45% more income. It will find your weakest ally.' };
let renderer, post, audio, thumbs, atlas, game = null, last = 0, scale = 1, slow = 0, fps = 60, fc = 0, ft = 0, demo = null;

let pace = new Pace(Math.max(0, (S.step | 0) - 1)), sized = '', dirty = true, every = 1, drawn = 0, calm = 0, touched = 0, lost = false, sheet = null, tab = 'set';
const size = () => { measure(); fit(); };
function fit() { // give the canvas its pixels; the expensive part only runs when something really changed
  const w = view.w, h = view.h, p = plan(S.quality, { step: pace.step, scale, menu: !game }), sig = [w, h, p.ratio, p.msaa, p.fx].join(); if (sig !== sized) { sized = sig; renderer.setPixelRatio(p.ratio); renderer.setSize(w, h, false); post.size(Math.max(2, w * p.ratio | 0), Math.max(2, h * p.ratio | 0), p.msaa, p.fx); U.view.value.set(w, h); U.outlinePx.value = 1; }
  const g = game || demo; if (g) { g.cam.cam.aspect = w / h; g.cam.cam.updateProjectionMatrix(); } if (view.touch || every > 1 || renderer.shadowMap.type !== THREE.PCFSoftShadowMap) shade(p); dirty = true; calm = performance.now() + 3000;
}
function shade(p) { // touch devices: the shadows that fit the plan
  const g = game || demo?.g, R = renderer.shadowMap, type = p.soft ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap; if (!g) return; if (R.type !== type) { R.type = type; g.scene.traverse((o) => { for (const m of [o.material || []].flat()) m.needsUpdate = true; }); }
  const L = g.sun, s = L.shadow; L.castShadow = p.shadow > 0; if (p.shadow && s.mapSize.x !== p.shadow) { s.mapSize.set(p.shadow, p.shadow); s.map?.dispose(); s.map = null; } every = p.every; R.autoUpdate = every < 2; R.needsUpdate = true;
}
// Everything the dead context held is let go while deleting is still free of charge; three.js uploads it again when it is next drawn
function letGo() {
  const g = game || demo?.g, T = new Set([atlas?.tex, U.fogTex.value]), free = (o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [o.material || []].flat()) { for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) T.add(u.value); m.dispose(); } };
  if (g) { g.scene.traverse(free); const s = g.sun.shadow; s.map?.dispose(); s.map = null; } post.release(free); for (const t of T) t?.dispose();
}
function step(dt) { const g = game || demo; if (!g || lost) return; if (every > 1 && drawn++ % every === 0) renderer.shadowMap.needsUpdate = true; g.frame(dt); }
function loop(t) {
  requestAnimationFrame(loop); if (lost) return; if (view.touch) { if (document.hidden || (!dirty && t - last < gap({ paused: game?.paused && !game.ended, menu: !game || game.ended, idle: t - touched > 60000, fps30: S.fps30 }))) return; dirty = false; }
  const dt = Math.min(0.25, (t - last) / 1000 || 0.016); last = t; fc++; if (t - ft > 500) { fps = Math.round(fc * 1000 / (t - ft)); fc = 0; ft = t; if (game && !(view.touch && game.paused)) game.fps = fps; if (view.touch) { const on = !!game && !game.paused && !game.ended; stayAwake(on); if (on && S.quality === 'auto' && t > calm && !window.HF?.halt && pace.tick(fps, S.fps30 ? 30 : 60)) { S.step = pace.step; store.set(S); const c = calm; fit(); calm = c; } } else if (S.quality === 'auto' && document.visibilityState === 'visible' && (game || demo)) { slow = fps < 34 ? slow + 1 : fps > 55 ? Math.max(-6, slow - 1) : 0; if (slow >= 4 && scale > 0.55) { scale = Math.max(0.55, scale * 0.82); slow = 0; fit(); } } }
  if (!window.HF?.halt) step(dt);
}
const optBox = (k, l) => `<label><input type="checkbox" id="o-${k}" ${S[k] ? 'checked' : ''}>${l}</label>`;
// Top-down picture of a map, drawn once per size, with the six starting Cores marked
const pics = new Map();
function drawMap(cv, id, S) {
  const key = id + S; let c = pics.get(key); if (!c) { const m = generateMap(id), g = m.grid, k = S / (20 * g.radius), r = 7.1 * k; c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = m.pal.deep; x.fillRect(0, 0, S, S); for (let i = 0; i < m.n; i++) { if (m.terrain[i] === T.DEEP && m.palAt(i) === m.pal) continue; x.fillStyle = cellColor(m, i); x.beginPath(); for (let q = 0; q < 6; q++) x.lineTo(S / 2 + g.x[i] * k + Math.cos(q * Math.PI / 3) * r, S / 2 + g.z[i] * k + Math.sin(q * Math.PI / 3) * r); x.fill(); } const d = Math.max(7, S * 0.034); m.cores.forEach((h, q) => { x.fillStyle = q < 3 ? '#2E86FF' : '#EF4444'; x.strokeStyle = '#fff'; x.lineWidth = Math.max(1.5, S / 170); x.beginPath(); x.rect(S / 2 + g.x[h] * k - d / 2, S / 2 + g.z[h] * k - d / 2, d, d); x.fill(); x.stroke(); }); c.sea = m.pal.deep; pics.set(key, c); }
  cv.width = cv.height = S; cv.getContext('2d').drawImage(c, 0, 0);
}
const seaOf = (id) => { drawMap(document.createElement('canvas'), id, 200); return pics.get(id + 200).sea; };
function setup() {
  const bots = SLOTS.filter((s) => !s.human), usual = (b) => (b.team ? S.difficulty : S.ally === 'match' ? TIERS[S.difficulty].ally : S.ally), relabel = () => { for (const b of bots) { const x = $('#d-' + b.slot); if (x && !S.bots[b.slot]?.diff) x.value = usual(b); } syncPicks($('#setup')); }, dsel = (v, id) => `<select id="${id}" aria-label="Difficulty">${DIFFICULTIES.map((d) => `<option ${d === v ? 'selected' : ''}>${d}</option>`).join('')}</select>`;
  const P = {
    diff: DIFFICULTIES.map((d) => `<button type="button" data-d="${d}">${d}</button>`).join(''), maps: Object.entries(MAPS).map(([k, p]) => `<button type="button" data-m="${k}"><canvas></canvas><span>${p.name}</span></button>`).join(''),
    ally: `<div class="row2"><span>Allied bots B2 and B3</span><select id="ally"><option value="match">Automatic</option>${DIFFICULTIES.map((d) => `<option ${S.ally === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>`, perBot: optBox('perBot', 'Set each bot separately'),
    bots: `<div id="bots" ${S.perBot ? '' : 'hidden'}>${bots.map((b) => { const v = S.bots[b.slot] || {}; return `<div class="bot" style="--c:${b.color}"><b>${b.slot}</b><select data-r="${b.slot}" id="r-${b.slot}" aria-label="${b.slot} role">${Object.entries(ROLES).map(([k, n]) => `<option value="${k}" ${(v.role || b.role) === k ? 'selected' : ''}>${n}</option>`).join('')}</select>${dsel(v.diff || usual(b), 'd-' + b.slot)}</div>`; }).join('')}</div>`,
    rules: `${optBox('fog', 'Fog of war')}${optBox('blitz', 'Fast blitz (2x speed economy)')}${optBox('sharedPings', 'Allies obey pings')}${optBox('allyRepair', 'Repair allied buildings')}${optBox('allyDemolish', 'Demolish allied walls')}${optBox('sharedCore', 'Train at allied Cores')}${optBox('spectateCommand', 'Command allies if eliminated')}${optBox('numbers', 'Damage numbers')}`,
    peace: `<div class="row2"><span>Peace timer</span><select id="peace">${[[0, 'None'], [60, '1 minute'], [120, '2 minutes'], [240, '4 minutes']].map(([v, n]) => `<option value="${v}" ${+S.peace === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`, quality: qualityRow(), fps30: optBox('fps30', '30 FPS (saves battery)'), full: app.canInstall() ? installBtn : full.can() ? fullBtn(full.on()) : '',
  };
  modal.innerHTML = view.phone ? phoneSetup(P) : `<form class="sheet" id="setup"><div class="body"><h1>HexFront</h1><p class="sub">Three against three. Destroy all the enemy Cores.</p>
    <h2>Enemy difficulty</h2><div class="seg" id="diff">${P.diff}</div><div id="stats"></div><p id="say"></p>
    <h2>Map</h2><div class="mapsel"><canvas id="mapbig" aria-hidden="true"></canvas><div><h3 id="mapname"></h3><p id="mapsay"></p><div class="lg"><span style="--c:#2E86FF"><i></i>Your team</span><span style="--c:#EF4444"><i></i>Enemies</span></div></div></div><div class="maps">${P.maps}</div>
    <h2>Allies and bots</h2>${P.ally}<div class="opt">${P.perBot}</div>
    ${P.bots}
    <h2>Rules</h2><div class="opt">${P.rules}</div>${P.peace}${view.touch ? `<h2>Display</h2>${P.quality}<div class="opt">${P.fps30}</div>` : ''}
    <h2>Controls</h2>${view.touch ? HELP : KEYS}</div><div class="foot"><button class="primary" id="start">Start 3v3 match</button>${P.full}</div></form>`; modal.className = 'show'; modal.oninput = modal.onchange = modal.onclick = null; sheet = setup;
  const f = $('#setup'), sync = () => { f.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('act', b.dataset.d === S.difficulty)); f.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('act', b.dataset.m === S.palette)); drawMap($('#mapbig'), S.palette, 344); if (view.phone) $('#mapbig').parentNode.style.background = seaOf(S.palette); $('#mapname').textContent = MAPS[S.palette].name; $('#mapsay').textContent = MAPS[S.palette].blurb; const p = profileFor(S.difficulty, true), D = TIERS[S.difficulty]; $('#stats').innerHTML = [[Math.round(D.dmg * 100) + '%', 'enemy damage'], [Math.round(p.economy_income_multiplier * 100) + '%', 'enemy income'], [mmss(D.firstWave), view.phone ? 'first attack' : 'first attack from'], [D.coins.toLocaleString('en-US'), view.phone ? 'coins to start' : 'your starting coins']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join(''); $('#say').textContent = SAY[S.difficulty]; };
  f.querySelectorAll('[data-m]').forEach((b) => drawMap(b.querySelector('canvas'), b.dataset.m, 200));
  f.onclick = (e) => { audio.unlock(); const fo = e.target.closest('[data-fold]'); if (fo) { audio.play('click'); toggleFold(fo); return; } const d = e.target.closest('[data-d]'), m = e.target.closest('[data-m]'); if (d) { S.difficulty = d.dataset.d; relabel(); } if (m && S.palette !== m.dataset.m) { S.palette = m.dataset.m; backdrop(); } if (d || m) { audio.play('click'); sync(); syncPicks(f); store.set(S); } };
  f.onchange = (e) => { const t = e.target, id = t.id; if (id.startsWith('o-')) { S[id.slice(2)] = t.checked; if (id === 'o-perBot') $('#bots').hidden = !t.checked; } else if (id === 'ally') { S.ally = t.value; relabel(); } else if (id === 'peace') S.peace = +t.value; else if (id === 'q') { S.quality = t.value; pace = new Pace(); fit(); } else if (id.startsWith('r-')) (S.bots[id.slice(2)] ||= {}).role = t.value; else if (id.startsWith('d-')) (S.bots[id.slice(2)] ||= {}).diff = t.value; store.set(S); };
  f.onsubmit = (e) => { e.preventDefault(); audio.unlock(); audio.play('built'); start(); }; sync(); if (view.touch) touchUp();
}
const qualityRow = () => `<div class="row2"><span>Quality</span><select id="q">${['auto', 'high', 'low'].map((q) => `<option value="${q}" ${S.quality === q ? 'selected' : ''}>${{ auto: 'Automatic', high: 'High', low: 'Low' }[q]}</option>`).join('')}</select></div>`;
// Lists, sliders and the full screen button of the open sheet
function touchUp() { pickers(modal); sliders(modal); const n = $('#inst'); if (n) n.onclick = () => { audio.unlock(); audio.play('click'); installSheet(); }; const b = $('#fs'); if (b) b.onclick = async () => { audio.unlock(); audio.play('click'); await full.toggle(); const x = $('#fs'); if (!x) return; if (!full.can()) x.remove(); else x.querySelector('span').textContent = full.on() ? 'Exit full screen' : 'Full screen'; }; }
// "G, then click" -> the key as a cap, the rest as words
const caps = (t) => t.split(/([\s,]+)/).map((w) => (/^([A-Z0-9]|F[1-6]|Tab|Esc|Del|Space|Alt|[←→↑↓−])$/.test(w) || (w === '+' && t.includes('−')) ? `<kbd>${w}</kbd>` : w)).join('');
const KEYS = `<div class="keys">${KEY_HELP.map(([g, L]) => `<section><h3>${g}</h3>${L.map(([a, b]) => `<div><span>${a}</span><span>${caps(b)}</span></div>`).join('')}</section>`).join('')}</div>`;
function options() { const diffs = SLOTS.map((s) => { if (s.human) return S.difficulty; const o = S.perBot && S.bots[s.slot]?.diff; return o || (s.team === 0 ? (S.ally === 'match' ? TIERS[S.difficulty].ally : S.ally) : S.difficulty); }); return { difficulty: S.difficulty, difficulties: diffs, roles: SLOTS.map((s) => (s.human ? 'human' : (S.perBot && S.bots[s.slot]?.role) || s.role)), palette: S.palette, fog: S.fog, blitz: S.blitz, peace: +S.peace, sharedPings: S.sharedPings, allyRepair: S.allyRepair, allyDemolish: S.allyDemolish, sharedCore: S.sharedCore, spectateCommand: S.spectateCommand, numbers: S.numbers, ...(S.mapScale ? { mapScale: S.mapScale } : {}), seed: (Math.random() * 1e9) | 0, shadow: plan(S.quality, { step: pace.step }).shadow || 512 }; }
const cover = async (msg, f) => { const l = $('#load'); l.style.display = 'grid'; l.style.opacity = 1; $('#loadmsg').textContent = msg; $('#loadbar').style.width = '35%'; await nap(); await nap(); await f(); $('#loadbar').style.width = '100%'; await nap(); l.style.opacity = 0; setTimeout(() => { l.style.display = 'none'; }, 480); };
// A live battle plays behind the setup sheet
function backdrop() { if (demo) demo.destroy(); demo = new Demo(); size(); touched = performance.now(); }
class Demo {
  constructor() { const g = (this.g = new Game(renderer, post, audio, thumbs, atlas, { soak: true, difficulty: 'Hard', palette: S.palette, fog: false, seed: 99, shadow: 1024, demo: true }, UI)); $('#hud').hidden = true; $('#float').hidden = true; g.input.destroy(); g.input.update = () => {}; g.cam.menu = 1; g.cam.max = 560; g.cam.jump(-6, 10, 250); g.cam.snap(); this.cam = g.cam; g.demo = true; g.hud.update = () => {}; g.mini.draw = () => {}; g.audio = { play() {}, listen() {}, music() {}, rotor() {}, laser() {}, engines() {}, ambience() {}, voice() {}, combatEvent() {}, setState() {}, unlock() {} }; this.t = 0; }
  frame(dt) { this.t += dt; const c = this.cam; c.gy = this.t * 0.028 - 0.35; c.off = view.w > 980 ? -0.17 : 0; if (this.g.sim.over) this.g.sim.over.time = this.g.sim.time; this.g.frame(dt); } destroy() { this.g.destroy(); }
}
const UI = {
  pause(g) { if (g.ended || g.demo || closeGuide()) return; if (g.paused) { modal.className = ''; sheet = null; closeList(); g.paused = false; dirty = true; calm = performance.now() + 2000; return; } g.paused = true; tab = 'set'; pauseSheet(g); if (!view.touch) $('#res').focus(); },
  end(g) { const w = g.sim.over.winner === 0, sub = `${w ? 'All three enemy Cores are rubble.' : g.sim.over.why === 'surrender' ? 'You surrendered.' : 'Your team has lost its last Core.'} ${g.diffLabel}, ${mmss(g.sim.over.time)}.`; g.paused = false; closeGuide(); closeList(); sheet = () => UI.end(g); modal.oninput = modal.onchange = modal.onclick = null; modal.innerHTML = view.touch ? touchEnd(w, sub, scoreTable(g.sim)) : `<div class="sheet center"><div class="body"><h1 style="color:${w ? '#FACC15' : '#F87171'}">${w ? 'Victory' : 'Defeat'}</h1><p class="sub" style="margin:8px 0 14px;color:#CBD5E1">${sub}</p>${scoreTable(g.sim)}</div><div class="foot"><button class="primary" id="again">Play again</button><button class="plain" id="quit">Change setup</button></div></div>`; modal.className = 'show'; $('#again').onclick = () => start(); $('#quit').onclick = () => toMenu(); if (!view.touch) $('#again').focus(); },
};
function pauseSheet(g) {
  sheet = () => pauseSheet(g); const sl = (k, n) => `<label class="slide"><span>${n}</span><input type="range" id="v-${k}" min="0" max="1" step="0.05" value="${S[k]}"></label>`, facts = `<b>${mmss(g.sim.time)}</b><span>${g.diffLabel}</span><span>${g.sim.opts.fog ? 'Fog of war' : 'No fog'}</span><span>${g.fps} FPS</span>`, sound = `${sl('sfx', 'Effects')}${sl('music', 'Music')}<div class="opt">${optBox('voices', 'Unit voices')}</div>`;
  const speed = `<div class="row2"><span>Game speed</span><select id="spd">${[1, 1.5, 2, 3].map((v) => `<option value="${v}" ${g.speed === v ? 'selected' : ''}>${v}x</option>`).join('')}</select></div>`;
  if (view.touch) {
    const show = (k) => { tab = k; $('#ptab').innerHTML = pauseTab(k, { sound, display: `${qualityRow()}${speed}<div class="opt">${optBox('fps30', '30 FPS (saves battery)')}${optBox('numbers', 'Damage numbers')}</div>`, score: scoreTable(g.sim), messages: g.hud.messages }); $('#ptab').scrollTop = 0; modal.querySelectorAll('[data-pt]').forEach((b) => { b.classList.toggle('act', b.dataset.pt === k); b.setAttribute('aria-selected', b.dataset.pt === k); }); if (k === 'set') { pickers(modal); sliders(modal); } };
    modal.innerHTML = touchPause({ facts, full: full.can() ? fullBtn(full.on()) : '' }, tab); show(tab); touchUp(); modal.onclick = (e) => { const p = e.target.closest('[data-pt]'), m = e.target.closest('[data-hex]'); if (p) { audio.play('click'); show(p.dataset.pt); } if (m) { const G = g.sim.map.grid, h = +m.dataset.hex; UI.pause(g); g.cam.jump(G.x[h], G.z[h]); } }; $('#how').onclick = () => showGuide(() => { dirty = true; });
  } else { modal.onclick = null; modal.innerHTML = `<div class="sheet center"><div class="body"><h1>Paused</h1><p class="facts">${facts}</p><div class="two"><div><h2>Sound</h2>${sound}</div><div><h2>Display</h2>${qualityRow()}${speed}<div class="opt">${optBox('numbers', 'Damage numbers')}</div></div></div><h2>Controls</h2>${KEYS}</div><div class="foot"><button class="primary" id="res">Resume</button><button class="plain" id="quit">New match</button><button class="plain danger" id="sur">Surrender</button></div></div>`; }
  modal.className = 'show';
  modal.oninput = (e) => { const t = e.target; if (t.id.startsWith('v-')) { S[t.id.slice(2)] = +t.value; audio.setVol(t.id.slice(2), +t.value); } }; modal.onchange = (e) => { const t = e.target; if (t.id === 'q') { S.quality = t.value; scale = 1; pace = new Pace(); size(); } if (t.id === 'spd') g.speed = +t.value; if (t.id === 'o-voices') { S.voices = t.checked; audio.talk = t.checked; } if (t.id === 'o-numbers') { S.numbers = t.checked; g.fx.numbers = t.checked; } if (t.id === 'o-fps30') { S.fps30 = t.checked; pace = new Pace(); fit(); } store.set(S); };
  const quit = $('#quit'), sur = $('#sur'), give = () => { UI.pause(g); g.cmd({ type: 'surrender' }); }; $('#res').onclick = () => UI.pause(g); if (view.touch) { twice(quit, 'Leave match?', toMenu); twice(sur, 'Give up?', give); return; } quit.onclick = () => toMenu(); sur.onclick = () => { if (sur.dataset.sure) give(); else { sur.dataset.sure = 1; sur.textContent = 'Really surrender?'; } };
}
async function start() { modal.className = ''; sheet = null; await cover('Raising the islands', async () => { if (demo) { demo.destroy(); demo = null; } if (game) game.destroy(); game = null; $('#hud').hidden = false; $('#float').hidden = false; game = new Game(renderer, post, audio, thumbs, atlas, options(), UI); size(); post.warm(game.scene, game.cam.cam); step(0.016); audio.setState('ambient_build_loop'); }); if (view.touch && !once.seen('hexfront.guide') && wants('guide') && game && !game.paused) { const g = game; g.paused = true; showGuide(() => { g.paused = false; calm = performance.now() + 3000; }); } }
const wants = (k) => { const q = new URLSearchParams(location.search); return !q.has('test') || q.has(k); }; // tests ask for the guide and the turn hint by name, so neither lands in the middle of other tests
async function toMenu() { modal.className = ''; sheet = null; await cover('Back to base', async () => { if (game) game.destroy(); game = null; audio.setState('menu_theme'); backdrop(); }); setup(); }
// The phone's back button: one step back inside the game. false: nothing left to close, so the app goes to the background.
function back() {
  if (closeList()) return true; const g = game; if (!g || $('#load').style.display !== 'none') return false; if (closeGuide()) return true; if (g.ended) { toMenu(); return true; } if (g.paused) { UI.pause(g); return true; }
  if (g.input.placing || g.input.mode) { g.input.cancelPlacing(); return true; } if (g.hud.el.classList.contains('bigmap')) { g.hud.bigMap(false); return true; } if (view.phone && g.hud.buildOpen) { g.hud.shut(); return true; } UI.pause(g); return true;
}
async function boot() {
  startApp({ back, menu: () => { if (sheet === setup) setup(); } }); full.own = app.own; measure(); guardPage(); if (view.touch) cheapShadows();
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: location.search.includes('test') }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = true; renderer.debug.checkShaderErrors = location.search.includes('test'); /* asking for errors makes the phone wait for each shader */ post = new PostFX(renderer); if (view.touch) post.watch(); audio = new AudioDirector(); audio.vol.sfx = S.sfx; audio.talk = S.voices; audio.vol.music = S.music;
  } catch (e) { $('#loadmsg').textContent = view.touch ? 'This browser could not start 3D graphics (WebGL). Close some apps or tabs and reload, or open the page in Chrome or Safari.' : 'This browser could not start WebGL, which the game needs. Try a recent Chrome, Edge, Firefox or Safari.'; if (view.touch) $('#reload').hidden = false; console.error(e); return; }
  const bar = (p, m) => { $('#loadbar').style.width = p + '%'; if (m) $('#loadmsg').textContent = m; return nap(); }; try { await Promise.race([document.fonts?.load('900 40px "Barlow Condensed"'), new Promise((r) => setTimeout(r, 1200))]); } catch { /* fallback font is fine */ }
  await bar(20, 'Painting effects'); atlas = makeAtlas(); atlas.tex.colorSpace = THREE.SRGBColorSpace; await bar(40, 'Sculpting units'); thumbs = renderThumbs(renderer); await bar(70, 'Raising the islands'); onResize(size); document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden && game && !game.paused && !game.ended) UI.pause(game); if (view.touch) { if (document.hidden) audio.sleep(); else { audio.wake(); dirty = true; touched = last; fc = 0; ft = last; calm = last + 3000; } } });
  for (const n of ['pointerdown', 'touchend', 'click']) document.addEventListener(n, () => { touched = performance.now(); if (view.touch) audio.wake(); }, { capture: true, passive: true });
  { let was = `${view.phone}${view.touch}`; onView(() => { const now = `${view.phone}${view.touch}`; if (now === was) return; was = now; closeList(); sheet?.(); }); } // a tablet window made narrow, or a mouse plugged in: draw the open sheet the other way
  onView(() => { if ($('#load').style.display === 'none' && wants('hint')) turnHint(); });
  // The context can go at any time, on iPhones mostly after a while in the background. three.js uploads everything again from what it still has in memory, so the match goes on.
  const cv = renderer.domElement; cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; letGo(); if (game && !game.paused && !game.ended) UI.pause(game); lostScreen(true, !!game); }); cv.addEventListener('webglcontextrestored', () => { lost = false; sized = ''; fit(); renderer.shadowMap.needsUpdate = true; lostScreen(false); });
  if (new URLSearchParams(location.search).has('test')) { window.HF = { halt: false, skip(sec) { const g = game || demo.g; for (let i = 0; i < sec * 20; i++) { g.sim.tick(); g.sim.drain(); if (g.sim.tickNo % 2 === 0) { g.apply(g.rep.encode()); g.snapAt = g.sim.time; } } }, draw(n = 1, dt = 0.05) { for (let i = 0; i < n; i++) step(dt); }, get game() { return game; }, get demo() { return demo; }, S, start, toMenu, setup, renderer, size, UI, backdrop, post, audio, get pace() { return pace; }, get lost() { return lost; } }; }
  backdrop(); await bar(100); setup(); requestAnimationFrame(loop); $('#load').style.opacity = 0; setTimeout(() => { $('#load').style.display = 'none'; $('#load').className = ''; if (wants('hint')) turnHint(); }, 500);
}
boot();
