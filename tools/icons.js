// Paints the app's icons: the game's own Core on a grass hex in the sea. Writes app/icons/*.png and android/res/*.
// Usage: node tools/icons.js      (needs Playwright)
import fs from 'node:fs'; import path from 'node:path'; import { serve, launch, ROOT } from './tests/kit.js';
const put = (f, url) => { const to = path.join(ROOT, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, Buffer.from(url.split(',')[1], 'base64')); };
const { url, close } = await serve(ROOT), b = await launch(), p = await b.newPage(); await p.goto(url + 'css/fonts/OFL.txt');
await p.evaluate(async () => {
  const THREE = await import('/js/vendor/three.js'), { renderThumbs } = await import('/js/client/Thumbs.js'), { STRUCTURE_LIST } = await import('/js/shared/StructuresRegistry.js'), r = new THREE.WebGLRenderer(), im = new Image(); im.src = renderThumbs(r, '#2E86FF', 900, STRUCTURE_LIST.filter((s) => s.id === 'core')).core; await im.decode();
  const make = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(n / 1024, n / 1024); draw(g); return c.toDataURL('image/png'); };
  const hex = (g, x, y, R, k = 0.62) => { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos(i * Math.PI / 3) * R, y + Math.sin(i * Math.PI / 3) * R * k); g.closePath(); };
  const tile = (g, x, y, R, h, top, side, rim) => { hex(g, x, y + h, R); g.fillStyle = side; g.fill(); g.fillRect(x - R, y, 2 * R, h); hex(g, x, y, R); g.fillStyle = rim; g.fill(); hex(g, x, y - 4, R * 0.94); g.fillStyle = top; g.fill(); };
  const sea = (g) => { const q = g.createLinearGradient(0, 0, 0, 1024); q.addColorStop(0, '#3AA0EE'); q.addColorStop(1, '#1757A6'); g.fillStyle = q; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 7; for (let c = -1; c < 6; c++) for (let l = -1; l < 9; l++) { hex(g, c * 255 + 0, l * 176 + (c & 1) * 88, 170, 0.6); g.stroke(); } };
  const base = (g, k) => { g.save(); g.translate(512, 512); g.scale(k, k); g.translate(-512, -512); hex(g, 512, 700, 455); g.fillStyle = 'rgba(234,246,255,.9)'; g.fill(); tile(g, 512, 640, 410, 58, '#6CC24A', '#8A6A3C', '#4E9A35'); g.drawImage(im, 122, 62, 780, 780); g.restore(); };
  const round = (g, r) => { g.beginPath(); g.roundRect(0, 0, 1024, 1024, r); g.clip(); };
  window.PAINT = { full: (n) => make(n, (g) => { sea(g); base(g, 0.98); }), maskable: (n) => make(n, (g) => { sea(g); base(g, 0.74); }), old: (n) => make(n, (g) => { round(g, 210); sea(g); base(g, 0.98); }), front: (n) => make(n, (g) => base(g, 0.62)), under: (n) => make(n, sea), mono: (n) => make(n, (g) => { g.lineWidth = 58; g.strokeStyle = g.fillStyle = '#fff'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(512 + Math.cos(i * Math.PI / 3 + 0.5236) * 270, 512 + Math.sin(i * Math.PI / 3 + 0.5236) * 270); g.closePath(); g.stroke(); g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(512 + Math.cos(i * Math.PI / 3 + 0.5236) * 125, 512 + Math.sin(i * Math.PI / 3 + 0.5236) * 125); g.fill(); }) };
});
const get = (k, n) => p.evaluate(([k, n]) => PAINT[k](n), [k, n]);
for (const [f, k, n] of [['icon-192', 'full', 192], ['icon-512', 'full', 512], ['apple-180', 'full', 180], ['maskable-512', 'maskable', 512]]) put(`app/icons/${f}.png`, await get(k, n));
for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) put(`android/res/mipmap-${d}/icon.png`, await get('old', 48 * k));
for (const k of ['front', 'under', 'mono']) put(`android/res/mipmap-xxxhdpi/icon_${k}.png`, await get(k, 432)); await b.close(); close();
