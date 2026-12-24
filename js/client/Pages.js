// What every menu page shares: how it is put on the screen, the purse in its corner, stars, and the ways into the rest of the game (ctx, handed in by main.js).
import { P } from './Progress.js';
import { icon } from './Icons.js';
import { dragScroll } from './HUDController.js';
import { view, pt } from './View.js';
export const $ = (s) => document.querySelector(s), num = (n) => n.toLocaleString('en-US'), mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const ctx = {}; let ends = null;
export const initPages = (c) => Object.assign(ctx, c);
// Any element with data-go is a button; click(what, element) answers it. .drag scrolls under a finger, also on a phone held upright
export function show(html, click) {
  const m = ctx.modal; ends?.abort(); ends = new AbortController(); m.innerHTML = html; m.className = 'show'; m.oninput = m.onchange = null; dragScroll(m, (t) => t.closest('.drag'), ends.signal);
  m.onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b || b.disabled) return; ctx.audio.unlock(); if (b.dataset.go !== 'next') ctx.audio.play('click'); click(b.dataset.go, b); }; return ends.signal;
}
const STAR = 'M8 .9l2.100 4.500 4.900.600-3.600 3.400.900 4.900L8 11.900l-4.300 2.400.900-4.900L1 6l4.900-.6z';
export const starSvg = (on) => `<svg class="st${on ? ' on' : ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${STAR}"/></svg>`;
export const starRow = (L) => `<span class="stars" aria-label="${L.filter(Boolean).length} of 3 stars">${[0, 1, 2].map((i) => starSvg(L[i])).join('')}</span>`;
export const money = (kind, n, plus = '') => `<span class="${kind}">${icon(kind === 'gems' ? 'gem' : 'coin')}<b>${plus}${num(n)}</b></span>`;
export const purse = () => `<div class="purse" id="purse" aria-label="Your gems and coins">${money('gems', P.gems)}${money('coins', P.coins)}</div>`;
export const repurse = () => { const p = $('#purse'); if (p) p.outerHTML = purse(); };
export const earned = (p) => (p && (p.gems || p.coins) ? `<div class="earned">${p.gems ? money('gems', p.gems, '+') : ''}${p.coins ? money('coins', p.coins, '+') : ''}</div>` : '');
// Something that would throw a saved battle away asks once more
export function sure(b, ask) { if (b.dataset.sure) return true; const was = b.innerHTML; b.dataset.sure = 1; b.textContent = ask; b.classList.add('sure'); setTimeout(() => { if (!b.isConnected) return; delete b.dataset.sure; b.innerHTML = was; b.classList.remove('sure'); }, 3500); return false; }
// Turning the stage with a finger or the mouse
export function turnable(el, stage, signal) { let id = null, x = 0; el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; id = e.pointerId; x = pt(e)[0]; stage.held = true; }, { signal }); addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const n = pt(e)[0]; stage.turn -= (n - x) / view.w * 5; x = n; }, { signal }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => { if (e.pointerId === id) { id = null; stage.held = false; } }, { signal }); }
