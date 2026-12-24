// Sound at every sample rate a phone may use. Most Androids and iPhones run at 48000, a test machine at 44100. Something has to be audible: music on the menu, effects in a match.
import path from 'node:path'; import { ROOT, serve, launch, phone, report } from './kit.js';
const { ok, end } = report(), s = await serve(path.join(ROOT, 'dist/web')), b = await launch();
await Promise.all([44100, 48000, 96000].map(async (rate) => {
  const p = await (await b.newContext(phone)).newPage(); await p.addInitScript((r) => {
    const AC = window.AudioContext; window.AudioContext = class extends AC { constructor() { super({ sampleRate: r }); } };
    const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to === this.context.destination && !window.ear) { window.ear = this.context.createAnalyser(); ear.fftSize = 2048; link.call(this, ear); } return link.call(this, to, ...a); };
    window.loud = async (ms) => { let top = 0; const d = new Float32Array(2048), end = performance.now() + ms; while (performance.now() < end) { if (window.ear) { ear.getFloatTimeDomainData(d); for (const x of d) top = Math.max(top, Math.abs(x)); } await new Promise((f) => setTimeout(f, 30)); } return top; };
  }, rate);
  await p.goto(s.url + '?test'); await p.waitForFunction(() => window.HF && document.querySelector('#start') && document.querySelector('#load').style.display === 'none', null, { timeout: 60000 }); await p.locator('[data-d]').first().tap();
  const menu = await p.evaluate(() => loud(3000)); ok(`${rate} Hz: music on the menu (${menu.toFixed(3)})`, menu > 0.01);
  await p.locator('#start').tap(); await p.waitForFunction(() => window.HF.game, null, { timeout: 40000 }); await p.waitForTimeout(1500); await p.evaluate(() => { HF.audio.setVol('music', 0); }); await p.waitForTimeout(500); await p.evaluate(() => { HF.audio.last = {}; HF.audio.play('boomL'); });
  const hit = await p.evaluate(() => loud(1500)); ok(`${rate} Hz: an explosion in the match (${hit.toFixed(3)}, ${await p.evaluate(() => HF.audio.ctx?.state + ' ' + HF.audio.ctx?.sampleRate)})`, hit > 0.01);
}));
end(); await b.close(); await s.close();
