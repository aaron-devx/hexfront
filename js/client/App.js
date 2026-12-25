// The game outside a plain page: on the home screen of an iPhone or Android phone, as a website that offers to install, or inside the Android app.
// tools/build.js writes data-app="web" or "apk" into the page. In any other copy this file does nothing.
import { div } from './TouchSheets.js';
import { once } from './Device.js';
import { touchy } from './View.js';
const nav = navigator, ua = nav.userAgent, kind = document.documentElement.dataset.app, shown = (m) => matchMedia(`(display-mode:${m})`).matches;
const apple = /iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1), inside = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|TikTok/i.test(ua); // a link opened inside another app cannot be installed from there
const own = kind === 'apk' || nav.standalone === true || shown('standalone') || shown('fullscreen'); let offer = null; // offer: the browser's own install prompt (Chrome, Edge, Samsung Internet)
const phone = touchy();
export const app = { own, canInstall: () => kind === 'web' && !own && phone && (!!offer || apple || inside) };
export const installBtn = '<button type="button" class="plain" id="inst"><span>Install</span></button>';
export function installSheet() {
  if (offer) { const o = offer; offer = null; o.prompt(); return; }
  const steps = inside ? [`Open this page in ${apple ? 'Safari' : 'Chrome'} first.`] : ['Tap <b>Share</b> in Safari. On newer iPhones it is behind the <b>···</b> button.', 'Choose <b>Add to Home Screen</b>.', 'Open HexFront once from the new icon while you are online. After that it needs no internet.'];
  const l = div('pick', `<div class="box" role="dialog" aria-label="Install"><h2>Play it like an app</h2><ol class="steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol><div class="ops"><button type="button" class="primary">OK</button></div></div>`); l.onclick = (e) => { if (e.target === l || e.target.closest('button')) l.remove(); };
}
function note(text) { document.getElementById('note')?.remove(); const n = div('note', `<span>${text}</span>`); n.setAttribute('role', 'status'); setTimeout(() => n.remove(), 6000); }
export function startApp({ back, menu }) {
  if (kind === 'apk') { window.hexBack = back; return; } if (kind !== 'web') return;
  addEventListener('beforeinstallprompt', (e) => { if (!phone) return; e.preventDefault(); offer = e; menu(); }); addEventListener('appinstalled', () => { offer = null; menu(); });
  if (!nav.serviceWorker || !window.isSecureContext) return; const fresh = !nav.serviceWorker.controller; // sw.js keeps the whole game on the phone
  setTimeout(() => { nav.serviceWorker.register('sw.js').catch(() => { /* it still plays, but only online */ }); if (fresh) nav.serviceWorker.ready.then(() => { if (once.seen('hexfront.offline')) return; once.mark('hexfront.offline'); note('Ready to play offline'); }); if (own) nav.storage?.persist?.().catch(() => {}); }, 1200);
}
