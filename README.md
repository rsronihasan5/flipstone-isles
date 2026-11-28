# flipstone-isles

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/rsronihasan5/flipstone-isles/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/rsronihasan5/flipstone-isles/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**Flipstone Isles** is a first-person voxel sandbox with one rule of the genre turned over: dig to the amber Flipstone bed at the bottom of the world, break it, and gravity reverses. You fall *up*, onto the underside of a hanging isle where the sky is the floor and the hills hang above you. Break Flipstone again to come back down. Six Sky Shards wait between the two gravities — three buried in caves, three in the ceilings of the floating isles — and a day/night Gloom rolls across the surface each night, turning unlit ground to ash. Shards buy a better pick, sky boots and lanterns in the Flipper's Market between flips.

Built from scratch in raw WebGL, no libraries and no network requests.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. `node main.ts` with `MAKEFUN_OUTPUT_DIR=out` writes the submission dossier to `out/`.

**Controls** — WASD move, Space jump, mouse look, LMB mine, RMB place, 1–4 choose block, E open the Flipper's Market, R restart.

## What is in here

- `game/` — the playable game: `index.html` plus one-job ES modules (`world`, `mesher`, `renderer`, `player`, `gloom`, `shards`, `hud`, `audio`, `input`, `shots`).
- `screenshots/` — four real renders of the game (title, mining, the flipped sky isle, and the Gloom's end screen).
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
