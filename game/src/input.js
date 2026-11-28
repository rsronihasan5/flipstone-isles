// Keyboard and mouse, with the title screen's click-to-capture pointer lock. One-shot
// presses (E for the market, R to restart, 1-4 for the hotbar) are queued so a frame
// never misses a key that was tapped between updates.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouseDown = 0;
    this.clicks = [];
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
    this.locked = false;

    window.addEventListener('keydown', (event) => {
      if (!this.held.has(event.code)) this.pressed.add(event.code);
      this.held.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown |= event.button === 2 ? 2 : 1;
      this.clicks.push({ x: event.clientX, y: event.clientY, button: event.button });
      if (!this.locked && event.button === 0) this.requestLock();
    });
    window.addEventListener('mouseup', (event) => {
      this.mouseDown &= ~(event.button === 2 ? 2 : 1);
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX;
      this.lookY += event.movementY;
    });
    canvas.addEventListener(
      'wheel',
      (event) => {
        this.wheel += Math.sign(event.deltaY);
        event.preventDefault();
      },
      { passive: false },
    );
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
    });
  }

  requestLock() {
    if (this.canvas.requestPointerLock) this.canvas.requestPointerLock();
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code) {
    return this.held.has(code);
  }

  consume(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  consumeClick() {
    return this.clicks.length ? this.clicks.shift() : null;
  }

  takeLook() {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  takeWheel() {
    const value = this.wheel;
    this.wheel = 0;
    return value;
  }

  endFrame() {
    this.pressed.clear();
    this.clicks.length = 0;
  }
}
