// Entry point: parse seed and shot query params, build the game and run the frame loop.
// `?shot=start|play|flip|end&seed=N` freezes a deterministic scene and sets window.__shotReady
// once it has been rendered, so screenshots can be captured without touching the game.
import { Game } from './game.js';
import { Hud } from './hud.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedNumber = Number(params.get('seed'));
const seed = Number.isFinite(seedNumber) && seedNumber > 0 ? Math.floor(seedNumber) : 7;
const shot = params.get('shot');

const canvas = document.getElementById('view');
const hudCanvas = document.getElementById('hud');
let game;

const hud = new Hud(
  {
    hud: hudCanvas,
    title: document.getElementById('title'),
    end: document.getElementById('end'),
    market: document.getElementById('market'),
    marketShards: document.getElementById('market-shards'),
  },
  (key) => game && game.buy(key),
);

game = new Game(canvas, hud, seed);
window.__game = game;

function showFatal(message) {
  const title = document.getElementById('title');
  if (title) {
    title.classList.remove('hidden');
    title.innerHTML = `<div class="title-card"><h1>FLIPSTONE<br><span>ISLES</span></h1>
      <p class="tagline">${message}</p><div class="subline">This game needs WebGL and a desktop browser.</div></div>`;
  }
}

try {
  if (shot) {
    applyShot(game, shot);
    // Two animation frames let layout, textures and the HUD settle before capture.
    let frames = 0;
    const renderShot = () => {
      game.render();
      frames++;
      if (frames === 2) {
        document.fonts.ready.then(() => {
          game.render();
          window.__shotReady = true;
        });
      }
      if (frames < 4) requestAnimationFrame(renderShot);
    };
    requestAnimationFrame(renderShot);
  } else {
    let last = performance.now();
    let accumulator = 0;
    const STEP = 1 / 60;
    const frame = (now) => {
      const dt = Math.min(0.2, Math.max(0, (now - last) / 1000));
      last = now;
      // Fixed substeps keep mining, gravity and the Gloom at real speed even when a slow
      // software renderer drops the frame rate.
      accumulator += dt;
      let steps = 0;
      while (accumulator >= STEP && steps < 12) {
        game.update(STEP);
        accumulator -= STEP;
        steps++;
      }
      if (steps === 12) accumulator = 0;
      if (game.state === 'title' && !game.freeCamera) game.renderTitle();
      else game.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    window.addEventListener('focus', () => game.audio.ensure());
  }
} catch (error) {
  showFatal(error && error.message ? error.message : 'The isle failed to load.');
  throw error;
}
