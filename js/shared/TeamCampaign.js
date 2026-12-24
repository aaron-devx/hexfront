// Chapters 2 to 8 as data. You never fight alone again: teams of two at first, four against four at the end.
//   land   kind of ground (TeamBoards.js), colours, and anything that shapes it further
//   team   [your side, their side]
//   tier   how clever the enemy is on the story's Normal: 0 Easy to 4 Nightmare. Easy takes one off, Hard adds one
//   goal   cores: every red Core. king: one commander's Core. hold: keep your Core until the time is up. raze: the marked batteries. earn: so many coins in all
//   more   gives (new things), coins, star (seconds for the third star, or buildings you may lose on a hold), fort (their bases start armed), waves, hit and rich (stronger hits, more income), core (thickness of their Cores)
const I = 'temperate_island_3v3', F = 'arctic_volcanic_split', M = 'red_mesa_canyon', C = 'coral_ring', A = 'maple_river';
const WHO = { 1: 'Mara', 2: 'Otto', 6: 'Ines', 3: 'Raske', 4: 'Kolt', 5: 'Sorn', 7: 'Hedda' }, BLUE = [0, 1, 2, 6], RED = [3, 4, 5, 7], POSTS = { artillery: 'Artillery batteries', radar_tower: 'Radar Towers', helipad: 'Helipads', missile_defense: 'Missile Defenses', vehicle_factory: 'Vehicle Factories', watchtower: 'Watchtowers', forward_base: 'Forward Bases', harbor: 'Harbors' };
const AIM = {
  cores: (g, L) => (L.team[1] === 1 ? 'Destroy the red Core' : `Destroy ${['', '', 'both', 'all three', 'all four'][L.team[1]]} red Cores`), king: (g) => `Destroy ${WHO[g.who]}\u2019s Core`, hold: (g) => `Hold out for ${g.time / 60} minutes`,
  raze: (g) => `Destroy the ${['', 'one', 'two', 'three', 'four'][g.n]} marked ${POSTS[g.type]}`, earn: (g) => `Earn ${g.n.toLocaleString('en-US')} coins`,
};
const cores = { t: 'cores' }, king = (who) => ({ t: 'king', who }), hold = (min) => ({ t: 'hold', time: min * 60 }), raze = (type, n) => ({ t: 'raze', type, n }), earn = (k) => ({ t: 'earn', n: k * 1000 });
const strike = (at, every, units, say) => ({ at, every, units, say, front: true }); // attacks that come on top of what the commanders do
const RAW = [
  { name: 'Two Flags', say: [1, 'Mara here. My riders take one side, you take the other. Call me when you want company.'], levels: [
    ['raiders_ford', 'Raiders\u2019 Ford', [2, 1], 0, ['river', I, { seed: 3 }], cores, 'Raske got away over the river. On the far bank a smuggler captain named Mara Voss has a score to settle with him too. Cross the ford together.', { gives: ['motorcycle'], coins: 9000 }],
    ['old_orchards', 'Old Orchards', [2, 2], 0, ['mesa', A, { seed: 5 }], cores, 'Major Kolt, the fastest driver in the Red Crown, camps between the orchards. Whoever holds the hill sees them coming.', { coins: 9000 }],
    ['toll_gate', 'The Toll Gate', [2, 2], 0, ['canyon', M, { seed: 11, lanes: 2 }], king(4), 'Kolt taxes every cart that passes this canyon. Raske is here as well, but today we only want Kolt.', { coins: 9000 }],
    ['signal_hill', 'Signal Hill', [2, 2], 1, ['ridge', I, { seed: 13 }], raze('radar_tower', 3), 'Three radar towers on the ridge report every step we take. Put out their eyes and the road east is ours.', { gives: ['watchtower'], coins: 11000 }],
    ['cold_harbor', 'Cold Water', [2, 2], 1, ['lake', F, { seed: 17 }], cores, 'A lake of ice, an islet of gold, and two commanders who saw it first.', { coins: 10000 }],
    ['night_convoy', 'Night Convoy', [2, 1], 1, ['woods', A, { seed: 19, lanes: 3 }], hold(9), 'Mara\u2019s convoy needs nine minutes to slip through the forest. Everyone who hunts it will find us instead.', { coins: 11000, star: 3, waves: [strike(150, 75, { motorcycle: 2, gunner: 2 }, 'Riders on the forest road!')] }],
    ['ember_fields', 'Ember Fields', [2, 2], 1, ['delta', F, { seed: 23 }], cores, 'Black fields between two rivers. Otto Brandt, an old colonel, sends crates of fuel and a note: \u201cFor their camps. Do not smoke near it.\u201d', { gives: ['flamethrower'], coins: 11000 }],
    ['gold_rush', 'Gold Rush', [2, 2], 1, ['waist', M, { seed: 29, gold: 6 }], earn(800), 'The richest pass in the south. We do not have to win here. We only have to get rich, and stay alive.', { coins: 9000 }],
    ['broken_dam', 'The Broken Dam', [2, 2], 1, ['lakes', I, { seed: 31 }], cores, 'The dam is gone and the valley is two lakes with a hill between them. The hill decides everything.', { coins: 11000 }],
    ['kolts_yard', 'Kolt\u2019s Yard', [2, 2], 1, ['fort', M, { seed: 37 }], cores, 'Kolt\u2019s workshops stand on a shelf of red rock, with Raske right beside them. Break the yard and the south is free.', { coins: 14000, fort: 1 }],
  ] },
  { name: 'Iron Roads', say: [1, 'The iron road runs straight to their factories. Let us follow it.'], levels: [
    ['railhead', 'Railhead', [2, 2], 1, ['maze', M, { seed: 41 }], cores, 'Old railway walls cut this land into rooms. Rifles are useless against a wall. A mortar does not care.', { gives: ['mortar'], coins: 11000 }],
    ['coal_valley', 'Coal Valley', [2, 2], 1, ['canyon', F, { seed: 43, lanes: 3 }], raze('vehicle_factory', 2), 'Two great factories feed the red army. No factories, no tanks.', { coins: 11000 }],
    ['switchyard', 'The Switchyard', [2, 3], 1, ['ridge', A, { seed: 47 }], cores, 'Three of them, two of us. Mara likes those odds. Mara is not always right.', { coins: 15000 }],
    ['long_bridge', 'The Long Bridge', [2, 2], 1, ['river', C, { seed: 53, bridges: 1, wide: 1 }], hold(10), 'One bridge, ten minutes, and an army of refugees behind us. Nobody crosses.', { coins: 12000, star: 4, waves: [strike(180, 80, { light_tank: 1, gunner: 3 }, 'They are rushing the bridge!')] }],
    ['depot_nine', 'Depot Nine', [2, 2], 1, ['mesa', I, { seed: 59 }], cores, 'Everything the Crown stores in the west lies on this hill. Set up a camp at the front, and stay there.', { gives: ['forward_base'], coins: 14000 }],
    ['smoke_signals', 'Smoke Signals', [2, 3], 1, ['woods', I, { seed: 61, lanes: 3 }], king(5), 'Admiral Sorn has come ashore for a meeting. Three camps in the wood, and only his matters.', { coins: 15000 }],
    ['iron_market', 'The Iron Market', [2, 2], 2, ['lakes', M, { seed: 67 }], earn(1000), 'Steel is money. Corner the market, and keep their hands off yours.', { coins: 10000 }],
    ['turntable', 'The Turntable', [2, 2], 2, ['lake', A, { seed: 71 }], cores, 'All tracks meet around the water. They learned from the last battles, so expect them from two sides at once.', { coins: 14000 }],
    ['siege_train', 'The Siege Train', [2, 3], 1, ['delta', I, { seed: 73 }], raze('forward_base', 3), 'Three camps full of soldiers wait for a train that brings the big guns. Be there before it.', { coins: 15000 }],
    ['end_of_line', 'End of the Line', [2, 3], 2, ['fort', A, { seed: 79 }], cores, 'The last station. Raske, Kolt and Sorn behind one long wall of rock. Behind them lies the north, and an old friend.', { coins: 20000, fort: 1 }],
  ] },
  { name: 'The Long Winter', say: [2, 'Otto Brandt. I build walls, I break walls. Tell me which.'], levels: [
    ['white_road', 'The White Road', [3, 3], 1, ['river', F, { seed: 83, bridges: 3 }], cores, 'Colonel Otto Brandt held this road alone for a whole winter. Now there are three of us.', { coins: 12000 }],
    ['frozen_sky', 'Frozen Sky', [3, 3], 1, ['mesa', F, { seed: 89 }], cores, 'Their helicopters own the winter sky. Otto has a truck that disagrees.', { gives: ['aa_truck'], coins: 13000 }],
    ['avalanche', 'Avalanche', [3, 2], 2, ['canyon', F, { seed: 97, lanes: 3 }], hold(10), 'The pass will be blocked by snow in ten minutes. Until then, we are the snow.', { coins: 13000, star: 4, waves: [strike(170, 80, { gunner: 3, light_tank: 1 }), strike(420, 110, { heavy_tank: 1, rocketeer: 3 }, 'Heavy tanks in the pass!')] }],
    ['wolf_pines', 'Wolf Pines', [3, 3], 2, ['woods', F, { seed: 101, lanes: 4 }], cores, 'Four paths through the pines. Whoever watches only three of them loses.', { coins: 13000 }],
    ['ice_quarry', 'The Ice Quarry', [3, 3], 2, ['maze', F, { seed: 103 }], raze('missile_defense', 3), 'They shoot our missiles out of the air. Three batteries, hidden in the quarry. Then the trucks can work again.', { coins: 14000 }],
    ['thin_ice', 'Thin Ice', [3, 3], 2, ['lakes', F, { seed: 107 }], king(3), 'Raske in person, in the middle of the line, with a friend on either side. We have waited a long time for this.', { coins: 14000 }],
    ['winter_market', 'Winter Stores', [3, 3], 2, ['waist', F, { seed: 109, gold: 7 }], earn(1000), 'Winter is won with full stores. Fill ours before spring comes.', { coins: 10000 }],
    ['northern_light', 'Northern Light', [3, 3], 2, ['isles', F, { seed: 113 }], cores, 'Islands of ice, one for each of us, with bridges as narrow as a plank.', { coins: 14000 }],
    ['last_ember', 'The Last Ember', [2, 3], 2, ['ridge', F, { seed: 127 }], cores, 'Otto\u2019s men are lost in the storm. Two of us have to keep the fire going against three.', { coins: 20000 }],
    ['frost_gate', 'The Frost Gate', [3, 3], 2, ['fort', F, { seed: 131 }], cores, 'A gate of black stone at the top of the world. Their guns are waiting. So is the sea behind it.', { coins: 20000, fort: 1 }],
  ] },
  { name: 'Salt and Smoke', say: [1, 'Salt water at last. Watch the horizon, Commander.'], levels: [
    ['first_tide', 'First Tide', [3, 3], 1, ['isles', C, { seed: 137 }], cores, 'Warm water, white sand, and a red flag on every second island.', { coins: 14000 }],
    ['smugglers_run', 'Smugglers\u2019 Run', [2, 2], 1, ['open', C, { seed: 139 }], cores, 'One narrow bridge and a great deal of water. Mara knows these waters. Their destroyers know them better.', { coins: 22000 }],
    ['blockade', 'The Blockade', [2, 2], 1, ['open', I, { seed: 149 }], raze('harbor', 2), 'Two harbors keep the whole coast locked. A ship that shoots over the horizon can unlock it.', { gives: ['missile_cruiser'], coins: 24000 }],
    ['oil_slick', 'Black Tide', [3, 3], 2, ['waist', C, { seed: 151, oil: 7 }], earn(1200), 'The sea is black with oil. Take it, and the war pays for itself.', { coins: 12000 }],
    ['lagoon', 'The Lagoon', [3, 3], 2, ['lake', C, { seed: 157 }], cores, 'A quiet lagoon with gold in the middle. It will not stay quiet.', { coins: 14000 }],
    ['lighthouse', 'The Lighthouse', [3, 2], 2, ['delta', C, { seed: 164 }], hold(11), 'The light must burn for eleven minutes, until our fleet has passed the reef.', { coins: 14000, star: 4, waves: [strike(180, 75, { gunner: 4, humvee: 1 }), strike(480, 90, { heavy_tank: 2, rocketeer: 2 }, 'They want the light out. Everything is coming!')] }],
    ['sorns_fleet', 'Sorn\u2019s Fleet', [3, 3], 2, ['river', C, { seed: 167, bridges: 3 }], king(5), 'Admiral Sorn anchors behind a wide channel. Sink the man and the fleet goes home.', { coins: 16000 }],
    ['reef_war', 'Reef War', [3, 3], 2, ['isles', I, { seed: 173 }], cores, 'Bridge by bridge, island by island. Land troops behind them while they look at the bridges.', { coins: 15000 }],
    ['drowned_city', 'The Drowned City', [2, 3], 2, ['lakes', C, { seed: 180 }], cores, 'Streets under water, towers above it, and one commander too many.', { coins: 22000 }],
    ['admirals_rock', 'Admiral\u2019s Rock', [3, 3], 3, ['fort', C, { seed: 181 }], cores, 'Sorn\u2019s last rock in the ocean. He brought everybody.', { coins: 22000, fort: 1 }],
  ] },
  { name: 'Fire from Above', say: [2, 'I hear engines. Big ones. Keep your guns pointed up.'], levels: [
    ['silent_strip', 'The Silent Strip', [3, 3], 2, ['maze', A, { seed: 191 }], raze('helipad', 3), 'Three helipads behind the old walls. Tonight nothing takes off.', { coins: 18000 }],
    ['iron_rain', 'Iron Rain', [3, 3], 2, ['mesa', M, { seed: 193 }], cores, 'We took their plans for a flying fortress. It carries bombs instead of guns. Now it carries our bombs.', { gives: ['bomber'], coins: 30000 }],
    ['dust_storm', 'Dust Storm', [3, 3], 3, ['canyon', M, { seed: 197, lanes: 3 }], cores, 'Nobody sees far in the dust. They attack from every side at once, so keep something at home.', { coins: 18000 }],
    ['cloud_bridge', 'Cloud Bridge', [3, 4], 2, ['river', A, { seed: 199, bridges: 4 }], cores, 'A fourth red flag. Marshal Hedda Krane, who has never lost a battle. She has never met us either.', { coins: 24000 }],
    ['ash_harvest', 'Ash Harvest', [3, 3], 3, ['ridge', M, { seed: 211, gold: 7 }], earn(1200), 'Everything here burned once, and it is good soil again. Harvest before they set it on fire.', { coins: 14000 }],
    ['the_anvil', 'The Anvil', [3, 3], 3, ['lakes', A, { seed: 223 }], hold(12), 'We are the anvil, the hammer needs twelve minutes. Stay standing.', { coins: 20000, star: 6, waves: [strike(200, 85, { heavy_tank: 1, gunner: 3 }), strike(480, 120, { light_helicopter: 1, humvee: 2 }, 'Helicopters! Look up!')] }],
    ['heddas_wall', 'Hedda\u2019s Wall', [3, 4], 2, ['fort', M, { seed: 227 }], king(7), 'She builds, and what she builds stands. Go around it, over it, or through it. Just get to her.', { coins: 26000, fort: 1 }],
    ['skyfall', 'Skyfall', [4, 4], 2, ['waist', I, { seed: 229 }], cores, 'Commodore Ines Calder steams in with the free fleet. Four against four, on a strip of land that fits two.', { coins: 18000 }],
    ['red_noon', 'Red Noon', [4, 4], 3, ['delta', M, { seed: 233 }], cores, 'The biggest battle of the war so far, at high noon, in the desert.', { coins: 18000 }],
    ['last_wing', 'The Last Wing', [4, 4], 3, ['fort', I, { seed: 239 }], cores, 'Their last airfields stand on the high plain. After today, the sky belongs to nobody.', { coins: 24000, fort: 1 }],
  ] },
  { name: 'Four Banners', say: [6, 'Ines Calder, free fleet. Where there is water, I am there first. Where there is none, I complain.'], levels: [
    ['thunder_road', 'Thunder Road', [4, 4], 3, ['canyon', A, { seed: 241, lanes: 4 }], raze('watchtower', 4), 'Four towers watch the road to the capital. Our new guns shoot further than they can see.', { gives: ['artillery'], coins: 22000 }],
    ['four_rivers', 'Between the Rivers', [4, 4], 3, ['delta', A, { seed: 251 }], cores, 'Two rivers, eight armies. The land in the middle changes hands with every hour.', { coins: 18000 }],
    ['mirror_lake', 'Mirror Lake', [4, 4], 3, ['lake', I, { seed: 257 }], cores, 'The water is as smooth as glass, until the first shell lands in it.', { coins: 18000 }],
    ['iron_forest', 'Iron Forest', [4, 4], 3, ['woods', A, { seed: 263, lanes: 5 }], king(4), 'Kolt again, and faster than ever. Five paths, and at the end of one of them the Major.', { coins: 18000 }],
    ['the_ring', 'Broken Islands', [4, 4], 3, ['isles', M, { seed: 269 }], cores, 'One island each, and the long one in the middle for whoever is brave enough.', { coins: 18000 }],
    ['war_chest', 'The War Chest', [4, 4], 3, ['mesa', C, { seed: 271, gold: 8 }], earn(1300), 'The last battle will cost more than all others together. Fill the chest.', { coins: 14000 }],
    ['stand_together', 'Stand Together', [4, 4], 3, ['ridge', I, { seed: 277 }], hold(13), 'All four of them, all at once, for thirteen minutes. Nobody leaves the line.', { coins: 24000, star: 8, waves: [strike(200, 80, { heavy_tank: 2, rocketeer: 2 }), strike(500, 110, { missile_truck: 1, heavy_tank: 2, gunner: 3 }, 'Siege trucks among them. Get those first!')] }],
    ['burning_coast', 'The Burning Coast', [3, 4], 3, ['waist', C, { seed: 281 }], cores, 'Ines is cut off at sea. Three of us on the beach, four of them behind it.', { coins: 28000 }],
    ['old_guard', 'The Old Guard', [4, 4], 3, ['maze', I, { seed: 283 }], king(7), 'Marshal Krane and her old guard behind the last inner wall. She has saved her best for today.', { coins: 22000, fort: 1 }],
    ['gates_of_crown', 'Gates of the Crown', [4, 4], 3, ['fort', A, { seed: 293 }], cores, 'Behind this wall lies the capital. They know it. They will not take one step back.', { coins: 26000, fort: 2 }],
  ] },
  { name: 'The Nightmare Crown', say: [1, 'This is it. No jokes today. Stay close, Commander.'], levels: [
    ['nightfall', 'Nightfall', [4, 4], 4, ['river', F, { seed: 307, bridges: 4 }], cores, 'The capital district. They fight for their own streets now, and they no longer make mistakes.', { coins: 26000 }],
    ['blood_moon', 'Blood Moon', [4, 4], 4, ['canyon', M, { seed: 311, lanes: 4 }], cores, 'Under a red moon they come from four sides before your first tank is ready. Build guns first.', { coins: 26000 }],
    ['no_sleep', 'No Sleep', [4, 4], 4, ['lakes', A, { seed: 313 }], hold(12), 'Twelve minutes without a pause. Not one second of it will be quiet.', { coins: 32000, star: 10, waves: [strike(170, 70, { heavy_tank: 1, rocketeer: 3 }), strike(420, 90, { light_helicopter: 1, heavy_tank: 2 })] }],
    ['devils_teeth', 'Devil\u2019s Teeth', [4, 4], 4, ['maze', F, { seed: 317 }], raze('artillery', 4), 'Four batteries pound every road in the city. They out-range everything but courage.', { coins: 32000, fort: 1 }],
    ['the_hunt', 'The Hunt', [4, 4], 4, ['woods', I, { seed: 331, lanes: 5 }], king(3), 'Raske runs for the last time. The other three will do anything to stop you.', { coins: 28000, fort: 1 }],
    ['black_gold', 'Black Gold', [4, 4], 4, ['waist', F, { seed: 337, gold: 8 }], earn(1500), 'They burn what they cannot hold. Get rich in the middle of a nightmare.', { coins: 22000 }],
    ['sea_of_fire', 'Sea of Fire', [4, 4], 4, ['isles', C, { seed: 347 }], cores, 'The harbor quarter. The bridges burn, the water burns, and Sorn is laughing.', { coins: 28000 }],
    ['outnumbered', 'Outnumbered', [3, 4], 4, ['mesa', F, { seed: 349 }], cores, 'Ines holds the sea gate. The square before the palace is yours, and all four of them are in it.', { coins: 38000 }],
    ['palace_walls', 'The Palace Walls', [4, 4], 4, ['fort', F, { seed: 353 }], cores, 'High walls, hot guns, and four commanders with nowhere left to go.', { coins: 36000, fort: 2, rich: 1.1 }],
    ['nightmare_crown', 'The Nightmare Crown', [4, 4], 4, ['delta', F, { seed: 359 }], cores, 'The last Cores of the Red Crown burn hotter than any before. They earn more, hit harder and never rest. End the war.', { coins: 40000, fort: 2, rich: 1.2, hit: 1.2, core: 1, waves: [strike(300, 120, { heavy_tank: 2, rocketeer: 3 }, 'The palace guard joins the battle!')] }],
  ] },
];
const CORE = [0.55, 0.6, 0.65, 0.65, 0.7, 0.75, 0.85]; // how thick the red Cores are, chapter by chapter
const star = { cores: 1500, king: 1200, raze: 900, earn: 780 };
export const TEAM_CHAPTERS = RAW.map((c, k) => ({ name: c.name, levels: c.levels.map(([id, name, team, tier, land, goal, brief, o], i) => {
  const L = { id, name, team, tier, land, brief, goals: [goal], gives: o.gives || [], coins: o.coins, fog: true, base: [], guards: [], waves: o.waves || [], fort: o.fort || 0, core: o.core || CORE[k], rich: o.rich, hit: o.hit || (tier === 4 ? 1.12 : 1), look: land[1] };
  L.goal = AIM[goal.t](goal, L); L.third = goal.t === 'hold' ? { lost: o.star } : { time: o.star || star[goal.t] + (tier >= 3 ? 300 : 0) + team[1] * 60 }; if (!i) L.talk = c.say;
  L.bots = Object.fromEntries([...BLUE.slice(1, team[0]).map((s) => [s, 'ally']), ...RED.slice(0, team[1]).map((s) => [s, 'foe'])]); return L;
}) }));
