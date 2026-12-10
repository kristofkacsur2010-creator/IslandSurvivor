/* ============================================================
   Procedural audio — chill island music, ocean ambience and SFX.
   No external files: every sound is synthesised in the browser.
   ============================================================ */

const NOTE = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5,
};

const CHORDS = [
  { root: "C3", fifth: "G3", notes: ["C4", "E4", "G4", "B4"], melody: ["E5", "G5", "C5", "D5"] },
  { root: "A2", fifth: "E3", notes: ["A3", "C4", "E4", "G4"], melody: ["C5", "E5", "A5", "G5"] },
  { root: "F2", fifth: "C3", notes: ["F3", "A3", "C4", "E4"], melody: ["A4", "C5", "F4", "G4"] },
  { root: "G2", fifth: "D3", notes: ["G3", "B3", "D4", "F4"], melody: ["B4", "D5", "G5", "A5"] },
];

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.musicTimer = null;
    this.ambience = null;
    this.playing = false;
    this.step = 0;
    this.nextNoteTime = 0;
    this.bpm = 76;
    this.failed = false;
  }

  init() {
    if (this.ctx || this.failed) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.failed = true;
      return;
    }
    try {
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.settings.muted ? 0 : 1;
      this.master.connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = (this.settings.music / 100) * 0.5;
      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.value = 3600;
      this.musicBus.connect(musicFilter);
      musicFilter.connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = (this.settings.sfx / 100) * 0.8;
      this.sfxBus.connect(this.master);

      this.noiseBuffer = this.makeNoise(1.2);
      this.createAmbience();
      document.addEventListener("pointerdown", () => this.unlock(), { passive: true });
    } catch {
      this.failed = true;
    }
  }

  unlock() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2 + white * 0.25;
    }
    return buffer;
  }

  createAmbience() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 780;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.ambience = { src, gain, filter };

    // soft wind layer
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = "bandpass";
    wf.frequency.value = 420;
    wf.Q.value = 0.8;
    const wg = ctx.createGain();
    wg.gain.value = 0.012;
    wind.connect(wf);
    wf.connect(wg);
    wg.connect(this.master);
    wind.start();
  }

  setVolumes(settings) {
    this.settings = settings;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : 1, now, 0.05);
    this.musicBus.gain.setTargetAtTime((settings.music / 100) * 0.5, now, 0.06);
    this.sfxBus.gain.setTargetAtTime((settings.sfx / 100) * 0.8, now, 0.06);
    if (settings.music <= 0 || settings.muted) this.stopMusic();
    else if (this.playing === false && this.startedMusic) this.startMusic();
  }

  /* ---------------- music ---------------- */

  startMusic() {
    this.init();
    if (!this.ctx) return;
    this.startedMusic = true;
    if (this.playing) return;
    if (this.settings.muted || this.settings.music <= 0) return;
    this.playing = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.12;
    const tick = () => {
      if (!this.playing || !this.ctx) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.6) {
        this.scheduleStep(this.step, this.nextNoteTime);
        this.step++;
        this.nextNoteTime += 30 / this.bpm;
      }
    };
    tick();
    this.musicTimer = setInterval(tick, 120);
  }

  stopMusic() {
    this.playing = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  tone(freq, time, dur, { type = "sine", gain = 0.05, bus = this.musicBus, attack = 0.01, release = null, detune = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (detune) osc.detune.setValueAtTime(detune, time);
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + (release ?? 0));
    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + dur + (release ?? 0) + 0.02);
    return osc;
  }

  scheduleStep(step, time) {
    const bar = Math.floor(step / 8) % CHORDS.length;
    const beat = step % 8;
    const chord = CHORDS[bar];
    const ctx = this.ctx;

    // Bass — root on 1 and 5, fifth on 3
    if (beat === 0 || beat === 3 || beat === 5) {
      const note = beat === 3 ? chord.fifth : chord.root;
      this.tone(NOTE[note], time, 1.5, { type: "triangle", gain: 0.085, attack: 0.02 });
    }

    // Warm marimba arpeggio
    if (beat % 2 === 0) {
      const idx = (beat / 2 + bar) % chord.notes.length;
      const note = chord.notes[idx];
      this.tone(NOTE[note], time, 1.1, { type: "triangle", gain: 0.035, attack: 0.008 });
      this.tone(NOTE[note] * 2, time, 0.45, { type: "sine", gain: 0.012, attack: 0.004 });
    }

    // Sparse melody, one or two notes per bar
    if (beat === 2 || beat === 6) {
      if (Math.random() < 0.62) {
        const note = chord.melody[Math.floor(Math.random() * chord.melody.length)];
        this.tone(NOTE[note], time + 0.02, 0.85, { type: "sine", gain: 0.028, attack: 0.02, release: 0.2 });
      }
    }

    // shaker on offbeats
    if (beat % 2 === 1) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 5200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(0.018, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicBus);
      src.start(time, Math.random() * 0.4, 0.09);
    }

    // distant seabird every other bar
    if (beat === 7 && Math.random() < 0.3) {
      const osc = this.tone(1180, time + 0.08, 0.12, { type: "sine", gain: 0.012, attack: 0.01 });
      if (osc) {
        osc.frequency.exponentialRampToValueAtTime(720, time + 0.3);
      }
    }
  }

  /* ---------------- SFX ---------------- */

  noise(dur = 0.15, { freq = 900, type = "lowpass", gain = 0.12, q = 0.8, sweep = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const time = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, time);
    if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(60, sweep), time + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(time, Math.random() * 0.3, dur + 0.05);
  }

  sfxTone(freq, dur = 0.15, { type = "sine", gain = 0.1, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const time = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), time + dur);
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  play(name) {
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    switch (name) {
      case "click":
        this.sfxTone(720, 0.06, { type: "triangle", gain: 0.06, slide: 880 });
        break;
      case "chop":
        this.noise(0.12, { freq: 620, gain: 0.16, sweep: 180 });
        this.sfxTone(150, 0.1, { type: "triangle", gain: 0.09, slide: 70 });
        break;
      case "mine":
        this.sfxTone(520, 0.08, { type: "square", gain: 0.045, slide: 240 });
        this.noise(0.16, { freq: 2600, type: "highpass", gain: 0.09, sweep: 900 });
        this.sfxTone(110, 0.14, { type: "triangle", gain: 0.1, slide: 60 });
        break;
      case "pick":
        this.sfxTone(660, 0.07, { type: "triangle", gain: 0.06, slide: 990 });
        break;
      case "pickup":
        this.sfxTone(780, 0.09, { type: "sine", gain: 0.07, slide: 1180 });
        this.sfxTone(1180, 0.06, { type: "sine", gain: 0.04, slide: 1500, delay: 0.05 });
        break;
      case "craft":
        [523, 659, 784].forEach((f, i) => this.sfxTone(f, 0.2, { type: "triangle", gain: 0.07, delay: i * 0.07 }));
        break;
      case "place":
        this.noise(0.16, { freq: 300, gain: 0.16, sweep: 100 });
        this.sfxTone(90, 0.18, { type: "sine", gain: 0.13, slide: 50 });
        break;
      case "eat":
        this.noise(0.18, { freq: 500, gain: 0.1, sweep: 180 });
        this.sfxTone(220, 0.1, { type: "triangle", gain: 0.05, delay: 0.06 });
        break;
      case "drink":
        this.sfxTone(340, 0.18, { type: "sine", gain: 0.06, slide: 560 });
        break;
      case "attack":
        this.noise(0.15, { freq: 1800, type: "bandpass", gain: 0.08, q: 1.2, sweep: 500 });
        break;
      case "hit":
        this.noise(0.1, { freq: 900, gain: 0.14, sweep: 200 });
        this.sfxTone(160, 0.12, { type: "square", gain: 0.055, slide: 60 });
        break;
      case "hurt":
        this.sfxTone(300, 0.28, { type: "sawtooth", gain: 0.07, slide: 90 });
        this.noise(0.18, { freq: 700, gain: 0.1, sweep: 160 });
        break;
      case "death":
        [440, 330, 262, 196].forEach((f, i) => this.sfxTone(f, 0.4, { type: "triangle", gain: 0.09, delay: i * 0.22, slide: f * 0.8 }));
        break;
      case "splash":
        this.noise(0.3, { freq: 1400, type: "bandpass", gain: 0.07, q: 0.7, sweep: 400 });
        break;
      case "objective":
        [659, 784, 988, 1319].forEach((f, i) => this.sfxTone(f, 0.28, { type: "sine", gain: 0.065, delay: i * 0.08 }));
        break;
      case "sleep":
        [392, 330, 262, 196].forEach((f, i) => this.sfxTone(f, 0.6, { type: "sine", gain: 0.055, delay: i * 0.2 }));
        break;
      case "alert":
        this.sfxTone(220, 0.2, { type: "square", gain: 0.035 });
        this.sfxTone(208, 0.3, { type: "square", gain: 0.03, delay: 0.12 });
        break;
      case "error":
        this.sfxTone(180, 0.14, { type: "square", gain: 0.04, slide: 120 });
        break;
      default:
        break;
    }
  }
}
