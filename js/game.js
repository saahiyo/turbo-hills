/* ============================================================
 * Game — state machine, HUD, overlays, WebAudio sound.
 * Talks to the sketch through window.Cargame (defined in sketch.js)
 * ============================================================ */

class SoundFX {
  constructor() {
    this.ctx = null;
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
    this.audioFiles = {
      coin: 'assets/sounds/coin.wav',
      fuel: 'assets/sounds/fuel.wav',
      crash: 'assets/sounds/crash.ogg',
      thump: 'assets/sounds/thump.ogg',
      stunt: 'assets/sounds/stunt.ogg',
      click: 'assets/sounds/click.wav',
      upgrade: 'assets/sounds/upgrade.wav',
      engine_car: 'assets/sounds/engine_car.wav',
      engine_truck: 'assets/sounds/engine_truck.wav'
    };
  }

  ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      // Synthetic engine fallback: sawtooth -> lowpass -> gain
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      osc.connect(lp); lp.connect(gain); gain.connect(this.ctx.destination);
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

  async loadBuffers() {
    if (this.loading || !this.ctx) return;
    this.loading = true;

    // 1. Instant offline Base64 data decoding (works on file:// protocol without CORS blocking)
    if (typeof window !== 'undefined' && window.TURBO_AUDIO_DATA) {
      for (const [key, base64] of Object.entries(window.TURBO_AUDIO_DATA)) {
        try {
          const binary = atob(base64);
          const len = binary.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
          this.ctx.decodeAudioData(bytes.buffer.slice(0), (decoded) => {
            this.buffers[key] = decoded;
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
                  this.buffers[key] = decoded;
                }, () => {});
              }
            })
            .catch(() => {});
        } catch (e) {}
      }
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (e) {}
    }
  }

  setupEngineSource(vehicleId) {
    if (!this.ctx) return null;
    const isTruck = vehicleId === 'monster';
    const bufKey = isTruck ? 'engine_truck' : 'engine_car';
    const buffer = this.buffers[bufKey];
    if (!buffer) return null;

    if (this.engineNode) {
      if (this.engineVehicle === bufKey) return this.engineNode;
      try {
        this.engineNode.stop();
        this.engineNode.disconnect();
      } catch (e) {}
      this.engineNode = null;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isTruck ? 1400 : 1800;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
      this.engineNode = src;
      this.engineFilter = lp;
      this.engineGain = gain;
      this.engineVehicle = bufKey;

      // Permanently silence old synthetic oscillator once sample engine is active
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
    if (typeof throttle === 'number') throttle = Math.max(throttle, boosting ? 1 : 0);
    else if (boosting) throttle = 1;
    const t = this.ctx ? this.ctx.currentTime : 0;
    const v = (typeof Game !== 'undefined' && Game.selectedVehicle) ? Game.selectedVehicle : 'climber';
    const sampleEngine = this.setupEngineSource(v);

    if (sampleEngine && this.engineGain && this.engineFilter) {
      const isTruck = v === 'monster';
      const absSpeed = Math.abs(speed);
      const targetGain = this.muted ? 0 : (throttle ? (isTruck ? 0.38 : 0.32) : (isTruck ? 0.14 : 0.10));
      const baseRate = isTruck ? 0.75 : 0.88;
      const rate = baseRate + clamp(absSpeed, 0, 90) * 0.012 + (throttle ? 0.28 : 0) + (boosting ? 0.25 : 0);
      const cutoff = (isTruck ? 800 : 1100) + clamp(absSpeed, 0, 90) * 40 + (throttle ? 900 : 0);

      this.engineGain.gain.setTargetAtTime(targetGain, t, 0.06);
      sampleEngine.playbackRate.setTargetAtTime(rate, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.07);

      if (this.engine && this.engine.gain) this.engine.gain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }

    if (!this.engine) return;
    const g = this.muted ? 0 : (throttle ? 0.075 : 0.03);
    const f = 52 + clamp(speed, 0, 80) * 2.4 + (throttle ? 26 : 0) + (boosting ? 30 : 0);
    this.engine.gain.gain.setTargetAtTime(g, t, 0.08);
    this.engine.osc.frequency.setTargetAtTime(f, t, 0.06);
    this.engine.lp.frequency.setTargetAtTime(500 + speed * 18, t, 0.1);
  }

  silenceEngine() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.12);
    if (this.engine) this.engine.gain.gain.setTargetAtTime(0, t, 0.15);
  }

  playBuffer(name, vol = 0.3, pitch = 1.0) {
    if (!this.ctx || this.muted) return false;
    const buf = this.buffers[name];
    if (!buf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = pitch;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  blip(freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
      g.gain.setValueAtTime(vol || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }

  noise(freq, dur, vol, cutoff) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = 0.8;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    source.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination);
    source.start(t); source.stop(t + dur + 0.02);
  }

  thump(severity, damperVelocity) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThump < 0.09) return;
    this.lastThump = now;
    if (!this.playBuffer('thump', Math.min(0.55, 0.22 + severity * 0.35), 0.92 + Math.random() * 0.16)) {
      this.blip(72 + clamp(damperVelocity, 0, 8) * 5, 0.09 + severity * 0.08, 'sine', 0.025 + severity * 0.07);
    }
  }

  scrub(load) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastScrub < 0.16 || load < 0.18) return;
    this.lastScrub = now;
    this.noise(900 + load * 900, 0.09, 0.012 + load * 0.025, 1400);
  }

  impact(severity) {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('crash', Math.min(0.60, 0.25 + severity * 0.35))) {
      this.noise(120 + severity * 80, 0.18 + severity * 0.16, 0.045 + severity * 0.10, 420 + severity * 500);
      this.blip(58, 0.24, 'triangle', 0.05 + severity * 0.09);
    }
  }

  coin() {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('coin', 0.26, 0.96 + Math.random() * 0.08)) {
      this.blip(980, 0.12, 'square', 0.06);
    }
  }

  fuel() {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('fuel', 0.50)) {
      this.blip(420, 0.25, 'triangle', 0.14);
    }
  }

  stunt() {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('stunt', 0.50)) {
      this.blip(587, 0.08, 'triangle', 0.12);
      setTimeout(() => this.blip(880, 0.10, 'square', 0.12), 70);
      setTimeout(() => this.blip(1174, 0.18, 'square', 0.14), 140);
    }
  }

  crash() {
    if (!this.ctx || this.muted) return;
    this.silenceEngine();
    if (!this.playBuffer('crash', 0.65)) {
      this.blip(140, 0.4, 'sawtooth', 0.16);
    }
  }

  click() {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('click', 0.38)) {
      this.blip(520, 0.05, 'square', 0.08);
    }
  }

  upgrade() {
    if (!this.ctx || this.muted) return;
    if (!this.playBuffer('upgrade', 0.50)) {
      this.blip(780, 0.2, 'square', 0.15);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.silenceEngine();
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
      'car-sprites-source',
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
  hudCache: {},
  _saveDirty: false,
  overTimer: null,
  state: 'menu',   // menu | playing | paused | over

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

    if (this.preloader && typeof this.preloader.init === 'function') {
      this.preloader.init();
    }

    const $ = (id) => document.getElementById(id);
    $('btn-start').addEventListener('click', () => this.tap(() => window.Cargame.start()));
    $('btn-garage').addEventListener('click', () => this.setScreen('garage'));
    $('btn-garage-back').addEventListener('click', () => this.setScreen('menu'));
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
    if (prevBtn) prevBtn.addEventListener('click', () => this.cycleVehicle(-1));
    const nextBtn = $('btn-next-vehicle');
    if (nextBtn) nextBtn.addEventListener('click', () => this.cycleVehicle(1));
    const showcaseBtn = $('showcase-action-btn');
    if (showcaseBtn) showcaseBtn.addEventListener('click', () => this.handleVehicleAction(this.inspectedVehicle));

    $('buy-engine').addEventListener('click', () => this.buyUpgrade('engine'));
    $('buy-tank').addEventListener('click', () => this.buyUpgrade('tank'));
    $('buy-suspension').addEventListener('click', () => this.buyUpgrade('suspension'));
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
    $('tab-vehicles').addEventListener('click', () => this.switchGarageTab('vehicles'));
    $('tab-upgrades').addEventListener('click', () => this.switchGarageTab('upgrades'));

    // Vehicle action buttons & card inspection
    for (const v of this.vehicleIds()) {
      const card = document.querySelector(`.vehicle-card[data-vehicle="${v}"]`);
      if (card) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.vehicle-action-btn') || e.target.closest('.skin-swatch')) return;
          this.inspectedVehicle = v;
          this.renderGarage();
          Game.sound.click();
        });
      }
      const btn = $('btn-vehicle-' + v);
      if (btn) {
        btn.addEventListener('click', () => this.handleVehicleAction(v));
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
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flushSave(); });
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
        Game.sound.upgrade();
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
          Game.sound.upgrade();
          this.toast(`UNLOCKED ${skin.name.toUpperCase()}! 💎`);
        } else {
          this.toast(`NEED ${skin.cost} 💎 FOR THIS PAINT`);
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
          Game.sound.upgrade();
          this.toast(`UNLOCKED ${skin.name.toUpperCase()}! 🎨`);
        } else {
          this.toast(`NEED ${skin.cost} 🪙 FOR THIS PAINT`);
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

  collectCoin() {
    this.wallet++;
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
        showcaseBtn.textContent = `UNLOCK · ${inspected.cost} 🪙`;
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
    if (spdVal) spdVal.textContent = finalSpd;
    if (pwrFill && pwrFill.style) pwrFill.style.width = finalPwr + '%';
    if (pwrVal) pwrVal.textContent = finalPwr;
    if (aglFill && aglFill.style) aglFill.style.width = finalAgl + '%';
    if (aglVal) aglVal.textContent = finalAgl;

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
        btn.textContent = `UNLOCK · ${v.cost} 🪙`;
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
        const curSymbol = skin.currency === 'gem' ? '💎' : '🪙';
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
        button.textContent = cost == null ? 'MAXED' : `UPGRADE · ${cost} 🪙`;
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
    if (name === 'menu' || name === 'garage' || name === 'pause' || name === 'over') this.sound.silenceEngine();
    if (name === 'play') this.sound.resume();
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
      if (!chip) return;
      chip.classList.remove('pop');
      void chip.offsetWidth; // restart animation
      chip.classList.add('pop');
    } catch (e) {}
  },

  updateHUD(d) {
    const dist = Math.max(0, Math.floor(d.distance));
    const lastDist = this.hudCache['hud-distance'] || 0;
    if (dist > 0 && Math.floor(dist / 100) > Math.floor(lastDist / 100)) this.popChip('.distance-chip');
    this.setText('hud-distance', dist);
    if (this.hudCache['hud-coins'] !== d.coins) this.popChip('.hud-group .hud-chip:nth-child(2)');
    this.setText('hud-coins', d.coins);
    if (d.gems != null) this.setText('hud-gems', d.gems);
    if (this.hudCache['hud-score'] !== d.score) this.popChip('.hud-chip.score');
    this.setText('hud-score', d.score);
    if (d.biome) this.setText('hud-biome', d.biome);
    this.setText('hud-speed', Math.max(0, Math.round(d.speed)));
    const distanceEl = document.getElementById('hud-distance');
    const coinsEl = document.getElementById('hud-coins');
    const scoreEl = document.getElementById('hud-score');
    if (distanceEl) distanceEl.parentElement.setAttribute('aria-label', `${dist} metres`);
    if (coinsEl) coinsEl.parentElement.setAttribute('aria-label', `${d.coins} coins`);
    if (scoreEl) scoreEl.parentElement.setAttribute('aria-label', `${d.score} points`);
    const fill = document.getElementById('fuel-fill');
    const pct = clamp(d.fuelPercent == null ? d.fuel : d.fuelPercent, 0, 100);
    const lowPct = CFG.FUEL.LOW_FRACTION * 100;
    this.setText('fuel-value', Math.round(pct) + '%');
    if (fill) {
      fill.style.width = pct + '%';
      fill.classList.toggle('low', pct < lowPct);
    }
    const fuelBar = document.querySelector('.fuel-bar');
    if (fuelBar) fuelBar.setAttribute('aria-valuenow', String(Math.round(pct)));
    const wrap = document.querySelector('.fuel-wrap');
    if (wrap) wrap.classList.toggle('danger', pct < lowPct);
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
      nitroFill.style.width = nz.meter + '%';
      const nv = document.getElementById('nitro-value');
      if (nv) nv.textContent = Math.round(nz.meter);
      const nvBar = document.getElementById('nitro-bar-text');
      if (nvBar) nvBar.textContent = Math.round(nz.meter) + '%';
      const nw = document.querySelector('.nitro-wrap');
      if (nw) { nw.classList.toggle('depleted', nz.meter < 8); nw.classList.toggle('full', nz.meter >= 99.5); }
      const nb = document.querySelector('.nitro-bar');
      if (nb) nb.setAttribute('aria-valuenow', String(Math.round(nz.meter)));
      const N = CFG.NITRO || {};
      const hint = `coins +${N.COIN_REFILL || 0} · stunts +${N.STUNT_REFILL || 0}xcombo · burns ${N.DRAIN || 0}/s`;
      this.setText('nitro-hint', hint);
      const nitroWrap = document.querySelector('.nitro-wrap');
      if (nitroWrap) nitroWrap.title = `Nitro: hold SPACE/SHIFT to boost. Coins and stunts refill it; it drains ${N.DRAIN || 0}/s while boosting and regens slowly when not used.`;
      const oc = document.getElementById('over-combo');
      if (oc) oc.textContent = 'x' + (nz.best || 1).toFixed(1);
    }
    const speedFill = document.getElementById('speed-fill');
    const speedPct = clamp(d.speed / Math.max(1, d.topSpeed || 80) * 100, 0, 100);
    if (speedFill) speedFill.style.width = speedPct + '%';
    const speedBar = document.querySelector('.speed-track');
    if (speedBar) speedBar.setAttribute('aria-valuenow', String(Math.round(speedPct)));

    // Cockpit analog gauge needles (Hill Climb Racing cluster)
    const speedRatio = clamp((d.speed || 0) / Math.max(1, d.topSpeed || 80), 0, 1.2);
    const speedNeedle = document.getElementById('speed-needle');
    if (speedNeedle && speedNeedle.style) {
      const speedDeg = -125 + clamp(speedRatio, 0, 1) * 250;
      speedNeedle.style.transform = `rotate(${speedDeg.toFixed(1)}deg)`;
    }
    const rawRpm = clamp(0.12 + (d.throttle || 0) * 0.52 + speedRatio * 0.30 + (d.boosting ? 0.25 : 0), 0.08, 1.0);
    const rpmNeedle = document.getElementById('rpm-needle');
    if (rpmNeedle && rpmNeedle.style) {
      const rpmDeg = -125 + rawRpm * 250;
      rpmNeedle.style.transform = `rotate(${rpmDeg.toFixed(1)}deg)`;
    }

    this.setText('pause-distance', dist);
    this.setText('pause-score', d.score);
    this.setText('pause-fuel', Math.round(pct) + '%');
  },

  toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    t.classList.remove('pop');
    void t.offsetWidth; // restart animation
    t.classList.add('pop');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.add('hidden'), 1100);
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
    const mText = mVal > 1.0 ? ` · 🪙 x${mVal} COINS` : '';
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
    if (overGemsEl) overGemsEl.textContent = (stats.gems || 0) + ' 💎';
    document.getElementById('over-score').textContent = stats.score;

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

    this.sound.crash();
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
