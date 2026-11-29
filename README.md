[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/rsronihasan5/flipstone-isles/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/rsronihasan5/flipstone-isles/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Flipstone Isles

A first-person voxel sandbox for the browser with one bent rule: **mining amber Flipstone reverses gravity.**
You fall up, land on the underside of a floating island, and the sky becomes the floor while the hills hang
above you. Mine Flipstone again to fall back down. Six Sky Shards are hidden — three in caves below the
surface, three in the ceilings of the floating isles — and each night the Gloom rolls across the isle,
turning unlit grass to ash unless a lantern holds it back.

Raw WebGL 1, plain ES modules, no libraries, no image or audio files and **no network requests**. Everything
(terrain, textures, sounds) is generated at load time from the URL seed.

## Run it

Requires Node.js 22+ and a desktop browser with WebGL.

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open http://localhost:8080 and click to play.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` | Move |
| `Space` | Jump (against gravity, so it pushes away from the surface you hang from) |
| Mouse | Look (pointer lock; inverts when gravity is flipped) |
| Left mouse | Mine the highlighted block (hold to break) |
| Right mouse | Place the selected block |
| `1`–`4` | Select grass / dirt / stone / lantern |
| `E` | Flipper's Market |
| `R` | Rebuild the isle with the same seed |
| `Esc` | Release the mouse |

## The loop

- **Hills and caves.** A 64 × 64 surface with value-noise hills, grass/dirt/stone layers, trees, carved cave
  chambers and the amber Flipstone bed at y 0–2. Small Flipstone vents sit on the surface, one beside spawn.
- **The twist.** Break any Flipstone block and gravity reverses: the camera rolls 180°, mouse look inverts, and
  you fall up until you land on an isle's underside. Break Flipstone again to fall home. Fall damage applies on
  the way down unless the Sky Boots are worn.
- **Sky Shards.** Six glowing, spinning shards: three buried in cave chambers, three hanging from the ceilings
  of the floating isles. Collect all six to clear the isle.
- **The Gloom.** A day/night clock runs each night; a dark front crosses the surface and exposed grass behind it
  becomes ash. Placed lanterns protect a seven-block ring. Standing on ash at night hurts.
- **Flipper's Market (`E`).** Spend shards on the Amber Pick (2.2× mining speed), Sky Boots (higher jump, no fall
  damage) and a bundle of three lanterns. Mining pays credits and the HUD tracks them.

## Files

```
game/index.html          page shell, HUD/title/end/market overlays and styling
game/src/main.js         entry point, seed/shot params, fixed-step loop
game/src/game.js         conductor: input -> mining, building, flips, market, death/win
game/src/world.js        deterministic terrain, caves, trees, isles, shard spawns, ash front
game/src/mesher.js       voxel faces -> triangles with per-face directional shading
game/src/renderer.js     raw WebGL: textured mesh, sky gradient, fog, shards, glows, highlight
game/src/player.js       first-person physics for both gravity directions
game/src/gloom.js        day/night cycle and the advancing Gloom front
game/src/shards.js       the six collectible shards
game/src/hud.js          canvas HUD and the HTML overlays
game/src/textures.js     procedural 16x16 pixel-art texture atlas
game/src/shots.js        deterministic ?shot= scenes
game/src/input.js        keyboard, mouse and pointer lock
game/src/audio.js        synthesized WebAudio bleeps
game/src/config.js       block definitions and tuning
game/src/mat4.js         matrix helpers
game/src/random.js       seeded RNG and value noise
serve.ts                 local static server
main.ts                  hand-in: copies game/ + screenshots/, writes dossier.json
shots.json               the four screenshot scenes
screenshots/             real headless-Chrome renders (1280x720 JPEG)
tools/capture.mjs        CDP screenshot + play-test script (dev only, not in game/)
```

## Screenshots

The four images in `screenshots/` are real renders captured with headless Chrome from
`?shot=start|play|flip|end&seed=7`, matching `shots.json`. Each scene sets a deterministic camera, world
edits and HUD state. To recapture them:

```sh
node tools/capture.mjs --shots
node tools/capture.mjs --playtest   # click-through with console/network assertions
```

## Hand-in

Creates the output directory's `game/`, `screenshots/` and `dossier.json` (the vendored make.fun library
writes the dossier):

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

The output game/ and screenshots/ are replaced on each run, so a run over a populated directory is identical
to a fresh one.

## License

MIT — see `LICENSE`.
