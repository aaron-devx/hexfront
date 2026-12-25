// The one place that knows how big the game is and which way up it is.
// A phone held upright gets the game drawn sideways (rotated by CSS), because an iPhone page can neither go full screen nor lock its rotation:
// the player simply turns the phone, and it also works with rotation lock on. Everything else works in "view" units: view.w is always the long side
// on a phone. Pointer events and DOM boxes come in physical pixels, so pass them through pt() and rect().
const root = document.documentElement, mq = (q) => !!window.matchMedia && matchMedia(q).matches;
export const view = { w: innerWidth, h: innerHeight, rot: false, phone: false, touch: false, embed: false, inset: { l: 0, r: 0, t: 0, b: 0 } };
const subs = new Set(); export const onView = (f) => { subs.add(f); return () => subs.delete(f); };
let probe = null;
function insets() { // safe areas around notch, app bar and home bar, in physical pixels
  if (!probe) { probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; document.body.append(probe); }
  const c = getComputedStyle(probe), n = (k) => Math.round(parseFloat(c[k]) || 0); return { t: n('paddingTop'), r: n('paddingRight'), b: n('paddingBottom'), l: n('paddingLeft') };
}
// Some phones, and Android's own test phones, name a pen or a mouse as the main pointer although they are played by finger. The app is always played by finger.
export const touchy = () => root.dataset.app === 'apk' || mq('(pointer:coarse)') || (mq('(any-pointer:coarse)') && /Android|iPhone|iPad|iPod/.test(navigator.userAgent));
export function measure() {
  const W = innerWidth, H = innerHeight, coarse = touchy(), phone = coarse && Math.min(W, H) < 600 && Math.max(W, H) < 1100, rot = phone && H > W, i = insets(); view.embed = window.self !== window.top;
  view.phone = phone; view.rot = rot; view.w = rot ? H : W; view.h = rot ? W : H; view.touch = coarse; view.inset = rot ? { l: i.t, r: i.b, t: i.r, b: i.l } : i; // turned a quarter clockwise: the phone's top edge becomes the game's left edge
  root.classList.toggle('ph', phone); root.classList.toggle('rot', rot); root.classList.toggle('touch', coarse); root.classList.toggle('embed', view.embed); root.classList.toggle('short', phone && view.h < 350); root.classList.toggle('narrow', phone && view.w < 700);
  const s = root.style, px = (k, v) => s.setProperty(k, v + 'px'); px('--vw', view.w); px('--vh', view.h); px('--pw', W); px('--sl', view.inset.l); px('--sr', view.inset.r); px('--st', view.inset.t); px('--sb', view.inset.b); for (const f of subs) f(view); return view;
}
// Finger or mouse position in view units
export const pt = (e) => (view.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
// A finger, as opposed to a mouse. A pen counts as one only where touch is the main way to play
export const finger = (e) => e.pointerType === 'touch' || (view.touch && e.pointerType !== 'mouse');
// An element's box in view units
export function rect(el) { const r = el.getBoundingClientRect(); if (!view.rot) return r; const W = innerWidth; return { left: r.top, right: r.bottom, top: W - r.right, bottom: W - r.left, width: r.height, height: r.width, x: r.top, y: W - r.right }; }
