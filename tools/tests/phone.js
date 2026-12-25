// The APK on a real Android system: an emulator, or a phone with USB debugging. Installs it, starts it, plays into a match by touch, goes to the
// home screen and comes back. Pictures and the phone's log land in the output folder.
// The page answers through the web view's own debugging socket. Android opens that only on test systems, such as its emulators.
// Usage: [TEXT=1] node tools/tests/phone.js [apk] [outdir]      (needs adb and Node 22)
// TEXT=1 also writes small pictures into the output as text, for a place where the files can't be fetched.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process';
const APK = process.argv[2] || 'download/HexFront.apk', OUT = process.argv[3] || 'phone', APP = 'app.hexfront.game', PORT = 9333;
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }), sh = (...a) => String(adb('shell', ...a)).trim();
const sleep = ms => new Promise(f => setTimeout(f, ms)), t0 = Date.now(), report = [];
const say = text => { report.push(Math.round((Date.now() - t0) / 1000) + ' s  ' + text); console.log(report[report.length - 1]); };
let bad = 0; const ok = (what, yes) => { if (!yes) bad++; say((yes ? 'ok    ' : 'FAIL  ') + what); return yes; };
const shot = name => { try { fs.writeFileSync(OUT + '/' + name + '.png', adb('exec-out', 'screencap', '-p')); } catch (e) { say('no picture of ' + name); } };

let line = null, nth = 0; const open = new Map();
async function connect() {
  const pid = sh('pidof', APP).split(' ')[0]; adb('forward', 'tcp:' + PORT, 'localabstract:webview_devtools_remote_' + pid);
  const page = (await (await fetch('http://127.0.0.1:' + PORT + '/json')).json()).find(p => p.type === 'page'); if (!page) throw new Error('no page yet');
  const l = new WebSocket(page.webSocketDebuggerUrl); await new Promise((yes, no) => { l.onopen = yes; l.onerror = () => no(new Error('no line to the page')); });
  l.onmessage = m => { const r = JSON.parse(m.data), f = open.get(r.id); if (f) { open.delete(r.id); f(r); } };
  l.onclose = () => { line = null; for (const f of open.values()) f({ error: { message: 'the page went away' } }); open.clear(); }; line = l;
}
async function ask(code) {
  if (!line) await connect(); const id = ++nth, params = { expression: 'JSON.stringify(' + code + ')', returnByValue: true };
  const r = await Promise.race([new Promise(f => { open.set(id, f); line.send(JSON.stringify({ id, method: 'Runtime.evaluate', params })); }), sleep(20000).then(() => ({ error: { message: 'the page is silent' } }))]);
  if (r.error || r.result.exceptionDetails) throw new Error(r.error ? r.error.message : r.result.exceptionDetails.exception.description.split('\n')[0]);
  return JSON.parse(r.result.result.value === undefined ? 'null' : r.result.result.value);
}
// What is really on the glass, six times smaller. (The page's own screenshots leave the 3D picture out on Android.)
function glass() {
  const raw = adb('exec-out', 'screencap'), W = raw.readUInt32LE(0), H = raw.readUInt32LE(4), at = raw.length - W * H * 4, w = Math.floor(W / 6), h = Math.floor(H / 6), rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let n = 0; for (let k = 0; k < 36; k++) n += raw[at + ((y * 6 + Math.floor(k / 6)) * W + x * 6 + k % 6) * 4 + c]; rgb[(y * w + x) * 3 + c] = n / 36; }
  return { w, h, rgb };
}
function png({ w, h, rgb }) {
  const rows = Buffer.alloc((w * 3 + 1) * h), part = (kind, data) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(kind), data, Buffer.alloc(4)]); b.writeUInt32BE(data.length); b.writeUInt32BE(zlib.crc32(b.subarray(4, -4)), b.length - 4); return b; };
  for (let y = 0; y < h; y++) rgb.copy(rows, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]); head.writeUInt32BE(w); head.writeUInt32BE(h, 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
// The 3D picture must be there: neither black nor one flat colour in the middle of the screen, where no words are.
function seen(name) {
  const g = glass(), v = []; for (let y = Math.floor(g.h * .3); y < g.h * .7; y++) for (let x = Math.floor(g.w * .4); x < g.w * .75; x++) { const i = (y * g.w + x) * 3; v.push((g.rgb[i] + g.rgb[i + 1] + g.rgb[i + 2]) / 3); }
  const mean = v.reduce((a, b) => a + b, 0) / v.length, spread = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length); ok('the 3D picture is on the screen (' + name + ', brightness ' + mean.toFixed(0) + ', spread ' + spread.toFixed(0) + ')', mean > 15 && mean < 235 && spread > 5);
  if (process.env.TEXT) console.log('PICTURE ' + name + ' ' + png(g).toString('base64'));
}
// And it must follow my finger. A picture that has frozen under the words stays the same.
async function follows(when) { // twice if need be: a slow emulator sometimes takes a swipe back while it draws. A frozen picture fails both times
  const W = await ask('innerWidth'), H = await ask('innerHeight'), d = await ask('devicePixelRatio'), px = (x, y) => Math.round(W * x * d) + ' ' + Math.round(H * y * d), at = '[HF.game.cam.g.x, HF.game.cam.g.z].map(Math.round).join()'; let change = 0, was, now, n = 0;
  while (change <= 6 && n++ < 2) { const a = glass(); was = await ask(at); sh('input swipe ' + px(.7, .6) + ' ' + px(.4, .4) + ' 700'); await sleep(2500); const b = glass(); now = await ask(at); change = 0; for (let i = 0; i < a.rgb.length; i++) change += Math.abs(a.rgb[i] - b.rgb[i]) / a.rgb.length; if (change <= 6) say('swipe ' + n + ' ' + when + ': the camera went from ' + was + ' to ' + now + ', the picture changed ' + change.toFixed(1)); }
  ok('the picture follows a swipe ' + when + ' (change ' + change.toFixed(1) + ')', change > 6);
}
// Asks again and again until the page says yes.
async function until(what, code, secs) {
  const end = Date.now() + secs * 1000; let yes = false, why = '';
  while (!yes && Date.now() < end) { try { yes = await ask(code); why = ''; } catch (e) { why = ' (' + e.message + ')'; } if (!yes) await sleep(400); }
  return ok(what + why, !!yes);
}
const tap = async (x, y, times = 1) => { const d = await ask('devicePixelRatio'); sh(Array(times).fill('input tap ' + Math.round(x * d) + ' ' + Math.round(y * d)).join('; ')); };
const tapOn = async q => tap(...await ask(`(r => [r.x + r.width / 2, r.y + r.height / 2])(document.querySelector('${q}').getBoundingClientRect())`));
const speed = async (secs) => { const n = 'HF.renderer.info.render.frame', a = await ask(n), t = Date.now(); await sleep(secs * 1000); return ((await ask(n) - a) / (Date.now() - t) * 1000).toFixed(1) + ' passes a second, quality step ' + await ask('HF.pace.step'); };

// On a slow emulator the message that another app isn't responding may lie over the game.
function clear() {
  for (let i = 0; i < 5; i++) {
    const m = /Application (?:Not Responding|Error): (\S+)/.exec(sh('dumpsys', 'window', 'windows')); if (!m) return; if (m[1].startsWith(APP)) return ok('the game answers the system', false);
    say('closed: ' + m[0]); sh('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS');
  }
}
async function play() {
  const v = /versionName=(\S+)/.exec(sh('dumpsys', 'package', 'com.google.android.webview')); say('Android ' + sh('getprop', 'ro.build.version.release') + ', web view ' + (v ? v[1] : '?'));
  adb('install', '-r', APK); sh('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed'); sh('settings', 'put', 'global', 'hide_error_dialogs', '1'); adb('logcat', '-c'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity');
  if (!await until('the game starts', "!!document.querySelector('.home')", 120)) return; clear(); shot('start');
  await ask("(location.search = 'test', 1)"); await sleep(1500); if (!await until('it starts with its test hooks', "!!window.HF && !!document.querySelector('#start') && document.querySelector('#load').style.display === 'none'", 120)) return; // HF: see main.js
  await ask("(window.oops = [], addEventListener('error', (e) => oops.push(e.message)), addEventListener('unhandledrejection', (e) => oops.push(String(e.reason))), 1)"); say(JSON.stringify(await ask('{ app: document.documentElement.dataset.app, look: document.documentElement.className, screen: [innerWidth, innerHeight, devicePixelRatio], webgl2: HF.renderer.capabilities.isWebGL2, hdr: HF.post.hdr }'))); say('menu: ' + await speed(4)); shot('menu');
  // a slow emulator (a picture a second) sometimes drops a tap: tap again if nothing has started after ten seconds, and say so
  await ask("(window.felt = [], ['pointerdown', 'pointerup', 'pointercancel', 'click'].forEach((k) => addEventListener(k, (e) => felt.push(k + ' ' + Math.round(e.clientX) + ',' + Math.round(e.clientY)), true)), 1)");
  for (let i = 1; i < 4; i++) { clear(); await tapOn('#start'); const end = Date.now() + 10000; let going = false; while (!going && Date.now() < end) { await sleep(500); going = await ask("!!HF.game || document.querySelector('#load').style.display !== 'none'").catch(() => true); } if (going) break; say('tap ' + i + ' on Start did nothing, on top there: ' + await ask("(r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).outerHTML.slice(0, 80))(document.querySelector('#start').getBoundingClientRect())")); say('felt: ' + (await ask('felt')).join(' | ') + ', window in front: ' + (/mCurrentFocus=.*/.exec(sh('dumpsys', 'window')) || ['?'])[0]); shot('tap' + i); if (process.env.TEXT) console.log('PICTURE tap' + i + ' ' + png(glass()).toString('base64')); }
  if (!await until('a touch on Start begins a match', "!!HF.game && document.querySelector('#load').style.display === 'none' && HF.game.sim.time > 3", 90)) return;
  clear(); await until('the picture is watched', 'HF.post.dot.seen', 20); say('match: ' + await speed(5)); shot('match'); seen('match'); await follows('in the match'); await tapOn('[data-h="core"]').catch(() => {}); await sleep(1500);
  const had = await ask('HF.game.sim.players[0].structs.length'); await tapOn('#buildBtn'); await sleep(700); await tapOn('.bc[data-b="farm"]'); await until('a touch on a card starts placing', '!!HF.game.input.placing', 8); await sleep(900); shot('place'); await tapOn('#placeBtn'); await until('a Farm is placed by touch', 'HF.game.sim.players[0].structs.length > ' + had, 12); await sleep(3000); shot('built');
  sh('input', 'keyevent', 'KEYCODE_HOME'); await sleep(6000); shot('home'); sh('am', 'start', '-W', '-n', APP + '/.MainActivity'); clear(); await until('back from the home screen, the same match waits, paused', '!!HF.game && HF.game.paused', 30); shot('back');
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button goes on with the match', '!HF.game.paused', 10); await sleep(3000); seen('back'); await follows('after coming back');
  const step = 'HF.game.sim.tickNo'; await ask('(HF.skip(240), 1)'); await sleep(4000); say('after four more minutes, ' + await ask('HF.game.sim.ents.length') + ' units and buildings: ' + await speed(4)); seen('later'); const a = await ask(step); await sleep(1500); ok('the match still runs', await ask(step) > a);
  // some graphics lose the picture that the battle is drawn into. Here it is taken away on purpose
  const lost = await ask('HF.post.lost'); say('pictures lost by the graphics and made anew: ' + lost);
  await ask(`(() => { const r = HF.renderer, gl = r.getContext(), set = r.setRenderTarget; r.setRenderTarget = function (t, ...a) { set.call(r, t, ...a); if (t === HF.post.main) { r.setRenderTarget = set; const f = r.properties.get(t).__webglFramebuffer; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); r.state.bindFramebuffer(gl.FRAMEBUFFER, null); set.call(r, t, ...a); } }; return 1; })()`);
  await until('a lost picture is noticed and made anew', 'HF.post.lost > ' + lost, 15); await follows('after that'); seen('repaired');
  sh('input', 'keyevent', 'KEYCODE_BACK'); await until('the back button pauses the match', 'HF.game.paused', 10); shot('pause'); const errors = await ask('oops'); ok('no errors in the game ' + errors.join(' | '), !errors.length);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  try { await play(); } catch (e) { ok('stopped: ' + e.message, false); shot('stopped'); }
  const log = String(adb('logcat', '-d')); fs.writeFileSync(OUT + '/log.txt', log); const broke = log.split('\n').filter(l => /FATAL EXCEPTION|Renderer process .* (crash|kill)|has died: fg +TOP/.test(l));
  ok('nothing crashed ' + broke.slice(0, 3).join(' | '), !broke.length);
  if (process.env.GITHUB_ACTIONS) console.log('::notice title=The APK on Android::' + report.join('%0A'));
  process.exit(bad ? 1 : 0);
})();
