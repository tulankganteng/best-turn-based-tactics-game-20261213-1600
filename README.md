# Sawah Sentinels — Tides of the Terraces

An original turn-based tactics game for the make.fun bounty
**best-turn-based-tactics-game-20261213-1600** ("Make the best
turn-based tactics game").

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/tulankganteng/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/tulankganteng/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

## The game

Kemarau, the Dry King, is drinking the rice terraces dry. Five
sentinels — Sari the heron lancer, Bimo the buffalo bulwark, Layang
the kite archer, Pak Tani the sickle farmer, and Belut the storm
eel — defend the flooded paddies on a 12×9 grid, in bright daylight
under a volcano, to a synthesized gamelan-flavoured score.

- **Real tactics core** — initiative turn order (heroes and foes
  interleaved by speed, shown as a queue), movement points with
  terrain costs and path preview, undo before you commit, attack
  ranges with minimums, counterattacks, crits, and a full combat
  forecast (damage / hit % / counter / lethal) before every strike.
- **Terrain is the weapon** — flooded paddy (defence, wet), terrace
  high ground (+1 ranged damage and range), bamboo cover (hit chance
  drops to 75%), deep irrigation channels only flyers and swimmers
  enter, golden rice, lotus pools, shrine stones. Shove raiders into
  channels for 6 splash damage and a root; slam them into rocks.
- **The rising tide** — every 3 rounds the water rises: dry tiles
  beside water flood, wet foes are slowed. Belut's Tide Surge raises
  it on demand and stuns wet foes; chain lightning arcs between
  enemies and hits wet targets for +3.
- **Five heroes, ten abilities** — diving strike and wing gale,
  bund charge and stand guard (shield + taunt), arrow rain and
  pinning shot, golden harvest and sickle sweep, chain lightning
  and tide surge, each on cooldown. Status effects: root, stun,
  poison, slow, shield, taunt.
- **Seven enemy kinds with distinct AI** — flying locusts, drought
  husks, armoured mud crabs, poisonous paddy snakes, ranged
  scarecrow wraiths, charging boars, and Kemarau himself, who calls
  locusts when wounded. The AI scores lethal blows, counters, cover
  and high ground, keeps spitters at range, and batters the shrine
  when that is the objective.
- **Four modes** — a 6-mission campaign (rout, hold-the-shrine,
  reach-the-gate and boss objectives, reinforcement waves, star
  ratings, and a 1-of-3 blessing draft after every victory),
  Skirmish, a date-seeded Daily Seed, and Endless waves with score.
  Campaign progress persists locally.
- **Feel** — everything drawn and synthesized at runtime: terraced
  hills, herons, water shimmer, rice shoots, damage floaters,
  particles, screen shake, and WebAudio plucks and effects.
  Mouse + keyboard (arrows/Enter, Tab inspect, 2/3 abilities,
  D danger zone, Space wait, U undo, H help, M mute), seeded runs
  (`?seed=`), screenshot staging (`?shot=battle|forecast|campaign|victory`).

## Layout

- `game/` — the playable game as static files (`game/index.html`,
  no build step, no network requests): `src/main.js` (engine,
  AI, rendering, input), `src/data.js` (terrain, classes, missions,
  blessings), `src/audio.js` (synthesized music and effects).
- `main.ts` — the hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` via
  `vendor/makefun-game.ts`.
- `screenshots/` — 4 real renders of the game (the opening battle
  with movement range, a chain-lightning forecast on the Dry King,
  the campaign map, and a victory blessing draft).
- `shots.json` — the screenshot staging queries used to take them.

Run locally: `node serve.ts`, then open http://localhost:8080.
Hand in locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see `LICENSE`.
