// The in-match HUD. Top left: map and messages. Top middle: the six players. Top right: menu, coins, population.
// Right side: every order, then the build menu. Bottom middle: only what is selected.
// Every control prints the key that triggers it; the labels come from Keymap.js.
// Phones (css/phone.css) use the same parts in another arrangement: a small map that opens large, one message at a time, tools under the left thumb,
// orders, allies and Build under the right thumb, Place and Cancel while something is being placed, and the build menu as a strip along the bottom.
// Fingers: a tap counts on release, holding anything shows what the mouse shows on hover.
import { STRUCTURES, STRUCTURE_LIST } from '../shared/StructuresRegistry.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { ARMOR_MATRIX } from '../shared/ArmorMatrix.js';
import { ROLES } from '../shared/GameConfig.js';
import { KEY } from './Keymap.js';
import { icon, DOM_ICON } from './Icons.js';
import { portrait } from './Portraits.js';
import { view, rect, pt, onView } from './View.js';
const fmt = (n) => Math.floor(n).toLocaleString('en-US'), mmss = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = [['Income', 'Income'], ['Support', 'Support'], ['Produce', 'Produce'], ['Defense', 'Defense']];
const WNAME = { small_arms_rifle: 'Rifle', shotgun_cone: 'Shotgun cone', sniper_high_caliber: 'Sniper rifle', rocket_at_aa: 'Rocket', hmg_humvee: 'Heavy MG', tank_cannon: 'Cannon', turret_cannon: 'Anti-tank cannon', gatling: 'Twin Gatling guns', siege_missile: 'Siege missile', naval_cannon: 'Naval cannon', aa_flak_or_sam: 'SAM', destroyer_flak: 'AA flak', torpedo: 'Torpedo', core_beam: 'Core laser', heli_missile: 'Homing missile', mine_blast: 'Mine' };
const NOTE = { cannon_turret: 'Breaks tanks and trucks, weak against soldiers. Missile Trucks out-range it, Rocketeers and tank groups wear it down.', gatling_turret: 'Mows down soldiers, barely scratches armour. Tanks, Rocketeers and Missile Trucks beat it.', house: 'Raises your population cap by 5.', radar_tower: 'Sees 8 hexes, over mountains and forest.', wall: 'Covers one side of a hex, so you can still build inside it. Point at a side and click, or drag to lay several. Blocks everyone, stops blast damage and breaks one piece at a time.', gate: 'Fits one side of a hex. Swings open when your team arrives and shuts behind them. Never opens for the enemy. You can lock it to hold everyone back.', hospital: 'Heals infantry and land vehicles within 3 hexes.', missile_defense: 'Shoots down siege missiles. 6 shots, then 10 s to reload.', harbor: 'Shallow water beside a beach. Heals ships nearby.', oil_rig: 'Only a Builder Boat can build this, on a sea oil slick.', naval_mine: 'Only a Builder Boat can lay these. Hits everything within 1.1 hexes.', anti_tank_mine: 'Hidden from enemies. Hits everything within 1.1 hexes. Neighbouring mines chain.', farm: 'Hatched farmland only. Upgrades to an Oil Pump in place.', oil_pump: 'Build on farmland or over a finished Farm.', gold_mine: 'Gold veins only.', helipad: 'Trains and repairs helicopters.', core: 'Lose it and you are out. Its laser hits anything that comes close.', air_defense: 'Locks on for 0.9 s, then fires.', vehicle_factory: 'Humvees, tanks and missile trucks.', training_camp: 'All infantry.' };
const UNOTE = { medic: 'Heals the most wounded friend within 2 hexes.', scout: 'Sees 7 hexes.', humvee: 'Carries 4 infantry. Shreds buildings.', barge: 'Carries 8 infantry or vehicles. Unloads on beaches.', missile_truck: 'Out-ranges the Core. Hits buildings only and must stop to fire.', rocketeer: 'Best infantry against armour and aircraft.', submarine: 'Torpedoes ships and shoreline buildings.', builder: 'Builds and repairs.', builder_boat: 'Builds Oil Rigs and Naval Mines.', light_helicopter: 'Flies over everything. Land on a Helipad to repair.', destroyer: 'Naval cannon plus anti-air flak.' };
// What a click does while a building is being placed
const PLACE = { farm: 'Click glowing farmland', oil_pump: 'Click glowing farmland or a finished Farm', gold_mine: 'Click a glowing gold vein', oil_rig: 'Click a glowing oil slick at sea', harbor: 'Click glowing shallow water by a beach', wall: 'Click one side of a hex, or drag along several', gate: 'Click one side of a hex', anti_tank_mine: 'Click any walkable hex near your base', naval_mine: 'Click open water' };
// The same for a finger: the outline is moved first and built with the Place button
const TPLACE = { farm: 'Tap glowing farmland', oil_pump: 'Tap glowing farmland or a Farm', gold_mine: 'Tap a glowing gold vein', oil_rig: 'Tap a glowing oil slick', harbor: 'Tap glowing water by a beach', wall: 'Tap a side of a hex. Hold and drag for several', gate: 'Tap a side of a hex', anti_tank_mine: 'Tap a hex near your base', naval_mine: 'Tap open water' };
const TMODE = { rally: ['Rally point', 'Tap where new units gather, or the building for none'], amove: ['Attack-move', 'Tap a place. Units fight what they meet'], 'ping-attack': ['Ask allies to attack', 'Tap the place'], 'ping-defend': ['Ask allies to defend', 'Tap the place'] };
const MAPCAP = { amove: 'Tap where to attack-move', 'ping-attack': 'Tap where allies should attack', 'ping-defend': 'Tap what allies should defend' };
const PNOTE = { house: 'Adds 5 population', radar_tower: 'Sees 8 hexes, over mountains and forest', hospital: 'Heals soldiers and vehicles within 3 hexes', missile_defense: 'Shoots down siege missiles', wall: 'Blocks this side of the hex for everyone', gate: 'Opens for your team, never for enemies', anti_tank_mine: 'Hidden. Hits everything within 1.1 hexes', naval_mine: 'Hidden. Hits everything within 1.1 hexes', builder: 'Builds and repairs', medic: 'Heals wounded friends within 2 hexes', barge: 'Carries 8. Unloads on beaches', builder_boat: 'Builds Oil Rigs and Naval Mines' };
const SHORT = { missile_truck: 'Missiles', light_helicopter: 'Helicopter', builder_boat: 'Build Boat' }; // where a card is too narrow for the full name
const PICK = { amove: 1, 'ping-attack': 1, 'ping-defend': 1 }; // orders the map can take
const tapped = (t) => (view.touch ? t.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : t);
const GAIN = (s) => (s.income_per_cycle ? `+${fmt(s.income_per_cycle * 6)}/min` : { house: '+5 population', radar_tower: 'Sees 8 hexes' }[s.id] || '');
const MODE = { rally: ['Rally point', 'Click where new units should gather'], amove: ['Attack-move', 'Click a place. Units fight anything they meet on the way'], 'ping-attack': ['Attack order', 'Click where an ally should attack'], 'ping-defend': ['Defend order', 'Click what your allies should defend'] };
const cap = (k) => `<kbd>${k}</kbd>`;
const armor = (a) => ({ light_vehicle: 'light vehicles', heavy_vehicle: 'heavy vehicles', structure: 'buildings', naval: 'ships', air: 'aircraft' }[a] || a);
const best = (w) => { const m = ARMOR_MATRIX[w.projectile_class], b = Object.entries(m).filter(([k]) => w.targets.includes(k)).sort((a, c) => c[1] - a[1])[0]; return b ? armor(b[0]) : ''; };
// Weapon figures; a continuous beam reads as damage per second instead of damage and reload
const wStats = (w) => (w.continuous ? [['Damage', `${w.damage} a second`], ['Range', w.range_hex]] : [['Damage', w.damage], ['Reload', `${w.reload_sec} s`], ['Range', w.range_hex]]);
// Does a shot hurt one target or everything around it?
export const isArea = (w) => !!(w.blast_radius_hex || w.cone_angle_deg);
const reach = (w) => (w.blast_radius_hex ? `everything within ${w.blast_radius_hex} hex of the hit` : w.cone_angle_deg ? 'everyone in a wide cone' : 'one target');
const wTag = (w) => `<span class="tag${isArea(w) ? ' area' : ''}">${isArea(w) ? icon('burst') + 'Area' + (w.blast_radius_hex ? ` ${w.blast_radius_hex} hex` : ' cone') : 'Single target'}</span>`;
const wLine = (w) => `${WNAME[w.projectile_class]}: ${w.damage} damage ${w.continuous ? 'a second, without a pause' : `every ${w.reload_sec} s`}, range ${w.range_hex}. Hits ${reach(w)}`;

// Browsers do not scroll a box that is drawn sideways (.rot): they take the finger and nothing moves. So here the finger moves it, with a short glide after letting go.
// find(target) returns the box to scroll or null; the box and what is in it need touch-action:none while .rot. Works for rows and for tall sheets.
export function dragScroll(root, find, signal) {
  let q = null, raf = 0; const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  root.addEventListener('pointerdown', (e) => { if (!view.rot || e.pointerType === 'mouse' || q) return; const s = find(e.target); if (!s) return; stop(); const [x, y] = pt(e); q = { id: e.pointerId, s, x, y, l: s.scrollLeft, t: s.scrollTop, on: false, vx: 0, vy: 0, px: x, py: y, at: performance.now() }; }, { signal });
  addEventListener('pointermove', (e) => { if (!q || e.pointerId !== q.id) return; const [x, y] = pt(e), now = performance.now(), dt = Math.max(1, now - q.at), k = Math.min(1, dt / 40); if (!q.on && Math.hypot(x - q.x, y - q.y) < 8) return; q.on = true; q.vx += ((x - q.px) / dt - q.vx) * k; q.vy += ((y - q.py) / dt - q.vy) * k; q.px = x; q.py = y; q.at = now; q.s.scrollLeft = q.l - (x - q.x); q.s.scrollTop = q.t - (y - q.y); }, { signal });
  const end = (e) => { if (!q || e.pointerId !== q.id) return; const { s, on, at } = q; let { vx, vy } = q, last = performance.now(); q = null; if (!on || last - at > 60) return; const step = (t) => { const dt = Math.min(40, Math.max(0, t - last)); last = t; s.scrollLeft -= vx * dt; s.scrollTop -= vy * dt; const f = Math.exp(-dt / 220); vx *= f; vy *= f; raf = Math.hypot(vx, vy) > 0.02 && s.isConnected ? requestAnimationFrame(step) : 0; }; raf = requestAnimationFrame(step); };
  addEventListener('pointerup', end, { signal }); addEventListener('pointercancel', end, { signal }); signal?.addEventListener('abort', stop);
}

export class HUDController {
  constructor(game, thumbs) {
    this.g = game; this.th = thumbs; this.el = document.getElementById('hud'); this.float = document.getElementById('float'); this.cat = 'Income'; this.buildOpen = true; this.sig = ''; this.osig = ''; this.messages = []; this.many = false; this.press = new Map(); this.tapAt = -1e4; this.ab = new AbortController(); const { sim } = game, me = sim.players[0]; const o = { signal: this.ab.signal };
    const pc = (p) => `<button class="pc${p.human ? ' me' : ''}" id="pc${p.idx}" style="--c:${p.color}" data-tt="${p.slot}'s Core|${p.human ? 'This is you' : `${p.diff} bot, ${ROLES[p.role] || ''}`}. Click to look at it|F${p.idx + 1}"><span class="face">${portrait(p.human ? 'human' : p.role, p.idx)}</span><u><i></i></u><b>${p.slot}<s></s></b></button>`;
    this.el.innerHTML = `
      <div id="mapback" class="po on"></div><div id="left">
        <div id="bl" class="panel on"><p id="mapcap" class="po"></p><div id="mapwrap"><canvas id="mini" aria-label="Minimap"></canvas></div></div>
        <button id="mapBtn" class="po" data-x="map" aria-label="Large map" data-tt="Large map|Opens the map big enough to tap exactly. It also takes Attack-move and orders for allies">${icon('expand')}</button><button id="mapShut" class="po" data-x="map" aria-label="Close the map">${icon('cancel')}</button>
        <div id="log" class="panel on" aria-live="polite"></div>
      </div>
      <div id="top"><div id="teams"><div>${sim.players.slice(0, 3).map(pc).join('')}</div><div>${sim.players.slice(3).map(pc).join('')}</div></div><button id="combat" hidden></button><div id="spec" class="panel" hidden></div></div>
      <div id="right"><button id="menuBtn" class="panel" aria-label="Menu" data-tt="Menu|Pause, sound, display and controls|${KEY.menu}">${icon('menu')}</button>
        <div id="bank" class="on"><div id="coins" data-tt="Coins|In brackets: what you earn in a minute. Paid every 10 seconds">${icon('coin')}<b></b><small></small></div><div id="pop" data-tt="Population|Units in use out of what your Core and Houses support">${icon('people')}<span></span></div></div></div>
      <div id="bc">
        <div id="prompt" class="panel on" role="status" hidden><b></b><span></span><button data-h="cancel">${cap(KEY.cancel)}Cancel</button><button class="tp" id="tpPlace" data-h="confirm">${icon('check')}Place</button></div>
        <div id="sel" class="panel on" hidden></div>
      </div>
      <div id="rc">
        <div id="orders" class="orders" hidden></div>
        <div id="team" class="panel on"><span class="who">Allies</span><button data-p="attack" data-tt="Ask allies to attack|Click this, then the map|Alt + click">${icon('attack')}<span>Attack</span></button><button data-p="defend" data-tt="Ask allies to defend|Click this, then the map">${icon('defend')}<span>Defend</span></button><button data-p="help" data-tt="Ask allies to repair|They send builders when your Core is below 70%">${icon('help')}<span>Repair</span></button><button class="tch" data-a="all" aria-label="Select your whole army">${icon('people')}</button><button class="tch" id="idleBtn" data-h="idle" aria-label="Next idle Builder">${icon('wrench')}<em></em></button><button class="tch" data-h="home" aria-label="Go to your Core">${icon('core')}</button></div>
        <div id="build" class="panel on"><div class="strip" id="tabrow"><button data-tab="-1" aria-label="Previous tab">${cap(KEY.prevTab)}</button><div id="tabs">${CATS.map(([k, n]) => `<button data-c="${k}">${n}</button>`).join('')}</div><button data-tab="1" aria-label="Next tab">${cap(KEY.nextTab)}</button></div><button id="shutBtn" class="po" data-x="shut" aria-label="Close the build menu">${icon('cancel')}</button><div id="cards" class="scr"></div></div>
        <button id="allyBtn" class="po" data-x="allies" data-tt="Orders for allies|Ask your two allies to attack, defend or repair">${icon('horn')}<span>Allies</span></button>
        <button id="buildBtn" data-tt="Build menu|Open or close the building list|${KEY.build}">${icon('house2')}<span>Build</span>${cap(KEY.build)}</button>
        <div id="act" class="po"><button data-h="cancel">${icon('cancel')}<span>Cancel</span></button><button id="placeBtn" data-h="confirm">${icon('check')}<span>Place</span></button></div>
      </div>
      <div id="tools" class="tp"><button id="unsel" data-h="deselect" hidden data-tt="Deselect|Drops the selection. Your units keep their orders">${icon('cancel')}<span>Deselect</span></button><button data-h="box" data-tt="Select|Every drag draws a box around units. Taps add and remove. Tap again to turn it off">${icon('select')}<span>Select</span></button><button data-h="army" data-tt="Army|Selects every unit that can fight">${icon('people')}<span>Army</span></button><button data-h="idle" data-tt="Builder|Goes to the next Builder with nothing to do. The number is how many are waiting">${icon('wrench')}<span>Builder</span><em class="idle"></em></button><button data-h="home" data-tt="Core|Looks at your own Core. Tap again to straighten the view">${icon('core')}<span>Core</span></button></div>
      <div id="score" class="panel on" hidden></div><div id="tip" class="panel" hidden></div>`;
    this.float.innerHTML = '<div id="box" hidden></div><div id="why" hidden></div><div id="hoverc" class="panel" hidden></div><div id="toast" class="panel"></div>'; const $ = (this.$ = (s) => this.el.querySelector(s)); this.f = (s) => this.float.querySelector(s);
    this.mode = this.device(); if (this.small()) this.buildOpen = false; $('#build').hidden = !this.buildOpen;
    this.el.addEventListener('click', (e) => this.click(e), o); this.el.addEventListener('contextmenu', (e) => { e.preventDefault(); const q = e.target.closest('.queue button'); if (q && !this.finger(e) && !this.press.size) this.g.cmd({ type: 'cancel', sid: this.sid, i: +q.dataset.q }); }, o);
    this.el.addEventListener('pointerover', (e) => this.hover(e), o); this.el.addEventListener('pointerout', (e) => { if (!e.relatedTarget?.closest?.('[data-t],[data-tt]')) $('#tip').hidden = true; }, o);
    this.el.addEventListener('pointerdown', (e) => { if (this.finger(e)) return this.down(e); const b = e.target.closest('.pq'); if (b) { clearTimeout(this.hold); this.hold = setTimeout(() => { this.held = true; this.g.queue(+b.dataset.k, 99); }, 420); } }, o); addEventListener('pointerup', () => clearTimeout(this.hold), o);
    addEventListener('pointermove', (e) => this.slide(e), o); addEventListener('pointerup', (e) => this.lift(e), o); addEventListener('pointercancel', (e) => this.drop(e.pointerId), o); this.el.addEventListener('touchend', (e) => { if ((this.press.size || performance.now() - this.tapAt < 120) && e.cancelable) e.preventDefault(); }, { ...o, passive: false }); // the tap is already handled: no late click on whatever has opened under the finger
    dragScroll(this.el, (t) => t.closest('.scr'), this.ab.signal); this.el.addEventListener('mapdone', () => { this.tapAt = performance.now(); this.bigMap(false); this.update(); }, o); document.getElementById('view').addEventListener('click', () => { if (!view.phone) return; this.allies(false); if (this.buildOpen) this.shut(); }, o); this.off = onView(() => this.refit());
    this.cards(); if (sim.story) this.storyMode(); else this.log(`Destroy all three red Cores. ${me.slot} is you; B2 and B3 are on your side.`); this.update(true);
  }
  // ---- story missions: the goal stands where the six players are in a Creative match ----
  storyMode() {
    const { sim } = this.g, L = sim.story.L, can = (id) => sim.can(sim.players[0], id); this.el.classList.add('story'); this.el.classList.toggle('alone', !sim.players.some((p) => p.team === 0 && !p.human && !p.absent));
    const d = document.createElement('div'); d.id = 'goal'; d.className = 'panel on'; d.dataset.tt = `Goal|${L.goal}`; d.innerHTML = `${icon('attack')}<div><b>${esc(L.goal)}</b><u><i></i></u><span></span></div>`; this.$('#top').prepend(d);
    this.$('#tabs').querySelectorAll('button').forEach((b) => { b.hidden = !STRUCTURE_LIST.some((s) => s.category === b.dataset.c && s.id !== 'core' && can(s.id)); }); this.log(L.goal);
  }
  goal() {
    const S = this.g.sim.story, q = S.goals()[0], next = S.nextWave(), of = q.t === 'income' ? `${fmt(q.now)} of ${fmt(q.of)} a minute` : q.t === 'waves' ? `${q.now} of ${q.of} beaten` : q.of > 1 ? `${q.now} of ${q.of}` : '', t = [of, next >= 0 && next < 100 ? `Attack in ${Math.floor(next / 60)}:${String(Math.floor(next % 60)).padStart(2, '0')}` : ''].filter(Boolean).join(' · '), s = this.$('#goal span'), i = this.$('#goal i'), w = Math.round(q.now / Math.max(1, q.of) * 100) + '%'; if (s.textContent !== t) s.textContent = t; if (i.style.width !== w) i.style.width = w; this.$('#goal').classList.toggle('near', next >= 0 && next < 10);
  }
  // Phones and small windows give the build menu and the selection the same slot
  small() { return view.phone || view.w < 941 || view.h < 560; }
  device() { return (view.phone ? 'p' : '') + (view.touch ? 't' : ''); }
  // The phone was turned, or a window changed size
  refit() {
    const d = this.device(); this.untip(); this.bigMap(false); if (d === this.mode) { this.g.mini?.fit(); return; } this.mode = d; this.sig = this.osig = ''; this.allies(false); if (view.phone && !this.g.input?.placing) this.buildOpen = false; this.$('#build').hidden = !this.buildOpen;
    this.$('#sel').hidden = this.$('#orders').hidden = true; this.cards(); this.relog(); this.g.mini?.fit(); this.update(true);
  }
  // ---- phone only: large map and the orders for allies ----
  bigMap(v = !this.el.classList.contains('bigmap')) {
    if (v && !view.phone) return; if (v === this.el.classList.contains('bigmap')) return; if (v) { const i = view.inset, r = rect(this.$('#teams')); this.el.style.setProperty('--big', Math.round(Math.min(view.h - Math.max(6, i.b) - r.bottom - 6 - 30, view.w * 0.5)) + 'px'); this.el.style.setProperty('--bigt', Math.round(r.bottom + 6) + 'px'); this.allies(false); if (this.buildOpen) this.shut(); }
    this.el.classList.toggle('bigmap', v); this.capMap(); this.g.mini?.fit();
  }
  capMap() { const m = this.g.input?.mode, c = this.$('#mapcap'), cv = this.$('#mini'), send = !m && this.el.classList.contains('bigmap') && this.g.selected().some((e) => e.kind === 'u' && this.g.input.mine(e)), t = MAPCAP[m] || (send ? 'Tap to look, hold to send units' : 'Tap to look there'); cv.dataset.send = send ? '1' : ''; if (c.textContent !== t) c.textContent = t; const p = PICK[m] ? '1' : ''; if ((cv.dataset.pick || '') !== p) cv.dataset.pick = p; }
  allies(v = !this.el.classList.contains('allies')) { this.el.classList.toggle('allies', v); this.$('#allyBtn').classList.toggle('act', v); }
  // ---- build menu ----
  tab(c) { this.cat = c; this.cards(); }
  stepTab(d) { const i = CATS.findIndex(([k]) => k === this.cat); let j = i; do j = (j + d + CATS.length) % CATS.length; while (this.$(`#tabs [data-c="${CATS[j][0]}"]`).hidden); this.tab(CATS[j][0]); if (!this.buildOpen) this.toggleBuild(true); else this.g.audio.play('click'); }
  cards() {
    const { $, g } = this; $('#tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('act', b.dataset.c === this.cat)); this.list = STRUCTURE_LIST.filter((s) => s.category === this.cat && s.id !== 'core' && (s.id !== 'radar_tower' || g.sim.opts.fog) && g.sim.can(g.sim.players[0], s.id)); $('#tip').hidden = true;
    const n = this.list.length; $('#cards').className = 'scr' + (n < 5 ? ' wide' : n < 7 ? ' three' : ''); // few choices get roomy cards that say what they do
    $('#cards').innerHTML = this.list.map((s, i) => `<button class="bc" data-b="${s.id}" data-t="${s.id}">${cap(i + 1)}<img src="${this.th[s.id]}" alt=""><em></em><span>${s.name}</span><i>${fmt(s.cost)}</i>${n < 5 ? `<small>${GAIN(s)}</small>` : ''}</button>`).join(''); this.$('#cards').scrollLeft = 0; this.updCards();
  }
  updCards() {
    if (view.phone && !this.buildOpen) return; const { g } = this, p = g.sim.players[0]; for (const b of this.$('#cards').children) {
      const d = STRUCTURES[b.dataset.b], n = g.sim.build.count(p, d.id), lim = n >= d.limit_per_player, poor = !lim && p.coins < d.cost, em = b.querySelector('em'), i = b.querySelector('i'), t = d.limit_per_player < 999 ? `${n}/${d.limit_per_player}` : n ? String(n) : '', v = lim ? 'Limit reached' : fmt(d.cost); if (em.textContent !== t) em.textContent = t; if (i.textContent !== v) i.textContent = v;
      b.classList.toggle('no', lim || poor); b.classList.toggle('lim', lim); b.classList.toggle('act', g.input?.placing === d.id); b.style.setProperty('--f', poor ? Math.floor(p.coins / d.cost * 100) + '%' : '0%');
    }
  }
  toggleBuild(v = !this.buildOpen) { if (this.out) return; this.buildOpen = v; this.$('#build').hidden = !v; this.g.audio.play('click'); if (!v) this.g.input.cancelPlacing(); if (v) { this.allies(false); this.bigMap(false); this.$('#cards').scrollLeft = 0; this.updCards(); } this.sheets(); }
  // On small screens the build menu and the selection share one slot
  sheets() { const s = this.small(); this.el.classList.toggle('buildon', s && this.buildOpen); }
  // ---- fingers ----
  finger(e) { return view.touch && !!e.pointerType && e.pointerType !== 'mouse'; }
  down(e) {
    const b = e.target.closest('button,.go,#mapback,[data-t],[data-tt]'); if (!b) return; const [x, y] = pt(e), q = { b, x, y, held: false, out: false, row: view.rot && !!e.target.closest('.scr') }, info = e.target.closest('[data-t],[data-tt]'); this.press.set(e.pointerId, q); b.classList.add('dn');
    if (info) q.timer = setTimeout(() => { if (!info.isConnected) return; q.held = true; b.classList.remove('dn'); this.tip(info, true); navigator.vibrate?.(8); clearTimeout(this.tipT); this.tipT = setTimeout(() => this.untip(), 4000); }, 350);
  }
  slide(e) { const q = this.press.get(e.pointerId); if (!q || q.out) return; const [x, y] = pt(e); if (Math.hypot(x - q.x, y - q.y) < (q.row ? 8 : 12)) return; clearTimeout(q.timer); if (q.row) { q.out = true; q.b.classList.remove('dn'); if (q.held) this.untip(); return; } if (!q.b.isConnected) return; const r = rect(q.b); if (x < r.left - 10 || x > r.right + 10 || y < r.top - 10 || y > r.bottom + 10) { q.out = true; q.b.classList.remove('dn'); if (q.held) this.untip(); } }
  drop(id) { const q = this.press.get(id); if (!q) return null; this.press.delete(id); clearTimeout(q.timer); q.b.classList.remove('dn'); if (q.held) this.untip(); return q; } // also when the browser takes the finger for scrolling
  lift(e) {
    const q = this.drop(e.pointerId); if (!q) return; this.tapAt = performance.now(); this.tapXY = pt(e); if (q.held || q.out) return; let b = q.b; if (!b.isConnected) { b = document.elementFromPoint(e.clientX, e.clientY)?.closest('button,.go'); if (!b || !this.el.contains(b) || b.classList[0] !== q.b.classList[0]) return; } // redrawn while the finger was down
    this.click({ target: b, tap: true, shiftKey: false });
  }
  untip() { clearTimeout(this.tipT); this.$('#tip').hidden = true; }
  // ---- clicks ----
  click(e) {
    if (e.isTrusted && performance.now() - this.tapAt < 600) return; const { g } = this, t = (s) => e.target.closest(s); let b; g.audio.unlock();
    if (t('#mapback')) return this.bigMap(false); if ((b = t('[data-x]'))) { g.audio.play('click'); const x = b.dataset.x; if (x === 'map') this.bigMap(); else if (x === 'allies') this.allies(); else if (x === 'shut') this.toggleBuild(false); else if (x === 'many') { this.many = !this.many; this.marks(); } return; }
    if (e.tap && t('#combat')) return g.alertFx.go(g.alertFx.top); if (t('#menuBtn')) return g.menu(); if ((b = t('.pc'))) { g.audio.play('click'); return g.jumpCore(+b.id.slice(2)); }
    if ((b = t('[data-p]'))) { g.audio.play('click'); this.allies(false); g.input.pingMode(b.dataset.p); return view.phone ? this.update() : undefined; } if ((b = t('[data-a]'))) { g.audio.play('click'); return g.input.selectArmy(b.dataset.a); }
    if (t('#buildBtn')) return this.toggleBuild(); if ((b = t('[data-tab]'))) return this.stepTab(+b.dataset.tab); if ((b = t('[data-c]'))) { g.audio.play('click'); return this.tab(b.dataset.c); }
    if ((b = t('.bc'))) { g.audio.play('click'); g.input.startPlacing(b.dataset.b); if (this.small() && g.input.placing) this.shut(); return e.tap ? this.update() : undefined; }
    if ((b = t('.pq'))) { if (this.held) { this.held = false; return; } return g.queue(+b.dataset.k, this.many ? 99 : 1); } if ((b = t('.queue button'))) { g.audio.play('click'); return g.cmd({ type: 'cancel', sid: this.sid, i: +b.dataset.q }); }
    if ((b = t('[data-h]'))) { const a = b.dataset.h; if (e.tap && this.slip(a)) return; if (e.tap && this.sure(a, b)) return; if (a !== 'box') g.audio.play('click'); g.input.action(a); return e.tap ? this.update() : undefined; } if ((b = t('.uc'))) return g.input.cardClick(b.dataset.u, b.dataset.id, e.shiftKey); if ((b = t('.go'))) { const c = +b.dataset.hex; g.cam.jump(g.sim.map.grid.x[c], g.sim.map.grid.z[c]); }
  }
  // Quick taps on Cancel or Upgrade must not run on into a Sell button that has just moved there
  slip(a) { const now = performance.now(), bad = /^(sell|demolish)$/.test(a), [x, y] = this.tapXY || [0, 0], [u, v] = this.lastXY || [-99, -99], hit = bad && this.lastA && this.lastA !== a && now - this.lastT < 900 && Math.hypot(x - u, y - v) < 30; if (!hit) this.lastA = a; this.lastT = now; this.lastXY = [x, y]; return hit; }
  // A fingertip is blunt: selling asks for a second tap
  sure(a, b) { if (!/^(sell|demolish)$/.test(a) || b.dataset.free) return false; const on = [...this.g.input.sel].join(); if (this.armed === a && this.armOn === on) { this.armed = null; clearTimeout(this.armT); return false; } this.armed = a; this.armOn = on; // the second tap counts only for the same selection
    clearTimeout(this.armT); this.armT = setTimeout(() => { this.armed = null; this.update(); }, 2600); this.g.audio.play('click'); this.update(); return true; }
  marks() { this.$('#sel').querySelectorAll('[data-x=many]').forEach((b) => b.classList.toggle('max', this.many)); }
  shut() { this.buildOpen = false; this.$('#build').hidden = true; this.sheets(); } // close the menu but keep placing
  // ---- tooltips ----
  hover(e) {
    const b = e.target.closest('[data-t],[data-tt]'); if (b && e.pointerType !== 'touch') this.tip(b);
  }
  tip(b, held) {
    const tip = this.$('#tip'), { sim } = this.g, me = sim.players[0]; let h = '';
    if (b.dataset.tt) { const [n, x, k] = tapped(b.dataset.tt).split('|'); h = `<b>${esc(n)}${k && !held ? cap(esc(k)) : ''}</b>${x ? `<p>${esc(x)}</p>` : ''}`; } else {
      const id = b.dataset.t, s = STRUCTURES[id], u = UNITS[id], d = s || u, L = [], card = b.classList.contains('bc') || b.classList.contains('pq');
      if (s) { if (s.income_per_cycle) L.push(`Earns ${fmt(s.income_per_cycle * 6)} coins a minute`); L.push(`${fmt(s.hp)} HP${s.build_time_sec ? `, ${s.build_time_sec} s to build` : ''}`); if (s.weapon) L.push(wLine(s.weapon)); if (NOTE[id]) L.push(NOTE[id]); } else { L.push(`${fmt(u.hp)} HP, speed ${u.speed}, uses ${u.housing} population, ${u.build_time_sec} s to train`); for (const w of u.weapons) L.push(`${wLine(w)}. Best against ${best(w)}.`); if (UNOTE[id]) L.push(UNOTE[id]); }
      let bad = ''; if (card) { const st = sim.byId.get(this.sid); if (s && sim.build.count(me, id) >= s.limit_per_player) bad = `You already have ${s.limit_per_player}, the most allowed`; else if (me.coins < d.cost) bad = `You need ${fmt(Math.ceil(d.cost - me.coins))} more coins`; else if (u && st && st.queue.length >= sim.eco.queueLimit(st)) bad = 'The queue is full'; else if (u && me.pop + u.housing > me.popCap) bad = 'Not enough population. Build a House'; }
      h = `<b>${esc(d.name)}${card ? `<i>${fmt(d.cost)}</i>` : ''}</b>${L.map((l) => `<p>${esc(l)}</p>`).join('')}${bad ? `<p class="bad">${esc(bad)}</p>` : ''}`;
    }
    tip.innerHTML = h; tip.hidden = false; const r = rect(b), w = tip.offsetWidth, H = tip.offsetHeight; if (held) { // beside or above the finger, never under it
      const i = view.inset, x0 = i.l + 6, x1 = view.w - i.r - w - 6, y0 = i.t + 6, y1 = view.h - i.b - H - 6, c = (v, a, z) => Math.max(a, Math.min(z, v)), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; let x = c(cx - w / 2, x0, x1), y = r.top - H - 14; if (y < y0) { y = c(cy - H / 2, y0, y1); if (cx > view.w * 0.62) x = r.left - w - 14; else if (cx < view.w * 0.3) x = r.right + 14; else { x = c(cx - w / 2, x0, x1); y = r.bottom + 30; } } tip.style.left = c(x, x0, x1) + 'px'; tip.style.top = c(y, y0, y1) + 'px'; return;
    }
    tip.style.left = Math.max(6, Math.min(view.w - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.top - H - 8 > 4 ? r.top - H - 8 : r.bottom + 8) + 'px';
  }
  // ---- messages ----
  // Phones show the newest one for a few seconds; the last 40 stay in this.messages for the pause sheet
  log(msg, p = null, hex = -1) {
    const M = this.messages, m = M[M.length - 1], slot = p ? p.slot : ''; if (m && m.slot === slot && m.msg === msg) { m.n++; if (hex >= 0) m.hex = hex; } else { M.push({ slot, color: p ? p.color : '', msg, hex, n: 1, time: this.g.sim.time }); if (M.length > 40) M.shift(); } if (!view.phone) this.line(msg, p, hex); else if (!(hex >= 0 && /under attack/.test(msg) && this.g.alertFx?.live().some((q) => q.incoming))) this.ticker(); /* the red alert already says it */
  }
  ticker() {
    const m = this.messages[this.messages.length - 1], l = this.$('#log'); if (!m) return; l.textContent = ''; const el = document.createElement('p'); if (m.slot) { const b = document.createElement('b'); b.style.setProperty('--c', m.color); b.textContent = m.slot + ' '; el.append(b); } el.append(m.msg); if (m.n > 1) { const n = document.createElement('em'); n.textContent = ' x' + m.n; el.append(n); }
    if (m.hex >= 0) { el.className = 'go'; el.dataset.hex = m.hex; el.insertAdjacentHTML('beforeend', icon('chevron')); } l.append(el); l.classList.add('show'); clearTimeout(this.logT); const gone = () => { if (this.g.paused) this.logT = setTimeout(gone, 4000); else l.classList.remove('show'); }; this.logT = setTimeout(gone, Math.max(5000, m.msg.length * 75)); // reading time does not run out behind the guide or the menu
  }
  relog() { const l = this.$('#log'); l.textContent = ''; l.classList.remove('show'); clearTimeout(this.logT); if (!view.phone) for (const m of this.messages) this.line(m.msg, m.slot ? m : null, m.hex, m.n); }
  line(msg, p = null, hex = -1, times = 1) {
    const l = this.$('#log'), last = l.lastChild, key = (p ? p.slot : '') + msg; if (last && last._k === key) { last._n++; let n = last.querySelector('em'); if (!n) last.append(n = document.createElement('em')); n.textContent = ' x' + last._n; if (hex >= 0 && last._go) last._go.dataset.hex = hex; return; } const el = document.createElement('p'); el._k = key; el._n = 1; if (p) { const b = document.createElement('b'); b.style.setProperty('--c', p.color); b.textContent = p.slot + ' '; el.append(b); } const s = document.createElement('span'); s.textContent = msg; if (hex >= 0) { s.className = 'go'; s.dataset.hex = hex; el._go = s; } el.append(s); if (times > 1) { el._n = times; const n = document.createElement('em'); n.textContent = ' x' + times; el.append(n); } const stick = l.scrollHeight - l.scrollTop - l.clientHeight < 30; l.append(el); while (l.children.length > 40) l.firstChild.remove(); if (stick) l.scrollTop = 1e6;
  }
  toast(m) { const t = this.f('#toast'); t.textContent = tapped(m); t.classList.add('show'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('show'), 1700); }
  why(m, bad, x, y) { const w = this.f('#why'); w.hidden = !m; if (m) { w.textContent = m; w.className = bad ? 'bad' : ''; if (view.phone) { const h = w.offsetWidth / 2 + 6, i = view.inset; x = Math.max(i.l + h, Math.min(view.w - i.r - h, x)); y = Math.max(64, Math.min(view.h - 110, y - 62)); } w.style.left = (view.phone ? x : Math.min(view.w - 220, x)) + 'px'; w.style.top = y + 'px'; } }
  hoverCard(e, x, y) { const w = this.f('#hoverc'); w.hidden = !e; if (!e) return; const p = this.g.sim.players[e.owner]; w.innerHTML = `<b style="color:${p.color}">${p.slot}</b> <b>${esc(e.def.name)}</b> ${fmt(Math.max(0, e.hp))} / ${fmt(e.maxHp)}${e.inBush ? ', in a bush' : ''}`; if (view.touch) { const i = view.inset, h = w.offsetWidth; x = Math.max(i.l + 6, Math.min(view.w - i.r - h - 6, x - h / 2)) - 16; y = Math.max(108, y - 34); } /* above the finger that is holding the unit */ w.style.left = (view.touch ? x : Math.min(view.w - 230, x)) + 'px'; w.style.top = y + 'px'; }
  // ---- 10 Hz refresh ----
  update(force) {
    const { g, $ } = this, { sim } = g, p = sim.players[0], set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    set($('#pop span'), `${p.pop}/${p.popCap}`); $('#pop').classList.toggle('full', p.pop >= p.popCap); set($('#coins b'), fmt(p.coins)); set($('#coins small'), `(+${fmt(sim.eco.ipm(p))}/min)`);
    for (const q of sim.players) {
      const c = $('#pc' + q.idx); c.classList.toggle('dead', !q.alive); c.classList.toggle('hit', q.alive && q.team === 0 && sim.time - q.core.lastHit < 2.5); const known = q.team === 0 || !sim.opts.fog || q.core.vis[0] || !q.alive; if (known) q.shownHp = Math.max(0, q.core.hp / q.core.maxHp);
      const v = q.shownHp, w = (v ?? 1) * 100 + '%', bar = c.querySelector('u i'); if (bar.style.width !== w) bar.style.width = w; set(c.querySelector('s'), !q.alive ? 'Lost' : v !== undefined && v < 0.995 ? Math.ceil(v * 100) + '%' : q.human ? 'You' : '');
    }
    if (!p.alive && !this.out) { this.out = true; $('#build').hidden = $('#buildBtn').hidden = true; this.buildOpen = false; g.input?.cancelPlacing(); } // nothing left to build once the Core is gone
    const sp = $('#spec'); sp.hidden = p.alive || !!sim.over; if (!sp.hidden && view.phone) set(sp, sim.opts.spectateCommand ? 'Core lost. You command your allies\u2019 units' : 'Core lost. Watching with your allies'); else if (!sp.hidden) set(sp, sim.opts.spectateCommand ? 'Your Core is gone. Keep fighting: you now command your allies\u2019 units.' : 'Your Core is gone. You are watching through your allies\u2019 eyes.');
    if (sim.story) this.goal(); this.updCards(); this.selection(force); this.quick(); this.prompt(); if (view.phone) this.capMap(); if (!$('#score').hidden) this.score();
  }
  quick() { // the build and ally buttons, plus the idle Builder count that touch players get
    const { g, $ } = this; let idle = 0; for (const u of g.sim.players[0].units) if (!u.dead && u.def.isBuilder && !u.inside && (!u.order || u.order.t === 'idle') && !u.working && !u.moving) idle++;
    this.sheets(); const v = idle ? String(idle) : ''; for (const em of [$('#idleBtn em'), $('#tools .idle')]) if (em.textContent !== v) em.textContent = v; $('#buildBtn').classList.toggle('act', this.buildOpen); $('#team').querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('act', g.input?.mode === 'ping-' + b.dataset.p));
    if (!view.touch) return; if (g.alertFx) { const k = this.el.className + this.sig + this.osig.length; if (k !== this.shape) { this.shape = k; g.alertFx.slow = -9; } } const I = g.input, box = I?.tool === 'box', no = !I?.canPlace; this.el.querySelectorAll('[data-h=box]').forEach((b) => b.classList.toggle('act', box)); $('#placeBtn').classList.toggle('no', no); $('#tpPlace').classList.toggle('no', no); this.el.classList.toggle('placing', !!I?.placing); this.el.classList.toggle('acting', !!(I?.placing || I?.mode)); $('#unsel').hidden = !I?.sel.size; if (I?.placing || I?.mode) this.allies(false);
  }
  prompt() { // what the next click will do
    const { g, $ } = this, I = g.input, box = $('#prompt'); let a = null, b = ''; if (view.touch && I) { const d = STRUCTURES[I.placing]; if (d) { const old = d.edge && I.hex >= 0 ? g.sim.edgeAt[I.hex * 6 + I.side] : null; a = `${d.name} · ${fmt(old && old.type !== d.id ? Math.max(0, d.cost - old.def.cost) : d.cost)}`; b = TPLACE[d.id] || 'Tap a hex within 4 of your buildings'; } else if (TMODE[I.mode]) [a, b] = TMODE[I.mode]; else if (I.tool === 'box' && !I.sel.size) { a = 'Select'; b = 'Drag a box around units, or tap to add them'; } } else if (I?.placing) { const d = STRUCTURES[I.placing]; a = `${d.name} · ${fmt(d.cost)}`; b = PLACE[I.placing] || 'Click a hex within 4 of something you own'; if (!I.touch && !['wall', 'anti_tank_mine', 'naval_mine'].includes(I.placing)) b += '. Hold Shift to place more'; } else if (I?.mode && MODE[I.mode]) [a, b] = MODE[I.mode];
    box.hidden = !a; if (!a) return; if (view.touch) box.classList.toggle('tool', !I.placing && !I.mode); else if (I.touch) b = b.replace(/^Click/, 'Tap').replace('or drag along several', 'then the next'); const [x, y] = box.children; if (x.textContent !== a) x.textContent = a; if (y.textContent !== b) y.textContent = b;
  }
  // ---- selection panel ----
  selection(force) {
    const { g } = this, { sim } = g, me = sim.players[0], s = g.selected(), box = this.$('#sel'); this.$('#build').classList.toggle('nokeys', !!s.find((e) => e.kind === 's' && e.def.produces && e.done)); if (!s.length) { if (!box.hidden) { box.hidden = true; this.$('#orders').hidden = true; this.sig = this.osig = ''; } return; }
    const one = s.length === 1 ? s[0] : null, st = one?.kind === 's' ? one : null, own = s[0].owner === 0, ph = view.phone, stack = ph ? s.length > 1 : s.length > (view.w < 1181 ? 5 : 7); let sig;
    if (st) { if (this.sid !== st.id) this.many = false; this.sid = st.id; sig = `s${st.id}${st.type}${st.done}${st.queue.map((q) => q.type).join()}${st.blocked}${own}`; } else sig = (stack ? 'g' + Object.entries(this.group(s)).map(([k, v]) => k + v.length).join() : 'u' + s.map((e) => e.id + ':' + (e.cargo?.length || 0)).join());
    if (sig !== this.sig || force) { this.sig = sig; this.osig = ''; if (box.hidden && this.buildOpen && this.small()) this.shut(); box.hidden = false; const sx = ph && box.querySelector('.scr')?.scrollLeft; if (ph) { box.innerHTML = this.phone(s, one, st, own); if (sx) { const r = box.querySelector('.scr'); if (r) r.scrollLeft = sx; } } else box.innerHTML = `<header><h3>${one ? esc(one.def.name) : s.length + ' units'}</h3>${own ? '' : `<em style="--c:${sim.players[s[0].owner].color}">${sim.players[s[0].owner].slot}${s[0].team ? ' enemy' : ' ally'}</em>`}<div class="hp"><i></i></div><div class="meta"></div>${view.touch && st?.done && st.def.produces && (own || st.type === 'core') ? this.manyBtn() : ''}</header><div class="cols">${st ? this.sHtml(st, own) : this.uHtml(s, stack)}<div class="orders"></div></div>`; }
    if (this.armed && this.armOn !== [...this.g.input.sel].join()) this.armed = null;
    const ord = this.orders(s, own), tight = this.small() && !ph, os = tight + JSON.stringify(ord) + (this.armed || ''); if (os !== this.osig) { this.osig = os; const inside = box.querySelector('.orders'), side = this.$('#orders'), o = tight ? inside : side; if (!ph) (tight ? side : inside).hidden = true; o.hidden = !ord.length; /* on the right, or inside the selection when there is no room */ o.style.setProperty('--n', Math.max(1, Math.ceil(ord.length / 2))); o.style.setProperty('--cols', ord.length === 4 ? '1.32fr 1fr 1fr 1fr' : 'repeat(3, 1fr)'); o.innerHTML = ord.map(([a, ic, n, k, tip, c]) => `<button class="${c || ''}${this.armed === a ? ' arm' : ''}" data-h="${a}"${n === 'Scrap' ? ' data-free="1"' : ''} data-tt="${esc(n)}|${esc(tip)}|${k || ''}">${icon(ic)}<span>${this.armed === a ? 'Tap again' : ph ? esc(n).replace(/ ([\d,]+)$/, '<b>$1</b>') : esc(n)}</span>${k ? cap(k) : ''}</button>`).join(''); }
    // live numbers
    const upd = (el, e) => { const f = Math.max(0, e.hp / e.maxHp), i = el.querySelector('.hp i'); if (i && ph) { const k = Math.round(f * 100) + '%'; if (i.style.width !== k) i.style.width = k; const c = e.owner === 0 ? (f < 0.3 ? 'lo' : '') : e.team === 0 ? 'al' : 'en'; if (i.className !== c) i.className = c; } else if (i) { i.style.width = f * 100 + '%'; i.style.background = e.owner === 0 ? (f < 0.3 ? '#F97316' : '#22C55E') : e.team === 0 ? '#38BDF8' : '#EF4444'; } };
    const sum = (L) => ({ hp: L.reduce((a, e) => a + Math.max(0, e.hp), 0), maxHp: L.reduce((a, e) => a + e.maxHp, 0) || 1, owner: L[0].owner, team: L[0].team }); upd(box.querySelector('header'), one || sum(s));
    box.querySelectorAll('.uc').forEach((el) => { const id = +el.dataset.id, L = s.filter((e) => (id ? e.id === id : e.type === el.dataset.u)); if (L.length) upd(el, L.length > 1 ? sum(L) : L[0]); });
    const m = box.querySelector('.meta'), state = box.querySelector('.state'); if (one) { const w = one.kind === 's' && !one.done ? (one.started ? `Building ${Math.round(one.progress * 100)}%` : 'Waiting for a Builder') : one.upgrade ? `Upgrading ${Math.round(one.upgrade.progress * 100)}%` : one.burning ? 'On fire' : one.type === 'gate' ? (one.locked ? 'Locked' : one.open >= 0.8 ? 'Open' : one.open > 0 ? (one.swing > 0 ? 'Opening' : 'Closing') : 'Shut') : one.ammo !== undefined ? (one.reloadT > 0 ? `Reloading ${one.reloadT.toFixed(0)} s` : `${one.ammo} missiles`) : '', v = ph ? `${fmt(Math.max(0, one.hp))}/${fmt(one.maxHp)}` : `${fmt(Math.max(0, one.hp))} / ${fmt(one.maxHp)}${w ? ' · ' + w : ''}`; if (m.textContent !== v) m.textContent = v; if (state) { const t = w || (one.cargo ? `Aboard ${one.cargo.length} of ${one.def.transport.capacity}` : ''); if (state.textContent !== t) state.textContent = t; } } else { const v = `${s.reduce((a, e) => a + (e.def.housing || 0), 0)} population`; if (m.textContent !== v) m.textContent = v; }
    if (st) {
      const full = st.queue.length >= sim.eco.queueLimit(st); box.querySelectorAll('.pq').forEach((b) => { const u = UNITS[b.dataset.t], poor = me.coins < u.cost; b.classList.toggle('no', poor || full); b.classList.toggle('full', full && !poor); }); const q = box.querySelector('.queue button'); if (q && st.queue[0]) { const T = UNITS[st.queue[0].type].build_time_sec, k = Math.min(1, st.qProg / T); q.style.setProperty('--w', k * 100 + '%'); const e = box.querySelector('.eta'), rate = me.buildMult * (sim.opts.blitz ? 2 : 1), v = st.blocked ? 'Paused' : `${Math.max(1, Math.ceil((T - st.qProg) / rate))} s`; if (e && e.textContent !== v) e.textContent = v; }
    }
  }
  group(s) { const o = {}; for (const e of s) (o[e.type] ||= []).push(e); return o; }
  // Orders that make sense for this selection: [action, icon, label, key, tooltip, class]
  orders(s, own) {
    const { g } = this, { sim } = g, O = [], I = g.input, st = s.length === 1 && s[0].kind === 's' ? s[0] : null, on = (m) => (I.mode === m ? 'act' : '');
    if (st) {
      const up = { farm: 'oil_pump', wall: 'gate' }[st.type]; if (own) {
        if (st.done && st.def.produces) O.push(['rally', 'rally', 'Rally', KEY.rally, 'Choose where new units gather', on('rally')]); if (up && st.done && !st.upgrade && sim.can(sim.players[0], up)) { const c = up === 'gate' ? STRUCTURES.gate.cost - STRUCTURES.wall.cost : STRUCTURES[up].cost; O.push(['upgrade', 'upgrade', `${STRUCTURES[up].name} ${fmt(c)}`, KEY.upgrade, `Turn it into a ${STRUCTURES[up].name} for ${fmt(c)} coins`, 'gold' + (sim.players[0].coins < c ? ' no' : '')]); }
        if (st.type === 'gate' && st.done) O.push(['lock', st.locked ? 'unlock' : 'lock', st.locked ? 'Unlock' : 'Lock shut', KEY.lock, st.locked ? 'Let your team through again' : 'Stays shut for everyone. Your units wait in front of it', st.locked ? 'act' : '']); if (st.queue.length) O.push(['cancel', 'cancel', 'Cancel last', KEY.cancel, 'Remove the last unit in the queue for a full refund']); if (st.type !== 'core') O.push(st.done || st.started ? ['sell', 'sell', 'Sell', KEY.sell, 'Returns half of what it cost', 'red'] : ['sell', 'cancel', 'Scrap', KEY.sell, 'Not started yet, so you get everything back', 'red']);
      } else if (st.team === 0 && st.def.teammate_can_demolish && sim.opts.allyDemolish) O.push(['demolish', 'cancel', 'Demolish', '', 'Take down this ally\u2019s building', 'red']); return O;
    }
    if (!own && !g.canCommand(s[0])) return O; if (s.some((e) => e.weapons?.length)) O.push(['amove', 'amove', 'Attack-move', KEY.amove, 'Walk to a place and fight anything on the way', on('amove')]); O.push(['stop', 'stop', 'Stop', KEY.stop, 'Drop the current order and stand still']);
    if (s.some((e) => e.cargo)) { const f = s.some((e) => e.cargo?.length); O.push(['load', f ? 'unload' : 'load', f ? 'Unload' : 'Load', KEY.load, f ? 'Everyone gets out here' : 'Calls nearby soldiers aboard']); } if (own) O.push(['sell', 'sell', 'Sell', KEY.sell, 'Returns half of what they cost', 'red']); return O;
  }
  // The phone version of the panel: one row, details on hold
  phone(s, one, st, own) {
    const { sim } = this.g, p = sim.players[s[0].owner], who = own ? '' : `<em style="--c:${p.color}">${p.slot}${s[0].team ? ' enemy' : ' ally'}</em>`, bar = '<div class="hp"><i></i></div>', pic = (e, n) => `<button class="uc" data-u="${e.type}" data-id="${n ? 0 : e.id}" data-t="${e.type}"><img src="${this.th[e.type]}" alt="">${n > 1 ? `<em>${n}</em>` : ''}${n ? bar + `<span>${SHORT[e.type] || e.def.name}</span>` : ''}</button>`;
    if (!one) return `<header>${bar}<h3>${s.length} units</h3>${who}<div class="meta"></div></header><div class="cards scr">${Object.values(this.group(s)).map((L) => pic(L[0], L.length)).join('')}</div>`;
    const d = one.def, use = own || (one.type === 'core' && one.team === 0 && sim.opts.sharedCore), P = st && st.done && d.produces && use ? d.produces : null;
    if (!P) return `<div class="solo">${pic(one, 0)}<div><header>${bar}<h3>${esc(d.name)}</h3>${who}<div class="meta"></div></header>${this.brief(one)}</div></div>`;
    const max = sim.eco.queueLimit(one), Q = one.queue; return `<header class="mk">${bar}<div class="nm" data-t="${one.type}"><h3>${esc(d.name)}</h3>${who}<div class="qs">${one.blocked ? '<span class="blocked">Population full</span>' : `<b>${Q.length}/${max}</b> ${Q.length ? '<span class="eta"></span>' : 'in queue'}`}</div><div class="meta"></div></div><div class="queue">${[...Array(max)].map((_, i) => (Q[i] ? `<button data-q="${i}" data-tt="${UNITS[Q[i].type].name}|Tap to cancel it for a full refund" aria-label="Cancel ${UNITS[Q[i].type].name}"><img src="${this.th[Q[i].type]}" alt=""></button>` : '<div></div>')).join('')}</div></header>
      <div class="prod">${this.manyBtn()}<div class="row scr">${this.made(P).map(([u, i]) => `<button class="pq" data-k="${i + 1}" data-t="${u}">${UNITS[u].weapons.some(isArea) ? `<em class="aoe">${icon('burst')}</em>` : ''}<img src="${this.th[u]}" alt=""><span>${SHORT[u] || UNITS[u].name}</span><i>${fmt(UNITS[u].cost)}</i></button>`).join('')}${this.made(P).length < 3 ? this.brief(one) : ''}</div></div>`;
  }
  // What a building may train here, each with its place in the building's own list
  made(P) { return P.map((u, i) => [u, i]).filter(([u]) => this.g.sim.can(this.g.sim.players[0], u)); }
  manyBtn() { return `<button class="many${this.many ? ' max' : ''}" data-x="many" aria-label="Train one or as many as fit" data-tt="How many a tap trains|x1 trains one. Max fills the queue with that unit"><b>x1</b><b>Max</b></button>`; }
  brief(e) { // one short line of figures
    const d = e.def, L = (e.weapons || []).map((w) => `<p><span><b>${w.damage}</b> damage ${w.continuous ? 'a second' : `every <b>${w.reload_sec} s</b>`}</span><span>range <b>${w.range_hex}</b></span><span class="tag${isArea(w) ? ' area' : ''}">${isArea(w) ? icon('burst') + 'Area<i>' + (w.blast_radius_hex ? `${w.blast_radius_hex} hex` : 'cone') + '</i>' : 'Single<i>target</i>'}</span></p>`), n = d.income_per_cycle && e.type !== 'core' ? `Earns <b>${fmt(d.income_per_cycle * 6)}</b> a minute` : PNOTE[e.type]; return `<div class="stats">${L.join('')}${n && !L.length ? `<p>${n}</p>` : ''}<p class="state"></p></div>`;
  }
  uHtml(s, stack) {
    const card = (e, n) => `<button class="uc" data-u="${e.type}" data-id="${n ? 0 : e.id}" data-t="${e.type}"><img src="${this.th[e.type]}" alt="">${n > 1 ? `<em>${n}</em>` : ''}<span class="dom">${icon(DOM_ICON[e.domain])}</span>${!n && e.cargo ? `<div class="cargo">${[...Array(e.def.transport.capacity)].map((_, i) => `<i class="${i < e.cargo.length ? 'f' : ''}"></i>`).join('')}</div>` : ''}<div class="hp"><i></i></div><span>${e.def.name}</span></button>`;
    if (s.length === 1) return `<div class="cards solo">${card(s[0], 0)}</div>${this.stats(s[0])}`; const C = stack ? Object.values(this.group(s)).map((L) => card(L[0], L.length)) : s.map((e) => card(e, 0)); return `<div class="cards${C.length > 6 ? ' grid' : ''}" style="--n:${Math.ceil(C.length / 2)}">${C.join('')}</div>`;
  }
  stats(e) { // the figures worth knowing for one unit or building
    const d = e.def, R = []; for (const w of e.weapons || []) R.push(wStats(w).map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('') + wTag(w)); let note = e.kind === 'u' ? UNOTE[e.type] : NOTE[e.type]; if (d.income_per_cycle) R.push(`<span>Earns <b>${fmt(d.income_per_cycle * 6)}</b> a minute</span>`); if (d.housing_provided && e.type !== 'core') R.push(`<span>Population <b>+${d.housing_provided}</b></span>`); if (!note && e.weapons?.length) note = `Best against ${best(e.weapons[0])}.`; return `<div class="stats">${R.map((r) => `<div>${r}</div>`).join('')}${note ? `<p>${esc(note)}</p>` : ''}</div>`;
  }
  sHtml(s, own) {
    const d = s.def, use = own || (s.type === 'core' && s.team === 0 && this.g.sim.opts.sharedCore), P = s.done && d.produces && use ? d.produces : null, max = this.g.sim.eco.queueLimit(s), pic = `<div class="cards solo${P ? ' opt-pic' : ''}"><button class="uc" data-u="${s.type}" data-id="${s.id}" data-t="${s.type}"><img src="${this.th[s.type]}" alt=""><div class="hp"><i></i></div><span>${d.name}</span></button></div>`; if (!P) return pic + this.stats(s);
    return `${pic}<div class="prod"><div class="row">${this.made(P).map(([u, i]) => `<button class="pq" data-k="${i + 1}" data-t="${u}">${cap(i + 1)}${UNITS[u].weapons.some(isArea) ? `<em class="aoe">${icon('burst')}</em>` : ''}<img src="${this.th[u]}" alt=""><span>${(view.touch && SHORT[u]) || UNITS[u].name}</span><i>${fmt(UNITS[u].cost)}</i></button>`).join('')}${this.made(P).length < 3 ? this.stats(s) : ''}</div><div class="queue"><b>${s.queue.length}/${max}</b>${[...Array(max)].map((_, i) => (s.queue[i] ? `<button data-q="${i}" data-tt="${UNITS[s.queue[i].type].name}|Click to cancel for a full refund" aria-label="Cancel ${UNITS[s.queue[i].type].name}"><img src="${this.th[s.queue[i].type]}" alt=""></button>` : '<div></div>')).join('')}${s.blocked ? '<span class="blocked">Population full<i>. Build a House</i></span>' : s.queue.length ? '<span class="eta"></span>' : view.touch ? '' : '<span class="hint">Hold a number to fill the queue</span>'}</div></div>`;
  }
  score(v) { const s = this.$('#score'); if (v !== undefined) s.hidden = !v; if (s.hidden) return; s.innerHTML = `<p class="facts"><b>${mmss(this.g.sim.time)}</b><span>${esc(this.g.diffLabel)}</span><span>${this.g.sim.opts.fog ? 'Fog of war' : 'No fog'}${this.g.sim.opts.blitz ? ', blitz' : ''}</span></p>` + scoreTable(this.g.sim); }
  destroy() { this.off(); for (const t of [this.tt, this.logT, this.tipT, this.armT, this.hold]) clearTimeout(t); for (const id of [...this.press.keys()]) this.drop(id); this.ab.abort(); this.el.innerHTML = ''; this.float.innerHTML = ''; }
}
export function scoreTable(sim) { return `<table><thead><tr><th>Player</th><th>Kills</th><th>Lost</th><th>Razed</th><th>Earned</th><th>Damage</th><th>Core</th></tr></thead><tbody>${sim.players.filter((p) => !p.absent).map((p) => `<tr class="${p.alive ? '' : 'x'}"><td style="--c:${p.color}"><b>${p.slot}</b> ${p.human ? 'You' : sim.story && !sim.story.bot(p.idx) ? 'Raiders' : esc(p.diff)}</td><td>${p.stats.kills}</td><td>${p.stats.lost}</td><td>${p.stats.razed}</td><td>${fmt(p.stats.earned)}</td><td>${fmt(p.stats.damage)}</td><td>${p.coreless ? '' : p.alive ? (p.team === 0 || !sim.opts.fog || sim.over ? Math.round(p.core.hp / p.core.maxHp * 100) + '%' : 'Standing') : 'Destroyed'}</td></tr>`).join('')}</tbody></table>`; }
export { fmt, mmss, esc };
