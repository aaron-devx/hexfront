// Screens for fingers: the phone setup sheet, the pause and end sheets for touch, lists that replace the system's select popups, sliders that work
// when the game is drawn sideways, the first-match guide, the "turn your phone" hint and the notice while graphics come back.
// Desktop never uses this file. The ids are the same as on desktop, so main.js wires both the same way.
import { icon } from './Icons.js';
import { TOUCH_HELP } from './Keymap.js';
import { view, pt, rect, onView } from './View.js';
import { once } from './Device.js';
const $ = (s) => document.querySelector(s), app = () => $('#app'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const div = (id, html) => { const e = document.createElement('div'); e.id = id; e.innerHTML = html; app().append(e); return e; };
const EXPAND = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 1h5v2H3v3H1zm9 0h5v5h-2V3h-3zM1 10h2v3h3v2H1zm12 0h2v5h-5v-2h3z"/></svg>';
export const HELP = `<div class="keys">${TOUCH_HELP.map(([g, L]) => `<section><h3>${g}</h3>${L.map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('')}</section>`).join('')}</div>`;
export const fullBtn = (on) => `<button type="button" class="plain" id="fs">${EXPAND}<span>${on ? 'Exit full screen' : 'Full screen'}</span></button>`;

// ---- setup on a phone: maps on the left, the match on the right, Start always in the corner ----
export const phoneSetup = (P) => `<form class="sheet" id="setup">
  <div class="lc"><h1>HexFront</h1><div class="pic"><canvas id="mapbig" aria-hidden="true"></canvas><div class="lg"><span style="--c:#2E86FF"><i></i>Your team</span><span style="--c:#EF4444"><i></i>Enemies</span></div></div><div class="cap"><h3 id="mapname"></h3><p id="mapsay"></p></div><div class="maps">${P.maps}</div></div>
  <div class="rc"><div class="body"><h2 class="hd">Enemy difficulty</h2><div class="seg" id="diff">${P.diff}</div><div id="stats"></div><p id="say"></p>${P.ally}
    ${fold('more', 'More settings', `${P.peace}<div class="opt one">${P.perBot}</div>${P.bots}<h2>Rules</h2><div class="opt">${P.rules}</div><h2>Display</h2>${P.quality}<div class="opt one">${P.fps30}</div>`)}${fold('ctl', 'Touch controls', HELP)}</div>
  <div class="foot"><button type="button" class="plain" id="home">Back</button>${P.full}<button class="primary" id="start">Start 3v3 match</button></div></div></form>`;
const fold = (id, name, html) => `<button type="button" class="fold" data-fold="${id}" aria-expanded="false" aria-controls="f-${id}"><span>${name}</span>${icon('chevron')}</button><div class="folded" id="f-${id}" hidden>${html}</div>`;
export function toggleFold(b) { const box = $('#f-' + b.dataset.fold), open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); if (open) { const s = b.closest('.body'); s.scrollTo({ top: b.offsetTop - s.offsetTop - 6, behavior: 'smooth' }); } }

// ---- pause and end: the big buttons stay put on the left, everything else is one tap away on the right ----
const TABS = [['set', 'Settings'], ['score', 'Score'], ['log', 'Messages'], ['ctl', 'Controls']];
export const touchPause = (P, tab) => `<div class="sheet two-pane" id="pause"><div class="rail"><h1>Paused</h1><p class="goal">Destroy all three red Cores</p><p class="facts">${P.facts}</p><button class="primary" id="res">Resume</button><button class="plain" id="how">How to play</button>${P.full}<div class="pair"><button class="plain" id="quit">New match</button><button class="plain danger" id="sur">Surrender</button></div></div>
  <div class="pane"><div class="seg tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-pt="${k}" aria-selected="${k === tab}" class="${k === tab ? 'act' : ''}">${n}</button>`).join('')}</div><div class="body" id="ptab"></div></div></div>`;
export const pauseTab = (k, P) => ({ set: () => `<div class="two"><div><h2>Sound</h2>${P.sound}</div><div><h2>Display</h2>${P.display}</div></div>`, score: () => P.score, log: () => messages(P.messages), ctl: () => HELP }[k]());
function messages(L) {
  if (!L?.length) return '<p class="none">No messages yet. Allies and attacks show up here.</p>'; const row = (m) => { const who = m.slot ? `<b style="--c:${esc(m.color || '#fff')}">${esc(m.slot)}</b>` : '', go = m.hex >= 0; return go ? `<button type="button" class="msg" data-hex="${+m.hex}">${who}<span>${esc(m.msg)}</span><i>Show</i></button>` : `<p class="msg">${who}<span>${esc(m.msg)}</span></p>`; };
  return [...L].reverse().map(row).join(''); // newest first
}
export const touchEnd = (win, sub, table) => `<div class="sheet two-pane" id="endsheet"><div class="rail"><h1 class="${win ? 'win' : 'lose'}">${win ? 'Victory' : 'Defeat'}</h1><p class="sub">${sub}</p><button class="primary" id="again">Play again</button><button class="plain" id="quit">Change setup</button></div><div class="pane"><div class="body">${table}</div></div></div>`;
// A button that costs the match asks once more, and calms down again if the second tap does not come
export function twice(b, ask, act) { const was = b.textContent; let t = 0; b.onclick = () => { if (b.dataset.sure) { clearTimeout(t); act(); return; } b.dataset.sure = 1; b.textContent = ask; b.classList.add('sure'); t = setTimeout(() => { delete b.dataset.sure; b.textContent = was; b.classList.remove('sure'); }, 3500); }; }

// ---- lists instead of system popups ----
// The select stays in the page and stays the truth: the button shows its value, a pick sets it and fires its change event.
const nameOf = (s) => s.getAttribute('aria-label') || s.closest('.row2')?.querySelector('span')?.textContent || 'Choose';
export function pickers(root) { for (const s of root.querySelectorAll('select')) { if (s._pick) continue; const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.setAttribute('aria-haspopup', 'listbox'); s.classList.add('native'); s.tabIndex = -1; s.after(b); s._pick = b; b.onclick = () => openList(s); } syncPicks(root); }
export function syncPicks(root) { for (const s of root.querySelectorAll('select')) if (s._pick) { const v = s.selectedOptions[0]?.textContent || ''; if (s._pick._v !== v) { s._pick._v = v; s._pick.innerHTML = `<span>${esc(v)}</span>${icon('chevron')}`; s._pick.setAttribute('aria-label', `${nameOf(s)}: ${v}`); } } }
export function closeList() { const l = $('#pick'); if (!l) return false; l._for?.focus?.({ preventScroll: true }); l.remove(); return true; }
function openList(s) {
  closeList(); const l = div('pick', `<div class="box" role="listbox" aria-label="${esc(nameOf(s))}"><h2>${esc(nameOf(s))}</h2><div class="ops${s.options.length > 4 ? ' cols' : ''}">${[...s.options].map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === s.selectedIndex}">${esc(o.textContent)}</button>`).join('')}</div></div>`); l._for = s._pick;
  l.onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b && e.target.closest('.box')) return; if (b && +b.dataset.i !== s.selectedIndex) { s.selectedIndex = +b.dataset.i; s.dispatchEvent(new Event('change', { bubbles: true })); syncPicks(s.closest('.sheet') || document); } closeList(); };
  l.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeList(); } }; l.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}

// ---- sliders ----
// Browsers follow the page's axes, not the turned game's, so the row reads the finger itself. The input underneath stays the truth.
export function sliders(root) {
  for (const row of root.querySelectorAll('.slide:not(.on)')) {
    const i = row.querySelector('input'), o = document.createElement('output'), show = () => { o.textContent = Math.round(i.value * 100) + '%'; row.style.setProperty('--k', i.value); }; row.append(o); row.classList.add('on'); show(); let id = null;
    const set = (e) => { const r = rect(i), v = Math.max(0, Math.min(1, (pt(e)[0] - r.left - 11) / (r.width - 22))), q = Math.round(v / i.step) * i.step; if (Math.abs(q - i.value) > 1e-6) { i.value = q; show(); i.dispatchEvent(new Event('input', { bubbles: true })); } };
    row.addEventListener('pointerdown', (e) => { id = e.pointerId; try { row.setPointerCapture(id); } catch { /* finger already up */ } set(e); }); row.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; i.dispatchEvent(new Event('change', { bubbles: true })); }; row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end); row.addEventListener('click', (e) => e.preventDefault()); i.addEventListener('input', show);
  }
}

// ---- first-match guide: five gestures, one tap to close ----
const hand = (x, y) => `<path transform="translate(${x} ${y})" d="M-4.500 4a4.500 4.500 0 0 1 9 0v11l9 2.200a5 5 0 0 1 3.700 5.700l-1.600 9a4 4 0 0 1-4 3.300H1.500a5 5 0 0 1-3.900-1.900l-8.200-10.600a3 3 0 0 1 4.300-4l1.800 1.600z" fill="#F1F5F9" stroke="#0B1322" stroke-width="1.800" stroke-linejoin="round"/>`;
const tip = (x, y, r) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M-5.500 4 0-5l5.500 9z" fill="#FACC15"/>`, line = (d, x = '') => `<path d="${d}" fill="none" stroke="#FACC15" stroke-width="2.600" stroke-linecap="round" ${x}/>`, dot = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#FACC15" opacity=".28"/><circle cx="${x}" cy="${y}" r="4.500" fill="#F1F5F9"/>`, man = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cy="-8.500" r="4" fill="#7CB3FF"/><path d="M-5.500 7V0a4.500 4.500 0 0 1 4.500-4.500h2A4.500 4.500 0 0 1 5.500 0v7z" fill="#2E86FF"/></g>`;
const HOW = [
  ['Look around', 'Drag with one finger', line('M48 12V24M20 32H34M62 32H76') + tip(48, 9, 0) + tip(16, 32, -90) + tip(80, 32, 90) + hand(48, 28)],
  ['Zoom and turn', 'Pinch to zoom, twist to turn', dot(36, 43) + dot(60, 25) + line('M28 49 19 56M68 19l9-7') + tip(16, 58, 233) + tip(80, 10, 53) + line('M24 27A27 27 0 0 1 42 11') + tip(45, 10, 82) + line('M72 41A27 27 0 0 1 54 57') + tip(51, 58, 262)],
  ['Give orders', 'Tap a unit, then tap where to go or what to attack', man(20, 30) + '<ellipse cx="20" cy="39" rx="11" ry="4" fill="none" stroke="#F1F5F9" stroke-width="1.800"/>' + line('M34 35Q46 40 55 27', 'stroke-dasharray="1 5.500"') + '<circle cx="66" cy="20" r="11" fill="none" stroke="#FACC15" stroke-width="2.400" opacity=".7"/>' + hand(66, 20)],
  ['Select a group', 'Hold, then drag a box around them', '<rect x="14" y="4" width="52" height="30" rx="2" fill="#FACC15" fill-opacity=".14" stroke="#F1F5F9" stroke-width="1.800" stroke-dasharray="5 4"/>' + man(26, 21, 0.8) + man(39, 17, 0.8) + man(51, 25, 0.8) + hand(66, 31)],
  ['Build', 'Tap Build, pick a building, then Place', '<path d="M30 8 52 20.500v23L30 56 8 43.500v-23z" fill="#38BDF8" fill-opacity=".18" stroke="#38BDF8" stroke-width="2.200"/><path d="M30 18 16 30h4v14h20V30h4z" fill="#FACC15"/><rect x="58" y="12" width="32" height="18" rx="5" fill="#FACC15"/><path d="m67 21 5 4.500 9-9" fill="none" stroke="#1B1503" stroke-width="3"/>' + hand(75, 27)],
];
let onClose = null;
export const guideOpen = () => !!$('#guide');
export function closeGuide() { const g = $('#guide'); if (!g) return false; g.remove(); once.mark('hexfront.guide'); const f = onClose; onClose = null; f?.(); return true; }
export function showGuide(done) { closeGuide(); onClose = done; const g = div('guide', `<div class="in"><h1>How to play</h1><div class="row">${HOW.map(([n, t, s]) => `<div><svg viewBox="0 0 96 68" aria-hidden="true">${s}</svg><b>${n}</b><span>${t}</span></div>`).join('')}</div><button type="button" class="primary">Got it</button></div>`); g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', 'How to play'); g.onclick = () => closeGuide(); }

// ---- "turn your phone": drawn upright for someone holding the phone upright, while the game behind it is already sideways and playable ----
let hint = null, hintT = 0;
export function turnHint() {
  if (!view.rot || hint || once.seen('hexfront.turned', 'sessionStorage')) return; once.mark('hexfront.turned', 'sessionStorage');
  hint = div('turn', '<div class="card"><svg viewBox="0 0 64 64" aria-hidden="true"><g><rect x="20" y="8" width="24" height="48" rx="5" fill="#0B1322" stroke="#F1F5F9" stroke-width="3"/><path d="M28 13h8" stroke="#F1F5F9" stroke-width="2.500" stroke-linecap="round"/><path d="M32 23l7 4v8l-7 4-7-4v-8z" fill="#FACC15"/></g></svg><p><b>Turn your phone sideways</b><span>The game plays in landscape</span></p></div>'); hint.setAttribute('role', 'status'); hint.firstChild.onclick = endHint; hintT = setTimeout(endHint, 3600);
}
export function endHint() { clearTimeout(hintT); hint?.remove(); hint = null; }
onView(() => { if (!view.rot) endHint(); });

// ---- graphics reset: say so, wait, and offer a reload only if it does not come back ----
let lostT = 0;
export function lostScreen(on, match) {
  clearTimeout(lostT); $('#lost')?.remove(); if (!on) return; const l = div('lost', `<div><h1>Restoring graphics</h1><p>${match ? 'Your match is safe and paused.' : 'This takes a moment.'}</p><button type="button" class="primary" hidden>Reload the page</button></div>`); l.setAttribute('role', 'status');
  lostT = setTimeout(() => { l.querySelector('p').textContent = match ? 'The graphics have not come back. You can wait, or reload and start a new match.' : 'The graphics have not come back. Reload the page to try again.'; const b = l.querySelector('button'); b.hidden = false; b.onclick = () => location.reload(); }, 8000);
}
