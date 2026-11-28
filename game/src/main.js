// Entry point: build the game over the two stacked canvases and start the loop. If WebGL
// cannot start, say so in plain words instead of leaving a black page.
import { Game } from './game.js';

const view = document.getElementById('view');
const hud = document.getElementById('hud');

function explain(message) {
  const note = document.createElement('div');
  note.id = 'note';
  note.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#eaf5f0;font:16px ui-sans-serif,system-ui,sans-serif;text-align:center;padding:40px;background:#0b1418;';
  note.textContent = message;
  document.body.appendChild(note);
}

window.addEventListener('error', (event) => {
  document.title = `ERR ${event.message}`;
});
window.addEventListener('unhandledrejection', (event) => {
  document.title = `ERR ${event.reason && event.reason.message ? event.reason.message : event.reason}`;
});

try {
  const game = new Game(view, hud, 1337);
  window.__game = game;
  game.start();
} catch (error) {
  console.error(error);
  explain(`Flipstone Isles could not start: ${error.message}. It needs a desktop browser with WebGL.`);
}
