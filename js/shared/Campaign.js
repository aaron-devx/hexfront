// Story mode as data: eight chapters of ten missions. Chapter 1 is here, you against one enemy; chapters 2 to 8 are in TeamCampaign.js. It says
// for each mission: what each one unlocks, who is waiting there and what has to be done.
// StoryDirector.js plays a mission on the simulation, Story.js draws the menus, Lessons.js holds the step-by-step teaching.
//   gives    what the player can build and train from this mission on (added to everything before it)
//   base     enemy and allied buildings that already stand: [slot, type, [q, v], 'target'?, side?]; targets are what a 'raze' goal counts
//   guards   units that hold their ground: [slot, type, count, [q, v]]
//   waves    attacks on the player: { at: second, from: [q, v], units, needs: a building that must still stand, say }
//   goals    all of them have to be met. raze: destroy the targets, cores: destroy every red Core, waves: beat every attack, income: coins a minute. Chapters 2 to 8 add king, hold and earn
//   third    the third star: { time } finish within these seconds, or { lost } lose no more than this many buildings
import { TEAM_CHAPTERS } from './TeamCampaign.js';
const slot = 3; // Raske leads the red side in every mission
const FIRST = [
  {
    id: 'landfall', name: 'Landfall', at: [9, 70], coins: 3200, fog: false, gives: ['builder', 'gunner', 'farm', 'training_camp'],
    brief: 'The Red Crown drove us off our islands. Tonight we came back. Raise a camp on this shore, then break the raiders\u2019 outpost in the east.', goal: 'Destroy the raider outpost',
    base: [[slot, 'house', [7, -3], 'target'], [slot, 'house', [8, -4], 'target'], [slot, 'farm', [7, -4.5], 'target']], guards: [[slot, 'gunner', 2, [5, -2]], [slot, 'scout', 1, [6, -4]]],
    waves: [{ at: 210, from: [7, -2], units: { scout: 2 }, needs: 'house', say: 'Two raiders are coming to look at your camp.' }], goals: [{ t: 'raze' }], third: { time: 360 },
  },
  {
    id: 'narrow_pass', name: 'The Narrow Pass', at: [21, 48], coins: 6500, fog: false, gives: ['house', 'gatling_turret', 'wall', 'gate', 'shotgunner'],
    brief: 'They know we are here. Every road to our new home runs through one gap in the rocks. Close it, and hold it.', goal: 'Beat all five attacks',
    base: [[slot, 'training_camp', [8, -6]], [slot, 'house', [9, -4]]], guards: [[slot, 'gunner', 2, [8, -4]]],
    waves: [{ at: 120, from: [7, -4], units: { scout: 3 } }, { at: 185, from: [7, -4], units: { gunner: 4 } }, { at: 255, from: [7, -4], units: { gunner: 4, shotgunner: 2 } }, { at: 325, from: [7, -4], units: { shotgunner: 6, scout: 2 } }, { at: 400, from: [7, -4], units: { gunner: 7, shotgunner: 5 }, say: 'This is everything they have. Hold the gap!' }],
    goals: [{ t: 'waves' }], third: { lost: 2 },
  },
  {
    id: 'harvest_hills', name: 'Harvest Hills', at: [33, 68], coins: 4200, fog: false, gives: ['oil_pump', 'gold_mine', 'scout'],
    brief: 'An army marches on its purse. These hills are full of oil and gold, and nobody has claimed them yet. Get there first.', goal: 'Earn 110,000 coins a minute',
    base: [[slot, 'training_camp', [8, -6.0]], [slot, 'house', [9, -4.5]]], guards: [[slot, 'gunner', 2, [8, -4]], [slot, 'shotgunner', 1, [5, 1.5]]],
    waves: [{ at: 140, from: [7, -4], units: { scout: 3 }, needs: 'training_camp' }, { at: 215, from: [7, -4], units: { gunner: 3, scout: 2 }, needs: 'training_camp' }, { at: 290, from: [7, -4], units: { gunner: 4, shotgunner: 2 }, needs: 'training_camp' }, { at: 365, from: [7, -4], units: { gunner: 5, shotgunner: 3 }, needs: 'training_camp', every: 90 }],
    goals: [{ t: 'income', n: 110000 }], third: { time: 540 },
  },
  {
    id: 'whisper_woods', name: 'Whisper Woods', at: [45, 40], coins: 7000, fog: true, gives: ['radar_tower', 'sniper'],
    brief: 'Red scouts vanish between these trees and nobody sees them leave. Three hideouts are somewhere in the forest. Find them all.', goal: 'Find and destroy three hideouts',
    base: [[slot, 'training_camp', [0, -9], 'target'], [slot, 'training_camp', [9, -5.5], 'target'], [slot, 'training_camp', [8, 4], 'target'], [slot, 'gatling_turret', [8, -4]]], guards: [[slot, 'gunner', 3, [0, -7]], [slot, 'sniper', 1, [1, -8.5]], [slot, 'gunner', 2, [7, -4.5]], [slot, 'shotgunner', 2, [8, -6]], [slot, 'sniper', 2, [9, 3.5]], [slot, 'shotgunner', 3, [6, 3]]],
    waves: [{ at: 150, from: [0, -7], units: { scout: 3 }, needs: 'training_camp' }, { at: 240, from: [7, 3.5], units: { gunner: 4, sniper: 1 }, needs: 'training_camp' }, { at: 330, from: [7, -4.5], units: { shotgunner: 4, sniper: 2 }, needs: 'training_camp', every: 85 }],
    goals: [{ t: 'raze' }], third: { time: 540 },
  },
  {
    id: 'frostfire', name: 'Frostfire Crossing', at: [55, 66], coins: 10000, fog: true, gives: ['rocketeer', 'medic', 'cannon_turret', 'hospital', 'anti_tank_mine'],
    brief: 'You hear them before you see them. Tanks, on the far side of the frozen river. Rifles will not stop them. Rockets will.', goal: 'Beat all six attacks',
    base: [[slot, 'vehicle_factory', [9, -0.5]], [slot, 'training_camp', [8, 2]], [slot, 'house', [10, 2]], [slot, 'cannon_turret', [7, 0.5]]], guards: [[slot, 'light_tank', 1, [8, -1]], [slot, 'gunner', 3, [7, 1.5]]],
    waves: [{ at: 130, from: [5, -5.5], units: { humvee: 1, gunner: 2 } }, { at: 205, from: [5, 4.5], units: { light_tank: 1, gunner: 3 } }, { at: 285, from: [5, -5.5], units: { light_tank: 2, shotgunner: 3 } }, { at: 365, from: [5, 4.5], units: { humvee: 2, light_tank: 1, rocketeer: 2 } }, { at: 450, from: [5, -5.5], units: { light_tank: 3, gunner: 4 } }, { at: 540, from: [5, 4.5], units: { heavy_tank: 2, light_tank: 2, gunner: 4 }, say: 'Heavy armour on the southern bridge. This is the last push!' }],
    goals: [{ t: 'waves' }], third: { lost: 4 },
  },
  {
    id: 'mesa_run', name: 'Mesa Run', at: [66, 42], coins: 12000, fog: true, gives: ['vehicle_factory', 'humvee', 'light_tank'],
    brief: 'Their factory in the canyon builds the tanks that hunt us. Time for engines of our own. Go fast, and do not stop.', goal: 'Destroy the red Core', core: 0.7,
    base: [[slot, 'vehicle_factory', [12, -7]], [slot, 'training_camp', [9, -5.5]], [slot, 'cannon_turret', [8, -4]], [slot, 'gatling_turret', [10, -3]], [slot, 'gold_mine', [4, 6]], [slot, 'house', [12, -5]]], guards: [[slot, 'gunner', 3, [8, -5]], [slot, 'light_tank', 2, [9, -3.5]], [slot, 'rocketeer', 3, [7, -3.5]], [slot, 'humvee', 1, [5, -1.5]], [slot, 'shotgunner', 3, [4, 5]]],
    waves: [{ at: 150, from: [8, -3], units: { humvee: 2 }, needs: 'vehicle_factory' }, { at: 240, from: [8, -3], units: { light_tank: 1, gunner: 3 }, needs: 'vehicle_factory' }, { at: 340, from: [8, -3], units: { light_tank: 2, rocketeer: 2 }, needs: 'vehicle_factory', every: 95 }],
    goals: [{ t: 'cores' }], third: { time: 660 },
  },
  {
    id: 'cinder_keep', name: 'Cinder Keep', at: [77, 66], coins: 16000, fog: true, gives: ['heavy_tank', 'missile_truck', 'missile_defense'],
    brief: 'A fortress on a shelf of black rock, with guns that out-range everything we own. Almost everything. The new trucks shoot further.', goal: 'Destroy the red Core', core: 0.7,
    base: [[slot, 'cannon_turret', [6, -3]], [slot, 'cannon_turret', [6, 4]], [slot, 'gatling_turret', [7, -1.5]], [slot, 'gatling_turret', [7, 2.5]], [slot, 'vehicle_factory', [11, -2.5]], [slot, 'training_camp', [11, 2.5]], [slot, 'house', [12, 0]], [slot, 'cannon_turret', [8, 0]], [slot, 'wall', [5, -4.5], '', 3], [slot, 'wall', [5, 4.5], '', 3]], guards: [[slot, 'heavy_tank', 1, [8, -1]], [slot, 'gunner', 4, [6, 0]], [slot, 'rocketeer', 3, [7, 1.5]], [slot, 'sniper', 2, [6, -4]]],
    waves: [{ at: 170, from: [6, -4], units: { light_tank: 1, gunner: 4 }, needs: 'vehicle_factory' }, { at: 270, from: [6, 5], units: { light_tank: 2, rocketeer: 2 }, needs: 'vehicle_factory' }, { at: 380, from: [6, -4], units: { missile_truck: 1, heavy_tank: 1, gunner: 3 }, needs: 'vehicle_factory', every: 110, say: 'A Missile Truck is with them. It can hit your turrets from far away.' }],
    goals: [{ t: 'cores' }], third: { time: 840 },
  },
  {
    id: 'coral_straits', name: 'Coral Straits', at: [86, 40], coins: 16000, fog: true, gives: ['harbor', 'builder_boat', 'speedboat', 'barge', 'oil_rig', 'naval_mine'],
    brief: 'No bridge leads any further. The Red Crown rules the water, and thinks that keeps it safe. Let us build a harbor.', goal: 'Cross the sea and destroy the red Core', core: 0.55,
    base: [[slot, 'harbor', [7, -5.5]], [slot, 'training_camp', [11, -6.5]], [slot, 'gatling_turret', [10, -3]], [slot, 'house', [12, -5]], [slot, 'cannon_turret', [9, -5.5]]], guards: [[slot, 'gunner', 5, [10, -4]], [slot, 'rocketeer', 3, [9, -3.5]], [slot, 'shotgunner', 2, [11, -5]], [slot, 'speedboat', 2, [5, -3.5]]],
    waves: [{ at: 180, from: [6, -4], units: { speedboat: 2 }, needs: 'harbor' }, { at: 300, from: [6, -4], units: { speedboat: 3 }, needs: 'harbor' }, { at: 420, from: [6, -4], units: { speedboat: 4 }, needs: 'harbor', every: 110 }],
    goals: [{ t: 'cores' }], third: { time: 840 },
  },
  {
    id: 'storm_bay', name: 'Storm Bay', at: [72, 20], coins: 30000, fog: true, gives: ['destroyer', 'submarine', 'helipad', 'light_helicopter', 'air_defense'],
    brief: 'The red fleet waits out the storm in this bay, with helicopters above it. Sink it here, and the way to the capital is open.', goal: 'Destroy the red Core', core: 0.6,
    base: [[slot, 'harbor', [6, -4]], [slot, 'harbor', [5, -7.5]], [slot, 'helipad', [10, -8]], [slot, 'air_defense', [9, -5.5]], [slot, 'cannon_turret', [7, -6.5]], [slot, 'gatling_turret', [8, -5]], [slot, 'training_camp', [10, -6]], [slot, 'house', [11, -6.5]]], guards: [[slot, 'destroyer', 1, [4, -5]], [slot, 'speedboat', 2, [5, -2.5]], [slot, 'gunner', 4, [8, -6]], [slot, 'rocketeer', 3, [8, -4]]],
    waves: [{ at: 200, from: [4, -4], units: { speedboat: 3 }, needs: 'harbor' }, { at: 310, from: [4, -4], units: { destroyer: 1, speedboat: 2 }, needs: 'harbor' }, { at: 420, from: [10, -7], units: { light_helicopter: 1 }, needs: 'helipad', say: 'Helicopter! Rocketeers and Air Defense can reach it.' }, { at: 520, from: [4, -4], units: { destroyer: 1, submarine: 1 }, needs: 'harbor', every: 130 }],
    goals: [{ t: 'cores' }], third: { time: 1020 },
  },
  {
    id: 'red_crown', name: 'The Red Crown', at: [50, 14], coins: 20000, fog: true, gives: [], bots: { 3: 'foe' },
    brief: 'General Raske himself. He builds, trains and thinks like you do, and he knows every trick. Just the two of you now. Finish it.', goal: 'Destroy Raske\u2019s Core',
    base: [], guards: [], waves: [], goals: [{ t: 'cores' }], third: { time: 1500 },
  },
];
export const CHAPTERS = [{ name: 'The Way Home', levels: FIRST }, ...TEAM_CHAPTERS], LEVELS = CHAPTERS.flatMap((c) => c.levels);
CHAPTERS.forEach((c, k) => { c.n = k + 1; c.levels.forEach((L, i) => { L.ch = k + 1; L.n = i + 1; // where a mission stands on its chapter's chart: the first chapter's route, turned over for the others
  if (!L.at) { const [x, y] = FIRST[i].at, f = [(a, b) => [a, 98 - b], (a, b) => [101 - a, 98 - b], (a, b) => [a, b + (i % 2 ? 4 : -3)]][k % 3]; L.at = f(x, y); } }); });
// What the player has by then, and what nobody has yet: units of later chapters stay out of the enemy's hands too
const EXTRA = TEAM_CHAPTERS.flatMap((c) => c.levels.flatMap((L) => L.gives)); LEVELS.forEach((L, i) => { L.k = i + 1; L.all = [...new Set(LEVELS.slice(0, i + 1).flatMap((x) => x.gives))]; L.later = EXTRA.filter((x) => !L.all.includes(x)); });
export const level = (id) => LEVELS.find((L) => L.id === id);
// How the three story difficulties change the numbers of an attack and what an enemy hit is worth
export const STORY_DIFFS = { Easy: { count: 0.65, dmg: 0.5, foe: 'Easy', say: 'Smaller attacks, half the damage' }, Normal: { count: 1, dmg: 0.8, foe: 'Normal', say: 'The way it was meant to be played' }, Hard: { count: 1.4, dmg: 1, foe: 'Hard', say: 'Bigger attacks at full strength' } };
// One line for each thing the first time it appears
export const LEARN = {
  builder: 'Builds and repairs everything. Without one, nothing gets built.', gunner: 'A steady rifle for every fight.', farm: 'Pays 4,200 coins a minute. Goes on hatched fields.', training_camp: 'Trains your soldiers.',
  house: 'Room for five more units.', gatling_turret: 'Mows down soldiers that come close.', wall: 'Closes one side of a hex.', gate: 'A wall that opens for your own team.', shotgunner: 'Tough, and deadly from two hexes away.',
  oil_pump: 'Sits on a field and earns three times as much as a Farm.', gold_mine: 'The best income on land. Needs a gold vein.', scout: 'Fast, cheap and sees far.', radar_tower: 'Sees eight hexes, over trees and mountains.', sniper: 'Hits from six hexes away.',
  rocketeer: 'Breaks tanks, buildings and helicopters.', medic: 'Heals the soldiers around it.', cannon_turret: 'Breaks tanks and trucks. Weak against soldiers.', hospital: 'Heals everyone within three hexes.', anti_tank_mine: 'Hidden. Explodes under the first enemy that steps on it.',
  vehicle_factory: 'Builds everything on wheels and tracks.', humvee: 'Fast, with room for four soldiers.', light_tank: 'Quick armour for the front.', heavy_tank: 'Slow and very hard to stop.', missile_truck: 'Out-ranges every turret. Hits buildings only.', missile_defense: 'Shoots down siege missiles.',
  harbor: 'Builds ships. Goes in shallow water by a beach.', builder_boat: 'Builds Oil Rigs and Naval Mines at sea.', speedboat: 'The fastest thing on water.', barge: 'Carries eight units across the sea.', oil_rig: 'Earns more than anything else. Needs an oil slick.', naval_mine: 'Waits under the water for enemy ships.',
  motorcycle: 'Races across the map, sees far and hunts Builders.', watchtower: 'A sniper with a view. Cheap eyes for a border.', flamethrower: 'Burns soldiers and buildings, very close.', mortar: 'Shells over walls and hills from six hexes away.', forward_base: 'Trains and heals soldiers right at the front.', aa_truck: 'Drives with your army and clears the sky.', missile_cruiser: 'Siege missiles from the sea, eight hexes far.', bomber: 'Flies over a base and drops its bombs on it.', artillery: 'A gun that reaches nine hexes.',
  destroyer: 'Heavy guns against ships, coasts and aircraft.', submarine: 'Hidden torpedoes for ships and harbors.', helipad: 'Builds and repairs helicopters.', light_helicopter: 'Flies over everything with guns and missiles.', air_defense: 'Shoots down helicopters.',
};
