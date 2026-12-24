// The skins pages: the collection (look, try, buy, wear) and the summon gate. The 3D part is Stage.js, the odds and prices are shared/Skins.js.
import { SKINS, TIERS, TIER_LIST, SUMMON, skin, priceOf } from '../shared/Skins.js';
import { UNITS } from '../shared/UnitsRegistry.js';
import { STRUCTURES } from '../shared/StructuresRegistry.js';
import { P, owns, wears, wear, buy, draw } from './Progress.js';
import { icon } from './Icons.js';
import { ctx, show, $, money, purse, repurse, turnable } from './Pages.js';
const what = (s) => (UNITS[s.of] || STRUCTURES[s.of]).name, tint = (s) => `--t:${TIERS[s.tier].color};--t2:${TIERS[s.tier].color2}`, badge = (s) => `<i class="tier" style="${tint(s)}">${TIERS[s.tier].name}</i>`;
let pick = SKINS[0].id, part = 'all', cur = 'gems', stage = null;
const PARTS = [['all', 'All'], ['units', 'Units'], ['buildings', 'Buildings'], ['mine', 'Mine']], shown = () => SKINS.filter((s) => (part === 'units' ? UNITS[s.of] : part === 'buildings' ? STRUCTURES[s.of] : part === 'mine' ? owns(s.id) : true)).sort((a, b) => TIER_LIST.indexOf(a.tier) - TIER_LIST.indexOf(b.tier));
const head = (tab) => `<header><button class="plain back" data-go="home" aria-label="Back">${icon('chevron')}</button><nav class="seg">${[['skins', 'Collection'], ['gate', 'Summon']].map(([k, n]) => `<button type="button" data-go="${k}" class="${k === tab ? 'act' : ''}">${n}</button>`).join('')}</nav>${purse()}</header>`;
const leave = () => { stage = null; ctx.stage(false); ctx.home(); };

// ---- the collection ----
export function skins(id) {
  stage = ctx.stage(true); stage.sum = null; if (id && skin(id)) pick = id; ctx.sheet(() => skins()); const n = SKINS.filter((s) => owns(s.id)).length;
  const signal = show(`<div class="sheet shop">${head('skins')}<div class="look" id="look"></div><div class="rack"><div class="seg parts">${PARTS.map(([k, t]) => `<button type="button" data-go="part" data-k="${k}">${t}</button>`).join('')}<em>${n} of ${SKINS.length}</em></div><div class="body drag" id="rack"></div></div></div>`, (go, b) => {
    if (go === 'home') leave(); else if (go === 'gate') gate(); else if (go === 'part') { part = b.dataset.k; rack(); } else if (go === 'pick') { pick = b.dataset.id; stage.show(pick); look(); mark(); }
    else if (go === 'try') stage.play(); else if (go === 'wear') { wear(pick, !wears(pick)); if (wears(pick)) stage.sk.arrive(stage.sk0, 0, 0, 0, 2.6); look(); mark(); } else if (go === 'buy') { if (!buy(pick)) { ctx.audio.play('error'); return; } wear(pick); ctx.audio.play(`sk_open_${skin(pick).tier}`); stage.sk.last = {}; stage.sk.arrive(stage.sk0, 0, 0, 0, 3); repurse(); look(); mark(); $('.parts em').textContent = `${SKINS.filter((s) => owns(s.id)).length} of ${SKINS.length}`; }
  }); turnable($('#look'), stage, signal); rack(); stage.show(pick); look(); ctx.frameStage($('#look'));
}
function rack() {
  document.querySelectorAll('.parts button').forEach((b) => b.classList.toggle('act', b.dataset.k === part)); const L = shown(), box = $('#rack'); box.scrollTop = 0; box.innerHTML = L.length ? `<div class="grid">${L.map((s) => `<button type="button" class="card" data-go="pick" data-id="${s.id}" style="${tint(s)}" aria-label="${s.name}, ${TIERS[s.tier].name}"><img data-pic="${s.id}" alt=""><b>${s.name}</b><i></i></button>`).join('')}</div>` : '<p class="none">No skins yet. Buy one here or try the summon gate.</p>'; mark(); ctx.skinPics(L.map((s) => s.id));
}
function mark() { document.querySelectorAll('#rack .card').forEach((c) => { const id = c.dataset.id, have = owns(id); c.classList.toggle('act', id === pick); c.classList.toggle('no', !have); c.querySelector('i').innerHTML = wears(id) ? icon('check') : have ? '' : icon('lock'); }); }
function look() {
  const s = skin(pick), [k, n] = priceOf(s), on = wears(pick); $('#look').innerHTML = `<div class="about">${badge(s)}<h1>${s.name}</h1><p class="for">Skin for ${what(s)}</p><p class="say">${s.say}</p></div><div class="acts"><button type="button" class="plain" data-go="try">Try it</button>${owns(pick) ? `<button type="button" class="${on ? 'plain' : 'primary'}" data-go="wear">${on ? 'Take off' : 'Wear'}</button>` : `<button type="button" class="primary buy" data-go="buy"${P[k] < n ? ' disabled' : ''}>${P[k] < n ? 'Not enough' : 'Buy'} ${money(k, n)}</button>`}</div>`;
}
// ---- the summon gate ----
const price = (n) => SUMMON[cur][n > 1 ? 1 : 0], left = (t) => SUMMON.sure[t] - P.dry[t];
export function gate() {
  stage = ctx.stage(true); ctx.sheet(gate); const have = (t) => SKINS.filter((s) => s.tier === t && owns(s.id)).length, of = (t) => SKINS.filter((s) => s.tier === t).length;
  show(`<div class="sheet shop gate">${head('gate')}<div class="odds"><h1>Summon</h1><table>${TIER_LIST.map((t) => `<tr style="--t:${TIERS[t].color}"><td>${TIERS[t].name}</td><td>${Math.round(TIERS[t].rate * 100)}%</td><td>${have(t)} of ${of(t)}</td></tr>`).join('')}</table><p><b>Legendary</b> or better within ${left('legendary')} ${left('legendary') === 1 ? 'summon' : 'summons'}<br><b>Mythic</b> within ${left('mythic')}</p><p class="fine">New skins come first. A double pays coins back.</p></div>
    <div class="pay"><div class="seg"><button type="button" data-go="cur" data-k="gems" class="${cur === 'gems' ? 'act' : ''}">Gems</button><button type="button" data-go="cur" data-k="coins" class="${cur === 'coins' ? 'act' : ''}">Coins</button></div>${[1, 10].map((n) => `<button type="button" class="${n > 1 ? 'primary' : 'plain'}" data-go="pull" data-n="${n}"${P[cur] < price(n) ? ' disabled' : ''}><b>Summon ${n}</b>${money(cur, price(n))}</button>`).join('')}</div></div>`, (go, b) => {
    if (go === 'home') leave(); else if (go === 'skins') skins(); else if (go === 'cur') { cur = b.dataset.k; gate(); } else if (go === 'pull') pull(+b.dataset.n);
  }); stage.rest(); ctx.frameStage(null);
}
function pull(n) {
  const L = draw(n, cur); if (!L) { ctx.audio.play('error'); return; } for (const r of L) if (!r.double && !P.worn[skin(r.id).of]) wear(r.id); // the first skin for something goes straight on
  ctx.sheet(() => results(L)); ctx.frameStage(null);
  const step = () => { const was = stage.sum?.up; if (stage.next()) { if (was) card(null); } else results(L); };
  show(`<div class="sheet shop reveal" data-go="next"><div class="count">${n > 1 ? `<span id="nth">1 of ${n}</span><button type="button" class="plain" data-go="skip">Skip</button>` : ''}</div><div id="got"></div></div>`, (go) => { if (go === 'skip') { stage.sum = null; results(L); } else step(); });
  const card = (r, i = 0) => { const box = $('#got'); if (!box) return; if (!r) { box.innerHTML = ''; return; } const s = skin(r.id); if ($('#nth')) $('#nth').textContent = `${i + 1} of ${n}`; box.innerHTML = `<div class="prize ${s.tier}" style="${tint(s)}">${badge(s)}<h1>${s.name}</h1><p>Skin for ${what(s)}${r.double ? '' : wears(s.id) ? ', worn from now on' : ''}</p>${r.double ? `<p class="dbl">You have it already ${money('coins', r.back, '+')}</p>` : ''}<small>Tap to go on</small></div>`; };
  stage.summon(L, (i, r) => card(r, i));
}
function results(L) {
  ctx.sheet(() => results(L)); const n = L.length, best = [...L].sort((a, b) => TIER_LIST.indexOf(skin(a.id).tier) - TIER_LIST.indexOf(skin(b.id).tier))[0], pics = L.map((r) => { const s = skin(r.id); return `<button type="button" class="card" data-go="see" data-id="${s.id}" style="${tint(s)}"><img data-pic="${s.id}" alt=""><b>${s.name}</b><i>${r.double ? '' : 'New'}</i></button>`; }).join('');
  show(`<div class="sheet shop haul">${head('gate')}<div class="body drag"><div class="grid${n === 1 ? ' one' : ''}">${pics}</div></div><div class="pay"><button type="button" class="plain" data-go="done"><b>Done</b></button><button type="button" class="primary" data-go="pull"${P[cur] < price(n) ? ' disabled' : ''}><b>Summon ${n}</b>${money(cur, price(n))}</button></div></div>`, (go, b) => { if (go === 'home') leave(); else if (go === 'done' || go === 'gate') gate(); else if (go === 'skins') skins(); else if (go === 'see') skins(b.dataset.id); else if (go === 'pull') pull(n); });
  stage.show(best.id); ctx.frameStage(null); ctx.skinPics(L.map((r) => r.id));
}
export const shopFront = () => { const M = SKINS.filter((s) => s.tier === 'mythic'), s = M.find((x) => !owns(x.id)) || M[0]; return { id: s.id, n: SKINS.filter((x) => owns(x.id)).length, of: SKINS.length }; };
