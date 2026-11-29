// Headless Chrome capture and play-test over the DevTools protocol (no npm packages).
//   node tools/capture.mjs --shots            capture the 4 shots into screenshots/
//   node tools/capture.mjs --playtest         click through the served game, report errors
//   node tools/capture.mjs --shots --playtest both
// Uses the Chromium that Playwright installed on this machine.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME =
  process.env.CHROME_PATH ||
  join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const PORT = Number(process.env.CAPTURE_PORT || 8099);
const CDP_PORT = Number(process.env.CDP_PORT || 9333);
const BASE = `http://localhost:${PORT}`;
const doShots = process.argv.includes('--shots');
const doPlaytest = process.argv.includes('--playtest');
const onlyShot = (() => {
  const i = process.argv.indexOf('--only');
  return i >= 0 ? process.argv[i + 1] : null;
})();

const SHOTS = [
  ['1-start.jpg', '?shot=start&seed=7'],
  ['2-play.jpg', '?shot=play&seed=7'],
  ['3-flip.jpg', '?shot=flip&seed=7'],
  ['4-end.jpg', '?shot=end&seed=7'],
];

function startServer() {
  const proc = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 8000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('http://localhost')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
  });
}

function launchChrome(profile) {
  rmSync(profile, { recursive: true, force: true });
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1280,720',
    '--force-device-scale-factor=1',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${CDP_PORT}`,
    'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', (d) => {
    const line = String(d);
    if (/error|fatal/i.test(line) && !/dbus|gpu_init|Fontconfig|sandbox/i.test(line)) process.stderr.write(`[chrome] ${line}`);
  });
  return proc;
}

async function cdpVersion() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(150);
  }
  throw new Error('Chrome DevTools endpoint did not come up');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 20000);
    });
  }
  close() {
    this.ws.close();
  }
}

async function connectPage() {
  const target = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', reject);
  });
  const cdp = new Cdp(socket);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  return cdp;
}

function collectProblems(cdp) {
  const problems = [];
  const external = new Set();
  for (const msg of cdp.events) {
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      problems.push(`exception: ${d.exception?.description || d.text}`);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      problems.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      problems.push(`log: ${msg.params.entry.text}`);
    }
    if (msg.method === 'Network.requestWillBeSent') {
      const url = msg.params.request.url;
      if (/^https?:/i.test(url) && !url.startsWith(BASE)) external.add(url);
    }
  }
  return { problems, external: [...external] };
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function waitReady(cdp, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await evaluate(cdp, 'window.__shotReady === true')) return;
    } catch {}
    await sleep(120);
  }
  throw new Error('window.__shotReady never became true');
}

async function captureShot(cdp, name, query) {
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url: `${BASE}/${query}` });
  await waitReady(cdp);
  await sleep(350);
  if (process.argv.includes('--debug')) {
    const info = await evaluate(
      cdp,
      `(() => {
        const g = window.__game; const gl = g.renderer.gl;
        return JSON.stringify({
          verts: g.renderer.meshVertexCount,
          err: gl.getError(),
          cull: gl.getParameter(gl.CULL_FACE),
          view: Array.from(g.buildView().view).map(n => +n.toFixed(3)),
          eye: g.buildView().eye,
          fwd: g.buildView().forward,
          cam: g.freeCamera,
          attrs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
          viewport: Array.from(gl.getParameter(gl.VIEWPORT)),
        });
      })()`,
    );
    console.log(info);
    await evaluate(cdp, 'window.__game.renderer.gl.disable(window.__game.renderer.gl.CULL_FACE)');
    await evaluate(cdp, 'window.__game.render()');
    await sleep(200);
    const dbg = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, fromSurface: true });
    writeFileSync('/tmp/debug-nocull.jpg', Buffer.from(dbg.data, 'base64'));
    console.log('wrote /tmp/debug-nocull.jpg');
  }
  const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, fromSurface: true });
  const bytes = Buffer.from(shot.data, 'base64');
  mkdirSync('screenshots', { recursive: true });
  writeFileSync(join('screenshots', name), bytes);
  const { problems, external } = collectProblems(cdp);
  const size = `${(bytes.length / 1024).toFixed(0)} KiB`;
  console.log(`captured screenshots/${name} (${size}) errors=${problems.length} external=${external.length}`);
  for (const p of problems) console.log(`  ${p}`);
  for (const u of external) console.log(`  external: ${u}`);
  return { name, bytes: bytes.length, problems, external };
}

async function playtest(cdp) {
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url: `${BASE}/?seed=7` });
  await sleep(1800);
  const stateBefore = await evaluate(cdp, 'window.__game ? window.__game.state : "no game"');
  // Click the canvas to start (title screen).
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 400, button: 'left', clickCount: 1 });
  await sleep(900);
  const stateAfter = await evaluate(cdp, 'window.__game.state');
  // Walk forward and mine for a moment.
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await sleep(700);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
  await sleep(1400);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await sleep(250);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await sleep(600);
  // Close the market, aim at the ground and actually mine a block.
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await sleep(120);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  await evaluate(cdp, 'window.__game.player.pitch = -0.95');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
  await sleep(500);
  const mouseDebug = await evaluate(cdp, 'JSON.stringify({ down: window.__game.input.mouseButtons, target: window.__game.target, progress: window.__game.miningProgress, market: window.__game.marketOpen, locked: window.__game.input.locked })');
  await sleep(1500);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 360, button: 'left', clickCount: 1 });
  const mined = await evaluate(cdp, 'JSON.stringify({ mined: window.__game.mined, credits: window.__game.credits, target: window.__game.target && window.__game.target.y })');
  console.log(`playtest mouse: ${mouseDebug}`);

  // Flip up onto the isle ceiling, then flip back down from a second vent block.
  const flip = await evaluate(
    cdp,
    `(async () => {
      const g = window.__game; const w = g.world; const v = w.flipVents[0];
      g.player.feet.x = v.x + 0.5; g.player.feet.z = v.z + 2.6;
      g.player.feet.y = w.surfaceHeight(v.x, v.z + 2) + 1.2; g.player.vel = {x:0,y:0,z:0};
      g.handleBreak({ x: v.x, y: v.y, z: v.z });
      await new Promise(r => setTimeout(r, 1900));
      const up = { flipped: g.player.flipped, feetY: g.player.feet.y, grounded: g.player.grounded, shards: g.shards.collected };
      const v2 = w.flipVents[2] || w.flipVents[1];
      g.handleBreak({ x: v2.x, y: v2.y, z: v2.z });
      await new Promise(r => setTimeout(r, 2600));
      const down = { flipped: g.player.flipped, feetY: g.player.feet.y, grounded: g.player.grounded, health: g.player.health };
      const s = g.shards.items.find(i => i.cave && !i.collected) || g.shards.items[0];
      g.player.feet.x = s.x; g.player.feet.y = s.y - 1.2; g.player.feet.z = s.z; g.player.vel = {x:0,y:0,z:0};
      await new Promise(r => setTimeout(r, 400));
      const found = g.shards.collected;
      g.shardsHeld = 2; g.buy('pick');
      const bought = { pick: g.upgrades.pick, held: g.shardsHeld, heldAfter: g.shardsHeld };
      const px = Math.floor(g.player.feet.x) + 2, pz = Math.floor(g.player.feet.z);
      const py = Math.floor(g.player.feet.y) + 2;
      g.selected = 2; g.placeBlock({ x: px, y: py, z: pz, nx: 0, ny: 1, nz: 0 });
      const placed = g.world.get(px, py + 1, pz);
      return JSON.stringify({ up, down, collected: found, credits: g.credits, bought, placed });
    })()`,
  );

  const summary = await evaluate(
    cdp,
    'JSON.stringify({ state: window.__game.state, market: window.__game.marketOpen, credits: window.__game.credits, mined: window.__game.mined, shards: window.__game.shards.collected, pos: window.__game.player.feet, flipped: window.__game.player.flipped, guy: !!window.__game })',
  );
  const { problems, external } = collectProblems(cdp);
  console.log(`playtest: before=${stateBefore} after=${stateAfter}`);
  console.log(`playtest mined: ${mined}`);
  console.log(`playtest flip: ${flip}`);
  console.log(`playtest state: ${summary}`);
  console.log(`playtest: ${problems.length} console errors, ${external.length} external requests`);
  for (const p of problems) console.log(`  ${p}`);
  for (const u of external) console.log(`  external: ${u}`);
  return { problems, external, summary: JSON.parse(summary) };
}

const server = await startServer();
const chrome = launchChrome(`/tmp/flipstone-chrome-${process.pid}`);
let cdp;
let failed = false;
try {
  await cdpVersion();
  cdp = await connectPage();
  if (doShots) {
    const results = [];
    for (const [name, query] of SHOTS) {
      if (onlyShot && !name.startsWith(onlyShot)) continue;
      results.push(await captureShot(cdp, name, query));
    }
    const bad = results.filter((r) => r.problems.length || r.external.length);
    if (bad.length) failed = true;
  }
  if (doPlaytest) {
    const result = await playtest(cdp);
    if (result.problems.length || result.external.length) failed = true;
  }
} catch (error) {
  console.error(error);
  failed = true;
} finally {
  try { cdp?.close(); } catch {}
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}
process.exit(failed ? 1 : 0);
