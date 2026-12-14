// Sawah Sentinels — Tides of the Terraces.
// An original turn-based tactics game: five sentinels (heron, buffalo,
// kite archer, farmer, storm eel) defend flooded rice terraces from the
// drought. Grid movement with terrain costs, initiative turn order,
// forecast combat, shoves into channels, lightning that chains through
// wet tiles, and a tide that rises and floods the map as rounds pass.
// Campaign (6 missions + blessing drafts), Skirmish, Daily Seed, Endless.
// Mouse + keyboard, seeded runs (?seed=), screenshot staging (?shot=).
import { COLS, ROWS, TERRAIN, HEROES, FOES, MISSIONS, BLESSINGS, TIPS } from "./data.js";
import { sfx, startMusic, unlockAudio } from "./audio.js";

const W = 1280, H = 720;
const OX = 28, OY = 104, TILE = 62;
const PANEL_X = 796, PANEL_W = 456;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
let rngState = (parseInt(params.get("seed") || "13", 10) >>> 0) || 13;
function rng() { // mulberry32, seeded so runs and screenshots reproduce
  rngState |= 0; rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + "," + y;
const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const tileCenter = (x, y) => [OX + x * TILE + TILE / 2, OY + y * TILE + TILE / 2];

const G = {
  screen: "title", // title | campaign | battle | victory | defeat | help
  mode: "campaign", mission: 0, round: 1, tideEvery: 3, tideLevel: 0,
  map: [], units: [], queue: [], qIndex: 0, active: null,
  selected: null, hover: null, cursor: { x: 1, y: 4 },
  phase: "move", ability: null, reachable: new Map(), movedFrom: null,
  showDanger: false, log: [], floaters: [], particles: [], buttons: [],
  banner: "", bannerUntil: 0, busy: false, shake: 0, time: 0,
  objective: "rout", shrineHp: 40, shrineMax: 40, surviveRounds: 6,
  blessings: [], stars: {}, unlocked: 0, score: 0, kills: 0,
  rewardChoices: [], lastResult: null, tip: TIPS[0], seedLabel: "", frozen: false,
  heroBonus: { hp: 0, atk: 0, def: 0, move: 0, harvest: 0 },
};
try {
  const saved = JSON.parse(localStorage.getItem("sawah-sentinels") || "{}");
  G.unlocked = saved.unlocked || 0; G.stars = saved.stars || {};
} catch (e) { /* private mode: progress simply does not persist */ }
function saveProgress() {
  try { localStorage.setItem("sawah-sentinels", JSON.stringify({ unlocked: G.unlocked, stars: G.stars })); } catch (e) {}
}
function log(msg) { G.log.push(msg); if (G.log.length > 40) G.log.shift(); }
function banner(msg) { G.banner = msg; G.bannerUntil = G.time + 2600; }

// ---------- setup ----------
let unitSeq = 0;
function makeUnit(def, side, x, y, kind) {
  const bonus = side === "hero" ? G.heroBonus : { hp: 0, atk: 0, def: 0, move: 0 };
  return {
    uid: ++unitSeq, kind: kind || def.id, side, x, y,
    name: def.name, role: def.role || def.name,
    maxHp: def.hp + bonus.hp, hp: def.hp + bonus.hp,
    atk: def.atk + bonus.atk, def: def.def + bonus.def,
    move: def.move + bonus.move, speed: def.speed, range: def.range,
    fly: !!def.fly, swim: !!def.swim, color: def.color, accent: def.accent,
    blurb: def.blurb || "", abilities: def.abilities || [], cds: {},
    ai: def.ai || "", boss: !!def.boss, poison: !!def.poison,
    shield: 0, rooted: 0, stunned: 0, poisoned: 0, slowed: 0, taunt: 0,
    alive: true, acted: false, flash: 0, bobSeed: rng() * 6.28,
  };
}
function setupBattle(mapRows, heroSpawns, foeList, opts) {
  G.map = mapRows.map((row) => row.split(""));
  G.units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = heroSpawns[i % heroSpawns.length];
    G.units.push(makeUnit(h, "hero", x, y));
  });
  foeList.forEach(([kind, x, y]) => G.units.push(makeUnit(FOES[kind], "foe", x, y, kind)));
  G.round = 1; G.tideLevel = 0; G.kills = 0; G.log = []; G.floaters = [];
  G.particles = []; G.objective = opts.objective; G.surviveRounds = opts.rounds || 6;
  G.shrineHp = G.shrineMax = 40; G.waves = opts.waves || [];
  G.screen = "battle"; G.busy = false; G.showDanger = false;
  log(opts.story || "Defend the terraces!");
  buildQueue();
  startTurn();
}
function startMission(i) {
  G.mode = "campaign"; G.mission = i;
  const m = MISSIONS[i];
  setupBattle(m.map, m.heroes, m.foes, m);
  banner(m.name);
}
function randomMap() {
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    let row = "";
    for (let x = 0; x < COLS; x++) {
      const r = rng();
      if (x < 3) row += r < 0.5 ? "." : r < 0.8 ? "~" : "g";
      else if (r < 0.34) row += "~";
      else if (r < 0.48) row += ".";
      else if (r < 0.60) row += "^";
      else if (r < 0.72) row += "B";
      else if (r < 0.82) row += "g";
      else if (r < 0.90) row += "*";
      else if (r < 0.96) row += "=";
      else row += "#";
    }
    rows.push(row);
  }
  return rows;
}
function startSkirmish(label, foeCount, endless) {
  G.mode = endless ? "endless" : "skirmish"; G.seedLabel = label; G.score = 0;
  const kinds = ["locust", "husk", "crab", "snake", "scarecrow", "boar"];
  const foes = [];
  const used = new Set();
  for (let i = 0; i < foeCount; i++) {
    let x, y, tries = 0;
    do { x = ri(7, 11); y = ri(0, 8); tries++; } while (used.has(key(x, y)) && tries < 30);
    used.add(key(x, y));
    foes.push([pick(kinds), x, y]);
  }
  setupBattle(randomMap(), [[1, 4], [2, 6], [0, 2], [2, 2], [3, 7]], foes,
    { objective: endless ? "endless" : "rout", story: label + " — rout the drought raiders!" });
  banner(label);
}

// ---------- board queries ----------
const terrainAt = (x, y) => TERRAIN[G.map[y][x]];
const unitAt = (x, y) => G.units.find((u) => u.alive && u.x === x && u.y === y);
const heroes = () => G.units.filter((u) => u.alive && u.side === "hero");
const foes = () => G.units.filter((u) => u.alive && u.side === "foe");
function passable(u, x, y) {
  if (!inBounds(x, y)) return false;
  const t = terrainAt(x, y);
  if (t.rock) return false;
  if (t.deep && !u.fly && !u.swim) return false;
  const occ = unitAt(x, y);
  return !occ || occ === u;
}
function moveCost(u, x, y) {
  if (u.fly) return 1;
  const t = terrainAt(x, y);
  if (u.swim && t.wet) return 1;
  return t.cost;
}
// Dijkstra over movement points; returns Map key -> {cost, px, py}
function reachableTiles(u) {
  const budget = Math.max(0, u.move - (u.slowed > 0 ? 2 : 0) - (u.rooted > 0 ? 99 : 0));
  const seen = new Map([[key(u.x, u.y), { cost: 0, px: -1, py: -1 }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!passable(u, nx, ny)) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue; // cannot pass through foes
      const cost = cur.cost + moveCost(u, nx, ny);
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!seen.has(k) || cost < seen.get(k).cost) {
        seen.set(k, { cost, px: cur.x, py: cur.y });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // ending on an ally's tile is not allowed
  for (const [k] of [...seen]) {
    const [x, y] = k.split(",").map(Number);
    const occ = unitAt(x, y);
    if (occ && occ !== u) seen.delete(k);
  }
  return seen;
}
function pathTo(u, tx, ty) {
  const reach = reachableTiles(u);
  if (!reach.has(key(tx, ty))) return null;
  const path = [];
  let x = tx, y = ty;
  while (x !== -1) {
    path.unshift({ x, y });
    const node = reach.get(key(x, y));
    x = node.px; y = node.py;
  }
  return path;
}
function rangeOf(u) {
  const t = terrainAt(u.x, u.y);
  const bonus = t.high && u.range[1] > 1 ? 1 : 0;
  return [u.range[0], u.range[1] + bonus];
}
function threatenedTiles() {
  const set = new Set();
  for (const f of foes()) {
    const reach = reachableTiles(f);
    const [rMin, rMax] = f.range;
    for (const [k] of reach) {
      const [x, y] = k.split(",").map(Number);
      for (let dx = -rMax; dx <= rMax; dx++)
        for (let dy = -rMax; dy <= rMax; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d >= rMin && d <= rMax && inBounds(x + dx, y + dy)) set.add(key(x + dx, y + dy));
        }
    }
  }
  return set;
}

// ---------- combat ----------
function forecast(att, def, ability) {
  const mult = ability ? ability.mult || 1 : 1;
  const attT = terrainAt(att.x, att.y), defT = terrainAt(def.x, def.y);
  let dmg = Math.round(att.atk * mult);
  if (attT.high && !defT.high) dmg += 1;
  if (ability && ability.id === "chain" && defT.wet) dmg += 3;
  dmg = Math.max(1, dmg - def.def - defT.def);
  const hit = defT.cover ? 75 : 90;
  let counter = 0;
  if (!ability && def.alive) {
    const [rMin, rMax] = rangeOf(def);
    const d = dist(att, def);
    if (d >= rMin && d <= rMax && def.hp > dmg)
      counter = Math.max(1, Math.round(def.atk / 2) - att.def - attT.def);
  }
  return { dmg, hit, counter, lethal: dmg >= def.hp + def.shield };
}
function floater(x, y, text, color, big) {
  const [cx, cy] = tileCenter(x, y);
  G.floaters.push({ x: cx, y: cy - 26, text, color, big: !!big, born: G.time });
}
function burst(x, y, color, n) {
  const [cx, cy] = tileCenter(x, y);
  for (let i = 0; i < (n || 14); i++) {
    const a = rng() * 6.28, sp = 40 + rng() * 130;
    G.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.5 + rng() * 0.5, born: G.time, color, size: 2 + rng() * 4 });
  }
}
function damageUnit(target, amount, sourceLabel) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) floater(target.x, target.y, "shield -" + absorbed, "#9ad1ff");
  }
  target.hp -= left;
  target.flash = G.time;
  if (left > 0) floater(target.x, target.y, "-" + left, target.side === "hero" ? "#ff8fa3" : "#ffe66d", left >= 10);
  burst(target.x, target.y, target.side === "hero" ? "#ff8fa3" : "#ffd166", 10);
  if (target.hp <= 0 && target.alive) {
    target.alive = false; target.hp = 0;
    burst(target.x, target.y, target.color, 26);
    floater(target.x, target.y, target.boss ? "THE DRY KING FALLS!" : "down!", "#ffffff", true);
    log(target.name + " is down" + (sourceLabel ? " (" + sourceLabel + ")" : "") + ".");
    sfx.death();
    if (target.side === "foe") { G.kills++; G.score += target.boss ? 500 : 100; }
    if (target.boss && G.objective === "boss") return endBattle(true);
    checkEnd();
  }
}
function pushUnit(target, fromX, fromY, tiles) {
  let dx = Math.sign(target.x - fromX), dy = Math.sign(target.y - fromY);
  if (dx !== 0 && dy !== 0) { if (Math.abs(target.x - fromX) >= Math.abs(target.y - fromY)) dy = 0; else dx = 0; }
  if (dx === 0 && dy === 0) dx = 1;
  for (let i = 0; i < tiles && target.alive; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (!inBounds(nx, ny) || terrainAt(nx, ny).rock || unitAt(nx, ny)) {
      floater(target.x, target.y, "slam -2", "#ffb703");
      damageUnit(target, 2, "slammed");
      break;
    }
    target.x = nx; target.y = ny;
    const t = terrainAt(nx, ny);
    if (t.deep && !target.fly && !target.swim) {
      floater(nx, ny, "splash -6", "#7fd8ff", true);
      sfx.splash();
      damageUnit(target, 6, "shoved into the channel");
      target.rooted = Math.max(target.rooted, 1);
      break;
    }
    if (t.wet) burst(nx, ny, "#7fd8ff", 8);
  }
}
function strike(att, def, ability) {
  const f = forecast(att, def, ability);
  const roll = rng() * 100;
  if (roll > f.hit) {
    floater(def.x, def.y, "miss", "#cfd8dc");
    log(att.name + " misses " + def.name + ".");
    sfx.miss();
    return false;
  }
  const crit = rng() < 0.1;
  const dmg = Math.max(1, Math.round(f.dmg * (crit ? 1.5 : 1)) + ri(-1, 1));
  if (crit) floater(def.x, def.y, "CRIT!", "#ff5964", true);
  log(att.name + (ability ? " uses " + ability.name + " on " : " hits ") + def.name + " for " + dmg + ".");
  if (ability && ability.id === "chain") sfx.zap(); else if (crit) sfx.crit(); else sfx.hit();
  G.shake = Math.max(G.shake, crit ? 7 : 3);
  damageUnit(def, dmg, ability ? ability.name : "attack");
  if (def.alive && ability) {
    if (ability.push) pushUnit(def, att.x, att.y, ability.push);
    if (ability.root) { def.rooted = 1; floater(def.x, def.y, "rooted", "#a7c957"); }
  }
  if (def.alive && att.poison && rng() < 0.7) {
    def.poisoned = 2; floater(def.x, def.y, "poisoned", "#95d5b2");
  }
  // counterattack on a basic attack, if the defender still stands in range
  if (!ability && def.alive && att.alive && f.counter > 0) {
    setTimeout(() => {
      if (!att.alive || G.screen !== "battle") return;
      log(def.name + " counters " + att.name + " for " + f.counter + ".");
      sfx.hit();
      damageUnit(att, f.counter, "counter");
    }, 320);
  }
  return true;
}

// ---------- abilities ----------
function abilityTargets(u, ability) {
  if (ability.self) return [u];
  const [rMin, rMax] = ability.range;
  return G.units.filter((t) => t.alive && t.side !== u.side &&
    dist(u, t) >= rMin && dist(u, t) <= rMax + (terrainAt(u.x, u.y).high && rMax > 1 ? 1 : 0));
}
function useAbility(u, ability, target) {
  u.cds[ability.id] = ability.cd;
  log(u.name + " uses " + ability.name + ".");
  if (ability.id === "guard") {
    u.shield += ability.shield; u.taunt = 2;
    floater(u.x, u.y, "+" + ability.shield + " shield", "#9ad1ff", true);
    burst(u.x, u.y, "#f2c14e", 16); sfx.heal();
  } else if (ability.id === "harvest") {
    const onRice = terrainAt(u.x, u.y).rice;
    const amount = ability.healAll + G.heroBonus.harvest + (onRice ? 3 : 0);
    heroes().forEach((h) => {
      const healed = Math.min(h.maxHp - h.hp, amount);
      h.hp += healed;
      if (healed > 0) floater(h.x, h.y, "+" + healed, "#95d5b2");
      burst(h.x, h.y, "#f4d35e", 8);
    });
    banner("Golden Harvest +" + amount + (onRice ? " (golden rice!)" : ""));
    sfx.heal();
  } else if (ability.id === "surge") {
    raiseTide(true);
  } else if (ability.aoe === "cross") {
    sfx.hit();
    const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    cells.forEach(([dx, dy]) => {
      const x = target.x + dx, y = target.y + dy;
      if (inBounds(x, y)) burst(x, y, "#ffd166", 8);
      const t = inBounds(x, y) && unitAt(x, y);
      if (t && t !== u) strike(u, t, ability);
    });
  } else if (ability.aoe) {
    const around = G.units.filter((t) => t.alive && t.side !== u.side && dist(u, t) <= 1);
    if (!around.length) floater(u.x, u.y, "no foes near", "#cfd8dc");
    around.forEach((t) => strike(u, t, ability));
  } else if (ability.chain) {
    strike(u, target, ability);
    let from = target;
    for (let i = 0; i < ability.chain; i++) {
      const next = foes().filter((t) => t !== from && dist(from, t) <= 2)
        .sort((a, b) => dist(from, a) - dist(from, b))[0];
      if (!next) break;
      floater(next.x, next.y, "arc!", "#ffe66d");
      strike(u, next, ability);
      from = next;
    }
  } else if (target) {
    strike(u, target, ability);
  }
  checkEnd();
}

// ---------- tide ----------
function raiseTide(fromSurge) {
  G.tideLevel++;
  sfx.tide();
  banner(fromSurge ? "Tide Surge! The channels rush in" : "The tide rises — round " + G.round);
  log("The tide rises (level " + G.tideLevel + "). Wet foes are slowed; low tiles flood.");
  // flood dry tiles beside water, deterministically
  const floodable = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = G.map[y][x];
    if (c !== "." && c !== "g") continue;
    const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
      inBounds(x + dx, y + dy) && terrainAt(x + dx, y + dy).wet);
    if (nearWater) floodable.push([x, y]);
  }
  for (let i = 0; i < Math.min(4, floodable.length); i++) {
    const [x, y] = floodable.splice(Math.floor(rng() * floodable.length), 1)[0];
    G.map[y][x] = "~";
    burst(x, y, "#7fd8ff", 12);
  }
  foes().forEach((f) => {
    if (terrainAt(f.x, f.y).wet && !f.fly) {
      f.slowed = Math.max(f.slowed, 1);
      if (fromSurge) { f.stunned = Math.max(f.stunned, 1); floater(f.x, f.y, "swept!", "#7fd8ff", true); }
      else floater(f.x, f.y, "slowed", "#7fd8ff");
    }
  });
}

// ---------- turn flow ----------
function buildQueue() {
  G.queue = G.units.filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === "hero" ? -1 : 1));
  G.qIndex = 0;
}
function startTurn() {
  if (G.screen !== "battle") return;
  if (checkEnd()) return;
  while (G.qIndex < G.queue.length && !G.queue[G.qIndex].alive) G.qIndex++;
  if (G.qIndex >= G.queue.length) return nextRound();
  const u = G.queue[G.qIndex];
  G.active = u; G.selected = u; G.ability = null; G.phase = "move"; G.movedFrom = null;
  for (const id in u.cds) if (u.cds[id] > 0) u.cds[id]--;
  if (u.poisoned > 0) {
    u.poisoned--;
    floater(u.x, u.y, "poison -3", "#95d5b2");
    damageUnit(u, 3, "poison");
    if (!u.alive) { G.qIndex++; return startTurn(); }
  }
  if (terrainAt(u.x, u.y).shrine && u.side === "hero" && u.hp < u.maxHp) {
    u.hp = Math.min(u.maxHp, u.hp + 4);
    floater(u.x, u.y, "shrine +4", "#95d5b2");
  }
  if (u.stunned > 0) {
    u.stunned--;
    floater(u.x, u.y, "stunned — turn lost", "#ffe66d", true);
    log(u.name + " is stunned and loses the turn.");
    G.busy = true;
    setTimeout(() => { G.busy = false; endTurn(); }, 650);
    return;
  }
  G.reachable = reachableTiles(u);
  G.cursor = { x: u.x, y: u.y };
  if (u.side === "foe") {
    G.busy = true;
    if (!G.frozen) setTimeout(() => enemyAct(u), 520);
  } else {
    G.busy = false;
    sfx.turn();
    log(u.name + "'s turn — move, then attack or use an ability.");
  }
}
function endTurn() {
  const u = G.active;
  if (u) {
    if (u.rooted > 0) u.rooted--;
    if (u.slowed > 0) u.slowed--;
    if (u.taunt > 0) u.taunt--;
    if (G.objective === "gate" && u.side === "hero" && terrainAt(u.x, u.y).shrine)
      return endBattle(true);
  }
  G.qIndex++;
  G.ability = null; G.phase = "move";
  if (checkEnd()) return;
  startTurn();
}
function nextRound() {
  G.round++;
  // scheduled reinforcement waves
  (G.waves || []).filter((w) => w.round === G.round).forEach((w) => {
    w.foes.forEach(([kind, x, y]) => {
      if (!unitAt(x, y)) G.units.push(makeUnit(FOES[kind], "foe", x, y, kind));
    });
    banner("Reinforcements ride the dry wind!");
    log("Enemy reinforcements arrive!");
  });
  if (G.objective === "endless" && G.round > 1) {
    const kinds = ["locust", "husk", "snake", "scarecrow", "boar", "crab"];
    const n = Math.min(2 + Math.floor(G.round / 2), 6);
    for (let i = 0; i < n; i++) {
      const x = ri(9, 11), y = ri(0, 8);
      const kind = pick(kinds);
      if (!unitAt(x, y)) G.units.push(makeUnit(FOES[kind], "foe", x, y, kind));
    }
    G.score += 50;
    banner("Endless wave — round " + G.round);
    heroes().forEach((h) => { h.hp = Math.min(h.maxHp, h.hp + 3); });
  }
  if (G.objective === "shrine" && G.round > G.surviveRounds) return endBattle(true);
  if ((G.round - 1) % G.tideEvery === 0 && G.round > 1) raiseTide(false);
  buildQueue();
  startTurn();
}
function checkEnd() {
  if (G.screen !== "battle") return true;
  if (!heroes().length) { endBattle(false); return true; }
  if (G.objective === "shrine" && G.shrineHp <= 0) { endBattle(false); return true; }
  if ((G.objective === "rout" || G.objective === "gate") && !foes().length) { endBattle(true); return true; }
  if (G.objective === "boss" && !foes().some((f) => f.boss)) { endBattle(true); return true; }
  return false;
}
function endBattle(won) {
  if (G.screen !== "battle") return;
  G.busy = false;
  const aliveHeroes = heroes().length;
  let stars = 0;
  if (won && G.mode === "campaign") {
    const par = MISSIONS[G.mission].par;
    stars = 1 + (G.round <= par ? 1 : 0) + (aliveHeroes >= 4 ? 1 : 0);
    G.stars[G.mission] = Math.max(G.stars[G.mission] || 0, stars);
    G.unlocked = Math.max(G.unlocked, Math.min(MISSIONS.length - 1, G.mission + 1));
    saveProgress();
  }
  G.lastResult = { won, stars, rounds: G.round, kills: G.kills, aliveHeroes, score: G.score + aliveHeroes * 40 };
  // draft three distinct blessings after a campaign win (not the finale)
  G.rewardChoices = [];
  if (won && G.mode === "campaign" && G.mission < MISSIONS.length - 1) {
    const pool = [...BLESSINGS];
    for (let i = 0; i < 3; i++) G.rewardChoices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  G.screen = won ? "victory" : "defeat";
  if (won) sfx.victory(); else sfx.defeat();
}
function applyBlessing(b) {
  G.blessings.push(b.name);
  if (b.id === "rain") G.heroBonus.hp += 6;
  if (b.id === "spear") G.heroBonus.atk += 1;
  if (b.id === "bund") G.heroBonus.def += 1;
  if (b.id === "wind") G.heroBonus.move += 1;
  if (b.id === "tide") G.tideEvery = 2;
  if (b.id === "seed") G.heroBonus.harvest += 4;
  log("Blessing received: " + b.name);
  startMission(G.mission + 1);
}

// ---------- enemy AI ----------
function enemyAct(u) {
  if (G.screen !== "battle" || !u.alive) { G.busy = false; return; }
  const reach = reachableTiles(u);
  const [rMin, rMax] = u.range;
  // taunt: a guarding buffalo drags nearby foes onto himself
  const taunter = heroes().find((h) => h.taunt > 0 && dist(u, h) <= 4);
  let targets = heroes();
  if (taunter) targets = [taunter];
  let best = null;
  for (const [k] of reach) {
    const [x, y] = k.split(",").map(Number);
    const t = terrainAt(x, y);
    for (const h of targets) {
      const d = Math.abs(x - h.x) + Math.abs(y - h.y);
      if (d < rMin || d > rMax) continue;
      const ghost = { ...u, x, y };
      const f = forecast(ghost, h, null);
      let score = f.dmg * 3 + (f.lethal ? 60 : 0) - f.counter * 2 + t.def * 4 + (t.high ? 3 : 0);
      if (h.hp <= 10) score += 18;
      if (!best || score > best.score) best = { x, y, target: h, score };
    }
    // shrine objective: batter the shrine stone when adjacent
    if (G.objective === "shrine") {
      for (let sy = 0; sy < ROWS; sy++) for (let sx = 0; sx < COLS; sx++) {
        if (G.map[sy][sx] !== "S") continue;
        const d = Math.abs(x - sx) + Math.abs(y - sy);
        if (d >= rMin && d <= rMax) {
          const score = 34 + t.def * 4;
          if (!best || score > best.score) best = { x, y, shrine: true, score };
        }
      }
    }
  }
  const finish = () => setTimeout(() => { G.busy = false; endTurn(); }, 430);
  if (best) {
    const moved = best.x !== u.x || best.y !== u.y;
    u.x = best.x; u.y = best.y;
    if (moved) { sfx.move(); burst(u.x, u.y, "#d9b878", 6); }
    setTimeout(() => {
      if (G.screen !== "battle" || !u.alive) return finish();
      if (best.shrine) {
        const dmg = Math.max(2, u.atk - 2);
        G.shrineHp -= dmg;
        G.shake = 5; sfx.hit();
        banner("The shrine is struck! " + Math.max(0, G.shrineHp) + "/" + G.shrineMax);
        log(u.name + " batters the shrine for " + dmg + ".");
        if (G.shrineHp <= 0) return endBattle(false);
      } else if (best.target.alive) {
        strike(u, best.target, null);
        if (u.boss && u.hp < u.maxHp / 2 && rng() < 0.4) {
          const x = Math.min(COLS - 1, u.x + 1), y = u.y;
          if (!unitAt(x, y)) {
            G.units.push(makeUnit(FOES.locust, "foe", x, y, "locust"));
            banner("Kemarau calls the locusts!");
          }
        }
      }
      finish();
    }, moved ? 380 : 160);
    return;
  }
  // no attack in reach: advance toward the nearest hero (or the shrine)
  let goal = targets.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
  if (G.objective === "shrine" && rng() < 0.6) goal = { x: 5, y: 3 };
  let bestTile = { x: u.x, y: u.y }, bestScore = -1e9;
  for (const [k] of reach) {
    const [x, y] = k.split(",").map(Number);
    const t = terrainAt(x, y);
    let score = -Math.abs(x - goal.x) - Math.abs(y - goal.y) + t.def * 1.5;
    if (u.ai === "spitter") score -= Math.max(0, 3 - (Math.abs(x - goal.x) + Math.abs(y - goal.y))) * 2;
    if (score > bestScore) { bestScore = score; bestTile = { x, y }; }
  }
  if (bestTile.x !== u.x || bestTile.y !== u.y) {
    u.x = bestTile.x; u.y = bestTile.y;
    sfx.move(); burst(u.x, u.y, "#d9b878", 6);
    log(u.name + " advances.");
  } else log(u.name + " waits in the dry grass.");
  finish();
}

// ---------- player actions ----------
function playerMoveTo(x, y) {
  const u = G.active;
  if (!u || u.side !== "hero" || G.busy || G.phase !== "move") return;
  if (!G.reachable.has(key(x, y)) || (x === u.x && y === u.y)) return;
  G.movedFrom = { x: u.x, y: u.y };
  u.x = x; u.y = y;
  G.phase = "act";
  sfx.move();
  burst(x, y, terrainAt(x, y).wet ? "#7fd8ff" : "#d9b878", 8);
  log(u.name + " moves to " + terrainAt(x, y).name + ". Now attack, use an ability, or Wait.");
}
function playerAttack(target) {
  const u = G.active;
  if (!u || u.side !== "hero" || G.busy) return;
  const [rMin, rMax] = rangeOf(u);
  const d = dist(u, target);
  if (d < rMin || d > rMax) { floater(target.x, target.y, "out of range", "#cfd8dc"); return; }
  G.busy = true;
  strike(u, target, null);
  setTimeout(() => { G.busy = false; if (G.screen === "battle") endTurn(); }, 520);
}
function playerAbility(ability, target) {
  const u = G.active;
  if (!u || u.side !== "hero" || G.busy) return;
  if ((u.cds[ability.id] || 0) > 0) return;
  G.busy = true;
  useAbility(u, ability, target);
  G.ability = null;
  setTimeout(() => { G.busy = false; if (G.screen === "battle") endTurn(); }, 560);
}
function playerWait() {
  const u = G.active;
  if (!u || u.side !== "hero" || G.busy) return;
  log(u.name + " waits, watching the water.");
  endTurn();
}
function playerUndo() {
  const u = G.active;
  if (!u || u.side !== "hero" || G.busy || !G.movedFrom || G.phase !== "act") return;
  u.x = G.movedFrom.x; u.y = G.movedFrom.y;
  G.movedFrom = null; G.phase = "move"; G.ability = null;
  G.reachable = reachableTiles(u);
  sfx.select();
}

// ---------- rendering helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color;
  ctx.font = (weight || 600) + " " + size + "px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lh) {
  ctx.font = "500 " + size + "px 'Segoe UI', system-ui, sans-serif";
  const words = str.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(line, x, yy, size, color); line = word; yy += lh || size + 5;
    } else line = test;
  }
  if (line) text(line, x, yy, size, color);
  return yy;
}
function button(x, y, w, h, label, action, opts) {
  const o = opts || {};
  const hovered = G.mouse && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = o.disabled ? "rgba(90,100,95,.55)" : hovered ? (o.hot || "#e4572e") : (o.color || "#1d6f5f");
  rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 - (o.sub ? 8 : 0), o.size || 17, "#ffffff", "center", 700);
  if (o.sub) text(o.sub, x + w / 2, y + h / 2 + 13, o.sub.length > 26 ? 10.5 : 12, "rgba(255,255,255,.85)", "center", 500);
  if (!o.disabled) G.buttons.push({ x, y, w, h, action });
}
function skyBackdrop(top, bottom) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, top); grad.addColorStop(1, bottom);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // sun + drifting clouds
  ctx.fillStyle = "#fff3b0";
  ctx.beginPath(); ctx.arc(1120, 110, 52, 0, 6.29); ctx.fill();
  ctx.fillStyle = "rgba(255,243,176,.35)";
  ctx.beginPath(); ctx.arc(1120, 110, 78, 0, 6.29); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.time * 0.012) % 1400) - 60, cy = 52 + (i % 3) * 44;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58, 17, 0, 0, 6.29);
    ctx.ellipse(cx + 34, cy + 5, 40, 13, 0, 0, 6.29);
    ctx.fill();
  }
  // layered rice terraces
  const layers = ["#7fb069", "#5da85f", "#3e8e5a", "#2a7a4b"];
  layers.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 470 + i * 62);
    for (let x = 0; x <= W; x += 80)
      ctx.quadraticCurveTo(x + 40, 430 + i * 62 + Math.sin(x * 0.01 + i * 2) * 16, x + 80, 470 + i * 62);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 80)
      ctx.quadraticCurveTo(x + 40, 438 + i * 62 + Math.sin(x * 0.01 + i * 2) * 16, x + 80, 478 + i * 62);
    ctx.stroke();
  });
  // distant volcano + herons
  ctx.fillStyle = "rgba(70,90,110,.55)";
  ctx.beginPath(); ctx.moveTo(120, 470); ctx.lineTo(300, 250); ctx.lineTo(480, 470); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.8)";
  ctx.beginPath(); ctx.moveTo(268, 292); ctx.lineTo(300, 250); ctx.lineTo(332, 292); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(30,50,60,.8)"; ctx.lineWidth = 2.5;
  for (let i = 0; i < 5; i++) {
    const hx = 180 + i * 90 + Math.sin(G.time * 0.001 + i) * 14, hy = 150 + (i % 2) * 36;
    const flap = Math.sin(G.time * 0.008 + i * 1.7) * 7;
    ctx.beginPath();
    ctx.moveTo(hx - 16, hy + flap); ctx.quadraticCurveTo(hx, hy - 6, hx + 2, hy);
    ctx.quadraticCurveTo(hx + 8, hy - 6, hx + 20, hy + flap); ctx.stroke();
  }
}

// ---------- unit portraits on the grid ----------
function drawUnit(u) {
  const [cx, cy0] = tileCenter(u.x, u.y);
  const bob = Math.sin(G.time * 0.004 + u.bobSeed) * 2;
  const cy = cy0 + bob - (u.fly ? 5 : 0);
  const s = u.boss ? 1.45 : 1;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  // shadow + team ring
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath(); ctx.ellipse(0, 22 - bob, 19, 6, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = u.side === "hero" ? "#ffd166" : "#ff5964";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 21 - bob, 20, 7, 0, 0, 6.29); ctx.stroke();
  const flash = G.time - u.flash < 160;
  const body = flash ? "#ffffff" : u.color;
  ctx.fillStyle = body; ctx.strokeStyle = "rgba(20,40,35,.55)"; ctx.lineWidth = 2;
  const kind = u.kind;
  if (kind === "heron") {
    ctx.beginPath(); ctx.ellipse(-2, 6, 17, 11, -0.3, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = body; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.quadraticCurveTo(18, -14, 13, -22); ctx.stroke();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(14, -23, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = u.accent;
    ctx.beginPath(); ctx.moveTo(20, -24); ctx.lineTo(34, -19); ctx.lineTo(20, -18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = u.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, 2); ctx.lineTo(-30, -16); ctx.stroke(); // spear
    ctx.fillStyle = "#223"; ctx.beginPath(); ctx.arc(16, -25, 2, 0, 6.29); ctx.fill();
  } else if (kind === "buffalo" || kind === "boar") {
    ctx.beginPath(); ctx.ellipse(0, 6, 21, 14, 0, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(16, -2, 11, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#f4ead5"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(13, -10, 10, 3.4, 5.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, -10, 9, 3.8, 6.0); ctx.stroke();
    ctx.fillStyle = u.accent; ctx.beginPath(); ctx.arc(0, -4, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#223"; ctx.beginPath(); ctx.arc(19, -5, 2.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(-14, 16, 6, 8); ctx.fillRect(8, 16, 6, 8);
  } else if (kind === "kite") {
    ctx.fillStyle = u.accent;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(20, -12); ctx.lineTo(0, 2); ctx.lineTo(-20, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(60,40,20,.7)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(6, 14, 0, 22); ctx.stroke();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 12, 9, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#f4d35e"; ctx.beginPath(); ctx.ellipse(0, 5, 13, 4, 0, 0, 6.29); ctx.fill(); // hat
    ctx.strokeStyle = "#7f5539"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(13, 12, 9, -1.2, 1.2); ctx.stroke(); // bow
  } else if (kind === "farmer" || kind === "scarecrow") {
    ctx.fillRect(-8, -2, 16, 24); ctx.strokeRect(-8, -2, 16, 24);
    ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(0, -12, 9, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.accent; ctx.beginPath(); ctx.ellipse(0, -18, 16, 5, 0, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#c0c8cc"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(15, 4, 10, -0.6, 1.8); ctx.stroke(); // sickle / claw
    ctx.fillStyle = "#223";
    ctx.beginPath(); ctx.arc(-3, -13, 1.8, 0, 6.29); ctx.arc(3, -13, 1.8, 0, 6.29); ctx.fill();
    if (kind === "scarecrow") {
      ctx.strokeStyle = "#e9c94f"; ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 4, 20); ctx.lineTo(i * 5, 28); ctx.stroke(); }
    }
  } else if (kind === "eel" || kind === "snake") {
    ctx.strokeStyle = body; ctx.lineWidth = 11; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-18, 14);
    ctx.quadraticCurveTo(-6, -4 + Math.sin(G.time * 0.006 + u.bobSeed) * 4, 4, 8);
    ctx.quadraticCurveTo(12, 16, 16, -6);
    ctx.stroke();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(17, -9, 8, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.accent;
    ctx.beginPath(); ctx.moveTo(12, -16); ctx.lineTo(17, -26); ctx.lineTo(20, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#223"; ctx.beginPath(); ctx.arc(19, -11, 2, 0, 6.29); ctx.fill();
    if (kind === "eel") {
      ctx.strokeStyle = "#ffe66d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(1, -4); ctx.lineTo(-3, -3); ctx.lineTo(3, 5); ctx.stroke();
    }
  } else if (kind === "locust") {
    ctx.beginPath(); ctx.ellipse(0, 4, 18, 9, -0.25, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.65)";
    const flap = Math.sin(G.time * 0.03 + u.bobSeed) * 6;
    ctx.beginPath(); ctx.ellipse(-4, -8 - flap, 16, 6, -0.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4, -10 + flap, 14, 5, 0.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(15, -2, 7, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#6a040f"; ctx.beginPath(); ctx.arc(17, -4, 2.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = u.accent; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-10, 10); ctx.lineTo(-20, 20); ctx.moveTo(2, 11); ctx.lineTo(-2, 22); ctx.stroke();
  } else if (kind === "crab") {
    ctx.beginPath(); ctx.ellipse(0, 8, 20, 12, 0, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(-20, -6, 9, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, -6, 9, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = u.accent; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-14, 14 + i * 3); ctx.lineTo(-24, 20 + i * 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, 14 + i * 3); ctx.lineTo(24, 20 + i * 3); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(-6, -6, 4, 0, 6.29); ctx.arc(6, -6, 4, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#223";
    ctx.beginPath(); ctx.arc(-6, -6, 2, 0, 6.29); ctx.arc(6, -6, 2, 0, 6.29); ctx.fill();
  } else { // husk + dry king: cracked earth golem with a sun crown
    ctx.beginPath();
    ctx.moveTo(-14, 22); ctx.lineTo(-11, -8); ctx.lineTo(0, -16); ctx.lineTo(11, -8); ctx.lineTo(14, 22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(60,35,10,.7)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(0, 6); ctx.lineTo(-4, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(3, 12); ctx.stroke();
    ctx.fillStyle = "#ffdd00";
    ctx.beginPath(); ctx.arc(-5, -9, 2.6, 0, 6.29); ctx.arc(5, -9, 2.6, 0, 6.29); ctx.fill();
    if (u.boss) {
      ctx.strokeStyle = u.accent; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.28 + G.time * 0.0006;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 13, -22 + Math.sin(a) * 13);
        ctx.lineTo(Math.cos(a) * 20, -22 + Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.fillStyle = u.accent; ctx.beginPath(); ctx.arc(0, -22, 8, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = body; ctx.lineWidth = 8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-21, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(21, 14); ctx.stroke();
  }
  ctx.restore();
  // hp bar + status pips
  const bw = u.boss ? 64 : 46;
  ctx.fillStyle = "rgba(10,25,20,.72)";
  rr(cx - bw / 2, cy0 - (u.boss ? 58 : 42), bw, 9, 4); ctx.fill();
  ctx.fillStyle = u.side === "hero" ? "#7be495" : "#ff8fa3";
  const frac = Math.max(0, u.hp / u.maxHp);
  if (frac > 0) { rr(cx - bw / 2 + 1, cy0 - (u.boss ? 58 : 42) + 1, (bw - 2) * frac, 7, 3); ctx.fill(); }
  text(u.hp + "", cx, cy0 - (u.boss ? 53 : 37), 10, "#ffffff", "center", 800);
  if (u.shield > 0) text("⛨" + u.shield, cx + bw / 2 + 4, cy0 - 37, 11, "#9ad1ff", "left", 800);
  const pips = [];
  if (u.rooted > 0) pips.push(["root", "#a7c957"]);
  if (u.stunned > 0) pips.push(["stun", "#ffe66d"]);
  if (u.poisoned > 0) pips.push(["psn", "#95d5b2"]);
  if (u.slowed > 0) pips.push(["slow", "#7fd8ff"]);
  if (u.taunt > 0) pips.push(["guard", "#f2c14e"]);
  pips.forEach(([label, color], i) => text(label, cx - bw / 2 + i * 30, cy0 + 34, 10, color, "left", 800));
  if (G.active === u && G.screen === "battle") {
    const pulse = 3 + Math.sin(G.time * 0.008) * 1.5;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = pulse;
    rr(OX + u.x * TILE + 3, OY + u.y * TILE + 3, TILE - 6, TILE - 6, 10); ctx.stroke();
  }
}

// ---------- battle rendering ----------
function drawTile(x, y) {
  const c = G.map[y][x], t = TERRAIN[c];
  const px = OX + x * TILE, py = OY + y * TILE;
  ctx.fillStyle = t.color;
  rr(px + 1, py + 1, TILE - 2, TILE - 2, 8); ctx.fill();
  ctx.strokeStyle = t.edge; ctx.lineWidth = 2; ctx.stroke();
  const seed = (x * 37 + y * 91) % 10;
  if (t.wet) {
    ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 2;
    const wob = Math.sin(G.time * 0.003 + x + y * 2) * 3;
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 20 + wob); ctx.quadraticCurveTo(px + 31, py + 14 + wob, px + 52, py + 20 + wob);
    ctx.moveTo(px + 12, py + 42 - wob); ctx.quadraticCurveTo(px + 31, py + 36 - wob, px + 50, py + 42 - wob);
    ctx.stroke();
  }
  if (c === "~" || c === "g" || c === "*") {
    ctx.strokeStyle = c === "g" ? "#b8860b" : "#2e7d5b"; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const sx = px + 10 + ((seed * 11 + i * 9) % 42), sy = py + 52;
      const lean = ((seed + i * 3) % 5) - 2;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + lean, sy - 12, sx + lean * 2.4, sy - 20 - (i % 3) * 3);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, sy - 6);
      ctx.quadraticCurveTo(sx - lean * 2, sy - 14, sx - lean * 3.2, sy - 18);
      ctx.stroke();
      if (c === "g") { ctx.fillStyle = "#fff3b0"; ctx.beginPath(); ctx.arc(sx + lean * 2.4, sy - 22 - (i % 3) * 3, 2.6, 0, 6.29); ctx.fill(); }
    }
  }
  if (c === "*") {
    ctx.fillStyle = "#ff9ebb";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.28;
      ctx.beginPath(); ctx.ellipse(px + 31 + Math.cos(a) * 7, py + 28 + Math.sin(a) * 5, 6, 4, a, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "#ffe66d"; ctx.beginPath(); ctx.arc(px + 31, py + 28, 4, 0, 6.29); ctx.fill();
  }
  if (c === "^") {
    ctx.strokeStyle = "rgba(46,110,50,.55)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px + 8, py + 44); ctx.quadraticCurveTo(px + 31, py + 34, px + 54, py + 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 12, py + 30); ctx.quadraticCurveTo(px + 31, py + 21, px + 50, py + 30); ctx.stroke();
    text("▲", px + 50, py + 12, 11, "rgba(30,80,40,.8)", "center", 800);
  }
  if (c === "B") {
    for (let i = 0; i < 4; i++) {
      const sx = px + 13 + i * 12 + (seed % 3);
      ctx.strokeStyle = "#2d6a4f"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sx, py + 56); ctx.lineTo(sx + (i % 2 ? 3 : -3), py + 8); ctx.stroke();
      ctx.strokeStyle = "#74c69d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, py + 24); ctx.lineTo(sx + 10, py + 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx, py + 36); ctx.lineTo(sx - 9, py + 27); ctx.stroke();
    }
  }
  if (c === "#") {
    ctx.fillStyle = "#7d868c";
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 50); ctx.lineTo(px + 20, py + 20); ctx.lineTo(px + 36, py + 12);
    ctx.lineTo(px + 50, py + 30); ctx.lineTo(px + 52, py + 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.beginPath(); ctx.moveTo(px + 20, py + 20); ctx.lineTo(px + 36, py + 12); ctx.lineTo(px + 40, py + 32); ctx.lineTo(px + 26, py + 34); ctx.closePath(); ctx.fill();
  }
  if (c === "S") {
    ctx.fillStyle = "#c9b98f"; rr(px + 14, py + 34, 34, 20, 4); ctx.fill();
    ctx.fillStyle = "#e4572e"; rr(px + 20, py + 16, 22, 20, 4); ctx.fill();
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath(); ctx.moveTo(px + 14, py + 18); ctx.lineTo(px + 31, py + 6); ctx.lineTo(px + 48, py + 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe66d"; ctx.beginPath(); ctx.arc(px + 31, py + 26, 4, 0, 6.29); ctx.fill();
  }
  if (c === "=") {
    ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 6, py + 31); ctx.lineTo(px + 56, py + 31); ctx.stroke();
  }
}
function objectiveText() {
  if (G.mode === "campaign") {
    const m = MISSIONS[G.mission];
    if (m.objective === "shrine") return "Hold the shrine: round " + G.round + "/" + G.surviveRounds + " · shrine " + Math.max(0, G.shrineHp) + "/" + G.shrineMax + " HP";
    if (m.objective === "gate") return "Reach the far shrine stone (east) to open the floodgate";
    if (m.objective === "boss") return "Defeat Kemarau, the Dry King";
    return "Rout all " + foes().length + " drought raiders";
  }
  if (G.mode === "endless") return "Endless — survive the waves · score " + G.score;
  return G.seedLabel + " — rout all " + foes().length + " raiders";
}
function drawBattle() {
  skyBackdrop("#aee7ff", "#e8f9d8");
  ctx.fillStyle = "rgba(13,42,38,.88)"; ctx.fillRect(0, 0, W, 88);
  text("SAWAH SENTINELS", 28, 30, 26, "#ffd166", "left", 800);
  text(G.mode === "campaign" ? MISSIONS[G.mission].name : G.seedLabel, 28, 60, 16, "#e8f9d8", "left", 600);
  text("Round " + G.round, 470, 30, 20, "#ffffff", "center", 800);
  const tideIn = G.tideEvery - ((G.round - 1) % G.tideEvery);
  text("🌊 tide lvl " + G.tideLevel + " · rises in " + tideIn, 470, 60, 14, "#9ad1ff", "center", 600);
  wrap(objectiveText(), 620, 30, 430, 15, "#ffe9a8", 19);
  button(1078, 16, 90, 34, sfx.muted ? "Sound off" : "Sound on", () => sfx.toggleMute(), { color: "#24565a", size: 13 });
  button(1176, 16, 78, 34, "Menu", () => { G.screen = "title"; }, { color: "#24565a", size: 14 });
  button(1090, 54, 164, 28, G.showDanger ? "Danger: ON (D)" : "Danger zone (D)",
    () => { G.showDanger = !G.showDanger; }, { color: G.showDanger ? "#b23a48" : "#24565a", size: 13 });

  ctx.save();
  if (G.shake > 0.3) ctx.translate((rng() - 0.5) * G.shake, (rng() - 0.5) * G.shake);
  ctx.fillStyle = "rgba(20,60,45,.35)";
  rr(OX - 10, OY - 10, COLS * TILE + 20, ROWS * TILE + 20, 16); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);

  const active = G.active;
  const heroTurn = active && active.side === "hero" && !G.busy;
  if (G.showDanger) {
    ctx.fillStyle = "rgba(255,60,80,.30)";
    for (const k of threatenedTiles()) {
      const [x, y] = k.split(",").map(Number);
      rr(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4, 8); ctx.fill();
    }
  }
  if (heroTurn && G.phase === "move") {
    for (const [k] of G.reachable) {
      const [x, y] = k.split(",").map(Number);
      if (x === active.x && y === active.y) continue;
      ctx.fillStyle = "rgba(60,170,255,.52)";
      rr(OX + x * TILE + 3, OY + y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.beginPath(); ctx.arc(OX + x * TILE + TILE / 2, OY + y * TILE + TILE / 2, 4, 0, 6.29); ctx.fill();
    }
  }
  if (heroTurn) {
    // attackable foes pulse red; ability targets pulse violet
    const targets = G.ability ? abilityTargets(active, G.ability)
      : foes().filter((f) => { const [a, b] = rangeOf(active); const d = dist(active, f); return d >= a && d <= b; });
    targets.forEach((t) => {
      ctx.strokeStyle = G.ability ? "#c77dff" : "#ff5964";
      ctx.lineWidth = 3.5 + Math.sin(G.time * 0.01) * 1.2;
      rr(OX + t.x * TILE + 3, OY + t.y * TILE + 3, TILE - 6, TILE - 6, 10); ctx.stroke();
      text("⚔", OX + t.x * TILE + TILE - 11, OY + t.y * TILE + 12, 15, "#ffffff", "center", 800);
    });
    if (G.hover && G.phase === "move" && G.reachable.has(key(G.hover.x, G.hover.y))) {
      const path = pathTo(active, G.hover.x, G.hover.y);
      if (path) {
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.setLineDash([2, 7]);
        ctx.beginPath();
        path.forEach((p, i) => {
          const [cx, cy] = tileCenter(p.x, p.y);
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  if (G.hover) {
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 2.5;
    rr(OX + G.hover.x * TILE + 2, OY + G.hover.y * TILE + 2, TILE - 4, TILE - 4, 9); ctx.stroke();
  }
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
  rr(OX + G.cursor.x * TILE + 5, OY + G.cursor.y * TILE + 5, TILE - 10, TILE - 10, 8); ctx.stroke();
  ctx.setLineDash([]);
  G.units.filter((u) => u.alive).sort((a, b) => a.y - b.y).forEach(drawUnit);
  drawFx();
  ctx.restore();
  drawPanel();
  if (G.banner && G.time < G.bannerUntil) {
    ctx.fillStyle = "rgba(13,42,38,.85)";
    const w = Math.min(760, 60 + G.banner.length * 13);
    rr(W / 2 - w / 2, 96, w, 46, 12); ctx.fill();
    text(G.banner, W / 2, 119, 21, "#ffd166", "center", 800);
  }
}
function drawFx() {
  G.particles = G.particles.filter((p) => G.time - p.born < p.life * 1000);
  G.particles.forEach((p) => {
    const age = (G.time - p.born) / 1000;
    ctx.globalAlpha = Math.max(0, 1 - age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age, p.y + p.vy * age + 160 * age * age, p.size, 0, 6.29);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  G.floaters = G.floaters.filter((f) => G.time - f.born < 1300);
  G.floaters.forEach((f) => {
    const age = (G.time - f.born) / 1000;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.3);
    ctx.strokeStyle = "rgba(10,30,25,.85)"; ctx.lineWidth = 4;
    ctx.font = "800 " + (f.big ? 24 : 17) + "px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeText(f.text, f.x, f.y - age * 42);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - age * 42);
  });
  ctx.globalAlpha = 1;
}
function drawPanel() {
  const x = PANEL_X, w = PANEL_W;
  ctx.fillStyle = "rgba(13,42,38,.92)";
  rr(x, OY - 10, w, ROWS * TILE + 20, 16); ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,.5)"; ctx.lineWidth = 2; ctx.stroke();
  // turn order queue
  text("TURN ORDER", x + 18, OY + 8, 13, "#9ad1ff", "left", 800);
  const upcoming = G.queue.slice(G.qIndex).filter((u) => u.alive).slice(0, 9);
  upcoming.forEach((u, i) => {
    const cx = x + 34 + i * 47, cy = OY + 42;
    ctx.fillStyle = i === 0 ? "#ffd166" : u.side === "hero" ? "rgba(123,228,149,.30)" : "rgba(255,143,163,.30)";
    ctx.beginPath(); ctx.arc(cx, cy, i === 0 ? 21 : 17, 0, 6.29); ctx.fill();
    ctx.strokeStyle = u.side === "hero" ? "#7be495" : "#ff8fa3"; ctx.lineWidth = 2.5; ctx.stroke();
    const short = { heron: "Sari", buffalo: "Bimo", kite: "Laya", farmer: "Tani", eel: "Belu",
      locust: "Locu", husk: "Husk", crab: "Crab", snake: "Snke", scarecrow: "Scar", boar: "Boar", dryking: "King" };
    text(short[u.kind] || u.name.slice(0, 4), cx, cy - 3, 10, i === 0 ? "#173" : "#fff", "center", 800);
    text(u.hp + "", cx, cy + 9, 10, i === 0 ? "#173" : "#ffe9a8", "center", 800);
    if (i < upcoming.length - 1) text("›", cx + 24, cy, 16, "#9ad1ff", "center", 800);
  });
  const sel = (G.hover && unitAt(G.hover.x, G.hover.y)) || G.active;
  let y = OY + 82;
  if (sel) {
    ctx.fillStyle = sel.side === "hero" ? "rgba(29,111,95,.65)" : "rgba(140,45,60,.65)";
    rr(x + 14, y, w - 28, 96, 12); ctx.fill();
    text(sel.name, x + 28, y + 20, 19, "#ffffff", "left", 800);
    text(sel.role + (sel.side === "hero" ? "" : " · enemy"), x + 28, y + 42, 13, "#ffe9a8", "left", 600);
    const [rMin, rMax] = rangeOf(sel);
    text("HP " + sel.hp + "/" + sel.maxHp + (sel.shield ? " +" + sel.shield + "⛨" : "") +
      "   ATK " + sel.atk + "   DEF " + sel.def + "   MOVE " + sel.move +
      "   RANGE " + rMin + (rMax > rMin ? "-" + rMax : "") + "   SPD " + sel.speed,
      x + 28, y + 64, 14, "#e8f9d8", "left", 700);
    const t = terrainAt(sel.x, sel.y);
    text("On " + t.name + (t.def ? " (def +" + t.def + ")" : "") + (t.high ? " · high ground" : "") + (t.wet ? " · wet" : ""),
      x + 28, y + 82, 13, "#9ad1ff", "left", 600);
    y += 108;
  }
  const active = G.active;
  const heroTurn = active && active.side === "hero" && !G.busy;
  // forecast when hovering a foe the active hero can hit
  let forecastShown = false;
  if (heroTurn && G.hover) {
    const target = unitAt(G.hover.x, G.hover.y);
    if (target && target.side === "foe") {
      const ability = G.ability;
      const inRange = ability ? abilityTargets(active, ability).includes(target)
        : (() => { const [a, b] = rangeOf(active); const d = dist(active, target); return d >= a && d <= b; })();
      if (inRange) {
        const f = forecast(active, target, ability);
        ctx.fillStyle = "rgba(255,209,102,.16)";
        rr(x + 14, y, w - 28, 58, 12); ctx.fill();
        ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 1.5; ctx.stroke();
        text("⚔ FORECAST — " + (ability ? ability.name : "Attack") + " vs " + target.name,
          x + 28, y + 16, 14, "#ffd166", "left", 800);
        text("Damage " + f.dmg + " · Hit " + f.hit + "%" +
          (f.counter ? " · Counter " + f.counter : " · No counter") +
          (f.lethal ? " · LETHAL!" : " · leaves " + Math.max(0, target.hp + target.shield - f.dmg) + " HP"),
          x + 28, y + 40, 15, "#ffffff", "left", 700);
        y += 68; forecastShown = true;
      }
    }
  }
  if (!forecastShown && sel && sel.blurb) y = wrap(sel.blurb, x + 18, y + 6, w - 36, 13.5, "#cfe8d8", 18) + 16;
  if (heroTurn) {
    text(G.phase === "move" ? "① Click a blue tile to move (or stay & fight)" :
      G.ability ? "② Click a violet foe for " + G.ability.name : "② Attack a red foe, use an ability, or Wait",
      x + 18, y + 4, 14.5, "#ffd166", "left", 800);
    y += 22;
    active.abilities.forEach((ability, i) => {
      const cd = active.cds[ability.id] || 0;
      const noTarget = ability.aoe === true
        ? !foes().some((f) => dist(active, f) <= 1)
        : !ability.self && !abilityTargets(active, ability).length;
      button(x + 14 + i * 216, y, 206, 52,
        (i + 2) + " · " + ability.name + (cd ? " (cd " + cd + ")" : ""),
        () => {
          if (ability.self || ability.aoe) playerAbility(ability, active);
          else { G.ability = G.ability === ability ? null : ability; sfx.select(); }
        },
        { disabled: cd > 0 || noTarget, color: G.ability === ability ? "#7b2cbf" : "#24565a", sub: ability.desc.split(".")[0].slice(0, 30), size: 14 });
    });
    y += 62;
    button(x + 14, y, 132, 42, "Wait (Space)", playerWait, { color: "#1d6f5f" });
    button(x + 156, y, 132, 42, "Undo move", playerUndo,
      { disabled: !G.movedFrom || G.phase !== "act", color: "#24565a" });
    button(x + 298, y, 144, 42, "Help (H)", () => { G.screen = "help"; }, { color: "#24565a" });
    y += 54;
  } else if (active) {
    text(active.side === "foe" ? "Enemy turn — " + active.name + " is moving…" : "…",
      x + 18, y + 8, 15, "#ff8fa3", "left", 700);
    y += 30;
  }
  // battle log
  text("BATTLE LOG", x + 18, y + 4, 12, "#9ad1ff", "left", 800);
  y += 22;
  G.log.slice(-6).forEach((line) => { y = wrap(line, x + 18, y, w - 36, 13, "#d7e8dc", 17) + 17; });
  if (G.hover && inBounds(G.hover.x, G.hover.y)) {
    const t = terrainAt(G.hover.x, G.hover.y);
    text("Tile: " + t.name + " · move cost " + (t.cost >= 99 ? "—" : t.cost) +
      (t.def ? " · def +" + t.def : "") + (t.cover ? " · cover (hit 75%)" : "") +
      (t.deep ? " · deep: shove = 6 splash" : ""),
      x + 18, OY + ROWS * TILE - 6, 12.5, "#9ad1ff", "left", 600);
  }
}

// ---------- other screens ----------
function drawTitle() {
  skyBackdrop("#8fd8ff", "#e8f9d8");
  ctx.fillStyle = "rgba(13,42,38,.82)";
  rr(290, 64, 700, 470, 24); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.stroke();
  text("🌾 SAWAH SENTINELS 🌾", W / 2, 122, 46, "#ffd166", "center", 800);
  text("Tides of the Terraces — a turn-based tactics game", W / 2, 162, 19, "#e8f9d8", "center", 600);
  wrap("Five sentinels — heron, buffalo, kite archer, farmer and storm eel — " +
    "defend the flooded rice terraces from Kemarau, the Dry King. Shove raiders " +
    "into irrigation channels, chain lightning through wet paddies, hold the " +
    "high terraces, and ride the rising tide across 6 campaign missions.",
    360, 196, 560, 15.5, "#d7e8dc", 21);
  button(470, 268, 340, 54, "▶  Campaign (6 missions)", () => { G.screen = "campaign"; startMusic(); },
    { sub: "draft a blessing after every victory", size: 19 });
  button(470, 334, 164, 48, "Skirmish", () => { startMusic(); startSkirmish("Skirmish", 7, false); });
  button(646, 334, 164, 48, "Daily Seed", () => {
    startMusic();
    const d = new Date();
    rngState = (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) >>> 0;
    startSkirmish("Daily Seed " + d.toISOString().slice(0, 10), 8, false);
  });
  button(470, 392, 164, 48, "Endless", () => { startMusic(); startSkirmish("Endless Terraces", 5, true); });
  button(646, 392, 164, 48, "How to play", () => { G.screen = "help"; });
  text("Tip: " + G.tip, W / 2, 476, 14, "#9ad1ff", "center", 600);
  text("Mouse + keyboard · Tab cycle · 1 attack hint · 2/3 abilities · D danger · Space wait · M mute",
    W / 2, 504, 13, "rgba(255,255,255,.75)", "center", 500);
  // hero line-up along the bottom terrace
  const demo = HEROES.map((h, i) => makeUnit(h, "hero", 0, 0));
  demo.forEach((u, i) => {
    const keepX = u.x, keepY = u.y;
    u.x = 0; u.y = 0;
    ctx.save();
    ctx.translate(302 + i * 155, 505);
    drawUnit(u);
    ctx.restore();
    text(u.role, 330 + i * 155 + TILE / 2, 700, 13, "#ffffff", "center", 700);
    u.x = keepX; u.y = keepY;
  });
}
function drawCampaign() {
  skyBackdrop("#8fd8ff", "#e8f9d8");
  ctx.fillStyle = "rgba(13,42,38,.88)"; ctx.fillRect(0, 0, W, 96);
  text("CAMPAIGN — defend the terraces, mission by mission", 36, 38, 26, "#ffd166", "left", 800);
  text("Win to draft a blessing. Stars: victory + beat par + keep 4 sentinels standing.",
    36, 68, 15, "#e8f9d8", "left", 600);
  button(1120, 24, 124, 44, "← Title", () => { G.screen = "title"; }, { color: "#24565a" });
  // winding path of mission nodes
  const nodes = MISSIONS.map((m, i) => ({ x: 150 + i * 195, y: 300 + Math.sin(i * 1.4) * 110 }));
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 6; ctx.setLineDash([4, 14]);
  ctx.beginPath();
  nodes.forEach((n, i) => { if (i === 0) ctx.moveTo(n.x, n.y); else ctx.quadraticCurveTo(n.x - 90, n.y - 70, n.x, n.y); });
  ctx.stroke(); ctx.setLineDash([]);
  MISSIONS.forEach((m, i) => {
    const n = nodes[i];
    const locked = i > G.unlocked;
    const stars = G.stars[i] || 0;
    ctx.fillStyle = locked ? "rgba(90,100,95,.85)" : "#1d6f5f";
    ctx.beginPath(); ctx.arc(n.x, n.y, 52, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 4; ctx.stroke();
    text(locked ? "🔒" : "" + (i + 1), n.x, n.y - 8, 34, "#ffffff", "center", 800);
    text("★".repeat(stars) + "☆".repeat(3 - stars), n.x, n.y + 26, 17, "#ffd166", "center", 800);
    ctx.fillStyle = "rgba(13,42,38,.88)";
    rr(n.x - 88, n.y + 62, 176, 92, 12); ctx.fill();
    wrap(m.name.replace(/^\d+\. /, ""), n.x - 76, n.y + 82, 152, 15, "#ffd166", 18);
    text(m.objective === "rout" ? "Rout all foes" : m.objective === "shrine" ? "Hold shrine " + m.rounds + " rounds" :
      m.objective === "gate" ? "Reach the shrine" : "Slay the Dry King",
      n.x, n.y + 122, 12.5, "#e8f9d8", "center", 600);
    text("par " + m.par + " rounds · " + m.foes.length + " foes", n.x, n.y + 140, 12, "#9ad1ff", "center", 600);
    if (!locked) G.buttons.push({ x: n.x - 88, y: n.y - 52, w: 176, h: 206, action: () => { startMusic(); startMission(i); } });
  });
  if (G.blessings.length)
    text("Blessings held: " + G.blessings.join(" · "), W / 2, 672, 15, "#17352c", "center", 700);
  wrap(MISSIONS[Math.min(G.unlocked, MISSIONS.length - 1)].story, 240, 622, 800, 15, "#17352c", 20);
}
function drawHelp() {
  skyBackdrop("#aee7ff", "#e8f9d8");
  ctx.fillStyle = "rgba(13,42,38,.93)";
  rr(190, 40, 900, 640, 22); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.stroke();
  text("HOW TO PLAY", W / 2, 84, 34, "#ffd166", "center", 800);
  const lines = [
    ["The turn order", "Units act by speed, heroes and foes interleaved — watch the queue at the top of the side panel. On a hero's turn: move (blue tiles), then attack, use an ability, or Wait. You may undo the move before acting."],
    ["Forecast combat", "Hover a red foe to see damage, hit chance, counterattack and whether it is lethal — before you commit. Bamboo cover drops hit chance to 75% and cuts damage."],
    ["Terrain", "Flooded paddy: def +1, slow, wet. Terrace: high ground, +1 ranged damage and range. Bamboo: def +2 cover. Channel: deep water — only flyers and swimmers enter; shoved-in ground units take 6 splash and root. Golden rice: Pak Tani harvests +3 there. Shrine stone: heals heroes, and is the objective in two missions."],
    ["The tide", "Every 3 rounds the tide rises: dry tiles beside water flood, wet foes are slowed. Belut's Tide Surge raises it on demand and stuns wet foes. Lightning chains further and hits wet foes for +3."],
    ["Shoves & status", "Heron, buffalo and wing-gale push foes — into channels, into walls (slam -2), out of cover. Root, stun, poison and slow all show as pips under the unit."],
    ["Modes", "Campaign: 6 missions, draft 1 of 3 blessings after each win. Skirmish and Daily Seed: one seeded rout. Endless: escalating waves, score for every foe down. Press D for the enemy danger zone, Tab to inspect, H for this page, M to mute."],
  ];
  let y = 128;
  lines.forEach(([head, body]) => {
    text(head, 240, y, 18, "#7be495", "left", 800);
    y = wrap(body, 240, y + 24, 800, 15, "#e8f9d8", 20) + 34;
  });
  button(520, 616, 240, 46, "Back", () => { G.screen = G.units.length && G.active ? "battle" : "title"; });
}
function drawEnd(won) {
  skyBackdrop(won ? "#ffe9a8" : "#5a6b7a", won ? "#c8f2c0" : "#33424f");
  ctx.fillStyle = "rgba(13,42,38,.90)";
  rr(300, 70, 680, 560, 24); ctx.fill();
  ctx.strokeStyle = won ? "#ffd166" : "#ff8fa3"; ctx.lineWidth = 3; ctx.stroke();
  const r = G.lastResult || { stars: 0, rounds: G.round, kills: G.kills, aliveHeroes: 0, score: 0 };
  text(won ? "🌊 THE WATER RETURNS! 🌊" : "THE TERRACES CRACK…", W / 2, 130, 36, won ? "#ffd166" : "#ff8fa3", "center", 800);
  if (won && G.mode === "campaign") {
    text("★".repeat(r.stars) + "☆".repeat(3 - r.stars), W / 2, 182, 44, "#ffd166", "center", 800);
    text(MISSIONS[G.mission].name + " complete", W / 2, 222, 18, "#e8f9d8", "center", 700);
  }
  text("Rounds " + r.rounds + " · Foes down " + r.kills + " · Sentinels standing " + r.aliveHeroes + " · Score " + r.score,
    W / 2, 258, 17, "#ffffff", "center", 700);
  wrap(won ? "Rain drums on the shrine roof. Seedlings straighten in the bright water, and the village eats tonight."
           : "The channels run to dust — but the sentinels regroup at the shrine. The tide always comes back. Try again, keeper.",
    390, 292, 500, 15.5, "#d7e8dc", 21);
  if (won && G.rewardChoices.length) {
    text("Choose a blessing for the road ahead:", W / 2, 352, 18, "#7be495", "center", 800);
    G.rewardChoices.forEach((b, i) => {
      button(360 + i * 200, 380, 184, 108, b.name.replace("Blessing of ", "✦ "),
        () => applyBlessing(b), { size: 15, color: "#1d6f5f" });
      wrap(b.desc, 372 + i * 200, 452, 160, 12, "rgba(255,255,255,.9)", 15);
    });
  } else if (won && G.mode === "campaign" && G.mission === MISSIONS.length - 1) {
    text("Kemarau is broken. The campaign is yours, keeper of the terraces. 🏆", W / 2, 380, 19, "#ffd166", "center", 800);
    button(470, 420, 340, 52, "Campaign map", () => { G.screen = "campaign"; });
  } else {
    if (won && G.mode !== "campaign")
      button(470, 400, 340, 52, "Play again (new seed)", () => {
        rngState = (Date.now() % 100000) >>> 0;
        startSkirmish(G.mode === "endless" ? "Endless Terraces" : "Skirmish", G.mode === "endless" ? 5 : 7, G.mode === "endless");
      });
    if (!won)
      button(470, 400, 340, 52, "↻ Retry mission", () => {
        if (G.mode === "campaign") startMission(G.mission);
        else startSkirmish(G.seedLabel || "Skirmish", 7, G.mode === "endless");
      }, { hot: "#b23a48" });
  }
  button(400, 540, 220, 48, "Campaign map", () => { G.screen = "campaign"; }, { color: "#24565a" });
  button(660, 540, 220, 48, "Title", () => { G.screen = "title"; }, { color: "#24565a" });
}

// ---------- input ----------
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return { x: (evt.clientX - rect.left) * W / rect.width, y: (evt.clientY - rect.top) * H / rect.height };
}
canvas.addEventListener("mousemove", (evt) => {
  G.mouse = canvasPos(evt);
  const tx = Math.floor((G.mouse.x - OX) / TILE), ty = Math.floor((G.mouse.y - OY) / TILE);
  G.hover = inBounds(tx, ty) ? { x: tx, y: ty } : null;
});
canvas.addEventListener("click", (evt) => {
  unlockAudio();
  startMusic();
  const p = canvasPos(evt);
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { sfx.select(); b.action(); return; }
  }
  if (G.screen !== "battle" || G.busy) return;
  const tx = Math.floor((p.x - OX) / TILE), ty = Math.floor((p.y - OY) / TILE);
  if (!inBounds(tx, ty)) return;
  G.cursor = { x: tx, y: ty };
  const active = G.active;
  if (!active || active.side !== "hero") return;
  const target = unitAt(tx, ty);
  if (G.ability && target && target.side === "foe" && abilityTargets(active, G.ability).includes(target))
    return playerAbility(G.ability, target);
  if (target && target.side === "foe") return playerAttack(target);
  if (G.phase === "move") playerMoveTo(tx, ty);
});
window.addEventListener("keydown", (evt) => {
  const k = evt.key.toLowerCase();
  if (k === "m") { sfx.toggleMute(); return; }
  if (k === "h") { G.screen = G.screen === "help" ? (G.active ? "battle" : "title") : "help"; return; }
  if (G.screen !== "battle") {
    if (k === "enter" && G.screen === "title") G.screen = "campaign";
    return;
  }
  if (k === "d") G.showDanger = !G.showDanger;
  if (k === "arrowleft") G.cursor.x = Math.max(0, G.cursor.x - 1);
  if (k === "arrowright") G.cursor.x = Math.min(COLS - 1, G.cursor.x + 1);
  if (k === "arrowup") G.cursor.y = Math.max(0, G.cursor.y - 1);
  if (k === "arrowdown") G.cursor.y = Math.min(ROWS - 1, G.cursor.y + 1);
  G.hover = { ...G.cursor };
  const active = G.active;
  if (!active || active.side !== "hero" || G.busy) return;
  if (k === " ") { evt.preventDefault(); playerWait(); }
  if (k === "u") playerUndo();
  if (k === "escape") { G.ability = null; }
  if (k === "2" || k === "3") {
    const ability = active.abilities[Number(k) - 2];
    if (ability && !(active.cds[ability.id] > 0)) {
      if (ability.self || ability.aoe) playerAbility(ability, active);
      else G.ability = G.ability === ability ? null : ability;
    }
  }
  if (k === "enter") {
    const target = unitAt(G.cursor.x, G.cursor.y);
    if (G.ability && target && target.side === "foe") playerAbility(G.ability, target);
    else if (target && target.side === "foe") playerAttack(target);
    else if (G.phase === "move") playerMoveTo(G.cursor.x, G.cursor.y);
  }
  if (k === "tab") {
    evt.preventDefault();
    const list = G.units.filter((u) => u.alive);
    const idx = list.findIndex((u) => u.x === G.cursor.x && u.y === G.cursor.y);
    const next = list[(idx + 1) % list.length];
    if (next) { G.cursor = { x: next.x, y: next.y }; G.hover = { ...G.cursor }; }
  }
});
function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + "px";
  canvas.style.height = Math.floor(H * scale) + "px";
}
window.addEventListener("resize", fitCanvas);
fitCanvas();

// ---------- screenshot staging + boot ----------
function stageShot(shot) {
  G.frozen = true; // screenshot staging: no AI timers may advance the scene
  G.tip = TIPS[2];
  if (shot === "title") { G.screen = "title"; return; }
  if (shot === "campaign") { G.unlocked = 3; G.stars = { 0: 3, 1: 2, 2: 3 }; G.screen = "campaign"; return; }
  if (shot === "help") { G.screen = "help"; return; }
  startMission(shot === "forecast" ? 5 : 0);
  if (shot === "battle") {
    G.showDanger = false;
    const heron = heroes()[0];
    G.queue = [heron, ...G.queue.filter((u) => u !== heron)]; G.qIndex = 0;
    G.active = heron; G.selected = heron; G.phase = "move"; G.busy = false;
    G.reachable = reachableTiles(heron);
    G.hover = { x: 5, y: 4 }; G.cursor = { x: 5, y: 4 };
    log("Sari the Heron surveys the flooded paddy — blue tiles are her flight.");
  }
  if (shot === "forecast") {
    const eel = heroes()[4];
    const king = foes().find((f) => f.boss);
    eel.x = king.x - 2; eel.y = king.y;
    G.queue = [eel, ...G.queue.filter((u) => u !== eel)]; G.qIndex = 0;
    G.active = eel; G.selected = eel; G.phase = "act"; G.busy = false;
    G.ability = eel.abilities[0];
    G.hover = { x: king.x, y: king.y }; G.cursor = { x: king.x, y: king.y };
    king.hp = 41;
    G.log = ["The Dry King drinks the last channel dry. Raise the tide, chain the lightning, end the drought.",
      "Belut lines up Chain Lightning on the Dry King, standing in wet paddy."];
  }
  if (shot === "victory") {
    G.kills = 5;
    endBattle(true);
  }
  G.banner = ""; G.bannerUntil = 0;
}
const shot = params.get("shot");
if (shot) stageShot(shot);
else G.tip = pick(TIPS);

let lastFrame = performance.now();
function frame(now) {
  G.time = now;
  G.shake *= 0.88;
  G.buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (G.screen === "title") drawTitle();
  else if (G.screen === "campaign") drawCampaign();
  else if (G.screen === "help") drawHelp();
  else if (G.screen === "victory") drawEnd(true);
  else if (G.screen === "defeat") drawEnd(false);
  else drawBattle();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
