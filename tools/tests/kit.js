// What the checks share: a small web server and a browser that draws in software. Needs Playwright (npm install --no-save playwright).
// CHROME=/path/to/chrome picks another browser.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
export const ROOT = path.resolve(import.meta.dirname, '../..');
const req = createRequire(import.meta.url), { chromium } = req(process.env.PLAYWRIGHT || 'playwright');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', txt: 'text/plain', webmanifest: 'application/manifest+json' };
export const type = (f) => TYPES[f.split('.').pop()] || 'application/octet-stream';
export function serve(dir, base = '/') { // base: a folder, as on GitHub Pages
  const socks = new Set(), s = { hits: 0 }; const srv = http.createServer((q, r) => { s.hits++; const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith(base)) { r.writeHead(404); return r.end(); } const f = path.join(dir, u.slice(base.length) || 'index.html'); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': type(f), 'cache-control': 'max-age=600' }); r.end(e ? '' : d); }); }); srv.on('connection', (c) => { socks.add(c); c.on('close', () => socks.delete(c)); });
  s.close = () => new Promise((f) => { srv.close(f); for (const c of socks) c.destroy(); }); return new Promise((f) => srv.listen(0, '127.0.0.1', () => { s.url = `http://localhost:${srv.address().port}${base}`; f(s); }));
}
export const launch = (args = []) => chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', ...args] });
export const phone = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
export function report() { const out = []; let bad = 0; return { ok(n, v) { if (!v) bad++; out.push((v ? 'ok    ' : 'FAIL  ') + n); return v; }, end() { console.log(out.join('\n')); process.exitCode = bad ? 1 : 0; } }; }
