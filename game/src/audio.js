// All sound is synthesized WebAudio bleeps: no audio files and no network.
export class Bleeps {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  tone(freq, duration, type = 'square', volume = 0.5, slide = 0) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  mine() {
    this.tone(120 + Math.random() * 40, 0.07, 'square', 0.28, -30);
  }

  breakBlock() {
    this.tone(210, 0.1, 'triangle', 0.4, -120);
    this.tone(90, 0.12, 'square', 0.2, -30);
  }

  place() {
    this.tone(150, 0.08, 'triangle', 0.35, 60);
  }

  shard() {
    this.tone(660, 0.12, 'sine', 0.5, 220);
    window.setTimeout(() => this.tone(990, 0.18, 'sine', 0.45, 180), 70);
    window.setTimeout(() => this.tone(1320, 0.22, 'sine', 0.35, 120), 150);
  }

  flip() {
    this.tone(70, 0.5, 'sawtooth', 0.28, 520);
    this.tone(140, 0.55, 'sine', 0.3, -60);
  }

  hurt() {
    this.tone(180, 0.16, 'sawtooth', 0.4, -90);
  }

  buy() {
    this.tone(520, 0.08, 'square', 0.35, 120);
    window.setTimeout(() => this.tone(780, 0.12, 'square', 0.3, 80), 60);
  }

  fail() {
    this.tone(220, 0.14, 'square', 0.3, -60);
    window.setTimeout(() => this.tone(150, 0.2, 'square', 0.28, -40), 90);
  }

  win() {
    [440, 554, 659, 880].forEach((f, i) => window.setTimeout(() => this.tone(f, 0.25, 'sine', 0.4, 60), i * 110));
  }

  gloom() {
    this.tone(90, 0.6, 'sine', 0.25, 30);
  }
}
