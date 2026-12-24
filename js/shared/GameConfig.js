// Tunables taken from the design spec (economy_and_core_rules, simulation, visual direction).
export const CFG = {
  tickHz: 20, snapshotHz: 10, interpDelay: 0.1,
  startingCoins: 2500, incomeInterval: 10,
  blitz: { income: 2, build: 2, production: 2 },
  bountyStructure: 0.40, bountyUnit: 0.20, sellRefund: 0.50,
  burn: { threshold: 0.30, dps: 7 },
  pop: { core: 10, house: 5, max: 40, crowd: 30 },
  placeRange: 4, builderStack: 0.65,
  peaceTimer: 0, combatAlertSec: 6, coreMaxQueue: 5,
  helipadHealSec: 20, minChainDelay: 0.12,
  levelY: { '-1': -1.8, '-0.5': -1.2, '0': 0, '0.5': 1.75, '1': 3.5, '2': 7 },
  airAltitude: 9.5,
  gate: { open: 0.9, close: 0.8 }, // seconds to swing
};
export const SLOTS = [
  { slot: 'You', team: 0, color: '#2E86FF', role: 'human', human: true, full: 'You' },
  { slot: 'Mara', team: 0, color: '#38BDF8', role: 'skirmish_harass', full: 'Captain Mara Voss' },
  { slot: 'Otto', team: 0, color: '#6366F1', role: 'siege_anchor', full: 'Colonel Otto Brandt' },
  { slot: 'Raske', team: 1, color: '#EF4444', role: 'economy_air', full: 'General Viktor Raske' },
  { slot: 'Kolt', team: 1, color: '#F97316', role: 'skirmish_harass', full: 'Major Nadia Kolt' },
  { slot: 'Sorn', team: 1, color: '#DC2626', role: 'siege_naval', full: 'Admiral Edvin Sorn' },
];
// Story missions go up to four against four: two more commanders behind the first six, so every saved setting keeps its place
export const STORY_SLOTS = [...SLOTS,
  { slot: 'Ines', team: 0, color: '#2DD4BF', role: 'siege_naval', full: 'Commodore Ines Calder' },
  { slot: 'Hedda', team: 1, color: '#E879A6', role: 'siege_anchor', full: 'Marshal Hedda Krane' },
];
export const coreOf = (p) => (p.idx === 0 ? 'your Core' : `${p.slot}'s Core`);
export const ROLES = {
  economy_air: 'Economy / air', skirmish_harass: 'Skirmish', siege_anchor: 'Siege anchor', siege_naval: 'Naval siege',
};
export const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, RAMP: 4, MOUNTAIN: 5, FOREST: 6, BUSH: 7, FARM: 8, GOLD: 9, OIL: 10, BRIDGE: 11 };
export const TNAME = ['Deep water', 'Shallow water', 'Beach', 'Grassland', 'Ramp', 'Mountain', 'Forest', 'Bush', 'Farmland', 'Gold vein', 'Sea oil', 'Bridge'];
export const LAND = 1, NAVAL = 2, AIR = 4;
export const PASS = [6, 6, 5, 5, 5, 4, 4, 5, 5, 5, 6, 7];
export const DOMAIN_MASK = { infantry: LAND, land_vehicle: LAND, naval: NAVAL, air: AIR };
// Playable maps. The id is what a match option calls `palette`.
export const MAPS = {
  temperate_island_3v3: { name: 'Temperate island', blurb: 'Two bridges, open water between the islands.' },
  arctic_volcanic_split: { name: 'Arctic / volcanic split', blurb: 'The same island, half ice and half lava.' },
  red_mesa_canyon: { name: 'Red Mesa Canyon', blurb: 'All land. Three lanes between high mesas, with an oasis in the middle.' },
  coral_ring: { name: 'Coral Ring', blurb: 'Small islands, short bridges and a ring reef. Ships matter here.' },
  maple_river: { name: 'Maple River', blurb: 'One winding river, three crossings and narrow passes through the forest.' },
};
export const PALETTES = {
  temperate_island_3v3: {
    name: 'Temperate island',
    grass1: '#6AB04C', grass2: '#5EA342', highland: '#4E9236', farmBase: '#76A844', farmGroove: '#4E782C',
    sand: '#F0D39A', shallow: '#3B9AE1', deep: '#1D5F9C', cliff: '#4C5663', goldBase: '#666A70', goldVein: '#FACC15',
    oil: '#1E2228', treeDark: '#2E6F2D', treeLight: '#68A938', trunk: '#6D4C41', bush: '#4D8B2A',
    rock: '#7C8593', fogTint: '#1E293B', deck: '#9BA3AE', curb: '#64748B',
  },
  arctic_volcanic_split: {
    name: 'Arctic / volcanic split',
    grass1: '#DCEAF5', grass2: '#C5DAEA', highland: '#92B4D0', farmBase: '#B9CBB0', farmGroove: '#7D9A78',
    sand: '#C5DAEA', shallow: '#6FA6D0', deep: '#4B86B4', cliff: '#5B7288', goldBase: '#666A70', goldVein: '#FACC15',
    oil: '#1E2228', treeDark: '#3E6E6A', treeLight: '#E8F2FA', trunk: '#5B463C', bush: '#8FB3C4',
    rock: '#92B4D0', fogTint: '#94A3B8', deck: '#9BA3AE', curb: '#64748B',
    // Eastern (volcanic) half
    east: { grass1: '#4C453E', grass2: '#383431', highland: '#5A4A40', farmBase: '#5C4F3A', farmGroove: '#3A3226', sand: '#5E564C', cliff: '#2B2725',
      rock: '#383431', treeDark: '#9A3412', treeLight: '#EA580C', trunk: '#3B2A22', bush: '#B4541A', goldBase: '#4A4643', lava: '#FF5722' },
  },
  // `tree`: pine (default), cactus, palm or maple. `outside`: what surrounds the board when it is not sea.
  red_mesa_canyon: {
    name: 'Red Mesa Canyon', tree: 'cactus', outside: '#CF9358',
    grass1: '#E3AE6E', grass2: '#D9A160', highland: '#D0753F', farmBase: '#A9A94A', farmGroove: '#7A6A33',
    sand: '#F3DDAA', sandSide: '#D6B277', shallow: '#38C2B0', deep: '#13868C', cliff: '#A14F2E', goldBase: '#7C5B47', goldVein: '#FFD21E',
    oil: '#1E2228', treeDark: '#2F7A45', treeLight: '#5FAE5A', trunk: '#8A5A3A', bush: '#A7A548',
    rock: '#BF6238', fogTint: '#33241C', deck: '#C9A27A', curb: '#8C5A3C',
  },
  coral_ring: {
    name: 'Coral Ring', tree: 'palm',
    grass1: '#93D455', grass2: '#82C748', highland: '#62AE3E', farmBase: '#8DB84A', farmGroove: '#5E8430',
    sand: '#FFF0CB', sandSide: '#E3CB95', shallow: '#5BE3DA', deep: '#159CC4', cliff: '#9A8A74', goldBase: '#7B7468', goldVein: '#FFD21E',
    oil: '#1E2228', treeDark: '#1E9A56', treeLight: '#7FE068', trunk: '#A9794B', bush: '#E0608F',
    rock: '#B5A892', fogTint: '#12303F', deck: '#C49A6C', curb: '#8A6242',
  },
  maple_river: {
    name: 'Maple River', tree: 'maple',
    grass1: '#A3AF5C', grass2: '#95A34F', highland: '#768340', farmBase: '#C9A048', farmGroove: '#8B6A2B',
    sand: '#DCCB9C', sandSide: '#B79E6B', shallow: '#5FA3AE', deep: '#2B6277', cliff: '#5A4B40', goldBase: '#666A70', goldVein: '#FACC15',
    oil: '#1E2228', treeDark: '#B02A1C', treeLight: '#F5B62E', trunk: '#4E3526', bush: '#6F7A2E',
    rock: '#8A8178', fogTint: '#221C24', deck: '#A98A66', curb: '#6B4E37',
  },
};
