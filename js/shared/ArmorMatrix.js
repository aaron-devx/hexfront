// Generated from the design spec: damage multiplier by [projectile_class][armor_class]
export const ARMOR_CLASSES = ["infantry","light_vehicle","heavy_vehicle","structure","naval","air"];
export const ARMOR_MATRIX = {
  small_arms_rifle: {infantry: 1, light_vehicle: 0.45, heavy_vehicle: 0.25, structure: 0.3, naval: 0.2, air: 0.35},
  shotgun_cone: {infantry: 1.25, light_vehicle: 0.35, heavy_vehicle: 0.15, structure: 0.2, naval: 0.15, air: 0},
  sniper_high_caliber: {infantry: 1.5, light_vehicle: 0.35, heavy_vehicle: 0.18, structure: 0.2, naval: 0.2, air: 0.3},
  rocket_at_aa: {infantry: 0.7, light_vehicle: 1.25, heavy_vehicle: 1.15, structure: 0.85, naval: 0.8, air: 1.35},
  hmg_humvee: {infantry: 1, light_vehicle: 1.4, heavy_vehicle: 1.4, structure: 1.45, naval: 0.7, air: 0.8},
  tank_cannon: {infantry: 0.85, light_vehicle: 1.15, heavy_vehicle: 1.1, structure: 1.15, naval: 0.85, air: 0},
  siege_missile: {infantry: 0.9, light_vehicle: 1, heavy_vehicle: 1, structure: 1.25, naval: 0.8, air: 0},
  naval_cannon: {infantry: 1, light_vehicle: 1, heavy_vehicle: 1, structure: 1.1, naval: 1.1, air: 0},
  aa_flak_or_sam: {infantry: 0, light_vehicle: 0, heavy_vehicle: 0, structure: 0, naval: 0, air: 1},
  destroyer_flak: {infantry: 0, light_vehicle: 0, heavy_vehicle: 0, structure: 0, naval: 0, air: 0.7},
  torpedo: {infantry: 0, light_vehicle: 0, heavy_vehicle: 0, structure: 0.9, naval: 1.35, air: 0},
  core_beam: {infantry: 1.6, light_vehicle: 1, heavy_vehicle: 0.9, structure: 1, naval: 0.9, air: 0.85},
  heli_missile: {infantry: 1, light_vehicle: 1.2, heavy_vehicle: 1.1, structure: 1.5, naval: 0.9, air: 0.65},
  mine_blast: {infantry: 1.2, light_vehicle: 1.3, heavy_vehicle: 1.1, structure: 0.75, naval: 1.2, air: 0}
};
export const armorMult = (projectileClass, armorClass) => ARMOR_MATRIX[projectileClass]?.[armorClass] ?? 1;
