// Builds the game. dist/web: the website, which installs on a home screen and works offline. dist/www: the files for the Android app.
// All scripts become one small file, so a phone has little to fetch and little to read.
// Usage: npm install, then node tools/build.js
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { build } from 'esbuild';
const ROOT = path.resolve(import.meta.dirname, '..'), WEB = path.join(ROOT, 'dist/web'), APP = path.join(ROOT, 'dist/www'), read = (f) => fs.readFileSync(path.join(ROOT, f));
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('expected exactly one: ' + from); return text.replace(from, () => to); };
const target = ['chrome87', 'safari15'], js = await build({ entryPoints: [path.join(ROOT, 'js/client/main.js')], bundle: true, minify: true, format: 'esm', target, legalComments: 'none', write: false }), css = await build({ stdin: { contents: ['fonts', 'style', 'phone', 'phone-sheets', 'story'].map((f) => `@import "./${f}.css";`).join('\n'), resolveDir: path.join(ROOT, 'css'), loader: 'css' }, bundle: true, minify: true, target, external: ['*.woff2'], write: false });
const LINKS = ['fonts', 'style', 'phone', 'phone-sheets', 'story'].map((f) => `<link rel="stylesheet" href="css/${f}.css">\n`).join('');
const HEAD = `<meta name="description" content="A 3v3 hexagon strategy game in 3D. Build a base, train an army and destroy three enemy Cores. Works offline.">
<meta name="theme-color" content="#0E1526">
<meta name="apple-mobile-web-app-title" content="HexFront">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<link rel="apple-touch-icon" href="icons/apple-180.png">
`;
const page = (kind, head) => once(once(once(String(read('index.html')), 'data-app=""', `data-app="${kind}"`), LINKS, head + '<link rel="stylesheet" href="game.css">\n<link rel="modulepreload" href="game.js">\n'), 'js/client/main.js', 'game.js');
const files = { 'game.js': Buffer.from(js.outputFiles[0].contents), 'game.css': Buffer.from(css.outputFiles[0].text), 'fonts/OFL.txt': read('css/fonts/OFL.txt'), 'LICENSE-three.txt': read('js/vendor/LICENSE-three.txt') };
for (const f of fs.readdirSync(path.join(ROOT, 'css/fonts')).filter((f) => f.endsWith('.woff2'))) files['fonts/' + f] = read('css/fonts/' + f);
const put = (dir, all) => { fs.rmSync(dir, { recursive: true, force: true }); for (const f in all) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, all[f]); } };
put(APP, { ...files, 'index.html': page('apk', '') });
files['index.html'] = Buffer.from(page('web', HEAD)); files['manifest.webmanifest'] = read('app/manifest.webmanifest'); for (const f of fs.readdirSync(path.join(ROOT, 'app/icons'))) files['icons/' + f] = read('app/icons/' + f);
const sum = crypto.createHash('sha256'); for (const f of Object.keys(files).sort()) sum.update(f).update(files[f]); const version = sum.digest('hex').slice(0, 10), keep = Object.keys(files).filter((f) => f !== 'index.html' && !f.endsWith('.txt') && !f.startsWith('icons/')).sort(); // the phone keeps the icon by itself
files['sw.js'] = Buffer.from(once(once(String(read('app/sw.js')), "'@VERSION@'", JSON.stringify(version)), "['@FILES@']", JSON.stringify(['./', ...keep]))); put(WEB, files);
console.log('dist/web', Object.keys(files).length + ' files', (Object.values(files).reduce((n, b) => n + b.length, 0) / 1e6).toFixed(2) + ' MB', 'version ' + version);
