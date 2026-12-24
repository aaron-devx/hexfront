// Playtest tuning, layered over the original spec numbers in the registries. Edit here; the registries stay as written.
// Aim: soldiers survive about 4-6 seconds under fire instead of dying to one shot, so there is time to react, heal or pull back.
import { UNITS } from './UnitsRegistry.js';
import { STRUCTURES, STRUCTURE_LIST } from './StructuresRegistry.js';
import { ARMOR_MATRIX } from './ArmorMatrix.js';
import { AI_PROFILES } from './AIDifficultyProfiles.js';

// Two turrets, each good at one job. The Cannon Turret breaks vehicles and struggles with soldiers; the Gatling Turret mows down
// soldiers and barely scratches armour. Missile Trucks out-range both, Rocketeers and groups of tanks wear them down.
ARMOR_MATRIX.turret_cannon = { infantry: 0.3, light_vehicle: 1.35, heavy_vehicle: 1.5, structure: 1, naval: 1, air: 0 };
ARMOR_MATRIX.flame = { infantry: 1.35, light_vehicle: 0.55, heavy_vehicle: 0.25, structure: 1.1, naval: 0, air: 0 };
ARMOR_MATRIX.mortar_shell = { infantry: 1, light_vehicle: 0.6, heavy_vehicle: 0.45, structure: 0.8, naval: 0, air: 0 };
ARMOR_MATRIX.howitzer = { infantry: 0.8, light_vehicle: 1, heavy_vehicle: 0.9, structure: 0.7, naval: 0, air: 0 };
ARMOR_MATRIX.bomb = { infantry: 0.9, light_vehicle: 1.1, heavy_vehicle: 1, structure: 1.3, naval: 0.8, air: 0 };
ARMOR_MATRIX.gatling = { infantry: 1.2, light_vehicle: 0.3, heavy_vehicle: 0.12, structure: 0.2, naval: 0.2, air: 0 };
if (!STRUCTURES.gatling_turret) {
  const g = { id: 'gatling_turret', name: 'Gatling Turret', category: 'Defense', cost: 3000, hp: 1600, build_time_sec: 16, max_builders: 3, limit_per_player: 8, placement_rule: 'any_buildable_land_hex', vision_radius_hex: 5, weapon: { type: 'dual_gatling', projectile_class: 'gatling', damage: 26, reload_sec: 0.2, range_hex: 4, targets: ['infantry', 'light_vehicle', 'heavy_vehicle', 'naval'] } };
  STRUCTURES[g.id] = g; STRUCTURE_LIST.splice(STRUCTURE_LIST.findIndex((s) => s.id === 'cannon_turret') + 1, 0, g);
}
STRUCTURES.cannon_turret.weapon.projectile_class = 'turret_cannon'; STRUCTURES.cannon_turret.weapon.targets = ['infantry', 'light_vehicle', 'heavy_vehicle', 'naval'];

// hp, vision, and per weapon [damage, reload seconds, range in hexes]
export const UNIT_TUNING = {
  builder: { hp: 260 },
  scout: { hp: 320, w: [[40, 0.8, 3]] },
  medic: { hp: 400 },
  gunner: { hp: 520, w: [[90, 0.9, 3]] },
  sniper: { hp: 300, vision: 6, w: [[260, 3.2, 6]] },
  rocketeer: { hp: 360, w: [[380, 3.0, 4]] },
  shotgunner: { hp: 720, w: [[170, 1.5, 2]] },
  humvee: { hp: 1200, w: [[40, 0.25, 3]] },
  light_tank: { hp: 1700, vision: 5, w: [[230, 3.0, 4]] },
  heavy_tank: { hp: 3400, vision: 5, w: [[380, 4.0, 4]] },
  missile_truck: { hp: 1200, vision: 6, w: [[800, 13, 7]] },
  builder_boat: { hp: 900 },
  speedboat: { hp: 850, w: [[45, 0.4, 4]] },
  barge: { hp: 1600 },
  destroyer: { hp: 4600, w: [[260, 3.0, 5], [130, 1.2, 5]] },
  submarine: { hp: 2400, vision: 5, w: [[1000, 7.0, 5]] },
  light_helicopter: { hp: 2300, w: [[45, 0.25, 4], [380, 5.0, 4]] },
};
export const STRUCTURE_TUNING = {
  core: { hp: 15000, w: [60, 0, 5], beam: true }, // a laser that is always on; its real damage is in BEAM_HEAT below
  farm: { hp: 700 }, oil_pump: { hp: 1100 }, gold_mine: { hp: 1400 }, oil_rig: { hp: 1700 }, house: { hp: 1000 }, radar_tower: { hp: 1000 },
  training_camp: { hp: 1600 }, vehicle_factory: { hp: 2100 }, harbor: { hp: 2300 }, hospital: { hp: 1400 }, helipad: { hp: 2300 },
  // A wall now covers one side of a hex, and a straight line crosses about two sides per hex, so each piece costs half as much.
  wall: { hp: 1600, cost: 300 }, gate: { hp: 1500, cost: 500 },
  cannon_turret: { hp: 1800, w: [280, 2, 5] }, missile_defense: { hp: 2800 }, air_defense: { hp: 2300 },
};
// The Core's laser heats up on one target and starts cold on the next. Damage a second, one entry for every BEAM_STEP seconds on the same target.
// Soldiers: steady steps. Anything with armour, ships and aircraft: starts higher and doubles.
export const BEAM_STEP = 0.7, BEAM_HEAT = { infantry: [70, 140, 210, 280, 350, 420], other: [250, 500, 1000, 1600] };
export const beamHeat = (armor, t) => { const L = armor === 'infantry' ? BEAM_HEAT.infantry : BEAM_HEAT.other; return L[Math.min(L.length - 1, Math.floor(t / BEAM_STEP))]; };
export const REPAIR_PER_SEC = 60;
// How hard each tier hits the player's team. dmg and core scale the enemy bots only; ally is the brain your allies get on "Automatic";
// allyWave holds back their first push so the player gets to lead.
export const TIERS = {
  Easy: { dmg: 0.5, core: 0.7, coins: 5000, firstWave: 330, waveSize: 4, allyWave: 540, ally: 'Normal', profile: { economy_income_multiplier: 0.5, attack_wave_interval_sec: 170, max_active_military_ratio_of_cap: 0.35 } },
  Normal: { dmg: 0.8, core: 0.85, coins: 3500, firstWave: 210, waveSize: 0, allyWave: 240, ally: 'Normal', profile: { economy_income_multiplier: 0.75, attack_wave_interval_sec: 110, max_active_military_ratio_of_cap: 0.54 } },
  Hard: { dmg: 1, core: 1, coins: 2500, firstWave: 125, waveSize: 0, ally: 'Hard', profile: {} },
  Brutal: { dmg: 1, core: 1, coins: 2500, firstWave: 85, waveSize: 0, ally: 'Brutal', profile: {} },
  Nightmare: { dmg: 1.1, core: 1, coins: 2500, firstWave: 65, waveSize: 0, ally: 'Nightmare', profile: {} },
};
for (const [id, t] of Object.entries(UNIT_TUNING)) { const u = UNITS[id]; u.hp = t.hp; if (t.vision) u.vision_hex = t.vision; (t.w || []).forEach(([d, r, g], i) => Object.assign(u.weapons[i], { damage: d, reload_sec: r, range_hex: g })); }
for (const [id, t] of Object.entries(STRUCTURE_TUNING)) { const s = STRUCTURES[id]; s.hp = t.hp; if (t.cost) s.cost = t.cost; if (t.w) Object.assign(s.weapon, { damage: t.w[0], reload_sec: t.w[1], range_hex: t.w[2] }); if (t.beam) s.weapon.continuous = true; }
UNITS.builder.repair_hp_per_sec = REPAIR_PER_SEC;
// Handicaps belong to the enemy team in a match with a human player. Allies, and bot-only matches, always run the plain profile.
export const profileFor = (diff, foe) => (foe ? { ...AI_PROFILES[diff], ...TIERS[diff].profile } : AI_PROFILES[diff]);
