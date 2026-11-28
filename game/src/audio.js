// Every sound is synthesised here with oscillators, so the game ships no audio files and
// nothing is borrowed: a low knock for mining, a rising sweep for a gravity flip, a
// three-note chime for a Shard and a descending groan for the Gloom.
export class Sound {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = true;
  }

  /** Browsers only allow audio after a gesture, so this is called on the first click. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.context = new Ctx();
    this.master = this.context.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.context.destination);
  }

  tone({ freq, to = freq, dur = 0.14, type = 'square', gain = 0.5, delay = 0 }) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const envelope = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + dur);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(envelope);
    envelope.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  mine() {
    this.tone({ freq: 150, to: 90, dur: 0.06, type: 'triangle', gain: 0.18 });
  }

  breakBlock() {
    this.tone({ freq: 190, to: 70, dur: 0.16, type: 'square', gain: 0.3 });
    this.tone({ freq: 90, to: 50, dur: 0.2, type: 'sawtooth', gain: 0.18, delay: 0.02 });
  }

  place() {
    this.tone({ freq: 260, to: 380, dur: 0.09, type: 'triangle', gain: 0.25 });
  }

  flip() {
    this.tone({ freq: 90, to: 720, dur: 0.75, type: 'sine', gain: 0.5 });
    this.tone({ freq: 180, to: 1440, dur: 0.7, type: 'triangle', gain: 0.16, delay: 0.05 });
  }

  shard() {
    this.tone({ freq: 660, dur: 0.18, type: 'sine', gain: 0.4 });
    this.tone({ freq: 880, dur: 0.18, type: 'sine', gain: 0.4, delay: 0.12 });
    this.tone({ freq: 1320, dur: 0.3, type: 'sine', gain: 0.4, delay: 0.24 });
  }

  hurt() {
    this.tone({ freq: 220, to: 60, dur: 0.3, type: 'sawtooth', gain: 0.4 });
  }

  buy() {
    this.tone({ freq: 520, to: 600, dur: 0.08, type: 'square', gain: 0.3 });
    this.tone({ freq: 780, to: 900, dur: 0.12, type: 'square', gain: 0.25, delay: 0.08 });
  }

  gloom() {
    this.tone({ freq: 60, to: 40, dur: 1.8, type: 'sawtooth', gain: 0.28 });
    this.tone({ freq: 92, to: 48, dur: 1.6, type: 'sine', gain: 0.18, delay: 0.1 });
  }

  win() {
    this.tone({ freq: 523, dur: 0.22, type: 'sine', gain: 0.4 });
    this.tone({ freq: 659, dur: 0.22, type: 'sine', gain: 0.4, delay: 0.16 });
    this.tone({ freq: 784, dur: 0.5, type: 'sine', gain: 0.4, delay: 0.32 });
    this.tone({ freq: 1046, dur: 0.7, type: 'triangle', gain: 0.2, delay: 0.5 });
  }

  lose() {
    this.tone({ freq: 300, to: 80, dur: 0.9, type: 'triangle', gain: 0.45 });
    this.tone({ freq: 150, to: 50, dur: 1.2, type: 'sawtooth', gain: 0.3, delay: 0.15 });
  }
}
