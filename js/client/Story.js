// Story mode's screens: the title page, the campaign map with its missions, the medal page and the page after a mission.
// main.js hands in what these pages need (ctx) and stays the only one that starts and ends matches.
import { CHAPTERS, LEVELS, LEARN, STORY_DIFFS, level } from '../shared/Campaign.js';
import { MEDALS } from '../shared/Medals.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { P, save, starsOf, stars, won, open, nextLevel } from './Progress.js';
import { icon } from './Icons.js';
import { COURSE } from './Lessons.js';
import { dragScroll } from './HUDController.js';
const $ = (s) => document.querySelector(s), mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, nameOf = (id) => (UNITS[id] || STRUCTURES[id]).name;
const STAR = 'M8 .9l2.100 4.500 4.900.600-3.600 3.400.900 4.900L8 11.900l-4.300 2.400.900-4.900L1 6l4.900-.6z', starSvg = (on) => `<svg class="st${on ? ' on' : ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${STAR}"/></svg>`;
export const starRow = (L) => `<span class="stars" aria-label="${L.filter(Boolean).length} of 3 stars">${[0, 1, 2].map((i) => starSvg(L[i])).join('')}</span>`;
const thirdText = (L) => (L.third.time ? `Finish within ${mmss(L.third.time)}` : `Lose no more than ${L.third.lost} buildings`);
export const medalIcon = (m, got = true) => `<span class="medal t${m.tier}${got ? '' : ' off'}">${icon(m.icon)}</span>`;
let ctx = null, pick = null, ends = null;
export function initStory(c) { ctx = c; }
const show = (html, click) => { const m = ctx.modal; ends?.abort(); ends = new AbortController(); m.innerHTML = html; m.className = 'show'; m.oninput = m.onchange = null; dragScroll(m, (t) => t.closest('.drag'), ends.signal); m.onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b || b.disabled) return; ctx.audio.unlock(); ctx.audio.play('click'); click(b.dataset.go, b); }; };

// ---- title page ----
export function home() {
  ctx.sheet(home); const s = stars(), n = nextLevel(), done = LEVELS.every((L) => won(L.id)), got = Object.keys(P.medals).length;
  show(`<div class="sheet home"><div class="body"><h1>HexFront</h1><nav><button class="primary" data-go="story"><b>Story</b><span>${done ? 'The war is won. Play any mission again' : s || won(LEVELS[0].id) ? `Chapter ${n.ch}: ${n.name}` : 'Take back the islands'}</span><em>${starSvg(true)}${s}/${LEVELS.length * 3}</em></button><button class="plain" data-go="creative"><b>Creative</b><span>Three against three, any map, your rules</span></button><button class="plain" data-go="medals"><b>Medals</b><span>${got} of ${MEDALS.length} earned</span></button></nav>${ctx.extra()}</div></div>`, (go) => { if (go === 'story') campaign(); else if (go === 'medals') medals(); else ctx.setup(); }); ctx.wire();
}
// ---- the campaign map ----
// A sea chart drawn once: an island under each mission, a dotted route between them
const blob = (x, y, r, seed) => { let d = ''; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, k = r * (1 + 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3)); d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * k * 1.25).toFixed(1)} ${(y + Math.sin(a) * k * 0.82).toFixed(1)}`; } return d + 'Z'; };
const LAND = { temperate_island_3v3: ['#6AB04C', '#4E9236'], arctic_volcanic_split: ['#DCEAF5', '#92B4D0'], red_mesa_canyon: ['#E3AE6E', '#D0753F'], coral_ring: ['#93D455', '#62AE3E'], maple_river: ['#A3AF5C', '#C9742E'] };
function chart(C) {
  const LEVELS = C.levels, pos = LEVELS.map((L) => [L.at[0] * 10, L.at[1] * 5.6]), land = LEVELS.map((L, i) => { const [x, y] = pos[i], [a, b] = LAND[ctx.look(L.id)], r = i === 9 ? 62 : 46; return `<path d="${blob(x, y + 6, r + 17, i * 1.7)}" fill="#3B9AE1" opacity=".5"/><path d="${blob(x, y + 5, r + 7, i * 1.7)}" fill="#F0D39A"/><path d="${blob(x, y, r, i * 1.7)}" fill="${a}"/><path d="${blob(x - 6, y - 9, r * 0.46, i * 2.9 + 1)}" fill="${b}" opacity=".7"/>`; }).join('');
  let road = '', gone = ''; for (let i = 1; i < pos.length; i++) { const [x0, y0] = pos[i - 1], [x1, y1] = pos[i], mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = `M${x0} ${y0}Q${(mx + (y1 - y0) * 0.18).toFixed(0)} ${(my - (x1 - x0) * 0.18).toFixed(0)} ${x1} ${y1}`; if (won(LEVELS[i - 1].id)) gone += d; else road += d; }
  const waves = [[80, 90], [250, 470], [420, 120], [610, 500], [905, 90], [930, 470], [300, 60], [160, 180]].map(([x, y]) => `<path d="M${x} ${y}q9-9 18 0t18 0" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="4" stroke-linecap="round"/>`).join('');
  return `<svg viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="1000" height="560" fill="#1D5F9C"/>${waves}${land}<path d="${road || 'M0 0'}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 17"/><path d="${gone || 'M0 0'}" fill="none" stroke="#FACC15" stroke-width="8" stroke-linecap="round" stroke-dasharray="1 17"/></svg>`;
}
// Five quick taps on the chapter's name open every mission, for trying things out; five more close them again
let taps = 0, tapped = 0; const five = () => { const t = performance.now(); taps = t - tapped < 700 ? taps + 1 : 1; tapped = t; if (taps < 5) return false; taps = 0; P.all = !P.all; save(); return true; };
export function campaign(id, ch = 0) {
  const C = CHAPTERS[(ch || (level(id) && open(id) ? level(id) : nextLevel()).ch) - 1]; ctx.sheet(() => campaign(pick, C.n)); if (!ch) pick = level(id) && open(id) ? id : nextLevel().id; else if (level(pick)?.ch !== ch) pick = (C.levels.find((L) => open(L.id) && !won(L.id)) || C.levels[0]).id;
  const nodes = C.levels.map((L) => `<button class="node${open(L.id) ? '' : ' shut'}${won(L.id) ? ' won' : ''}" data-go="pick" data-id="${L.id}" style="left:${L.at[0]}%;top:${L.at[1]}%" aria-label="${L.n}. ${L.name}${open(L.id) ? '' : ', locked'}"><b>${open(L.id) ? L.n : icon('lock')}</b>${won(L.id) ? starRow(P.m[L.id].stars) : ''}</button>`).join('');
  show(`<div class="sheet camp"><div class="sea"><div class="chart">${chart(C)}${nodes}</div><button class="plain back" data-go="home" aria-label="Back">${icon('chevron')}</button><div class="chap"><button class="flip" data-go="prev" aria-label="Chapter before"${C.n > 1 ? '' : ' disabled'}>${icon('chevron')}</button><button class="name" data-go="five"><b>Chapter ${C.n}</b><span>${C.name}</span><em>${starSvg(true)}${stars(C.n)}/30</em></button><button class="flip" data-go="next" aria-label="Next chapter"${C.n < CHAPTERS.length ? '' : ' disabled'}>${icon('chevron')}</button></div></div><div class="mission" id="mission"></div></div>`, (go, b) => {
    if (go === 'home') return home(); if (go === 'prev' || go === 'next') return campaign(pick, C.n + (go === 'next' ? 1 : -1)); if (go === 'five') { if (five()) { ctx.audio.play('medal'); campaign(null, C.n); } return; } if (go === 'pick') { if (!open(b.dataset.id)) { ctx.audio.play('error'); return; } pick = b.dataset.id; mission(); return; }
    if (go === 'diff') { P.diff = b.dataset.d; save(); mission(); return; } if (go === 'lessons') { P.lessons = !P.lessons; save(); mission(); return; } if (go === 'play') { ctx.audio.play('built'); ctx.start(pick); }
  }); mission();
}
function mission() {
  const L = level(pick), m = P.m[L.id], box = $('#mission'), free = open(pick), before = LEVELS[L.k - 2]; document.querySelectorAll('.node').forEach((n) => n.classList.toggle('act', n.dataset.id === pick));
  box.innerHTML = `<div class="body drag"><div class="mtop"><canvas></canvas><div><small>Mission ${L.n}${L.team ? `, ${L.team[0]} against ${L.team[1]}` : ''}</small><h1>${L.name}</h1>${starRow(m?.stars || [])}</div></div><p class="brief">${L.brief}</p><p class="aim"><b>Goal</b>${L.goal}</p>
    ${L.gives.length ? `<h2>New in this mission</h2><div class="news">${L.gives.map((id) => `<div><img src="${ctx.thumbs()[id]}" alt=""><span><b>${nameOf(id)}</b>${LEARN[id]}</span></div>`).join('')}</div>` : ''}
    <h2>Stars</h2><ul class="wish"><li>${starSvg(m?.stars[0])}Win the mission</li><li>${starSvg(m?.stars[1])}Keep your Core above 60%</li><li>${starSvg(m?.stars[2])}${thirdText(L)}</li></ul>
    <h2>Difficulty</h2><div class="seg">${Object.keys(STORY_DIFFS).map((d) => `<button type="button" data-go="diff" data-d="${d}" class="${d === P.diff ? 'act' : ''}">${d}</button>`).join('')}</div><p class="say">${STORY_DIFFS[P.diff].say}</p>
    ${COURSE[L.id] ? `<button type="button" class="tick${P.lessons ? ' on' : ''}" data-go="lessons" role="switch" aria-checked="${P.lessons}"><i></i>Step-by-step lessons</button>` : ''}</div><div class="foot"><button class="primary" id="start" data-go="play"${free ? '' : ' disabled'}>${!free ? `Win ${before.name} first` : won(L.id) ? 'Play again' : 'Start mission'}</button></div>`; ctx.draw(box.querySelector('canvas'), L.id, 200);
}
// ---- medals ----
export function medals() {
  ctx.sheet(medals); const got = MEDALS.filter((m) => P.medals[m.id]), rest = MEDALS.filter((m) => !P.medals[m.id]);
  show(`<div class="sheet medals"><header><button class="plain back" data-go="home" aria-label="Back">${icon('chevron')}</button><h1>Medals</h1><em>${got.length} of ${MEDALS.length}</em></header><div class="body drag">${[...got, ...rest].map((m) => `<div class="${P.medals[m.id] ? '' : 'no'}">${medalIcon(m, !!P.medals[m.id])}<span><b>${m.name}</b>${m.desc}</span></div>`).join('')}</div></div>`, () => home());
}
// ---- after a mission ----
export function result(g, got, fresh, table) {
  const L = g.sim.story.L, win = got[0], nx = LEVELS[L.k], turn = nx && nx.ch !== L.ch, why = win ? `${L.goal}: done in ${mmss(g.sim.over.time)}.` : g.sim.over.why === 'surrender' ? 'You called off the mission.' : 'Your Core has fallen.';
  const wish = ['Win the mission', 'Keep your Core above 60%', thirdText(L)].map((t, k) => `<li class="${got[k] ? 'ok' : ''}">${starSvg(got[k])}${t}</li>`).join('');
  show(`<div class="sheet two-pane result"><div class="rail"><h1 class="${win ? 'win' : 'lose'}">${win ? 'Victory' : 'Defeat'}</h1><p class="sub">${why}</p><div class="big">${starRow(got)}</div>${win && nx ? `<button class="primary" id="next" data-go="next">${turn ? `Chapter ${nx.ch}: ${CHAPTERS[nx.ch - 1].name}` : `Next: ${nx.name}`}</button>` : win ? '<button class="primary" id="next" data-go="map">The war is won</button>' : '<button class="primary" id="again" data-go="again">Try again</button>'}<div class="pair">${win ? '<button class="plain" id="again" data-go="again">Play again</button>' : ''}<button class="plain" id="quit" data-go="map">Campaign map</button></div></div>
    <div class="pane"><div class="body drag"><ul class="wish">${wish}</ul>${fresh.length ? `<h2>New medals</h2><div class="mlist">${fresh.map((m) => `<div>${medalIcon(m)}<span><b>${m.name}</b>${m.desc}</span></div>`).join('')}</div>` : ''}${win && nx?.gives.length ? `<h2>Unlocked for the next mission</h2><div class="unl">${nx.gives.map((id) => `<figure><img src="${ctx.thumbs()[id]}" alt=""><figcaption>${nameOf(id)}</figcaption></figure>`).join('')}</div>` : ''}${win ? '' : `<p class="tip">${P.diff === 'Easy' ? 'Repair your turrets with Builders between attacks, and keep training while you wait.' : 'Easy sends smaller attacks. You can change the difficulty on the campaign map and keep your stars.'}</p>`}<h2>Score</h2>${table}</div></div></div>`, (go) => { if (go === 'again') ctx.start(L.id); else ctx.toMap(go === 'next' ? nx.id : L.id); });
  got.filter(Boolean).forEach((_, i) => setTimeout(() => ctx.audio.play('star', null, 1, 1 + i * 0.122), 900 + i * 420)); // one after another, each a step higher
}
