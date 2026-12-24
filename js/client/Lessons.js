// The teacher. A lesson stops the battle, darkens the screen and leaves one thing lit: the button, building or hex to touch next.
// Every task looks at the game itself to decide what comes next, so a detour (a closed menu, the wrong tab) just moves the light back.
//   say(text, at)      the player reads and taps on                look(text, done)  the player tries a camera move, nothing is dark
//   wait(text, done)   the battle runs until done(game) is true    build / train / tap: guided steps, see below
import { LEARN, LEVELS } from '../shared/Campaign.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { knows, taught } from './Progress.js';
import { portrait } from './Portraits.js';
import { view, rect } from './View.js';
const app = () => document.getElementById('app'), TAP = () => (view.touch ? 'Tap' : 'Click'), nm = (id) => (UNITS[id] || STRUCTURES[id]).name, me = (g) => g.sim.players[0];
const el = (...sel) => { for (const s of sel) for (const e of document.querySelectorAll(s)) { const r = e.getBoundingClientRect(); if (r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden') return e; } return null; };
const count = (g, id) => g.sim.build.count(me(g), id), ready = (g, id) => me(g).structs.filter((s) => s.type === id && s.done).length, units = (g, id) => me(g).units.filter((u) => u.type === id && !u.dead).length;
const inLine = (g, id) => units(g, id) + me(g).structs.reduce((a, s) => a + s.queue.filter((q) => q.type === id).length, 0);
const say = (text, at = null) => ({ k: 'say', text, at }), wait = (text, done) => ({ k: 'wait', text, done }), look = (text, done) => ({ k: 'look', text, done });

// ---- guided steps: now(g, st) returns { at, text } for what to touch next, or null once it is done ----
// Build something: menu, tab, card, place. near: a hex [q, v] it should go to.
const build = (type, text, near) => ({ k: 'do', first: (g, st) => { st.n = count(g, type); st.hint = -1; }, now(g, st) {
  const I = g.input, d = STRUCTURES[type]; if (count(g, type) > st.n) { I.cancelPlacing(); return null; }
  if (I.placing === type) {
    if (st.hint < 0 || (!d.edge && g.sim.build.check(me(g), type, st.hint, true))) { st.hint = spot(g, type, near); if (st.hint < 0 && !d.edge) { I.cancelPlacing(); return null; } st.go = st.hint; } // nowhere to put it right now: leave it to the player
    if (view.touch && I.canPlace && (d.edge || st.hint < 0 || (near ? g.sim.map.grid.dist(I.hex, st.hint) <= 1 : true))) return { at: el('#placeBtn', '#tpPlace'), text: d.edge ? 'The bright line shows the side it will stand on. Tap Place.' : 'The outline shows where it will stand. Tap Place.' };
    return { at: { hex: st.hint }, text: `${TAP()} this spot` };
  }
  if (I.placing) { I.cancelPlacing(); } if (I.sel.size && !g.hud.buildOpen) I.clear();
  if (!g.hud.buildOpen) return { at: el('#buildBtn'), text: `${text ? text + ' ' : ''}${TAP()} Build.` };
  if (g.hud.cat !== d.category) return { at: el(`#tabs [data-c="${d.category}"]`), text: `${TAP()} ${d.category}.` };
  return { at: el(`#cards .bc[data-b="${type}"]`), text: `${TAP()} ${d.name}. ${LEARN[type]}` };
} });
// Train units: select the building, then tap the unit until enough are on order
const train = (type, n, at, text) => ({ k: 'do', first: (g, st) => { st.n = n > 1 ? Math.max(n, inLine(g, type)) : inLine(g, type) + 1; }, now(g, st) {
  const L = me(g).structs.filter((s) => s.type === at && s.done), sel = g.selected()[0], left = st.n - inLine(g, type); if (left <= 0 || !L.length) return null; if (g.input.placing) g.input.cancelPlacing(); if (view.phone && g.hud.buildOpen) g.hud.shut();
  if (!sel || sel.type !== at || sel.owner !== 0) { const s = L[0]; st.go = s.hex; return { at: { e: s }, text: `${text ? text + ' ' : ''}${TAP()} your ${nm(at)}.` }; }
  if (me(g).coins < UNITS[type].cost) return { free: true, text: `Saving up for a ${nm(type)}` }; return { at: el(`.pq[data-t="${type}"]`), text: `${TAP()} ${nm(type)}${left > 1 ? ` ${left} times` : ''}. ${LEARN[type]}` };
} });
const select = (type, text) => ({ k: 'do', now(g, st) { const u = me(g).units.find((x) => x.type === type && !x.dead && !x.inside); if (!u || g.selected().some((x) => x.type === type)) return null; if (view.phone && g.hud.buildOpen) g.hud.shut(); st.go = u.hex; return { at: { e: u }, text }; } });
const army = (text) => ({ k: 'do', now: (g) => (g.selected().some((u) => u.kind === 'u' && u.weapons?.length) ? null : { at: el('#tools [data-h="army"]', '#team [data-a="all"]') || { e: me(g).units.find((u) => u.weapons.length && !u.dead) }, text }) });
const press = (sel, text, done, begin) => ({ k: 'do', first: begin, now: (g, st) => (done(g, st) ? null : { at: el(...[].concat(sel)), text }) });
// Send the selection against something on the map
const attack = (find, text) => ({ k: 'do', now(g, st) { const e = find(g); if (!e || me(g).units.some((u) => u.order && (u.order.t === 'attack' || u.order.t === 'amove'))) return null; st.go = e.hex; st.zoom = 1; return { at: { e }, text: view.touch ? text : text.replace(/^Tap/, 'Right-click') }; } });
function spot(g, type, near) { // the best free place for it: near the wished hex, else close to home and in view
  const { sim } = g, G = sim.map.grid, p = me(g), want = near ? sim.map.at(near) : p.core.hex; if (STRUCTURES[type].edge) return g.input.hex; let b = -1, bs = 1e9; for (let i = 0; i < sim.map.n; i++) { if (sim.build.check(p, type, i, true)) continue; const s = G.dist(i, want) + (!near && sim.map.terrain[i] === 8 && !/farm|oil_pump/.test(type) ? 6 : 0) + (sim.cell[i].length ? 0.5 : 0) + (!near && G.dist(i, want) < 2 && type !== 'farm' ? 2 : 0); if (s < bs) { bs = s; b = i; } } return b;
}
// ---- the lessons, by mission. when: earliest moment. A lesson whose subject is already on the field is skipped. ----
const can = (id, extra = 0) => (g) => me(g).coins >= (STRUCTURES[id] || UNITS[id]).cost + extra, both = (...f) => (g) => f.every((x) => x(g)), has = (id) => (g) => ready(g, id) > 0, after = (s) => (g) => g.sim.time > s, none = (id) => (g) => count(g, id) > 0 || units(g, id) > 0;
const up = (g) => me(g).structs.find((s) => s.type === 'farm' && s.done && !s.upgrade), home = (g) => ({ e: me(g).core });
export const COURSE = {
  landfall: [
    { id: 'welcome', steps: () => [say('Commander! I am Ilaya, your guide. Whenever I show you something, the battle stops. Take all the time you need.'),
      look(view.touch ? 'Drag with one finger to look around.' : 'Move the view with W, A, S and D.', (g, st) => Math.hypot(g.cam.g.x - st.x, g.cam.g.z - st.z) > 14), look(view.touch ? 'Pinch with two fingers to zoom in or out.' : 'Turn the mouse wheel to zoom.', (g, st) => Math.abs(g.cam.gd / st.d - 1) > 0.09),
      say('This is your Core. Its laser burns anyone who comes close. If it falls, the mission is lost.', home), say('These are your coins. You are paid every ten seconds, for every Farm you own.', () => el('#coins')), say('Your goal always stands here.', () => el('#goal'))] },
    { id: 'farm', steps: () => [build('farm', 'Money first.'), wait('Your Builder walks over and builds the Farm', (g) => ready(g, 'farm') + ready(g, 'oil_pump') > 1)] },
    { id: 'camp', when: can('training_camp'), skip: none('training_camp'), steps: () => [build('training_camp', 'Well done. Now we need soldiers.'), wait('The Training Camp goes up', has('training_camp'))] },
    { id: 'gunners', when: both(has('training_camp'), can('gunner')), steps: () => [train('gunner', 4, 'training_camp', 'The camp is ready.'), wait('Your Gunners are training', (g) => units(g, 'gunner') >= 4)] },
    { id: 'fight', when: (g) => units(g, 'gunner') >= 4, steps: () => [say('Four rifles. That is enough for a visit.'), army(`${TAP()} here to select your whole army.`), attack((g) => g.sim.story.targets.find((s) => !s.dead), 'Tap the raiders\u2019 house to attack it.'), say('They are on their way. Send them at every building until the outpost is gone.')] },
  ],
  narrow_pass: [
    { id: 'gap', steps: () => [say('All attacks come through this gap. We have two minutes before the first one.', () => ({ hex: 'gap' })), build('gatling_turret', 'A turret first.', [-3, 3.5]), wait('Your Builder sets up the turret', has('gatling_turret'))] },
    { id: 'wall', when: both(has('gatling_turret'), can('wall', 300)), skip: none('wall'), steps: () => [build('wall', 'Walls hold them in front of the guns.'), say('Put more Walls across the gap. With the menu open you can place one after another.')] },
    { id: 'house', when: both(after(35), can('house')), skip: none('house'), steps: () => [say('Every unit needs a place to sleep. When this number is full, nobody new can be trained.', () => el('#pop')), build('house')] },
    { id: 'gate', when: both(after(60), can('gate'), (g) => count(g, 'wall') > 0), skip: none('gate'), steps: () => [build('gate', 'Your own soldiers must get out, too.')] },
    { id: 'camp2', when: both(after(25), can('training_camp')), skip: none('training_camp'), steps: () => [build('training_camp', 'Turrets alone will not do.')] },
    { id: 'shotgun', when: both(has('training_camp'), can('shotgunner')), skip: none('shotgunner'), steps: () => [train('shotgunner', 2, 'training_camp', 'Meet the Shotgunner.')] },
  ],
  harvest_hills: [
    { id: 'money', steps: () => [say('No big battle today. We need 110,000 coins a minute, and this number shows how far we are.', () => el('#coins small', '#coins'))] },
    { id: 'pump', when: both(can('oil_pump'), (g) => !!up(g)), skip: none('oil_pump'), steps: () => [{ k: 'do', now(g, st) { const s = up(g); if (!s || g.selected()[0] === s) return null; st.go = s.hex; return { at: { e: s }, text: `There is oil under your Farm. ${TAP()} the Farm.` }; } }, press(['#sel [data-h="upgrade"]', '#orders [data-h="upgrade"]'], 'Turn it into an Oil Pump. It earns three times as much.', (g) => count(g, 'oil_pump') > 0 || !g.selected().length)] },
    { id: 'gold', when: both(after(8), can('gold_mine')), skip: none('gold_mine'), steps: () => [build('gold_mine', 'See the yellow vein? That is gold.', [-4, 4])] },
    { id: 'more', when: (g) => ready(g, 'gold_mine') > 0, steps: () => [say('Your Builders earn you everything here. Two or three of them work much faster than one.', home), train('builder', 1, 'core')] },
    { id: 'scout', when: both(after(50), can('training_camp', 300)), skip: none('training_camp'), steps: () => [build('training_camp', 'Raiders will come for the gold.')] },
    { id: 'scout2', when: both(has('training_camp'), can('scout')), skip: none('scout'), steps: () => [train('scout', 1, 'training_camp', 'A Scout sees trouble early.')] },
  ],
  whisper_woods: [
    { id: 'fog', steps: () => [say('You only see what your units and buildings see. Everything grey is hidden, and so is the enemy.', () => el('#mapwrap', '#bl')), build('radar_tower', 'A Radar Tower looks over the trees.')] },
    { id: 'camp', when: can('training_camp'), skip: none('training_camp'), steps: () => [build('training_camp')] },
    { id: 'sniper', when: both(has('training_camp'), can('sniper')), skip: none('sniper'), steps: () => [train('sniper', 2, 'training_camp', 'The forest belongs to Snipers.'), say('Trees block bullets, and bushes hide whoever stands in them. Keep Snipers behind your Gunners.')] },
    { id: 'squad', when: both(has('training_camp'), can('gunner'), (g) => units(g, 'sniper') > 0), skip: (g) => me(g).units.filter((u) => u.weapons.length).length >= 6, steps: () => [train('gunner', 4, 'training_camp', 'Gunners will walk in front.')] },
    { id: 'hunt', when: (g) => me(g).units.filter((u) => u.weapons.length).length >= 6, steps: () => [say('Three hideouts: one north, one north-east, one south-east. Go with everybody, one at a time.', () => el('#mapwrap', '#bl'))] },
  ],
  frostfire: [
    { id: 'tanks', steps: () => [say('Tanks will cross these two bridges. Bullets bounce off them.', () => ({ hex: 'gap' })), build('cannon_turret', 'This gun breaks armour.', [-6, -2])] },
    { id: 'camp', when: can('training_camp'), skip: none('training_camp'), steps: () => [build('training_camp')] },
    { id: 'rocket', when: both(has('training_camp'), can('rocketeer')), skip: none('rocketeer'), steps: () => [train('rocketeer', 2, 'training_camp', 'And these are your tank hunters.')] },
    { id: 'mine', when: both(after(45), can('anti_tank_mine')), skip: none('anti_tank_mine'), steps: () => [build('anti_tank_mine', 'A surprise for the bridge.', [-4, 4])] },
    { id: 'medic', when: both(after(70), has('training_camp'), can('medic')), skip: none('medic'), steps: () => [train('medic', 1, 'training_camp', 'Nobody gets left behind.')] },
    { id: 'hospital', when: both(after(140), can('hospital')), skip: none('hospital'), steps: () => [build('hospital', 'For soldiers and vehicles.', [-6, 0])] },
  ],
  mesa_run: [
    { id: 'factory', steps: () => [say('This time there is a red Core. Bring it down and the mission is won.', () => el('#goal')), build('vehicle_factory', 'We need wheels.')] },
    { id: 'camp', when: can('training_camp'), skip: none('training_camp'), steps: () => [build('training_camp')] },
    { id: 'humvee', when: both(has('vehicle_factory'), can('humvee')), skip: none('humvee'), steps: () => [train('humvee', 1, 'vehicle_factory', 'The Factory is ready.')] },
    { id: 'squad', when: both(has('training_camp'), can('gunner')), skip: (g) => me(g).units.filter((u) => u.domain === 'infantry' && !u.def.isBuilder).length >= 2, steps: () => [train('gunner', 2, 'training_camp', 'The Humvee has empty seats.')] },
    { id: 'ride', when: (g) => units(g, 'humvee') > 0 && me(g).units.filter((u) => u.domain === 'infantry' && !u.def.isBuilder).length >= 2, steps: () => [select('humvee', `${TAP()} your Humvee.`), press(['#sel [data-h="load"]', '#orders [data-h="load"]'], 'Load calls nearby soldiers aboard. They ride at full speed and get out where you want.', (g) => me(g).units.some((u) => u.order?.t === 'embark' || u.inside) || !g.selected().some((u) => u.cargo))] },
    { id: 'tank', when: both(has('vehicle_factory'), can('light_tank')), skip: none('light_tank'), steps: () => [train('light_tank', 1, 'vehicle_factory', 'Now some armour.'), say('Tanks go in front and take the hits. Rocketeers behind them do the damage.')] },
  ],
  cinder_keep: [
    { id: 'plan', steps: () => [say('Their guns stand on a high shelf. The only ways up are two ramps, north and south.'), build('vehicle_factory', 'Start with a Factory.')] },
    { id: 'truck', when: both(has('vehicle_factory'), can('missile_truck')), skip: none('missile_truck'), steps: () => [train('missile_truck', 1, 'vehicle_factory', 'Our answer to turrets.'), say('It hits from seven hexes away, two more than any turret. It cannot defend itself, so keep it behind the others.')] },
    { id: 'heavy', when: both(has('vehicle_factory'), can('heavy_tank')), skip: none('heavy_tank'), steps: () => [train('heavy_tank', 1, 'vehicle_factory', 'And someone to stand in front.')] },
    { id: 'shield', when: both(after(200), can('missile_defense')), skip: none('missile_defense'), steps: () => [build('missile_defense', 'They have Missile Trucks as well.')] },
  ],
  coral_straits: [
    { id: 'harbor', steps: () => [say('Their island is over there, and there is no bridge.', (g) => ({ e: g.sim.players[3].core })), build('harbor', 'So we build ships.', [-5, 3.5])] },
    { id: 'speed', when: both(has('harbor'), can('speedboat')), skip: none('speedboat'), steps: () => [train('speedboat', 2, 'harbor', 'First, clear the water.')] },
    { id: 'camp', when: can('training_camp'), skip: none('training_camp'), steps: () => [build('training_camp', 'Soldiers for the landing.')] },
    { id: 'boat', when: both(after(60), has('harbor'), can('builder_boat')), skip: none('builder_boat'), steps: () => [train('builder_boat', 1, 'harbor', 'A Builder for the sea.')] },
    { id: 'rig', when: both((g) => units(g, 'builder_boat') > 0, can('oil_rig')), skip: none('oil_rig'), steps: () => [build('oil_rig', 'The black spots are oil.', [-3, 3.5])] },
    { id: 'nmine', when: both((g) => units(g, 'builder_boat') > 0 && count(g, 'oil_rig') > 0, can('naval_mine', 1500)), skip: none('naval_mine'), steps: () => [build('naval_mine', 'Protect it.')] },
    { id: 'squad', when: both(has('training_camp'), can('gunner')), skip: (g) => me(g).units.filter((u) => u.domain === 'infantry' && !u.def.isBuilder).length >= 4, steps: () => [train('gunner', 4, 'training_camp', 'The camp is ready.')] },
    { id: 'barge', when: both(has('harbor'), can('barge'), (g) => me(g).units.filter((u) => u.domain === 'infantry' && !u.def.isBuilder).length >= 4), skip: none('barge'), steps: () => [train('barge', 1, 'harbor', 'Your landing force is ready.')] },
    { id: 'cross', when: (g) => units(g, 'barge') > 0, steps: () => [select('barge', `${TAP()} the Barge.`), press(['#sel [data-h="load"]', '#orders [data-h="load"]'], 'Load brings everyone nearby aboard. Bring soldiers to the beach first.', (g, st) => { if (g.selected().some((u) => u.cargo) && !st.seen) { st.seen = 1; return false; } return me(g).units.some((u) => u.order?.t === 'embark' || u.inside) || !g.selected().some((u) => u.cargo) || st.hit; }, (g, st) => { document.querySelectorAll('[data-h="load"]').forEach((b) => b.addEventListener(view.touch ? 'pointerup' : 'click', () => { setTimeout(() => { st.hit = 1; }, 60); })); }), say(`When it is full, ${TAP().toLowerCase()} the enemy beach. The Barge sails there and everyone gets out.`)] },
  ],
  storm_bay: [
    { id: 'fleet', steps: () => [say('The red fleet guards this bay. You need stronger ships than Speedboats.'), build('harbor')] },
    { id: 'destroyer', when: both(has('harbor'), can('destroyer')), skip: none('destroyer'), steps: () => [train('destroyer', 1, 'harbor', 'The heart of a fleet.')] },
    { id: 'air', when: both(after(60), can('air_defense')), skip: none('air_defense'), steps: () => [build('air_defense', 'I hear rotors. Be ready.')] },
    { id: 'sub', when: both(after(80), has('harbor'), can('submarine')), skip: none('submarine'), steps: () => [train('submarine', 1, 'harbor', 'And one they will not see.')] },
    { id: 'pad', when: both(after(100), can('helipad')), skip: none('helipad'), steps: () => [build('helipad', 'We can fly, too.')] },
    { id: 'heli', when: both(has('helipad'), can('light_helicopter')), skip: none('light_helicopter'), steps: () => [train('light_helicopter', 1, 'helipad', 'Ready for take-off.'), say('Damaged helicopters land on the Helipad for repairs. Select one and pick the pad.')] },
  ],
  red_crown: [
    { id: 'alone', steps: () => [say('This is General Raske. He builds, trains and scouts like you do, so expect tricks.'), say('He has only one Core, and so have you. Everything we own is yours now. Good luck, Commander. Let us go home.')] },
  ],
  raiders_ford: [
    { id: 'ally', steps: () => [say('You are not alone anymore. Captain Mara Voss builds and fights on your side.'), press(['#allyBtn', '#team [data-p="attack"]'], `${TAP()} here to ask your friends for something.`, (g) => !view.phone || g.hud.el.classList.contains('allies')), say('Attack, Defend and Repair. Choose one, then a place on the map.', () => el('#team'))] },
  ],
};
// Chapters 2 to 8: a short lesson for each new thing, as soon as it can be had. [how it is introduced, what to do with it]
const NEW = {
  motorcycle: ['We have Motorcycles now. Nothing on land is faster.', 'Send it around the front. Their Builders and Farms are what it is good at.'], watchtower: ['A Watchtower sees far, and the sniper on top never sleeps.', 'Good at a crossing, or beside a gold mine far from home.'],
  flamethrower: ['The colonel sent us fuel. That makes Flamethrowers.', 'They must get close, so let tanks or a Humvee go first.'], mortar: ['A Mortar Team shoots over walls and rocks.', 'It outranges a Core. Keep it behind your soldiers, and stand still to fire.'],
  forward_base: ['A Forward Base trains and heals soldiers wherever you put it.', 'Place one near the front, and your next attack starts there.'], aa_truck: ['The Anti-Air Truck drives with the army and shoots at everything that flies.', 'It can do nothing against the ground, so never send it alone.'],
  missile_cruiser: ['The Missile Cruiser fires over the horizon, eight hexes far.', 'Destroyers should sail beside it. It has no answer to other ships.'], bomber: ['The Bomber drops its load on whatever it flies over.', 'Look for their Air Defense first. Then nothing stops it.'], artillery: ['Artillery reaches nine hexes, further than any other gun we have.', 'It is slow and easy to destroy. Put a turret beside it.'],
};
for (const L of LEVELS) if (L.team) for (const id of L.gives) {
  const [hello, tip] = NEW[id], from = UNITS[id]?.producer; (COURSE[L.id] ||= []).push({ id: 'new_' + id, when: from ? both(has(from), can(id)) : both(after(20), can(id)), skip: none(id), steps: () => [from ? train(id, 1, from, hello) : build(id, hello), say(tip)] });
}
// The guide herself, drawn like the other portraits
const FACE = portrait('human', 0);

export class Lessons {
  constructor(game, medal, { again = false, only = null, menu = null } = {}) { // the first time a lesson can't be left out. again: asked for once more. only: the ones left in a saved battle
    this.g = game; this.id = game.sim.story.L.id; this.medal = medal; this.menu = menu; this.list = (COURSE[this.id] || []).filter((l) => (only ? only.includes(l.id) : again || !knows(this.id, l.id))); this.cur = null; this.gap = 0.8; this.t = 0;
    const d = (this.el = document.createElement('div')); d.id = 'teach'; d.hidden = true; d.innerHTML = `<i class="b"></i><i class="b"></i><i class="b"></i><i class="b"></i><div class="lit"></div><svg class="point" viewBox="0 0 40 44" aria-hidden="true"><path d="M11 5a4.500 4.500 0 0 1 9 0v13l10.500 2.600a5.500 5.500 0 0 1 4 6.300l-1.800 10a5 5 0 0 1-5 4.100H17a6 6 0 0 1-4.700-2.300L2.800 26.600a3.300 3.300 0 0 1 4.700-4.600l3.500 3z" fill="#F1F5F9" stroke="#0B1322" stroke-width="2" stroke-linejoin="round"/></svg><div class="talk" role="status"><span class="face" style="--c:#2E86FF">${FACE}</span><div><b>Ilaya</b><p></p><footer><button type="button" class="skip">Menu</button><button type="button" class="primary next">Next</button></footer></div></div>`; app().append(d);
    this.B = [...d.querySelectorAll('.b')]; this.lit = d.querySelector('.lit'); this.hand = d.querySelector('.point'); this.box = d.querySelector('.talk'); this.p = d.querySelector('p');
    this.next = d.querySelector('.next'); this.next.onclick = () => this.on(); d.querySelector('.skip').onclick = () => { game.audio.play('click'); if (this.may) this.finish(true); else if (this.long) this.go(this.i + 1); else this.menu?.(); };
    for (const b of this.B) b.addEventListener('pointerdown', (e) => { e.preventDefault(); game.audio.unlock(); if (this.step?.k === 'say' && !this.at) return this.on(); this.hand.classList.remove('nudge'); void this.hand.offsetWidth; this.hand.classList.add('nudge'); }); // a tap in the dark: say again where
  }
  get step() { return this.cur?.steps[this.i]; }
  on() { if (this.step?.k !== 'say' || this.t < 0.35) return; this.g.audio.play('click'); this.go(this.i + 1); }
  go(i) { this.i = i; this.st = {}; this.t = 0; this.stuck(false); this.text = ''; this.at = null; if (!this.step) return this.finish(false); const c = this.g.cam.g; this.st.x = c.x; this.st.z = c.z; this.st.d = this.g.cam.gd; this.step.first?.(this.g, this.st); }
  finish(skipped) { const was = this.cur; if (was) taught(this.id, was.id); this.cur = null; this.gap = 1.6; this.g.frozen = false; this.el.hidden = true; if (!skipped && was?.id === 'gunners') this.medal('student'); if (skipped && this.g.input.placing) this.g.input.cancelPlacing(); }
  get may() { return !!this.cur && knows(this.id, this.cur.id); }
  stuck(on) { this.long = on; const t = this.may ? 'Skip lesson' : on ? 'Skip this step' : 'Menu', b = this.el.querySelector('.skip'); if (b.textContent !== t) b.textContent = t; } // a way out for whoever has been on one step for over a minute
  destroy() { this.el.remove(); this.g.frozen = false; }
  // ---- every frame ----
  update(dt) {
    const { g } = this; if (g.sim.over || !me(g).alive) { if (!this.el.hidden || g.frozen) { g.frozen = false; this.el.hidden = true; } this.list = []; this.cur = null; return; } if (g.paused) return;
    if (!this.cur) {
      if ((this.gap -= dt) > 0 || g.input.placing || g.input.mode || g.input.tc.p.size) return; for (let i = 0; i < this.list.length; i++) { const L = this.list[i]; if (L.when && !L.when(g)) continue; if (L.skip?.(g)) { this.list.splice(i--, 1); continue; } this.list.splice(i, 1); this.cur = { id: L.id, steps: L.steps() }; this.go(0); g.audio.play('lesson'); break; } if (!this.cur) return;
    }
    this.t += dt; if (this.t > 75 && this.step.k !== 'wait') this.stuck(true); const s = this.step, st = this.st; let at = null, text = s.text, dark = true, free = false;
    if (s.k === 'say') at = typeof s.at === 'function' ? s.at(g) : s.at; else if (s.k === 'wait') { if (s.done(g)) return this.go(this.i + 1); dark = false; free = true; } else if (s.k === 'look') { if (this.t > 0.3 && s.done(g, st)) { g.audio.play('blip'); return this.go(this.i + 1); } dark = false; }
    else { const n = s.now(g, st); if (!n) { g.audio.play('blip'); return this.go(this.i + 1); } at = n.at; text = n.text; if (n.free) { dark = false; free = true; } }
    if (at?.hex === 'gap') at = { hex: g.sim.map.at(this.id === 'narrow_pass' ? [0, 2.4] : [-1, 0.5]), wide: true };
    // look at what is meant before pointing at it
    const h = at?.e ? at.e.hex : at?.hex ?? st.go ?? -1, G = g.sim.map.grid; if (h >= 0 && !(at instanceof Element) && st.went !== h) { st.went = h; const far = Math.hypot(G.x[h] - g.cam.g.x, G.z[h] - g.cam.g.z) > g.cam.gd * 0.22 || st.zoom || at?.wide; if (far) g.cam.jump(G.x[h], G.z[h] + g.cam.gd * 0.06, Math.max(g.cam.gd, at?.wide || st.zoom ? 84 : 0)); }
    g.frozen = !free; this.draw(at, text, dark, s.k);
  }
  hole(at) { // [x, y, w, h, round] in view units
    if (!at) return null; if (at instanceof Element) { const r = rect(at); return r.width ? [r.left - 5, r.top - 5, r.width + 10, r.height + 10, false] : null; } const { g } = this, G = g.sim.map.grid, e = at.e, h = e ? e.hex : at.hex; if (h < 0 || h === undefined) return null; const x = e?.rx ?? (e ? e.x : G.x[h]), z = e?.rz ?? (e ? e.z : G.z[h]), y = Math.max(g.gy(h), -1.8), p = g.input.screen(x, y + (e ? (e.kind === 's' ? 2.4 : 1.2) : 0.3), z), q = g.input.screen(x + 6, y, z), k = Math.hypot(q[0] - g.input.screen(x, y, z)[0], q[1] - g.input.screen(x, y, z)[1]), r = at.wide ? Math.max(90, k * 2.6) : Math.max(view.touch ? 34 : 28, k * (e?.kind === 's' ? 1.5 : 1.15)); return [p[0] - r, p[1] - r, r * 2, r * 2, true];
  }
  draw(at, text, dark, kind) {
    const el = this.el, H = this.hole(at), W = view.w, V = view.h, px = (e, l, t, w, h) => { e.style.cssText = `left:${l}px;top:${t}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`; }; el.hidden = false; this.at = H; el.className = `${dark ? 'dark' : 'clear'} ${kind}`;
    if (this.text !== text) { this.text = text; this.p.textContent = text; this.box.classList.remove('in'); void this.box.offsetWidth; this.box.classList.add('in'); }
    const [a, b, c, d] = this.B, touchable = H && kind === 'do'; if (dark) { if (touchable) { const x = Math.max(0, H[0]), y = Math.max(0, H[1]), r = Math.min(W, H[0] + H[2]), e = Math.min(V, H[1] + H[3]); px(a, 0, 0, W, y); px(b, 0, e, W, V - e); px(c, 0, y, x, e - y); px(d, r, y, W - r, e - y); } else { px(a, 0, 0, W, V); for (const q of [b, c, d]) px(q, 0, 0, 0, 0); } } // the lit part stays open to the finger
    const L = this.lit; if (dark) { const q = H || [W / 2, V / 2, 0, 0, true]; L.hidden = false; L.style.cssText = `left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px;border-radius:${q[4] ? '50%' : '12px'}`; L.classList.toggle('none', !H); } else L.hidden = true;
    const bx = this.box, w = bx.offsetWidth, h = bx.offsetHeight, i = view.inset, m = 10, lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v)); let x = W / 2 - w / 2, y = dark ? V / 2 - h / 2 : i.t + (view.phone ? 58 : 90);
    if (H && dark) { const cx = H[0] + H[2] / 2, cy = H[1] + H[3] / 2, room = [[cx - w / 2, H[1] - h - 16], [cx - w / 2, H[1] + H[3] + (kind === 'do' ? 50 : 16)], [H[0] - w - 18, cy - h / 2], [H[0] + H[2] + (kind === 'do' ? 40 : 18), cy - h / 2]]; let best = 1e9; for (const [u, v] of room) { const X = lim(u, i.l + m, W - i.r - w - m), Y = lim(v, i.t + m, V - i.b - h - m), over = Math.max(0, Math.min(X + w, H[0] + H[2]) - Math.max(X, H[0])) * Math.max(0, Math.min(Y + h, H[1] + H[3]) - Math.max(Y, H[1])), s = over * 10 + Math.hypot(X + w / 2 - W / 2, Y + h / 2 - V / 2) * 0.4 + Math.hypot(X - u, Y - v); if (s < best) { best = s; x = X; y = Y; } } } else x = lim(x, i.l + m, W - i.r - w - m);
    bx.style.left = Math.round(x) + 'px'; bx.style.top = Math.round(y) + 'px'; this.next.hidden = kind !== 'say'; const hd = this.hand; hd.style.display = H && kind === 'do' ? '' : 'none'; if (H) { hd.style.left = lim(H[0] + H[2] / 2 - 10, 4, W - 44) + 'px'; hd.style.top = lim(H[1] + H[3] / 2 + Math.min(4, H[3] * 0.1), 4, V - 46) + 'px'; }
  }
}
