// Keyboard, mouse and pointer lock. The game polls held keys, and this module buffers
// mouse deltas and one-shot presses so nothing is missed between frames.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressedKeys = [];
    this.mouseButtons = [false, false, false];
    this.pressedButtons = [];
    this.lookX = 0;
    this.lookY = 0;
    this.locked = false;
    this.onLockChange = null;
    this.enabled = true;

    window.addEventListener('keydown', (event) => {
      if (!this.enabled) return;
      if (['Space', 'Tab', 'KeyE', 'KeyR'].includes(event.code)) event.preventDefault();
      if (!this.keys.has(event.code)) this.pressedKeys.push(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseButtons = [false, false, false];
    });

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX || 0;
      this.lookY += event.movementY || 0;
    });

    canvas.addEventListener('mousedown', (event) => {
      event.preventDefault();
      if (event.button < 3) {
        this.mouseButtons[event.button] = true;
        this.pressedButtons.push(event.button);
      }
      this.requestLock();
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button < 3) this.mouseButtons[event.button] = false;
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.mouseButtons = [false, false, false];
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (this.locked) return;
    const result = this.canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  down(code) {
    return this.keys.has(code);
  }

  consumeLook() {
    const dx = this.lookX;
    const dy = this.lookY;
    this.lookX = 0;
    this.lookY = 0;
    return { dx, dy };
  }

  consumePressed() {
    const list = this.pressedKeys;
    this.pressedKeys = [];
    return list;
  }

  consumeClicks() {
    const list = this.pressedButtons;
    this.pressedButtons = [];
    return list;
  }

  endFrame() {
    this.pressedKeys = [];
    this.pressedButtons = [];
  }
}
