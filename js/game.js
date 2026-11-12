/* ============================================================
 * Game — state machine, HUD, overlays, WebAudio sound.
 * Talks to the sketch through window.Cargame (defined in sketch.js)
 * ============================================================ */

class SoundFX {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.engine = null;
    this.noiseBuffer = null;
    this.lastScrub = -1;
    this.lastThump = -1;
    this.buffers = {};
    this.loading = false;
    this.engineNode = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.engineVehicle = null;
    this.bgmAudio = null;
    this.audioFiles = {
      engine_buggy: 'assets/sounds/engine_buggy.wav',
      'engine-buggy': 'assets/sounds/engine_buggy.wav',
      'engine-rallycar': 'assets/sounds/engine-rallycar.ogg',
      engine_rallycar: 'assets/sounds/engine-rallycar.ogg',
      engine_moto: 'assets/sounds/engine_moto.wav',
      'engine-moto': 'assets/sounds/engine_moto.wav',
      'engine-fastbike-low': 'assets/sounds/engine-fastbike-low.ogg',
      engine_fastbike_low: 'assets/sounds/engine-fastbike-low.ogg',
      coin: 'assets/sounds/coin.wav',
      fuel: 'assets/sounds/fuel.wav',
      refuel: 'assets/sounds/refuel.ogg',
      crash: 'assets/sounds/crash.ogg',
      bone_crack: 'assets/sounds/bone-crack.ogg',
      'bone-crack': 'assets/sounds/bone-crack.ogg',
      thump: 'assets/sounds/thump.ogg',
      crash01: 'assets/sounds/crash01.ogg',
      crash02: 'assets/sounds/crash02.ogg',
      crash03: 'assets/sounds/crash03.ogg',
      crash04: 'assets/sounds/crash04.ogg',
      stunt: 'assets/sounds/stunt.ogg',
      click: 'assets/sounds/click.wav',
      upgrade: 'assets/sounds/upgrade.wav',
      wrench: 'assets/sounds/wrench.ogg',
      purchase: 'assets/sounds/purchase.ogg',
      engine_car: 'assets/sounds/engine_car.wav',
      engine_truck: 'assets/sounds/engine_truck.wav',
      'engine-automobile': 'assets/sounds/engine-automobile.ogg',
      engine_automobile: 'assets/sounds/engine-automobile.ogg',
      'engine-monster': 'assets/sounds/engine-monster.ogg',
      engine_monster: 'assets/sounds/engine-monster.ogg',
      tire_squeal: 'assets/sounds/tire-squeal.ogg',
      'tire-squeal': 'assets/sounds/tire-squeal.ogg',
      fuelwarning: 'assets/sounds/8bit-sfx-fuelwarning.ogg',
      '8bit-sfx-fuelwarning': 'assets/sounds/8bit-sfx-fuelwarning.ogg'
    };
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) {
        try { this.ctx.resume(); } catch (e) {}
      }
      return;
    }
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      this.ctx = new AC();

      // Master gain for instantaneous mute/unmute of all audio sub-graphs
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // Synthetic engine fallback: sawtooth -> lowpass -> gain
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc.connect(lp); lp.connect(gain); gain.connect(this.masterGain || this.ctx.destination);
      try { osc.start(); } catch (e) {}
      this.engine = { osc, lp, gain };

      const length = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

      // Preload recorded sound buffers
      this.loadBuffers();
    } catch (e) {}
  }

  _storeBuffer(key, decoded) {
    if (!decoded) return;
    this.buffers[key] = decoded;
    const altKey = key.includes('-') ? key.replace(/-/g, '_') : key.replace(/_/g, '-');
    this.buffers[altKey] = decoded;
    const norm = key.replace(/-/g, '_');
    if (norm === 'refuel' || (norm === 'fuel' && !this.buffers['fuel'])) {
      this.buffers['fuel'] = decoded;
      this.buffers['refuel'] = decoded;
    }
    if (norm === 'bone_crack' || (norm === 'crash' && !this.buffers['crash'])) {
      this.buffers['crash'] = decoded;
      this.buffers['bone_crack'] = decoded;
      this.buffers['bone-crack'] = decoded;
    }
    if (norm === 'wrench' || (norm === 'upgrade' && !this.buffers['upgrade'])) {
      this.buffers['upgrade'] = decoded;
      this.buffers['wrench'] = decoded;
    }
    if (norm === 'engine_automobile' || (norm === 'engine_car' && !this.buffers['engine_car'])) {
      this.buffers['engine_car'] = decoded;
      this.buffers['engine-automobile'] = decoded;
      this.buffers['engine_automobile'] = decoded;
    }
    if (norm === 'engine_monster' || (norm === 'engine_truck' && !this.buffers['engine_truck'])) {
      this.buffers['engine_truck'] = decoded;
      this.buffers['engine-monster'] = decoded;
      this.buffers['engine_monster'] = decoded;
    }
    if (norm === 'engine_buggy' || norm === 'engine_rallycar') {
      this.buffers['engine_buggy'] = decoded;
      this.buffers['engine-buggy'] = decoded;
      this.buffers['engine-rallycar'] = decoded;
      this.buffers['engine_rallycar'] = decoded;
    }
    if (norm === 'engine_moto' || norm === 'engine_fastbike_low') {
      this.buffers['engine_moto'] = decoded;
      this.buffers['engine-moto'] = decoded;
      this.buffers['engine-fastbike-low'] = decoded;
      this.buffers['engine_fastbike_low'] = decoded;
    }
    if (norm === '8bit_sfx_fuelwarning' || (norm === 'fuelwarning' && !this.buffers['fuelwarning'])) {
      this.buffers['fuelwarning'] = decoded;
      this.buffers['8bit-sfx-fuelwarning'] = decoded;
      this.buffers['8bit_sfx_fuelwarning'] = decoded;
    }
    if (norm === 'tire_squeal') {
      this.buffers['tire_squeal'] = decoded;
      this.buffers['tire-squeal'] = decoded;
    }
  }

  async loadBuffers() {
    if (this.loading || !this.ctx) return;
    this.loading = true;

    // 1. Instant offline Base64 data decoding (works on file:// protocol without CORS blocking)
    if (typeof window !== 'undefined' && window.TURBO_AUDIO_DATA && Object.keys(window.TURBO_AUDIO_DATA).length > 0) {
      for (const [key, base64] of Object.entries(window.TURBO_AUDIO_DATA)) {
        try {
          const binary = atob(base64);
          const len = binary.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
          this.ctx.decodeAudioData(bytes.buffer, (decoded) => {
            this._storeBuffer(key, decoded);
          }, () => {});
        } catch (e) {}
      }
      return;
    }

    // 2. HTTP fetch fallback
    if (typeof fetch === 'function') {
      for (const [key, path] of Object.entries(this.audioFiles)) {
        try {
          fetch(path)
            .then((res) => (res && res.ok ? res.arrayBuffer() : null))
            .then((buf) => {
              if (buf && this.ctx) {
                this.ctx.decodeAudioData(buf, (decoded) => {
                  this._storeBuffer(key, decoded);
                }, () => {});
              }
            })
            .catch(() => {});
        } catch (e) {}
      }
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      try { return this.ctx.suspend(); } catch (e) {}
    }
    return Promise.resolve();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try { return this.ctx.resume(); } catch (e) {}
    }
    return Promise.resolve();
  }

  setupEngineSource(vehicleId) {
    if (!this.ctx) return null;
    let bufKey = 'engine_car';
    if (vehicleId === 'monster') bufKey = 'engine_truck';
    else if (vehicleId === 'buggy') bufKey = 'engine_buggy';
    else if (vehicleId === 'moto') bufKey = 'engine_moto';

    const buffer = this.buffers[bufKey] ||
      (vehicleId === 'monster' ? (this.buffers['engine-monster'] || this.buffers['engine_monster'] || this.buffers['engine_truck']) :
       vehicleId === 'buggy' ? (this.buffers['engine-rallycar'] || this.buffers['engine_rallycar'] || this.buffers['engine_buggy'] || this.buffers['engine_car']) :
       vehicleId === 'moto' ? (this.buffers['engine-fastbike-low'] || this.buffers['engine_fastbike_low'] || this.buffers['engine_moto'] || this.buffers['engine_car']) :
       (this.buffers['engine-automobile'] || this.buffers['engine_automobile'] || this.buffers['engine_car']));
    if (!buffer) return null;

    if (this.engineNode) {
      if (this.engineVehicle === bufKey) return this.engineNode;
      try {
        this.engineNode.stop();
        this.engineNode.disconnect();
      } catch (e) {}
      this.engineNode = null;
      if (this.engineFilter) {
        try { this.engineFilter.disconnect(); } catch (e) {}
        this.engineFilter = null;
      }
      if (this.engineGain) {
        try { this.engineGain.disconnect(); } catch (e) {}
        this.engineGain = null;
      }
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = vehicleId === 'monster' ? 1000 : (vehicleId === 'moto' ? 2200 : (vehicleId === 'buggy' ? 1800 : 1400));
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain || this.ctx.destination);
      src.start(0);
      this.engineNode = src;
      this.engineFilter = lp;
      this.engineGain = gain;
      this.engineVehicle = bufKey;

      if (this.engine && this.engine.gain) {
        this.engine.gain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      return this.engineNode;
    } catch (e) {
      return null;
    }
  }

  updateEngine(speed, throttle) {
    let boosting = false;
    try { boosting = !!(typeof window !== 'undefined' && window.Cargame && window.Cargame.getNitro && window.Cargame.getNitro().active); } catch (e) {}
    const s = (typeof speed === 'number' && !isNaN(speed)) ? speed : 0;
    let thr = (typeof throttle === 'number' && !isNaN(throttle)) ? throttle : (throttle ? 1 : 0);
    if (boosting) thr = Math.max(thr, 1);
    const t = this.ctx ? this.ctx.currentTime : 0;
    const v = (typeof Game !== 'undefined' && Game.selectedVehicle) ? Game.selectedVehicle : 'climber';
    const sampleEngine = this.setupEngineSource(v);

    if (sampleEngine && this.engineGain && this.engineFilter) {
      const isTruck = v === 'monster';
      const isMoto = v === 'moto';
      const isBuggy = v === 'buggy';
      const absSpeed = Math.abs(s);

      // Calibrated comfortable engine volume (soft, pleasant, leaves room for BGM & SFX)
      const maxDriveGain = isTruck ? 0.18 : (isMoto ? 0.13 : (isBuggy ? 0.16 : 0.16));
      const idleGain = isTruck ? 0.07 : (isMoto ? 0.045 : 0.055);
      const targetGain = this.muted ? 0 : (thr ? maxDriveGain : idleGain);

      // Unique vehicle acoustic rev curves
      const baseRate = isTruck ? 0.65 : (isMoto ? 1.05 : (isBuggy ? 0.95 : 0.82));
      const speedScale = isTruck ? 0.007 : (isMoto ? 0.014 : (isBuggy ? 0.013 : 0.010));
      const throttleBoost = isTruck ? 0.18 : (isMoto ? 0.28 : (isBuggy ? 0.24 : 0.20));
      const rate = baseRate + clamp(absSpeed, 0, 90) * speedScale + (thr ? throttleBoost : 0) + (boosting ? 0.20 : 0);

      const baseCutoff = isTruck ? 650 : (isMoto ? 1500 : (isBuggy ? 1200 : 950));
      const cutoff = baseCutoff + clamp(absSpeed, 0, 90) * (isTruck ? 20 : (isMoto ? 35 : 28)) + (thr ? (isTruck ? 400 : (isMoto ? 800 : 600)) : 0);

      if (this._lastEngineGain == null || Math.abs(targetGain - this._lastEngineGain) > 0.005) {
        this._lastEngineGain = targetGain;
        this.engineGain.gain.setTargetAtTime(targetGain, t, 0.06);
      }
      if (this._lastEngineRate == null || Math.abs(rate - this._lastEngineRate) > 0.012) {
        this._lastEngineRate = rate;
        sampleEngine.playbackRate.setTargetAtTime(rate, t, 0.05);
      }
      if (this._lastEngineCutoff == null || Math.abs(cutoff - this._lastEngineCutoff) > 12) {
        this._lastEngineCutoff = cutoff;
        this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.07);
      }

      if (this.engine && this.engine.gain && this._lastSynthZero !== true) {
        this._lastSynthZero = true;
        this.engine.gain.gain.setTargetAtTime(0, t, 0.05);
      }
      return;
    }

    if (!this.engine || !this.engine.gain) return;
    this._lastSynthZero = false;
    const g = this.muted ? 0 : (thr ? 0.075 : 0.03);
    const f = 52 + clamp(s, 0, 80) * 2.4 + (thr ? 26 : 0) + (boosting ? 30 : 0);
    if (this._lastSynthG == null || Math.abs(g - this._lastSynthG) > 0.004) {
      this._lastSynthG = g;
      this.engine.gain.gain.setTargetAtTime(g, t, 0.08);
    }
    if (this._lastSynthF == null || Math.abs(f - this._lastSynthF) > 1.5) {
      this._lastSynthF = f;
      this.engine.osc.frequency.setTargetAtTime(f, t, 0.06);
      this.engine.lp.frequency.setTargetAtTime(500 + s * 18, t, 0.1);
    }
  }

  silenceEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) {
      if (this.muted) {
        try {
          this.engineGain.gain.cancelScheduledValues(t);
          this.engineGain.gain.setValueAtTime(0, t);
          this.engineGain.gain.value = 0;
        } catch (e) {
          this.engineGain.gain.setTargetAtTime(0, t, 0.05);
        }
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.12);
      }
    }
    if (this.engine && this.engine.gain) {
      if (this.muted) {
        try {
          this.engine.gain.gain.cancelScheduledValues(t);
          this.engine.gain.gain.setValueAtTime(0, t);
          this.engine.gain.gain.value = 0;
        } catch (e) {
          this.engine.gain.gain.setTargetAtTime(0, t, 0.05);
        }
      } else {
        this.engine.gain.gain.setTargetAtTime(0, t, 0.15);
      }
    }
  }

  playBuffer(name, vol = 0.3, pitch = 1.0) {
    if (!this.ctx || this.muted) return false;
    const buf = this.buffers[name];
    if (!buf) return false;
    try {
      const v = (typeof vol === 'number' && !isNaN(vol)) ? Math.max(0, Math.min(2, vol)) : 0.3;
      const p = (typeof pitch === 'number' && !isNaN(pitch) && pitch > 0) ? pitch : 1.0;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = p;
      const g = this.ctx.createGain();
      g.gain.value = v;
      src.connect(g);
      g.connect(this.masterGain || this.ctx.destination);
      src.onended = () => {
        try { src.disconnect(); } catch (e) {}
        try { g.disconnect(); } catch (e) {}
      };
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  blip(freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    try {
      const f = (typeof freq === 'number' && !isNaN(freq) && freq > 0) ? freq : 440;
      const d = (typeof dur === 'number' && !isNaN(dur) && dur > 0) ? dur : 0.1;
      const v = (typeof vol === 'number' && !isNaN(vol) && vol > 0) ? vol : 0.12;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.5, t + d);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g); g.connect(this.masterGain || this.ctx.destination);
      o.onended = () => {
        try { o.disconnect(); } catch (e) {}
        try { g.disconnect(); } catch (e) {}
      };
      o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }

  noise(freq, dur, vol, cutoff) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    try {
      const f = (typeof freq === 'number' && !isNaN(freq) && freq > 0) ? freq : 400;
      const d = (typeof dur === 'number' && !isNaN(dur) && dur > 0) ? dur : 0.1;
      const v = (typeof vol === 'number' && !isNaN(vol) && vol > 0) ? vol : 0.05;
      const t = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(f, t);
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(v, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + d);
      source.connect(filter); filter.connect(gain); gain.connect(this.masterGain || this.ctx.destination);
      source.onended = () => {
        try { source.disconnect(); } catch (e) {}
        try { filter.disconnect(); } catch (e) {}
        try { gain.disconnect(); } catch (e) {}
      };
      source.start(t); source.stop(t + d + 0.02);
    } catch (e) {}
  }

  thump(severity, damperVelocity) {
    // Suppressed: landing thump removed per user request
  }

  scrub(load) {
    // Suppressed during normal driving to eliminate unnecessary screeching
  }

  impact(severity) {
    // Suppressed during driving/landings: crash sounds are reserved strictly for genuine vehicle wreck/game-over
  }

  coin() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('coin', 0.11, 0.96 + Math.random() * 0.08)) {
      this.blip(980, 0.12, 'square', 0.025);
    }
  }

  gem() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    // Authentic crystal pickup chime using coin sample pitched up without cash register purchase sound
    if (!this.playBuffer('coin', 0.45, 1.28) && !this.playBuffer('coin', 0.40, 1.0)) {
      this.blip(1320, 0.16, 'triangle', 0.15);
    }
  }

  fuel() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('refuel', 0.55) && !this.playBuffer('fuel', 0.55)) {
      this.blip(420, 0.25, 'triangle', 0.14);
    }
  }

  fuelWarning() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('fuelwarning', 0.55) && !this.playBuffer('8bit-sfx-fuelwarning', 0.55)) {
      this.blip(880, 0.15, 'square', 0.12);
    }
  }

  stunt() {
    // Suppressed: stunt fanfare removed per user request
  }

  crash() {
    if (!this.ctx) this.ensure();
    if (!this.ctx) return;
    this.silenceEngine();
    if (this.muted) return;
    // Authentic driver neck snap on roof crash + vehicle impact collision
    const snap = this.playBuffer('bone_crack', 0.8) || this.playBuffer('bone-crack', 0.8);
    const pool = ['crash04', 'crash03', 'crash02', 'crash01'];
    const key = pool[Math.floor(Math.random() * pool.length)];
    const impact = this.playBuffer(key, 0.65) || this.playBuffer('thump', 0.65) || this.playBuffer('crash', 0.65);
    if (!snap && !impact) {
      this.blip(140, 0.4, 'sawtooth', 0.16);
    }
  }

  click() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('click', 0.38)) {
      this.blip(520, 0.05, 'square', 0.08);
    }
  }

  upgrade() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('wrench', 0.55) && !this.playBuffer('upgrade', 0.50)) {
      this.blip(780, 0.2, 'square', 0.15);
    }
  }

  purchase() {
    if (!this.ctx) this.ensure();
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('purchase', 0.55) && !this.playBuffer('upgrade', 0.50)) {
      this.blip(650, 0.2, 'triangle', 0.15);
    }
  }

  engine_car() {
    return this.setupEngineSource('climber');
  }

  engine_truck() {
    return this.setupEngineSource('monster');
  }

  engine_buggy() {
    return this.setupEngineSource('buggy');
  }

  engine_moto() {
    return this.setupEngineSource('moto');
  }

  initMusic() {
    if (this.bgmAudio || typeof document === 'undefined' || !document.createElement) return;
    try {
      const audio = document.createElement('audio');
      audio.id = 'game-bgm';
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = this.muted ? 0 : 0.20; // Relaxed, low-pace background music volume

      const srcMp3 = document.createElement('source');
      srcMp3.src = 'assets/sounds/bgmusic.mp3';
      srcMp3.type = 'audio/mpeg';
      audio.appendChild(srcMp3);

      const srcOgg = document.createElement('source');
      srcOgg.src = 'assets/sounds/bgmusic.ogg';
      srcOgg.type = 'audio/ogg';
      audio.appendChild(srcOgg);

      document.body.appendChild(audio);
      this.bgmAudio = audio;
    } catch (e) {}
  }

  playMusic() {
    if (!this.bgmAudio) this.initMusic();
    if (!this.bgmAudio) return;
    this.bgmAudio.volume = this.muted ? 0 : 0.20;
    if (this.bgmAudio.paused && !this.muted) {
      try {
        const p = this.bgmAudio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    }
  }

  pauseMusic() {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      try { this.bgmAudio.pause(); } catch (e) {}
    }
  }

  stopMusic() {
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch (e) {}
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.muted ? 0 : 0.20;
      if (this.muted) {
        this.pauseMusic();
      } else if (typeof Game !== 'undefined' && Game.state === 'playing') {
        this.playMusic();
      }
    }
    if (this.ctx && this.masterGain) {
      try {
        const t = this.ctx.currentTime;
        const target = this.muted ? 0 : 1;
        this.masterGain.gain.cancelScheduledValues(t);
        this.masterGain.gain.setValueAtTime(target, t);
        this.masterGain.gain.value = target;
      } catch (e) {}
    }
    if (this.muted) {
      this.silenceEngine();
    } else {
      this.resume();
    }
    return this.muted;
  }
}

const Preloader = {
  active: true,
  currentProgress: 0,
  targetProgress: 15,
  ready: false,
  dismissed: false,
  initialized: false,
  autoStartTimer: null,
  rafId: null,

  init() {
    if (this.initialized) return;
    this.initialized = true;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const screen = document.getElementById('screen-loader');
    if (!screen) {
      this.active = false;
      return;
    }

    if (typeof screen.addEventListener === 'function') {
      screen.addEventListener('click', () => {
        if (this.ready) this.dismiss(true);
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', (e) => {
        if (!this.active || this.dismissed) return;
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
          if (this.ready) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            this.dismiss(true);
          }
        }
      });
    }

    this.trackAssets();
    this.loop();
  },

  setProgress(target) {
    this.targetProgress = Math.max(this.targetProgress, Math.min(100, target));
  },

  trackAssets() {
    const imgIds = [
      'starter-car-sprites-source',
      'buggy-sprites-source',
      'moto-sprites-source',
      'monster-sprites-source',
      'pickups-source',
      'terrain-source',
      'terrain-sprite-source'
    ];
    let loadedCount = 0;
    const totalImages = imgIds.length;

    const onImgProgress = () => {
      loadedCount++;
      this.setProgress(20 + Math.round((loadedCount / totalImages) * 60));
    };

    imgIds.forEach((id) => {
      const img = document.getElementById(id);
      if (!img) return;
      if (img.complete && img.naturalWidth > 0) {
        onImgProgress();
      } else if (typeof img.addEventListener === 'function') {
        img.addEventListener('load', onImgProgress, { once: true });
        img.addEventListener('error', onImgProgress, { once: true });
      }
    });

    if (typeof window !== 'undefined' && window.TURBO_AUDIO_DATA) {
      setTimeout(() => {
        this.setProgress(75);
      }, 100);
    }
  },

  onWorldReady() {
    this.setProgress(90);
  },

  onComplete() {
    this.setProgress(100);
  },

  dismiss(playClick) {
    if (this.dismissed) return;
    this.dismissed = true;
    this.active = false;

    if (this.autoStartTimer) {
      clearTimeout(this.autoStartTimer);
      this.autoStartTimer = null;
    }
    if (this.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (playClick && typeof Game !== 'undefined' && Game.sound) {
      if (typeof Game.tap === 'function') {
        Game.tap(() => {
          if (typeof Game.sound.click === 'function') Game.sound.click();
        });
      } else if (typeof Game.sound.click === 'function') {
        Game.sound.click();
      }
    }

    const screen = document.getElementById('screen-loader');
    if (screen) {
      if (screen.classList && typeof screen.classList.add === 'function') {
        screen.classList.add('fade-out');
      }
      setTimeout(() => {
        if (screen.classList && typeof screen.classList.add === 'function') {
          screen.classList.add('hidden');
        }
      }, 300);
    }
  },

  loop() {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return;

    const step = () => {
      if (this.dismissed) return;

      if (this.currentProgress < this.targetProgress) {
        const delta = Math.max(1.2, (this.targetProgress - this.currentProgress) * 0.18);
        this.currentProgress = Math.min(this.targetProgress, this.currentProgress + delta);
      }

      const pct = Math.floor(this.currentProgress);

      const fill = document.getElementById('preloader-fill');
      if (fill && fill.style) {
        fill.style.width = pct + '%';
      }

      const percentEl = document.getElementById('preloader-percent');
      if (percentEl) {
        percentEl.textContent = pct + '%';
      }

      const statusEl = document.getElementById('preloader-status');
      if (statusEl) {
        statusEl.textContent = pct >= 100 ? 'Ready!' : 'Loading...';
      }

      const screen = document.getElementById('screen-loader');
      if (screen && typeof screen.setAttribute === 'function') {
        screen.setAttribute('aria-valuenow', String(pct));
      }

      if (pct >= 100 && !this.ready) {
        this.ready = true;
        this.autoStartTimer = setTimeout(() => {
          this.dismiss(false);
        }, 300);
      }

      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }
};

const Game = {
  preloader: Preloader,
  sound: new SoundFX(),
  best: 0,
  wallet: 0,
  gems: 0,
  upgrades: { engine: 0, tank: 0, suspension: 0 },
  upgradeCosts: { engine: [35, 75, 140], tank: [30, 65, 120], suspension: [40, 80, 150] },
  unlockedVehicles: ['climber'],
  selectedVehicle: 'climber',
  inspectedVehicle: 'climber',
  unlockedMonsterSkins: ['orange', 'red', 'blue'],
  selectedMonsterSkin: 'orange',
  garageTab: 'vehicles',
  missionsState: { date: '', progress: {}, completed: {} },
  hudCache: {},
  _saveDirty: false,
  overTimer: null,
  state: 'menu',   // menu | playing | paused | over

  todayKey() {
    try { return new Date().toISOString().slice(0, 10); } catch (e) { return '2026-10-21'; }
  },

  getDailyMissions(dateKey) {
    const day = dateKey || (this.missionsState && this.missionsState.date) || this.todayKey();
    if (!this.missionsState || this.missionsState.date !== day) {
      this.missionsState = { date: day, progress: {}, completed: {} };
    }
    const pool = (typeof CFG !== 'undefined' && Array.isArray(CFG.MISSIONS) && CFG.MISSIONS.length)
      ? CFG.MISSIONS
      : [
          { id: 'dist_500', type: 'distance', target: 500, reward: 40, currency: 'coin', icon: '🏁', text: 'Drive 500m in a run' },
          { id: 'coins_25', type: 'coins', target: 25, reward: 35, currency: 'coin', icon: '🪙', text: 'Collect 25 coins' },
          { id: 'flips_3', type: 'flips', target: 3, reward: 50, currency: 'coin', icon: '🌀', text: 'Land 3 flips' },
        ];
    let h = 2166136261;
    for (let i = 0; i < day.length; i++) {
      h ^= day.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const distPool = pool.filter((m) => m.type === 'distance');
    const collectPool = pool.filter((m) => m.type === 'coins' || m.type === 'crates');
    const stuntPool = pool.filter((m) => m.type === 'flips' || m.type === 'stunts' || m.type === 'airtime');
    if (distPool.length && collectPool.length && stuntPool.length) {
      return [
        distPool[h % distPool.length],
        collectPool[((h >>> 5) + 1) % collectPool.length],
        stuntPool[((h >>> 11) + 2) % stuntPool.length],
      ];
    }
    const selected = [];
    for (let i = 0; i < pool.length && selected.length < 3; i++) {
      selected.push(pool[(h + i) % pool.length]);
    }
    return selected;
  },

  recordMissionProgress(type, amount = 1, isHighWaterMark = false) {
    if (!amount || amount <= 0) return false;
    const missions = this.getDailyMissions();
    let changed = false;
    for (const m of missions) {
      if (!m || m.type !== type) continue;
      if (this.missionsState.completed[m.id]) continue;
      const prev = Number(this.missionsState.progress[m.id]) || 0;
      const next = Math.min(m.target, isHighWaterMark ? Math.max(prev, Math.floor(amount)) : Math.round((prev + amount) * 10) / 10);
      if (next !== prev) {
        this.missionsState.progress[m.id] = next;
        changed = true;
      }
      if (next >= m.target && !this.missionsState.completed[m.id]) {
        this.missionsState.completed[m.id] = true;
        changed = true;
        if (m.currency === 'gem') {
          this.collectGem(m.reward);
          if (this.sound && typeof this.sound.gem === 'function') this.sound.gem();
        } else {
          this.collectCoin(m.reward);
          if (this.sound && typeof this.sound.purchase === 'function') this.sound.purchase();
        }
        const unit = m.currency === 'gem' ? 'GEMS' : 'COINS';
        this.toast(`🎯 MISSION DONE: ${m.text.toUpperCase()} (+${m.reward} ${unit})`);
      }
    }
    if (changed) {
      this.markSaveDirty();
      this.renderMissions();
    }
    return changed;
  },

  renderMissions() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const missions = this.getDailyMissions();
    let doneCount = 0;
    for (const m of missions) {
      if (this.missionsState && this.missionsState.completed && this.missionsState.completed[m.id]) doneCount++;
    }
    this.setText('missions-progress-badge', `${doneCount}/${missions.length} DONE`);
    const containers = [
      document.getElementById('daily-missions-list'),
      document.getElementById('pause-missions-list'),
    ];
    for (const container of containers) {
      if (!container || typeof document.createElement !== 'function') continue;
      container.innerHTML = '';
      for (const m of missions) {
        const done = !!(this.missionsState.completed && this.missionsState.completed[m.id]);
        const prog = done ? m.target : Math.min(m.target, Math.floor(Number(this.missionsState.progress[m.id]) || 0));
        const pct = Math.min(100, Math.round((prog / Math.max(1, m.target)) * 100));
        const row = document.createElement('div');
        row.className = 'mission-row' + (done ? ' completed' : '');
        const rewardUnit = m.currency === 'gem' ? '💎' : '🪙';
        row.innerHTML =
          `<span class="mission-icon">${m.icon || '🎯'}</span>` +
          `<div class="mission-body">` +
            `<div class="mission-top">` +
              `<span class="mission-title">${m.text}</span>` +
              `<span class="mission-reward">${done ? '✓ CLAIMED' : `+${m.reward} ${rewardUnit}`}</span>` +
            `</div>` +
            `<div class="mission-bar-wrap">` +
              `<div class="mission-bar-track"><div class="mission-bar-fill" style="width:${pct}%"></div></div>` +
              `<span class="mission-count">${prog}/${m.target}</span>` +
            `</div>` +
          `</div>`;
        container.appendChild(row);
      }
    }
  },

  clearGameOverTimer() {
    if (this.overTimer !== null) {
      clearTimeout(this.overTimer);
      this.overTimer = null;
    }
  },

  cycleVehicle(dir) {
    const list = this.vehicleIds();
    const idx = list.indexOf(this.inspectedVehicle);
    const nextIdx = (idx + dir + list.length) % list.length;
    this.inspectedVehicle = list[nextIdx];
    this.renderGarage();
    try {
      const card = document.querySelector(`.vehicle-card[data-vehicle="${this.inspectedVehicle}"]`);
      if (card && typeof card.scrollIntoView === 'function') {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } catch (e) {}
    Game.sound.click();
  },

  init() {
    try {
      const storedBest = Number.parseInt(localStorage.getItem('turbohills_best') || '0', 10);
      this.best = Number.isFinite(storedBest) && storedBest >= 0 ? storedBest : 0;
    } catch (e) { this.best = 0; }
    try { this.loadProgress(localStorage.getItem('turbohills_save_v1')); } catch (e) {}
    this.inspectedVehicle = this.selectedVehicle || 'climber';
    this.setText('hud-best', this.best);
    this.setText('menu-best', this.best);
    this.updateWallet();
    this.renderMissions();

    if (this.preloader && typeof this.preloader.init === 'function') {
      this.preloader.init();
    }
    if (this.sound && typeof this.sound.ensure === 'function') {
      this.sound.ensure();
    }

    const $ = (id) => document.getElementById(id);
    $('btn-start').addEventListener('click', () => this.tap(() => window.Cargame.start()));
    $('btn-garage').addEventListener('click', () => this.tap(() => this.setScreen('garage')));
    $('btn-garage-back').addEventListener('click', () => this.tap(() => this.setScreen('menu')));
    const closeBtn = $('btn-garage-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.tap(() => this.setScreen('menu')));

    const garageScreen = $('screen-garage');
    if (garageScreen) {
      garageScreen.addEventListener('click', (e) => {
        if (e.target === garageScreen) {
          this.tap(() => this.setScreen('menu'));
        }
      });
    }

    const raceBtn = $('btn-garage-race');
    if (raceBtn) raceBtn.addEventListener('click', () => this.tap(() => window.Cargame.start()));
    const prevBtn = $('btn-prev-vehicle');
    if (prevBtn) prevBtn.addEventListener('click', () => this.tap(() => this.cycleVehicle(-1)));
    const nextBtn = $('btn-next-vehicle');
    if (nextBtn) nextBtn.addEventListener('click', () => this.tap(() => this.cycleVehicle(1)));
    const showcaseBtn = $('showcase-action-btn');
    if (showcaseBtn) showcaseBtn.addEventListener('click', () => this.tap(() => this.handleVehicleAction(this.inspectedVehicle)));

    $('buy-engine').addEventListener('click', () => this.tap(() => this.buyUpgrade('engine')));
    $('buy-tank').addEventListener('click', () => this.tap(() => this.buyUpgrade('tank')));
    $('buy-suspension').addEventListener('click', () => this.tap(() => this.buyUpgrade('suspension')));
    $('btn-retry').addEventListener('click', () => this.tap(() => window.Cargame.start()));
    $('btn-menu').addEventListener('click', () => this.tap(() => window.Cargame.toMenu()));
    $('btn-resume').addEventListener('click', () => this.tap(() => window.Cargame.resume()));
    $('btn-quit').addEventListener('click', () => this.tap(() => window.Cargame.toMenu()));
    const pauseButton = $('btn-pause');
    if (pauseButton) pauseButton.addEventListener('click', () => this.tap(() => {
      if (this.state === 'playing') this.setScreen('pause');
    }));
    const muteButton = $('btn-mute');
    if (muteButton) muteButton.addEventListener('click', () => this.tap(() => this.toggleMute()));

    // Garage tabs
    $('tab-vehicles').addEventListener('click', () => this.tap(() => this.switchGarageTab('vehicles')));
    $('tab-upgrades').addEventListener('click', () => this.tap(() => this.switchGarageTab('upgrades')));
    const tuningStrip = $('showcase-tuning-strip');
    if (tuningStrip && typeof tuningStrip.querySelectorAll === 'function') {
      tuningStrip.querySelectorAll('.tuning-chip').forEach((chip) => {
        chip.addEventListener('click', () => this.tap(() => this.switchGarageTab('upgrades')));
      });
    }

    // Vehicle action buttons & card inspection
    for (const v of this.vehicleIds()) {
      const card = document.querySelector(`.vehicle-card[data-vehicle="${v}"]`);
      if (card) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.vehicle-action-btn') || e.target.closest('.skin-swatch')) return;
          this.tap(() => {
            this.inspectedVehicle = v;
            this.renderGarage();
            Game.sound.click();
          });
        });
      }
      const btn = $('btn-vehicle-' + v);
      if (btn) {
        btn.addEventListener('click', () => this.tap(() => this.handleVehicleAction(v)));
      }
    }

    // block arrow-key page scrolling and handle Escape to pop screen
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.state === 'garage') {
          this.setScreen('menu');
        } else if (this.state === 'paused') {
          window.Cargame.resume();
        }
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    }, { passive: false });

    this.initTouch();

    window.addEventListener('pagehide', () => this.flushSave());
    window.addEventListener('focus', () => {
      if (this.sound && typeof this.sound.resume === 'function') this.sound.resume();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.flushSave();
        if (this.sound && typeof this.sound.suspend === 'function') this.sound.suspend();
      } else {
        if (this.sound && typeof this.sound.resume === 'function') this.sound.resume();
      }
    });
  },

  vehicleIds() { return (CFG.VEHICLES || []).map((v) => v.id); },
  skinIds() { return (CFG.MONSTER_SKINS || []).map((s) => s.id); },

  // Parses a saved-progress JSON string into this object. Valid ids come from
  // CFG so adding a vehicle or skin to the config can never be silently
  // dropped on reload (the old hardcoded skin whitelist lost paid skins).
  loadProgress(raw) {
    let data;
    try { data = JSON.parse(raw || '{}'); } catch (e) { return; }
    if (!data || typeof data !== 'object') return;
    this.wallet = Math.max(0, Math.floor(Number(data.wallet) || 0));
    this.gems = Math.max(0, Math.floor(Number(data.gems) || 0));
    for (const key of Object.keys(this.upgrades)) {
      this.upgrades[key] = clamp(Math.floor(Number(data.upgrades && data.upgrades[key]) || 0), 0, 3);
    }
    const validVehicles = this.vehicleIds();
    if (Array.isArray(data.unlockedVehicles) && data.unlockedVehicles.length) {
      this.unlockedVehicles = [...new Set(data.unlockedVehicles.filter((id) => validVehicles.includes(id)))];
      if (!this.unlockedVehicles.includes('climber')) this.unlockedVehicles.unshift('climber');
    }
    if (data.selectedVehicle && this.unlockedVehicles.includes(data.selectedVehicle)) {
      this.selectedVehicle = data.selectedVehicle;
    }
    const validSkins = this.skinIds();
    if (Array.isArray(data.unlockedMonsterSkins) && data.unlockedMonsterSkins.length) {
      this.unlockedMonsterSkins = [...new Set(data.unlockedMonsterSkins.filter((id) => validSkins.includes(id)))];
    }
    for (const skin of CFG.MONSTER_SKINS || []) {
      if (!skin.cost && !this.unlockedMonsterSkins.includes(skin.id)) this.unlockedMonsterSkins.push(skin.id);
    }
    if (data.selectedMonsterSkin && this.unlockedMonsterSkins.includes(data.selectedMonsterSkin)) {
      this.selectedMonsterSkin = data.selectedMonsterSkin;
    }
    const today = this.todayKey();
    if (data.missionsState && typeof data.missionsState === 'object' && data.missionsState.date === today) {
      this.missionsState = {
        date: today,
        progress: (data.missionsState.progress && typeof data.missionsState.progress === 'object') ? { ...data.missionsState.progress } : {},
        completed: (data.missionsState.completed && typeof data.missionsState.completed === 'object') ? { ...data.missionsState.completed } : {},
      };
    } else {
      this.missionsState = { date: today, progress: {}, completed: {} };
    }
  },

  // Coins only mark progress dirty; the actual localStorage write happens on
  // pause / menu / game over / tab hide instead of inside the physics step.
  markSaveDirty() { this._saveDirty = true; },
  flushSave() { if (this._saveDirty) this.saveProgress(); },

  rebuildWorld() {
    if (window.Cargame && typeof window.Cargame.resetWorld === 'function') {
      window.Cargame.resetWorld(true);
    } else if (typeof resetWorld === 'function') {
      resetWorld(true);
    }
  },

  switchGarageTab(tab) {
    this.garageTab = tab;
    Game.sound.click();
    const isVehicles = tab === 'vehicles';
    const tabVehicles = document.getElementById('tab-vehicles');
    const tabUpgrades = document.getElementById('tab-upgrades');
    const viewVehicles = document.getElementById('garage-vehicles-view');
    const viewUpgrades = document.getElementById('garage-upgrades-view');
    if (tabVehicles) tabVehicles.classList.toggle('active', isVehicles);
    if (tabUpgrades) tabUpgrades.classList.toggle('active', !isVehicles);
    if (viewVehicles) viewVehicles.classList.toggle('hidden', !isVehicles);
    if (viewUpgrades) viewUpgrades.classList.toggle('hidden', isVehicles);
  },

  handleVehicleAction(vehicleId) {
    this.inspectedVehicle = vehicleId;
    const v = CFG.getVehicle ? CFG.getVehicle(vehicleId) : (CFG.VEHICLES && CFG.VEHICLES.find((item) => item.id === vehicleId));
    if (!v) return;

    if (this.unlockedVehicles.includes(vehicleId)) {
      this.selectedVehicle = vehicleId;
      this.saveProgress();
      this.renderGarage();
      this.rebuildWorld();
      Game.sound.click();
      this.toast(`SELECTED ${v.name.toUpperCase()}!`);
    } else {
      if (this.wallet >= v.cost) {
        this.wallet -= v.cost;
        this.unlockedVehicles.push(vehicleId);
        this.selectedVehicle = vehicleId;
        this.saveProgress();
        this.updateWallet();
        this.renderGarage();
        this.rebuildWorld();
        if (typeof Game.sound.purchase === 'function') Game.sound.purchase();
        else Game.sound.upgrade();
        this.toast(`UNLOCKED ${v.name.toUpperCase()}! 🏎️`);
      }
    }
  },

  selectMonsterSkin(skinId) {
    const skin = CFG.getMonsterSkin ? CFG.getMonsterSkin(skinId) : (CFG.MONSTER_SKINS && CFG.MONSTER_SKINS.find((s) => s.id === skinId));
    if (!skin) return;

    if (this.unlockedMonsterSkins.includes(skinId)) {
      this.selectedMonsterSkin = skinId;
      this.saveProgress();
      this.renderGarage();
      this.rebuildWorld();
      Game.sound.click();
      this.toast(`PAINT: ${skin.name.toUpperCase()}`);
    } else {
      const isGem = skin.currency === 'gem';
      if (isGem) {
        if (this.gems >= skin.cost) {
          this.gems -= skin.cost;
          this.unlockedMonsterSkins.push(skinId);
          this.selectedMonsterSkin = skinId;
          this.saveProgress();
          this.updateWallet();
          this.renderGarage();
          this.rebuildWorld();
          if (typeof Game.sound.purchase === 'function') Game.sound.purchase();
          else Game.sound.upgrade();
          this.toast(`UNLOCKED ${skin.name.toUpperCase()}! ✨`);
        } else {
          this.toast(`NEED ${skin.cost} GEMS FOR THIS PAINT`);
        }
      } else {
        if (this.wallet >= skin.cost) {
          this.wallet -= skin.cost;
          this.unlockedMonsterSkins.push(skinId);
          this.selectedMonsterSkin = skinId;
          this.saveProgress();
          this.updateWallet();
          this.renderGarage();
          this.rebuildWorld();
          if (typeof Game.sound.purchase === 'function') Game.sound.purchase();
          else Game.sound.upgrade();
          this.toast(`UNLOCKED ${skin.name.toUpperCase()}! ✨`);
        } else {
          this.toast(`NEED ${skin.cost} COINS FOR THIS PAINT`);
        }
      }
    }
  },

  saveProgress() {
    this._saveDirty = false;
    try {
      localStorage.setItem('turbohills_save_v1', JSON.stringify({
        wallet: this.wallet,
        gems: this.gems,
        upgrades: this.upgrades,
        unlockedVehicles: this.unlockedVehicles,
        selectedVehicle: this.selectedVehicle,
        unlockedMonsterSkins: this.unlockedMonsterSkins,
        selectedMonsterSkin: this.selectedMonsterSkin,
        missionsState: this.missionsState,
      }));
    } catch (e) {}
  },

  updateWallet() {
    this.setText('menu-wallet', this.wallet);
    this.setText('menu-gems', this.gems);
    this.setText('garage-wallet', this.wallet);
    this.setText('garage-gems', this.gems);
    this.setText('hud-gems', this.gems);
  },

  collectCoin(amount = 1) {
    this.wallet += (typeof amount === 'number' && !isNaN(amount)) ? amount : 1;
    this.markSaveDirty();
    this.updateWallet();
  },

  collectGem(amount = 1) {
    this.gems += (amount || 1);
    this.markSaveDirty();
    this.updateWallet();
  },

  buyUpgrade(key) {
    const level = this.upgrades[key];
    const cost = this.upgradeCosts[key][level];
    if (cost == null || this.wallet < cost) return;
    this.wallet -= cost;
    this.upgrades[key]++;
    this.saveProgress();
    this.updateWallet();
    this.renderGarage();
    this.rebuildWorld();
    Game.sound.upgrade();
    if (key === 'suspension') {
      this.toast(`SPRINGS UPGRADED: LVL ${this.upgrades[key]}! 🛞`);
    } else if (key === 'engine') {
      this.toast(`ENGINE TUNED: LVL ${this.upgrades[key]}! ⚡`);
    } else if (key === 'tank') {
      this.toast(`FUEL TANK EXPANDED: LVL ${this.upgrades[key]}! ⛽`);
    }
  },

  renderGarage() {
    if (!this.inspectedVehicle) this.inspectedVehicle = this.selectedVehicle || 'climber';
    const inspected = (CFG.getVehicle ? CFG.getVehicle(this.inspectedVehicle) : (CFG.VEHICLES && CFG.VEHICLES.find((item) => item.id === this.inspectedVehicle))) || (CFG.VEHICLES && CFG.VEHICLES[0]) || CFG.CAR;

    // Update Showcase Stage Header & Info
    const showcaseName = document.getElementById('showcase-vehicle-name');
    const showcaseBadge = document.getElementById('showcase-class-badge');
    const showcaseDesc = document.getElementById('showcase-vehicle-desc');
    const showcaseBtn = document.getElementById('showcase-action-btn');

    const archetypes = {
      climber: 'ORIGINAL STARTER',
      hillclimber: 'CLASSIC CLIMBER',
      monster: 'HEAVYWEIGHT TORQUE',
      buggy: 'LIGHTWEIGHT RACER',
      moto: 'ACROBATIC 2-WHEELER',
    };

    if (showcaseName) showcaseName.textContent = inspected.name;
    if (showcaseBadge) showcaseBadge.textContent = archetypes[inspected.id] || 'SPECIAL CLASS';
    if (showcaseDesc) showcaseDesc.textContent = inspected.tagline;

    if (showcaseBtn) {
      const isInspectedUnlocked = this.unlockedVehicles.includes(inspected.id);
      const isInspectedSelected = this.selectedVehicle === inspected.id;
      if (isInspectedSelected) {
        showcaseBtn.textContent = 'SELECTED ✓';
        showcaseBtn.className = 'btn primary showcase-main-btn selected-btn';
        showcaseBtn.disabled = false;
      } else if (isInspectedUnlocked) {
        showcaseBtn.textContent = 'SELECT RIDE';
        showcaseBtn.className = 'btn primary showcase-main-btn';
        showcaseBtn.disabled = false;
      } else {
        showcaseBtn.textContent = `UNLOCK · ${inspected.cost} COINS`;
        showcaseBtn.className = 'btn primary showcase-main-btn';
        showcaseBtn.disabled = this.wallet < inspected.cost;
      }
    }

    // Live Showcase Telemetry Gauges
    const cs = inspected.stats || {};
    const baseStats = { spd: cs.speed || 70, pwr: cs.climb || 70, agl: cs.balance || 70 };
    const engBoost = ((this.upgrades && this.upgrades.engine) || 0) * 4;
    const suspBoost = ((this.upgrades && this.upgrades.suspension) || 0) * 4;
    const finalSpd = Math.min(100, baseStats.spd + engBoost);
    const finalPwr = Math.min(100, baseStats.pwr + engBoost);
    const finalAgl = Math.min(100, baseStats.agl + suspBoost);

    const spdFill = document.getElementById('showcase-spd-fill');
    const spdVal = document.getElementById('showcase-spd-val');
    const pwrFill = document.getElementById('showcase-pwr-fill');
    const pwrVal = document.getElementById('showcase-pwr-val');
    const aglFill = document.getElementById('showcase-agl-fill');
    const aglVal = document.getElementById('showcase-agl-val');
    if (spdFill && spdFill.style) spdFill.style.width = finalSpd + '%';
    if (spdVal) spdVal.textContent = engBoost > 0 ? `${finalSpd} (+${engBoost})` : String(finalSpd);
    if (pwrFill && pwrFill.style) pwrFill.style.width = finalPwr + '%';
    if (pwrVal) pwrVal.textContent = engBoost > 0 ? `${finalPwr} (+${engBoost})` : String(finalPwr);
    if (aglFill && aglFill.style) aglFill.style.width = finalAgl + '%';
    if (aglVal) aglVal.textContent = suspBoost > 0 ? `${finalAgl} (+${suspBoost})` : String(finalAgl);

    // Live Workshop Tuning Summary Strip on Left Showcase Panel
    const tuningKeys = [
      ['engine', 'showcase-upg-engine', 'showcase-pips-engine'],
      ['tank', 'showcase-upg-tank', 'showcase-pips-tank'],
      ['suspension', 'showcase-upg-suspension', 'showcase-pips-suspension'],
    ];
    for (const [k, labelId, pipsId] of tuningKeys) {
      const lvl = (this.upgrades && this.upgrades[k]) || 0;
      const lbl = document.getElementById(labelId);
      if (lbl) lbl.textContent = lvl >= 3 ? 'MAX ★' : `LV.${lvl}/3`;
      const pips = document.getElementById(pipsId);
      if (pips && pips.children) {
        Array.from(pips.children).forEach((pip, idx) => pip.classList.toggle('on', idx < lvl));
      }
    }

    // Render vehicle cards
    const vehicles = CFG.VEHICLES || [CFG.CAR];
    for (const v of vehicles) {
      const card = document.querySelector(`.vehicle-card[data-vehicle="${v.id}"]`);
      const btn = document.getElementById(`btn-vehicle-${v.id}`);
      if (!btn) continue;
      const isUnlocked = this.unlockedVehicles.includes(v.id);
      const isSelected = this.selectedVehicle === v.id;
      const isInspected = this.inspectedVehicle === v.id;

      if (card) {
        card.classList.toggle('active-vehicle', isSelected);
        card.classList.toggle('inspected-vehicle', isInspected);
        if (typeof card.querySelector === 'function') {
          const badge = card.querySelector('.vehicle-cost-badge');
          if (badge) {
            if (isSelected) {
              badge.textContent = 'EQUIPPED ★';
              badge.className = 'vehicle-cost-badge free equipped-badge';
            } else if (isUnlocked) {
              badge.textContent = v.cost === 0 ? 'FREE · OWNED' : 'OWNED ✓';
              badge.className = 'vehicle-cost-badge owned-badge';
            } else {
              badge.textContent = `🔒 ${v.cost} COINS`;
              badge.className = 'vehicle-cost-badge';
            }
          }
        }
        if (v.stats && typeof card.querySelectorAll === 'function') {
          const rows = card.querySelectorAll('.stat-bar-row');
          const vals = [v.stats.speed, v.stats.climb, v.stats.balance];
          rows.forEach((r, idx) => {
            if (vals[idx] == null) return;
            const fill = r.querySelector('.bar-fill');
            const out = r.querySelector('output');
            if (fill && fill.style) fill.style.width = vals[idx] + '%';
            if (out) out.textContent = vals[idx];
          });
        }
      }

      if (isSelected) {
        btn.textContent = 'SELECTED ✓';
        btn.className = 'btn primary vehicle-action-btn selected-btn';
        btn.disabled = false;
      } else if (isUnlocked) {
        btn.textContent = 'SELECT';
        btn.className = 'btn ghost vehicle-action-btn';
        btn.disabled = false;
      } else {
        btn.textContent = `UNLOCK · ${v.cost} COINS`;
        btn.className = 'btn primary vehicle-action-btn';
        btn.disabled = this.wallet < v.cost;
      }
    }

    // Render monster skins swatches (active when inspecting Monster Crusher)
    const skinsSelector = document.getElementById('monster-skins-selector');
    if (skinsSelector) {
      skinsSelector.style.display = this.inspectedVehicle === 'monster' ? 'flex' : 'none';
    }
    const swatchesContainer = document.getElementById('monster-skins-swatches');
    if (swatchesContainer && CFG.MONSTER_SKINS && this.inspectedVehicle === 'monster') {
      swatchesContainer.innerHTML = '';
      for (const skin of CFG.MONSTER_SKINS) {
        const isUnlocked = this.unlockedMonsterSkins.includes(skin.id);
        const isActive = this.selectedMonsterSkin === skin.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skin-swatch' + (isActive ? ' active' : '') + (!isUnlocked ? ' locked' : '');
        btn.style.backgroundColor = skin.color;
        const curSymbol = skin.currency === 'gem' ? 'GEMS' : 'COINS';
        btn.title = `${skin.name} ${isUnlocked ? '(Unlocked)' : `(${skin.cost} ${curSymbol})`}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.selectMonsterSkin(skin.id);
        });
        swatchesContainer.appendChild(btn);
      }
    }

    // Render upgrade cards
    const rows = [
      ['engine', 'engine-level', 'engine-pips', 'buy-engine', [
        'Stock torque',
        '+12% climb torque',
        '+24% climb torque',
        'MAXED · +36% climb torque',
      ]],
      ['tank', 'tank-level', 'tank-pips', 'buy-tank', [
        '100L tank (~25s pedal)',
        '120L capacity (+5s range)',
        '140L capacity (+10s range)',
        'MAXED · 160L capacity (+15s range)',
      ]],
      ['suspension', 'suspension-level', 'suspension-pips', 'buy-suspension', [
        'Stock springs & ride height',
        '+2mm height · +12% damping',
        '+4mm height · +24% damping',
        'MAXED · +6mm height · +36% damping',
      ]],
    ];
    for (const [key, levelId, pipsId, buttonId, descriptions] of rows) {
      const level = this.upgrades[key];
      const cost = this.upgradeCosts[key][level];
      const desc = descriptions[level] || descriptions[descriptions.length - 1];
      const levelEl = document.getElementById(levelId);
      if (levelEl) levelEl.textContent = `LEVEL ${level} / 3 · ${desc}`;
      const pipsEl = document.getElementById(pipsId);
      if (pipsEl) Array.from(pipsEl.children).forEach((pip, i) => pip.classList.toggle('on', i < level));
      const button = document.getElementById(buttonId);
      if (button) {
        button.textContent = cost == null ? 'MAXED' : `UPGRADE · ${cost} COINS`;
        button.disabled = cost == null || this.wallet < cost;
      }
    }
  },

  /* any button press that starts audio + game */
  tap(fn) {
    this.sound.ensure();
    this.sound.resume();
    fn();
  },

  shouldShowTouch() {
    try {
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
      if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
      const touchPoints = (typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0;
      const hasTouch = ('ontouchstart' in window) || touchPoints > 0;
      const coarse = window.matchMedia('(any-pointer: coarse)').matches;
      const isMobileLandscape = window.matchMedia('(max-height: 540px)').matches;
      const narrow = window.matchMedia('(max-width: 960px)').matches;
      return hasTouch && (coarse || narrow || isMobileLandscape);
    } catch (e) { return false; }
  },

  syncTouchControls() {
    const controls = document.getElementById('touch-controls');
    if (!controls) return;
    const inGame = this.state === 'playing';
    controls.classList.toggle('hidden', !(inGame && this.shouldShowTouch()));
  },

  initTouch() {
    const bind = (id, flag) => {
      const el = document.getElementById(id);
      if (!el) return;
      const on = (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} window.Cargame.touch[flag] = true; };
      const off = (e) => { e.preventDefault(); window.Cargame.touch[flag] = false; };
      el.addEventListener('pointerdown', on, { passive: false });
      el.addEventListener('pointerup', off, { passive: false });
      el.addEventListener('pointercancel', off, { passive: false });
      el.addEventListener('lostpointercapture', off, { passive: false });
      el.addEventListener('pointerleave', off, { passive: false });
    };
    bind('btn-gas', 'gas');
    bind('btn-brake', 'brake');
    bind('btn-tilt-back', 'left');
    bind('btn-tilt-fwd', 'right');
    bind('btn-boost', 'boost');
    const queries = [
      '(hover: none) and (pointer: coarse)',
      '(any-hover: none) and (any-pointer: coarse)',
      '(max-width: 820px) and (any-pointer: coarse)',
    ].map((q) => window.matchMedia(q));
    const onChange = () => this.syncTouchControls();
    for (const mq of queries) {
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    window.addEventListener('touchstart', onChange, { passive: true });
    this.syncTouchControls();
  },

  setScreen(name) {
    // The crash animation already has a pending 'over' screen; pausing now
    // would be overwritten by it (and resuming would revive a dead car).
    if (this.state === 'crashing' && name === 'pause') return;
    if (name !== 'play') this.flushSave();
    if ((name === 'pause' || name === 'menu' || name === 'garage' || name === 'over') && window.Cargame && typeof window.Cargame.clearInput === 'function') {
      window.Cargame.clearInput();
    }
    if (name === 'play' || name === 'garage' || name === 'pause') {
      if (this.preloader && typeof this.preloader.dismiss === 'function') {
        this.preloader.dismiss(false);
      }
    }
    for (const id of ['screen-menu', 'screen-garage', 'screen-pause', 'screen-over']) {
      document.getElementById(id).classList.add('hidden');
    }
    document.getElementById('hud').classList.toggle('hidden', name === 'menu' || name === 'garage');
    if (name === 'menu') {
      this.renderMissions();
      document.getElementById('screen-menu').classList.remove('hidden');
      const startBtn = document.getElementById('btn-start');
      if (startBtn) setTimeout(() => startBtn.focus(), 60);
    }
    if (name === 'garage') {
      this.inspectedVehicle = this.selectedVehicle || 'climber';
      this.renderGarage();
      document.getElementById('screen-garage').classList.remove('hidden');
      const driveBtn = document.getElementById('btn-garage-race') || document.getElementById('btn-garage-close');
      if (driveBtn) setTimeout(() => driveBtn.focus(), 60);
    }
    if (name === 'pause') {
      this.renderMissions();
      document.getElementById('screen-pause').classList.remove('hidden');
      const resumeBtn = document.getElementById('btn-resume');
      if (resumeBtn) setTimeout(() => resumeBtn.focus(), 60);
    }
    if (name === 'over') {
      document.getElementById('screen-over').classList.remove('hidden');
      const retryBtn = document.getElementById('btn-retry');
      if (retryBtn) setTimeout(() => retryBtn.focus(), 60);
    }
    this.state = ({ menu: 'menu', garage: 'garage', pause: 'paused', play: 'playing', over: 'over' })[name];
    if (name === 'menu' || name === 'garage' || name === 'pause' || name === 'over') {
      this.sound.silenceEngine();
      if (typeof this.sound.pauseMusic === 'function') this.sound.pauseMusic();
    }
    if (name === 'play') {
      this.sound.resume();
      if (typeof this.sound.playMusic === 'function') this.sound.playMusic();
    }
    this.updateAudioButtons();
    this.syncTouchControls();
  },

  toggleMute() {
    this.sound.ensure();
    const muted = this.sound.toggleMute();
    this.updateAudioButtons();
    if (this.state !== 'menu') this.toast(muted ? 'SOUND OFF' : 'SOUND ON');
    return muted;
  },

  updateAudioButtons() {
    const button = document.getElementById('btn-mute');
    if (!button) return;
    const muted = !!this.sound.muted;
    button.classList.toggle('is-muted', muted);
    button.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    button.title = muted ? 'Unmute sound (M)' : 'Mute sound (M)';
    const label = button.querySelector('span');
    if (label) label.textContent = muted ? 'MUTED' : 'SOUND';
    else button.textContent = muted ? '🔇' : '♪';
  },

  setText(id, value) {
    if (this.hudCache[id] === value) return;
    this.hudCache[id] = value;
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  },

  popChip(selector) {
    try {
      const chip = document.querySelector(selector);
      if (!chip || chip.classList.contains('pop')) return;
      chip.classList.add('pop');
      setTimeout(() => chip.classList.remove('pop'), 220);
    } catch (e) {}
  },

  updateHUD(d) {
    const dist = Math.max(0, Math.floor(d.distance));
    const lastDist = this.hudCache['hud-distance'] || 0;
    if (dist > 0 && Math.floor(dist / 100) > Math.floor(lastDist / 100)) this.popChip('.distance-chip');
    const distChanged = this.hudCache['hud-distance'] !== dist;
    this.setText('hud-distance', dist);
    const coinsChanged = this.hudCache['hud-coins'] !== d.coins;
    if (coinsChanged) this.popChip('.hud-group .hud-chip:nth-child(2)');
    this.setText('hud-coins', d.coins);
    if (d.gems != null) this.setText('hud-gems', d.gems);
    const scoreChanged = this.hudCache['hud-score'] !== d.score;
    if (scoreChanged) this.popChip('.hud-chip.score');
    this.setText('hud-score', d.score);
    if (d.biome) this.setText('hud-biome', d.biome);
    this.setText('hud-speed', Math.max(0, Math.round(d.speed)));
    if (distChanged) {
      const distanceEl = document.getElementById('hud-distance');
      if (distanceEl && distanceEl.parentElement) distanceEl.parentElement.setAttribute('aria-label', `${dist} metres`);
    }
    if (coinsChanged) {
      const coinsEl = document.getElementById('hud-coins');
      if (coinsEl && coinsEl.parentElement) coinsEl.parentElement.setAttribute('aria-label', `${d.coins} coins`);
    }
    if (scoreChanged) {
      const scoreEl = document.getElementById('hud-score');
      if (scoreEl && scoreEl.parentElement) scoreEl.parentElement.setAttribute('aria-label', `${d.score} points`);
    }
    const pct = clamp(d.fuelPercent == null ? d.fuel : d.fuelPercent, 0, 100);
    const pctRound = Math.round(pct);
    const lowPct = CFG.FUEL.LOW_FRACTION * 100;
    if (this.hudCache['_fuelPct'] !== pctRound) {
      this.hudCache['_fuelPct'] = pctRound;
      this.setText('fuel-value', pctRound + '%');
      const fill = document.getElementById('fuel-fill');
      if (fill) {
        fill.style.width = pctRound + '%';
        fill.classList.toggle('low', pct < lowPct);
      }
      const fuelBar = document.querySelector('.fuel-bar');
      if (fuelBar) fuelBar.setAttribute('aria-valuenow', String(pctRound));
      const wrap = document.querySelector('.fuel-wrap');
      if (wrap) wrap.classList.toggle('danger', pct < lowPct);
    }
    const rate = typeof d.fuelRate === 'number' && isFinite(d.fuelRate) ? d.fuelRate : null;
    if (rate == null) {
      this.setText('fuel-drain', '-- /s');
      this.setText('fuel-eta', '--');
    } else if (rate > 0.05) {
      this.setText('fuel-drain', '-' + rate.toFixed(1) + '/s');
      if (typeof d.fuelEta === 'number' && isFinite(d.fuelEta)) {
        const sec = Math.max(0, Math.round(d.fuelEta));
        if (d.speed && d.speed > 2) {
          const meters = Math.round((d.speed / 3.6) * d.fuelEta);
          this.setText('fuel-eta', `~${meters}m`);
        } else {
          this.setText('fuel-eta', `~${sec}s`);
        }
      } else {
        this.setText('fuel-eta', '--');
      }
    } else if (rate < -0.05) {
      this.setText('fuel-drain', '+' + (-rate).toFixed(1) + '/s');
      this.setText('fuel-eta', 'refuel');
    } else {
      this.setText('fuel-drain', '0.0/s');
      this.setText('fuel-eta', 'stable');
    }
    const nitroFill = document.getElementById('nitro-fill');
    if (nitroFill && typeof window !== 'undefined' && window.Cargame && typeof window.Cargame.getNitro === 'function') {
      const nz = window.Cargame.getNitro();
      const nzRound = Math.round(nz.meter);
      if (this.hudCache['_nitroPct'] !== nzRound) {
        this.hudCache['_nitroPct'] = nzRound;
        nitroFill.style.width = nzRound + '%';
        const nv = document.getElementById('nitro-value');
        if (nv) nv.textContent = nzRound;
        const nvBar = document.getElementById('nitro-bar-text');
        if (nvBar) nvBar.textContent = nzRound + '%';
        const nw = document.querySelector('.nitro-wrap');
        if (nw) { nw.classList.toggle('depleted', nz.meter < 8); nw.classList.toggle('full', nz.meter >= 99.5); }
        const nb = document.querySelector('.nitro-bar');
        if (nb) nb.setAttribute('aria-valuenow', String(nzRound));
      }
      const N = CFG.NITRO || {};
      const hint = `coins +${N.COIN_REFILL || 0} · stunts +${N.STUNT_REFILL || 0}xcombo · burns ${N.DRAIN || 0}/s`;
      this.setText('nitro-hint', hint);
      const bestText = 'x' + (nz.best || 1).toFixed(1);
      if (this.hudCache['_overCombo'] !== bestText) {
        this.hudCache['_overCombo'] = bestText;
        const oc = document.getElementById('over-combo');
        if (oc) oc.textContent = bestText;
      }
    }
    const speedPct = Math.round(clamp(d.speed / Math.max(1, d.topSpeed || 80) * 100, 0, 100));
    if (this.hudCache['_speedPct'] !== speedPct) {
      this.hudCache['_speedPct'] = speedPct;
      const speedFill = document.getElementById('speed-fill');
      if (speedFill) speedFill.style.width = speedPct + '%';
      const speedBar = document.querySelector('.speed-track');
      if (speedBar) speedBar.setAttribute('aria-valuenow', String(speedPct));
    }

    // Cockpit analog gauge needles (Hill Climb Racing cluster)
    const speedRatio = clamp((d.speed || 0) / Math.max(1, d.topSpeed || 80), 0, 1.2);
    const speedDeg = Math.round(-125 + clamp(speedRatio, 0, 1) * 250);
    if (this.hudCache['_speedDeg'] !== speedDeg) {
      this.hudCache['_speedDeg'] = speedDeg;
      const speedNeedle = document.getElementById('speed-needle');
      if (speedNeedle && speedNeedle.style) {
        speedNeedle.style.transform = `rotate(${speedDeg}deg)`;
      }
    }
    const rawRpm = clamp(0.12 + (d.throttle || 0) * 0.52 + speedRatio * 0.30 + (d.boosting ? 0.25 : 0), 0.08, 1.0);
    const rpmDeg = Math.round(-125 + rawRpm * 250);
    if (this.hudCache['_rpmDeg'] !== rpmDeg) {
      this.hudCache['_rpmDeg'] = rpmDeg;
      const rpmNeedle = document.getElementById('rpm-needle');
      if (rpmNeedle && rpmNeedle.style) {
        rpmNeedle.style.transform = `rotate(${rpmDeg}deg)`;
      }
    }

    this.setText('pause-distance', dist);
    this.setText('pause-score', d.score);
    this.setText('pause-fuel', pctRound + '%');
  },

  toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    t.classList.add('pop');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => {
      t.classList.remove('pop');
      t.classList.add('hidden');
    }, 1100);
  },

  showStageBanner(biome) {
    const el = document.getElementById('stage-banner');
    const tagEl = document.getElementById('stage-banner-tag');
    const titleEl = document.getElementById('stage-banner-title');
    const subEl = document.getElementById('stage-banner-sub');
    if (!el || !titleEl || !subEl) return;

    const idx = (biome && biome.index != null) ? biome.index + 1 : 1;
    const startM = biome && biome.start ? Math.round(biome.start / (CFG.WORLD ? CFG.WORLD.PX_PER_M : 60)) : 0;
    const stageIcon = (biome && biome.icon) ? `${biome.icon} ` : '🏁 ';
    if (tagEl) {
      tagEl.textContent = `${stageIcon}STAGE ${idx} · ${startM}M MILESTONE`;
    }
    titleEl.textContent = (biome && biome.name) ? biome.name : 'NEW STAGE';

    const gVal = (biome && biome.gravity != null) ? biome.gravity : 1.3;
    const gText = gVal < 0.8 ? `🌙 ${gVal.toFixed(2)}G LOW GRAVITY` : (gVal > 1.4 ? `⚡ ${gVal.toFixed(2)}G HEAVY GRAVITY` : '🌍 1.0G GRAVITY');
    const mVal = (biome && biome.coinMultiplier != null) ? biome.coinMultiplier : 1.0;
    const mText = mVal > 1.0 ? ` · x${mVal} COINS` : '';
    const fVal = (biome && biome.friction != null) ? biome.friction : 1.05;
    const fText = fVal < 0.5 ? ' · ❄️ ICY SURFACE' : (fVal > 1.15 ? ' · 🛞 HIGH GRIP' : (fVal < 0.9 ? ' · 🏜️ LOOSE DIRT' : ''));
    const bText = (biome && biome.stageBonus > 0) ? ` · 🎁 +${biome.stageBonus} COIN BONUS` : '';

    subEl.textContent = `${gText}${mText}${fText}${bText}`;

    if (biome && biome.surfaceEdge && titleEl.style) {
      titleEl.style.color = biome.surfaceEdge;
      titleEl.style.textShadow = `0 0 16px ${biome.surfaceEdge}, 0 2px 4px #000`;
    }

    el.classList.remove('hidden');
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    clearTimeout(this._stageBannerT);
    this._stageBannerT = setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('pop');
    }, 3000);
  },

  getNextGoal() {
    const candidates = [];
    const upgLabels = { engine: 'ENGINE', tank: 'FUEL TANK', suspension: 'SUSPENSION' };
    for (const key of ['engine', 'tank', 'suspension']) {
      const lvl = (this.upgrades && this.upgrades[key]) || 0;
      const costs = (this.upgradeCosts && this.upgradeCosts[key]) || [];
      const cost = costs[lvl];
      if (cost != null) {
        candidates.push({ label: `NEXT UPGRADE: ${upgLabels[key]} LV.${lvl + 1}`, cost });
      }
    }
    for (const v of (CFG.VEHICLES || [])) {
      if (v.cost > 0 && !(this.unlockedVehicles || []).includes(v.id)) {
        candidates.push({ label: `NEXT UNLOCK: ${v.name.toUpperCase()}`, cost: v.cost });
      }
    }
    if (!candidates.length) {
      return { label: 'GARAGE FULLY MAXED! 🏆', cost: 1, wallet: 1, pct: 100 };
    }
    candidates.sort((a, b) => a.cost - b.cost);
    const target = candidates.find((c) => c.cost > this.wallet) || candidates[0];
    const pct = clamp(Math.round((this.wallet / Math.max(1, target.cost)) * 100), 0, 100);
    return { label: target.label, cost: target.cost, wallet: this.wallet, pct };
  },

  gameOver(reason, stats, detail) {
    if (this.state !== 'playing') return;
    this.state = 'crashing';
    this.flushSave();
    this.syncTouchControls();
    const title = reason === 'stalled' ? 'OUT OF FUEL!' : 'WRECKED!';
    document.getElementById('over-title').textContent = title;
    const reasonEl = document.getElementById('over-reason');
    if (reasonEl) {
      const messages = {
        roof: "DRIVER'S HEAD OR ROOF TOUCHED THE GROUND",
        inverted: 'STAYED UPSIDE-DOWN TOO LONG',
        rollover: 'ROLLED PAST THE RECOVERY ANGLE',
        fall: 'FELL BELOW THE TRACK',
        stalled: 'STOPPED WITH AN EMPTY TANK',
      };
      reasonEl.textContent = messages[detail] || (reason === 'stalled' ? messages.stalled : 'RUN ENDED BY A CRASH');
    }
    document.getElementById('over-distance').textContent = Math.floor(stats.distance) + ' m';
    document.getElementById('over-coins').textContent = stats.coins;
    const overGemsEl = document.getElementById('over-gems');
    if (overGemsEl) overGemsEl.textContent = (stats.gems || 0) + ' GEMS';
    document.getElementById('over-score').textContent = stats.score;

    // Post-run breakdown & Next Unlock milestone progress
    const trailCoins = Math.max(0, Number(stats.pickupCoins != null ? stats.pickupCoins : stats.coins) || 0);
    const stuntCoins = Math.max(0, Number(stats.stuntCoins) || 0);
    const stageCoins = Math.max(0, Number(stats.stageBonusCoins) || 0);
    const cratesHit = Math.max(0, Number(stats.cratesSmashed) || 0);
    this.setText('over-bd-trail', `🪙 ${trailCoins} TRAIL`);
    this.setText('over-bd-stunts', `🔥 ${stuntCoins} STUNT`);
    this.setText('over-bd-stages', `🏁 ${stageCoins} STAGE`);
    this.setText('over-bd-crates', `📦 ${cratesHit} CRATE`);

    const goal = this.getNextGoal();
    this.setText('over-goal-label', goal.label);
    this.setText('over-goal-text', goal.pct >= 100 && goal.cost > 1 ? `READY TO BUY! (${this.wallet} 🪙)` : `${this.wallet} / ${goal.cost} 🪙 (${goal.pct}%)`);
    const goalFill = document.getElementById('over-goal-fill');
    if (goalFill && goalFill.style) goalFill.style.width = `${goal.pct}%`;

    const isBest = stats.score > this.best;
    if (isBest) {
      this.best = stats.score;
      try { localStorage.setItem('turbohills_best', String(this.best)); } catch (e) {}
    }
    document.getElementById('over-best').textContent = this.best;
    document.getElementById('new-best').classList.toggle('hidden', !isBest);
    document.getElementById('hud-best').textContent = this.best;
    const overScoreEl = document.getElementById('over-score');
    const overBestEl = document.getElementById('over-best');
    if (overScoreEl && typeof overScoreEl.setAttribute === 'function') overScoreEl.setAttribute('aria-label', `${stats.score} points`);
    if (overBestEl && typeof overBestEl.setAttribute === 'function') overBestEl.setAttribute('aria-label', `${this.best} points`);
    this.setText('menu-best', this.best);

    if (typeof this.sound.pauseMusic === 'function') this.sound.pauseMusic();
    if (reason === 'stalled') {
      this.sound.silenceEngine();
      if (typeof this.sound.fuelWarning === 'function') this.sound.fuelWarning();
    } else {
      this.sound.crash();
    }
    clearTimeout(this.overTimer);
    this.overTimer = setTimeout(() => {
      this.overTimer = null;
      this.setScreen('over');
    }, 650);
  },
};

if (typeof window !== 'undefined') {
  window.Game = Game;
  window.Preloader = Preloader;
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { Preloader.init(); });
  } else {
    Preloader.init();
  }
}
