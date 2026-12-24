// The skins: what they are called, what they cost and how the summon gate deals them out. No drawing in here (client/SkinModels.js does that).
// of: the unit or building it dresses. style: the family of effects and sounds (client/SkinFX.js, SoundBank.js). rate: how high its sounds are.
// pal: dark, middle and light paint. glow: lamps, outline and shots. acc: takes the place of the team colour on big surfaces.
export const TIERS = {
  mythic: { name: 'Mythic', rate: 0.05, gems: 1000, back: 8000, color: '#FF4D6D', color2: '#FFB13D' },
  legendary: { name: 'Legendary', rate: 0.2, gems: 750, back: 4000, color: '#FBBF24', color2: '#FFF1B8' },
  uncommon: { name: 'Uncommon', rate: 0.75, coins: 5000, back: 1500, color: '#34D399', color2: '#A7F3D0' },
};
export const TIER_LIST = Object.keys(TIERS);
export const SUMMON = { gems: [250, 2250], coins: [2500, 22500], sure: { legendary: 10, mythic: 50 } }; // price of one and of ten; after this many summons without one, the next is certain
export const PURSE = 100000; // gems and coins every player starts with

const S = (id, of, name, tier, style, pal, glow, say, more = {}) => ({ id, of, name, tier, style, pal, glow, say, rate: 1, ...more });
export const SKINS = [
  // ---- units: 8 mythic, 10 legendary, 12 uncommon ----
  S('neon_cycle', 'motorcycle', 'Neon Cycle', 'mythic', 'neon', ['#05070D', '#0D1320', '#1B2740'], '#22E6FF', 'A rider of pure light. Leaves a glowing wall of light behind it.', { trail: 'ribbon', face: '#0B101B' }),
  S('storm_wyvern', 'light_helicopter', 'Storm Wyvern', 'mythic', 'storm', ['#10204A', '#2B4C9B', '#8FB6FF'], '#7DF0FF', 'Half machine, half dragon. Lightning follows its rockets.', { acc: '#3E6BD6' }),
  S('magma_titan', 'heavy_tank', 'Magma Titan', 'mythic', 'lava', ['#1A0F0E', '#33211F', '#5A3B34'], '#FF6A1A', 'A walking volcano. The ground glows where its shells land.', { rate: 0.8, acc: '#7A2413' }),
  S('ghost_galleon', 'destroyer', 'Ghost Galleon', 'mythic', 'spirit', ['#16302E', '#2F5D55', '#8FD9C4'], '#5CFFC9', 'It sank three hundred years ago. It did not stop fighting.', { acc: '#3B8576' }),
  S('leviathan', 'submarine', 'Leviathan', 'mythic', 'abyss', ['#071B2E', '#0E3F5C', '#2C89A6'], '#2FF3E0', 'Something very old is awake under the waves.', { rate: 0.75, acc: '#146B80', trail: 'glow' }),
  S('crimson_ronin', 'gunner', 'Crimson Ronin', 'mythic', 'sakura', ['#1B1118', '#6B1426', '#E8D7C3'], '#FF6FA8', 'A masterless warrior. Every shot scatters cherry petals.', { acc: '#8E1B33', trail: 'petals' }),
  S('night_raven', 'sniper', 'Night Raven', 'mythic', 'void', ['#0B0714', '#1F1436', '#4B3785'], '#B06BFF', 'Black wings, violet eyes. One shot, and only feathers remain.', { acc: '#37226B', trail: 'smoke' }),
  S('phoenix', 'bomber', 'Phoenix', 'mythic', 'fire', ['#5C1410', '#C43A16', '#FFC24B'], '#FFD24A', 'Burning wings and bombs of living fire.', { acc: '#E8641B', trail: 'embers' }),
  S('iron_rhino', 'humvee', 'Iron Rhino', 'legendary', 'stone', ['#2B2E33', '#5B6068', '#A3A9B2'], '#FFB36B', 'Thick skin, long horn, no brakes.', { rate: 0.8, acc: '#6F7680' }),
  S('frost_fang', 'light_tank', 'Frost Fang', 'legendary', 'ice', ['#1E3A56', '#7FB4D8', '#EAF7FF'], '#9BE9FF', 'A wolf of ice. Its shells burst into frost.', { acc: '#4C8FC0' }),
  S('festival', 'missile_truck', 'Festival Cart', 'legendary', 'fireworks', ['#4A1030', '#B3246B', '#FFD166'], '#FFD84D', 'Why fire a missile when you can fire a whole festival?', { acc: '#7A2CC4' }),
  S('kraken', 'missile_cruiser', 'Kraken', 'legendary', 'abyss', ['#2A0F33', '#6B2470', '#C86BC0'], '#FF8AF0', 'Eight arms wrapped around one ship.', { acc: '#8C3191' }),
  S('great_white', 'speedboat', 'Great White', 'legendary', 'water', ['#24384A', '#5E7E95', '#F2F7FA'], '#7DE3FF', 'You see the fin first.', { acc: '#4A6B84' }),
  S('dragon_monk', 'flamethrower', 'Dragon Monk', 'legendary', 'bluefire', ['#101B3C', '#C77B1E', '#F3E3B3'], '#4FA8FF', 'He breathes blue fire and never raises his voice.', { acc: '#1D3C8F' }),
  S('oni', 'rocketeer', 'Oni', 'legendary', 'fire', ['#1C1216', '#A3171C', '#F0E2D0'], '#FFB020', 'A red mask, two horns and a very big club of rockets.', { rate: 0.88, acc: '#C2261F' }),
  S('shadow_ninja', 'scout', 'Shadow Ninja', 'legendary', 'void', ['#0A0C12', '#171B27', '#343C55'], '#FF3B5C', 'The enemy saw a shadow. Then the enemy saw nothing.', { rate: 1.3, acc: '#7A1226', trail: 'smoke' }),
  S('seraph', 'medic', 'Seraph', 'legendary', 'holy', ['#B99B4A', '#F2EAD3', '#FFFFFF'], '#FFE27A', 'White wings, a golden halo and warm light for the wounded.', { acc: '#E9C24F', trail: 'glow' }),
  S('alchemist', 'mortar', 'Alchemist', 'legendary', 'toxic', ['#1C2A1C', '#3F5D3A', '#B9C97A'], '#7CFF4F', 'Nobody knows what is in the flasks. It bubbles.', { acc: '#5A2D82' }),
  S('gold_foreman', 'builder', 'Gold Foreman', 'uncommon', 'gold', ['#5B3D0C', '#C4932B', '#FFE08A'], '#FFD84D', 'He builds with style.', { acc: '#8A5A12' }),
  S('gunslinger', 'shotgunner', 'Gunslinger', 'uncommon', 'stone', ['#3A2416', '#7A4E2B', '#D8B27C'], '#FFC46B', 'Fast hands, wide hat.', { acc: '#9B2F24' }),
  S('rubber_duck', 'barge', 'Rubber Duck', 'uncommon', 'bubbles', ['#E07B12', '#FFC928', '#FFF0A0'], '#FFE94D', 'Carries tanks across the sea. Squeaks.', { rate: 1.25, acc: '#FFD84D' }),
  S('pirate_tug', 'builder_boat', 'Pirate Tug', 'uncommon', 'water', ['#2A1B14', '#6A4128', '#D9C49A'], '#FFB13D', 'It builds oil rigs. Legally, this time.', { acc: '#23202A' }),
  S('snow_owl', 'aa_truck', 'Snow Owl', 'uncommon', 'ice', ['#5A6A7D', '#C9D6E3', '#FFFFFF'], '#A5E3FF', 'Watches the sky with two big eyes.', { acc: '#7FA3C2' }),
  S('desert_viper', 'humvee', 'Desert Viper', 'uncommon', 'toxic', ['#5E4320', '#C39A55', '#F0DCA6'], '#B6FF3D', 'Sand-coloured, quick and bad-tempered.', { acc: '#4E7A1F' }),
  S('tiger', 'heavy_tank', 'Tiger', 'uncommon', 'fire', ['#17120E', '#E07A1C', '#FFD9A0'], '#FFC233', 'Orange, striped, and always hungry.', { acc: '#17120E' }),
  S('ladybug', 'light_tank', 'Ladybug', 'uncommon', 'candy', ['#15151A', '#D3202B', '#FF6B6B'], '#FFE9E9', 'Brings luck. Mostly to its driver.', { rate: 1.2, acc: '#15151A' }),
  S('frost_trooper', 'gunner', 'Frost Trooper', 'uncommon', 'ice', ['#4A6076', '#B8CCDD', '#F7FCFF'], '#7FD8FF', 'Warm coat, cold rifle.', { acc: '#3D88C4' }),
  S('hornet', 'motorcycle', 'Hornet', 'uncommon', 'toxic', ['#141414', '#F2B705', '#FFE97A'], '#FFE100', 'Small, loud and it stings.', { rate: 1.35, acc: '#141414' }),
  S('blossom', 'sniper', 'Blossom', 'uncommon', 'sakura', ['#4B3A44', '#D98BA8', '#FFE3EC'], '#FFA6C9', 'Hides in cherry trees.', { acc: '#B24A74' }),
  S('candy_copter', 'light_helicopter', 'Candy Copter', 'uncommon', 'candy', ['#D23C77', '#FF9CC2', '#FFF3F8'], '#8DFFE4', 'Pink, sweet and armed.', { acc: '#54D6C0' }),
  // ---- buildings: 6 mythic, 7 legendary, 7 uncommon ----
  S('red_dragon', 'helipad', 'Red Dragon', 'mythic', 'fire', ['#1C1013', '#7B1218', '#E8B24A'], '#FFB020', 'A dragon sleeps around the landing pad. It wakes when a helicopter takes off.', { rate: 0.8, acc: '#A3171C', idle: 'embers' }),
  S('celestial', 'core', 'Celestial Core', 'mythic', 'holy', ['#26315E', '#C9B06A', '#FFF7E0'], '#FFE27A', 'Golden rings turn around a small star.', { acc: '#3C4C9C', idle: 'stars' }),
  S('twin_serpents', 'gatling_turret', 'Twin Serpents', 'mythic', 'toxic', ['#0E2418', '#1F6B3B', '#9BE36B'], '#9CFF3B', 'Two snakes, one body, four thousand rounds a minute.', { acc: '#2E8F4C', idle: 'drip' }),
  S('magma_forge', 'vehicle_factory', 'Magma Forge', 'mythic', 'lava', ['#1A1110', '#3B2723', '#7A5A4A'], '#FF6A1A', 'Tanks are cast in the heart of a volcano.', { rate: 0.8, acc: '#5A1F14', idle: 'embers' }),
  S('watching_eye', 'radar_tower', 'Watching Eye', 'mythic', 'void', ['#0C0816', '#271A45', '#6A4FB5'], '#C07BFF', 'It never blinks.', { acc: '#3D2A74', idle: 'void' }),
  S('thunder_god', 'artillery', 'Thunder God', 'mythic', 'storm', ['#1B2238', '#46558A', '#E9D48A'], '#8FE8FF', 'The hammer falls nine hexes away.', { rate: 0.75, acc: '#2D3C73', idle: 'sparks' }),
  S('golden_lion', 'cannon_turret', 'Golden Lion', 'legendary', 'gold', ['#5A3A10', '#C98F24', '#FFE39A'], '#FFD24A', 'It roars once every two seconds.', { acc: '#7B1E1E' }),
  S('atlantis', 'harbor', 'Atlantis', 'legendary', 'water', ['#1C4A5E', '#8FC9C6', '#F4FBF6'], '#6FF5FF', 'White columns and blue domes, raised from the sea.', { acc: '#2A86B0', idle: 'bubbles' }),
  S('crystal_shield', 'missile_defense', 'Crystal Shield', 'legendary', 'ice', ['#24305E', '#5C7FD0', '#DCEBFF'], '#8FD8FF', 'Missiles break on it like waves on a rock.', { acc: '#4560B8', idle: 'snow' }),
  S('starfall', 'air_defense', 'Starfall', 'legendary', 'fireworks', ['#1A1440', '#5B3FA8', '#FFD27A'], '#FFE066', 'Shoots stars back into the sky.', { acc: '#41308A', idle: 'stars' }),
  S('dojo', 'training_camp', 'Dojo', 'legendary', 'sakura', ['#2A1A17', '#A5312B', '#F2E6D0'], '#FF9EC4', 'Where soldiers learn patience, and then everything else.', { acc: '#3B2A3F', idle: 'petals' }),
  S('fairy_spring', 'hospital', 'Fairy Spring', 'legendary', 'holy', ['#2E6B57', '#9BDCC0', '#FFFFFF'], '#9CFFD6', 'Giant mushrooms, clear water, quick recovery.', { acc: '#D65C8A', idle: 'stars' }),
  S('dragon_hoard', 'gold_mine', "Dragon's Hoard", 'legendary', 'gold', ['#33261E', '#6A5040', '#F2C14B'], '#FFD84D', 'Do not wake the owner.', { acc: '#7A1F1F', idle: 'glint' }),
  S('pumpkin_patch', 'farm', 'Pumpkin Patch', 'uncommon', 'fire', ['#3A2417', '#8A4B1F', '#F28C1B'], '#FFB13D', 'The harvest smiles back.', { acc: '#4A2C6B' }),
  S('gingerbread', 'house', 'Gingerbread House', 'uncommon', 'candy', ['#6B3A1C', '#B9713A', '#FFF4E6'], '#FF9ECF', 'Please do not eat the walls.', { acc: '#FFF4E6' }),
  S('clockwork', 'oil_pump', 'Clockwork Pump', 'uncommon', 'steam', ['#3A2616', '#9A6A32', '#E8C27C'], '#FFCB6B', 'Brass, gears and a little steam.', { acc: '#7A3E1D', idle: 'steam' }),
  S('arctic_rig', 'oil_rig', 'Arctic Rig', 'uncommon', 'ice', ['#3B5670', '#9FC2DB', '#FFFFFF'], '#9BE9FF', 'Drills through three metres of ice.', { acc: '#D8EEFB', idle: 'snow' }),
  S('obsidian', 'wall', 'Obsidian Wall', 'uncommon', 'lava', ['#0E0C12', '#1D1922', '#3A3442'], '#FF7A2E', 'Black glass with fire inside.', { acc: '#2A1A20' }),
  S('torii', 'gate', 'Torii Gate', 'uncommon', 'sakura', ['#1D1A1C', '#C2301F', '#F2E6D0'], '#FFC2DA', 'Friends walk through. Everyone else bows first.', { acc: '#C2301F' }),
  S('treehouse', 'watchtower', 'Treehouse', 'uncommon', 'leaf', ['#4A3320', '#7A5632', '#8CC152'], '#C6FF6B', 'No adults allowed.', { acc: '#4F8F3A' }),
];
const BY = new Map(SKINS.map((s) => [s.id, s]));
export const skin = (id) => BY.get(id);
export const skinsFor = (of) => SKINS.filter((s) => s.of === of);
export const priceOf = (s) => { const t = TIERS[s.tier]; return t.gems ? ['gems', t.gems] : ['coins', t.coins]; };

// One summon. purse: { skins: {id: 1}, dry: { legendary, mythic } }; dry counts the summons since the last one of that tier.
// Inside a tier the skins you do not have yet come first, so a double only turns up once a tier is complete.
export function summon(purse, rnd = Math.random) {
  const d = purse.dry, r = rnd(); let tier = r < TIERS.mythic.rate ? 'mythic' : r < TIERS.mythic.rate + TIERS.legendary.rate ? 'legendary' : 'uncommon';
  if (d.mythic + 1 >= SUMMON.sure.mythic) tier = 'mythic'; else if (d.legendary + 1 >= SUMMON.sure.legendary && tier === 'uncommon') tier = 'legendary';
  d.mythic = tier === 'mythic' ? 0 : d.mythic + 1; d.legendary = tier === 'uncommon' ? d.legendary + 1 : 0;
  const all = SKINS.filter((s) => s.tier === tier), fresh = all.filter((s) => !purse.skins[s.id]), from = fresh.length ? fresh : all, s = from[Math.floor(rnd() * from.length)] || from[0], double = !fresh.length;
  purse.skins[s.id] = 1; if (double) purse.coins += TIERS[tier].back; return { id: s.id, double, back: double ? TIERS[tier].back : 0 };
}
