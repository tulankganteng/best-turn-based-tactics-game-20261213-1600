// Sawah Sentinels — data tables: terrain, unit classes, missions, blessings.
// Everything the battle engine and the renderer agree on lives here, so a
// new mission or class is a table row, never new code.

export const COLS = 12;
export const ROWS = 9;

// Terrain legend used by the ASCII mission maps below.
// cost: movement points to enter (99 = impassable for ground units).
// def: damage reduction for a unit standing there. high: high ground.
// wet: counts as water for lightning conduction and the rising tide.
export const TERRAIN = {
  ".": { name: "Bund Path", cost: 1, def: 0, color: "#d9b878", edge: "#b8945a" },
  "~": { name: "Flooded Paddy", cost: 2, def: 1, wet: true, color: "#57b8a2", edge: "#3d9682" },
  "^": { name: "Terrace Step", cost: 2, def: 1, high: true, color: "#8fce62", edge: "#6cab45" },
  "B": { name: "Bamboo Grove", cost: 2, def: 2, cover: true, color: "#4e9e57", edge: "#387544" },
  "=": { name: "Irrigation Channel", cost: 99, def: 0, wet: true, deep: true, color: "#2e7fb8", edge: "#1f6396" },
  "S": { name: "Shrine Stone", cost: 1, def: 1, shrine: true, color: "#e8dcc0", edge: "#c9b98f" },
  "#": { name: "River Rock", cost: 99, def: 0, rock: true, color: "#9aa3a8", edge: "#767f85" },
  "*": { name: "Lotus Pool", cost: 2, def: 1, wet: true, lotus: true, color: "#6fc7b8", edge: "#4da393" },
  "g": { name: "Golden Rice", cost: 1, def: 0, rice: true, color: "#e9c94f", edge: "#cda832" },
};

// Player classes. range is [min, max] in Manhattan tiles for the basic
// attack. abilities reference effect ids implemented in the engine.
export const HEROES = [
  {
    id: "heron", name: "Sari the Heron", role: "Heron Lancer", hp: 26, atk: 8, def: 1,
    move: 5, speed: 9, range: [1, 2], fly: true, color: "#f4f1e6", accent: "#e4572e",
    blurb: "Flies over channels. Spear reaches two tiles; Diving Strike shoves.",
    abilities: [
      { id: "dive", name: "Diving Strike", cd: 2, range: [1, 3], mult: 1.25, push: 1, desc: "Swoop 3 tiles, heavy hit, shove the target back." },
      { id: "gale", name: "Wing Gale", cd: 3, range: [1, 1], aoe: true, mult: 0.7, push: 1, desc: "Gust hits every adjacent foe and pushes them away." },
    ],
  },
  {
    id: "buffalo", name: "Bimo the Buffalo", role: "Bulwark", hp: 44, atk: 7, def: 3,
    move: 4, speed: 4, range: [1, 1], color: "#6b4a35", accent: "#f2c14e",
    blurb: "A walking bund wall. Shoves foes into channels; guards allies.",
    abilities: [
      { id: "charge", name: "Bund Charge", cd: 2, range: [1, 1], mult: 1.2, push: 2, desc: "Horn charge: big hit and a two-tile shove." },
      { id: "guard", name: "Stand Guard", cd: 3, self: true, shield: 10, taunt: true, desc: "Gain 10 shield; nearby foes must target Bimo." },
    ],
  },
  {
    id: "kite", name: "Layang the Kite Archer", role: "Kite Archer", hp: 22, atk: 7, def: 0,
    move: 4, speed: 7, range: [2, 4], color: "#d64550", accent: "#ffd166",
    blurb: "Arrows from a war-kite. High ground stretches her range.",
    abilities: [
      { id: "rain", name: "Arrow Rain", cd: 3, range: [2, 4], aoe: "cross", mult: 0.8, desc: "Volley over a cross of tiles, friend or foe beware." },
      { id: "pin", name: "Pinning Shot", cd: 2, range: [2, 4], mult: 0.9, root: true, desc: "Roots the target in the mud for a round." },
    ],
  },
  {
    id: "farmer", name: "Pak Tani", role: "Sickle Farmer", hp: 32, atk: 8, def: 1,
    move: 5, speed: 6, range: [1, 1], color: "#3e7cb1", accent: "#f4d35e",
    blurb: "Harvests golden rice to mend the squad; sickle hits hard.",
    abilities: [
      { id: "harvest", name: "Golden Harvest", cd: 2, self: true, healAll: 5, desc: "Heal every ally for 5. Better on golden rice (+3)." },
      { id: "sweep", name: "Sickle Sweep", cd: 2, range: [1, 1], aoe: true, mult: 0.85, desc: "A wide swing at every adjacent foe." },
    ],
  },
  {
    id: "eel", name: "Belut the Storm Eel", role: "Stormcaller", hp: 24, atk: 6, def: 0,
    move: 5, speed: 8, range: [1, 3], swim: true, color: "#2a9d8f", accent: "#ffe66d",
    blurb: "Swims channels. Lightning chains through wet tiles and foes.",
    abilities: [
      { id: "chain", name: "Chain Lightning", cd: 2, range: [1, 3], mult: 1.0, chain: 2, desc: "Zaps a foe, then arcs to 2 nearby foes. Wet foes take +3." },
      { id: "surge", name: "Tide Surge", cd: 3, self: true, tide: true, desc: "Raise the tide now: wet foes are stunned by the rush." },
    ],
  },
];

// Enemy kinds. ai: chaser hunts heroes, spitter keeps range, brute shoves,
// boss mixes everything and summons locusts when hurt.
export const FOES = {
  locust: { name: "Locust Raider", hp: 14, atk: 5, def: 0, move: 6, speed: 10, range: [1, 1], fly: true, color: "#a7c957", accent: "#386641", ai: "chaser" },
  husk: { name: "Drought Husk", hp: 24, atk: 7, def: 1, move: 4, speed: 5, range: [1, 1], color: "#c9a86a", accent: "#7f5539", ai: "chaser" },
  crab: { name: "Mud Crab", hp: 30, atk: 6, def: 3, move: 3, speed: 3, range: [1, 1], swim: true, color: "#bc4749", accent: "#6a040f", ai: "brute" },
  snake: { name: "Paddy Snake", hp: 18, atk: 6, def: 0, move: 5, speed: 8, range: [1, 1], swim: true, color: "#588157", accent: "#dad7cd", ai: "chaser", poison: true },
  scarecrow: { name: "Scarecrow Wraith", hp: 20, atk: 6, def: 0, move: 4, speed: 6, range: [2, 3], color: "#8d6e63", accent: "#ef476f", ai: "spitter" },
  boar: { name: "Thicket Boar", hp: 34, atk: 9, def: 1, move: 5, speed: 6, range: [1, 1], color: "#5c4a3a", accent: "#e0aa6e", ai: "brute" },
  dryking: { name: "Kemarau, the Dry King", hp: 78, atk: 11, def: 2, move: 4, speed: 7, range: [1, 2], color: "#b5651d", accent: "#ffd60a", ai: "boss", boss: true },
};

// Six campaign missions. Maps are 12x9 ASCII; H = hero spawn order,
// digits/letters in foes list give kind + tile. Objective kinds:
// rout (defeat all), shrine (keep the shrine standing N rounds),
// boss (defeat the Dry King), gate (a hero ends a turn on S).
export const MISSIONS = [
  {
    name: "1. First Water", objective: "rout", par: 6,
    story: "Locusts ride the dry wind into the lowest paddy. Drive them off before they strip the seedlings.",
    map: [
      "^^..~~..~~..",
      "^..B~~..~~B.",
      "..~~..gg..~~",
      ".~~..gggg.~~",
      "..====~~....",
      ".~~..~~..B..",
      "..~~..~~....",
      "B...~~..~~.B",
      "^^..~~..~~^^",
    ],
    heroes: [[1, 4], [2, 6], [0, 2], [2, 2], [3, 7]],
    foes: [["locust", 9, 2], ["locust", 10, 5], ["husk", 9, 6], ["husk", 8, 3], ["snake", 10, 7]],
  },
  {
    name: "2. The Cracked Bund", objective: "rout", par: 7,
    story: "Mud crabs have wedged the irrigation gate. Shove them into the channel they came from.",
    map: [
      "..~~====~~..",
      ".B~~====~~B.",
      "..~~.==.~~..",
      "^^..~~..^^..",
      "^^.gggg.^^..",
      "..~~.==.~~..",
      ".B~~====~~B.",
      "..~~====~~..",
      "^^..~~..~~^^",
    ],
    heroes: [[1, 4], [2, 3], [0, 5], [2, 5], [1, 7]],
    foes: [["crab", 9, 4], ["crab", 10, 2], ["husk", 9, 6], ["scarecrow", 10, 5], ["locust", 8, 1], ["snake", 9, 7]],
  },
  {
    name: "3. Shrine of Rain", objective: "shrine", rounds: 6, par: 6,
    story: "Hold the rain shrine for six rounds while the village drums call the clouds back.",
    map: [
      "B..~~..~~..B",
      "..~~.^^.~~..",
      ".~~.^^^^.~~.",
      "..~~.SS.~~..",
      ".gg..SS..gg.",
      "..~~....~~..",
      ".~~.B..B.~~.",
      "..~~....~~..",
      "B..~~..~~..B",
    ],
    heroes: [[4, 5], [6, 5], [3, 4], [8, 4], [5, 6]],
    foes: [["husk", 0, 0], ["husk", 11, 0], ["locust", 0, 8], ["locust", 11, 8], ["boar", 5, 0], ["scarecrow", 11, 4], ["snake", 0, 4]],
    waves: [{ round: 3, foes: [["locust", 0, 0], ["locust", 11, 0], ["husk", 5, 8]] }],
  },
  {
    name: "4. Bamboo Ambush", objective: "rout", par: 7,
    story: "Scarecrow wraiths nest in the bamboo. Cover is your friend; so is fire from the terraces.",
    map: [
      "BB..~~..BB..",
      "B.B.~~.B.B..",
      "..B.gg.B....",
      ".~~.gg.~~.B.",
      ".~~....~~...",
      "..B.~~.B..B.",
      "B.B.~~.B.B..",
      "BB..~~..BB..",
      "^^..~~..~~^^",
    ],
    heroes: [[5, 4], [4, 5], [6, 3], [4, 3], [6, 5]],
    foes: [["scarecrow", 1, 1], ["scarecrow", 10, 1], ["scarecrow", 1, 7], ["boar", 9, 4], ["boar", 2, 4], ["snake", 9, 7], ["locust", 10, 5]],
  },
  {
    name: "5. Lotus Crossing", objective: "gate", par: 6,
    story: "Get any sentinel to the far shrine stone to open the floodgate. The lotus pools conduct lightning.",
    map: [
      "..**====**..",
      ".B**====**B.",
      "..**~~**....",
      "^^..~~..^^.S",
      "^^.gggg.^^..",
      "..**~~**....",
      ".B**====**B.",
      "..**====**..",
      "^^..~~..~~^^",
    ],
    heroes: [[1, 4], [2, 3], [0, 5], [2, 5], [1, 7]],
    foes: [["crab", 8, 4], ["snake", 7, 2], ["snake", 7, 6], ["scarecrow", 9, 1], ["boar", 9, 7], ["husk", 8, 5], ["locust", 10, 3]],
  },
  {
    name: "6. Kemarau, the Dry King", objective: "boss", par: 9,
    story: "The Dry King drinks the last channel dry. Raise the tide, chain the lightning, end the drought.",
    map: [
      "^^..~~..~~^^",
      "^.B.~~..B.^.",
      "..~~.gg.~~..",
      ".~~.gggg.~~.",
      "..==.SS.==..",
      ".~~.gggg.~~.",
      "..~~.gg.~~..",
      "^.B.~~..B.^.",
      "^^..~~..~~^^",
    ],
    heroes: [[1, 4], [2, 6], [0, 2], [2, 2], [3, 7]],
    foes: [["dryking", 9, 3], ["husk", 8, 2], ["husk", 8, 6], ["scarecrow", 10, 1], ["scarecrow", 10, 7], ["crab", 7, 4]],
    waves: [{ round: 4, foes: [["locust", 11, 0], ["locust", 11, 8]] }],
  },
];

// Blessings drafted after each campaign victory (pick 1 of 3).
export const BLESSINGS = [
  { id: "rain", name: "Blessing of Rain", desc: "All heroes +6 max HP and heal fully.", icon: "rain" },
  { id: "spear", name: "Blessing of the Spear", desc: "All heroes +1 attack.", icon: "spear" },
  { id: "bund", name: "Blessing of the Bund", desc: "All heroes +1 defence.", icon: "bund" },
  { id: "wind", name: "Blessing of Wind", desc: "All heroes +1 movement.", icon: "wind" },
  { id: "tide", name: "Blessing of Tides", desc: "The tide rises every 2 rounds instead of 3.", icon: "tide" },
  { id: "seed", name: "Blessing of Seedlings", desc: "Golden Harvest heals +4 more.", icon: "seed" },
];

export const TIPS = [
  "Wet foes take +3 from lightning. Flood the paddy, then zap.",
  "Shoving a foe into a deep channel deals 6 splash damage.",
  "High ground: +1 damage and +1 range for ranged attacks.",
  "Bamboo cover cuts incoming damage by 2. Ambush from it.",
  "The tide rises every 3 rounds: wet foes are slowed, dry tiles flood.",
  "Press D to see every tile the enemy threatens next turn.",
  "You may undo a move before attacking. Plan boldly.",
  "Pak Tani harvests best standing on golden rice.",
];
