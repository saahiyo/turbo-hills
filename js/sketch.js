/* ============================================================
 * Turbo Hills — p5 sketch: loop, camera, rendering, particles
 * ============================================================ */

const { Engine, Bodies, Composite, Constraint, Events, Query, Body } = Matter;

let engine, world, terrain, car;
let startWall = null;
let cam = { x: 0, y: 0, zoom: 0.84, angle: 0 };
let shake = 0;
let hitStopMs = 0;                 // remaining freeze-frame time (ms) for impact emphasis
let boostFx = 0;                   // 0..1 eased nitro speed-line intensity
const gradeTint = [0, 0, 0, 0];    // eased per-biome color grade (r, g, b, alpha)
let acc = 0;
const accumulator = { value: 0 };
let effectTime = 0;
let reducedMotion = false;
let particleCursor = 0;
let driveDust = [0, 0];
let exhaustAccumulator = 0;
let runTime = 0;
let runSeed = 1;
let lastBiomeIndex = -1;
let currentGravity = (typeof CFG !== 'undefined' && CFG.WORLD && CFG.WORLD.GRAVITY) || 1.30;
let targetGravity = (typeof CFG !== 'undefined' && CFG.WORLD && CFG.WORLD.GRAVITY) || 1.30;
let stats = { distance: 0, coins: 0, gems: 0, score: 0, stuntScore: 0, fuel: 100 };
let fuelWarnState = 0; // 0 = normal, 1 = low, 2 = empty
let fuelSamples = [];
let fuelDrainRate = 0;
let fuelEta = null;
let fuelLowSoonWarned = false;
let vignetteGradient = null;
let perf = { enabled: false, frames: 0, last: 0, fps: 60, worst: 0 };
let perfEl = null;
let airAngle = 0;
let airTime = 0;
let lastCarAngle = 0;
let stuntPopups = [];
for (let i = 0; i < 24; i++) stuntPopups.push({ text: '', x: 0, y: 0, col: '#ffd600', life: 0, maxLife: 55 });
let stuntPopupCursor = 0;
let nitro = { meter: 100, active: false, glow: 0 };
let combo = { mult: 1, timer: 0, chain: 0, best: 1 };
let wheelieTimer = 0;
let stoppieTimer = 0;
let nearMissArmed = false;
let slowMoTimer = 0;
let particles = [];
let ruts = [];
let rutCursor = 0;
let weatherTimer = 0;
let clouds = [];
let input = { gas: false, brake: false, left: false, right: false };
let lastFrame = 0;
let starterCarSprites = null;
let buggySprites = null;
let motoSprites = null;
let monsterSprites = null;
let pickupsImg = null;
let terrainTexture = null;
let terrainSpriteSheet = null;

// Crops from assets/image.png (2172x724 monster truck sheet with 9 skins)
const MONSTER_ART = {
  orange: { body: { x:   18, y:  10, w: 474, h: 228 }, wheel: { x:  510, y:  55, w: 186, h: 186 }, rearX:  106, frontX:  408, axleY: 235 },
  red:    { body: { x:  751, y:  10, w: 473, h: 228 }, wheel: { x: 1240, y:  53, w: 186, h: 186 }, rearX:  839, frontX: 1140, axleY: 235 },
  blue:   { body: { x: 1488, y:  10, w: 460, h: 229 }, wheel: { x: 1967, y:  54, w: 186, h: 186 }, rearX: 1576, frontX: 1864, axleY: 235 },
  green:  { body: { x:   16, y: 245, w: 483, h: 237 }, wheel: { x:  515, y: 289, w: 186, h: 186 }, rearX:  104, frontX:  415, axleY: 470 },
  gold:   { body: { x:  754, y: 247, w: 470, h: 235 }, wheel: { x: 1243, y: 289, w: 186, h: 186 }, rearX:  842, frontX: 1140, axleY: 472 },
  black:  { body: { x: 1484, y: 244, w: 464, h: 230 }, wheel: { x: 1970, y: 288, w: 186, h: 186 }, rearX: 1572, frontX: 1864, axleY: 469 },
  white:  { body: { x:   15, y: 482, w: 481, h: 228 }, wheel: { x:  515, y: 525, w: 186, h: 186 }, rearX:  103, frontX:  412, axleY: 707 },
  purple: { body: { x:  755, y: 482, w: 469, h: 228 }, wheel: { x: 1244, y: 521, w: 186, h: 186 }, rearX:  843, frontX: 1140, axleY: 707 },
  cyan:   { body: { x: 1490, y: 483, w: 458, h: 228 }, wheel: { x: 1972, y: 522, w: 186, h: 186 }, rearX: 1578, frontX: 1864, axleY: 708 },
};

// Crops from assets/pickups.png (1774x887 pickup sheet, tight-measured):
// row-1 plain coins + row-2 star coins + row-1 plain fuel cans.
const PICKUP_ART = {
  // star-front coin (clean single icon, row 2): x=224 y=240 w=91 h=97
  coinFront: { x: 224, y: 240, w: 91, h: 97 },
  // thin edge frame for the spin (row 2): x=330 y=243 w=44 h=94
  coinEdge: { x: 330, y: 243, w: 44, h: 94 },
  // plain red can with white drop (row 1, no glow rays): x=800 y=69 w=87 h=127
  fuel: { x: 800, y: 69, w: 87, h: 127 },
};

// Crops from assets/85e2d720-c4b5-4694-b16b-f19658f4b9ef.png, measured from the
// sheet's alpha channel. sl/sr = grass-surface y at 15%/85% of the crop width,
// relative to the crop top. Pools are keyed by terrain slope bucket and by the
// 64px cell span each piece is stretched to cover.
const TERRAIN_SPRITE_CELL = 64;
const TERRAIN_SPRITE_ART = {
  flat: {
    1: [
      { x: 971, y: 728, w: 61, h: 127, sl: 2, sr: 7 },
      { x: 1049, y: 726, w: 64, h: 129, sl: 7, sr: 11 },
      { x: 1355, y: 742, w: 65, h: 111, sl: 16, sr: 15 },
      { x: 1277, y: 738, w: 67, h: 115, sl: 5, sr: 7 },
      { x: 311, y: 734, w: 72, h: 119, sl: 5, sr: 7 },
      { x: 750, y: 732, w: 74, h: 121, sl: 9, sr: 9 },
      { x: 563, y: 743, w: 75, h: 111, sl: 6, sr: 3 },
    ],
    2: [
      { x: 1509, y: 339, w: 101, h: 212, sl: 11, sr: 11 },
      { x: 914, y: 340, w: 110, h: 163, sl: 12, sr: 13 },
      { x: 184, y: 355, w: 111, h: 146, sl: 10, sr: 11 },
      { x: 843, y: 741, w: 113, h: 114, sl: 6, sr: 5 },
      { x: 312, y: 353, w: 127, h: 150, sl: 10, sr: 16 },
      { x: 1132, y: 737, w: 136, h: 117, sl: 8, sr: 23 },
      { x: 30, y: 355, w: 139, h: 145, sl: 8, sr: 14 },
      { x: 404, y: 737, w: 141, h: 117, sl: 20, sr: 9 },
    ],
    3: [
      { x: 1532, y: 193, w: 216, h: 135, sl: 16, sr: 7 },
    ],
    4: [
      { x: 631, y: 192, w: 273, h: 135, sl: 16, sr: 15 },
      { x: 1388, y: 29, w: 274, h: 139, sl: 16, sr: 15 },
      { x: 334, y: 190, w: 276, h: 136, sl: 16, sr: 18 },
      { x: 1231, y: 192, w: 284, h: 137, sl: 17, sr: 7 },
      { x: 28, y: 192, w: 288, h: 134, sl: 18, sr: 13 },
      { x: 924, y: 192, w: 289, h: 136, sl: 16, sr: 0 },
    ],
    10: [
      { x: 746, y: 27, w: 624, h: 142, sl: 17, sr: 18 },
    ],
    11: [
      { x: 28, y: 26, w: 701, h: 141, sl: 19, sr: 15 },
    ],
  },
  up: {
    2: [{ x: 26, y: 522, w: 148, h: 334, sl: 29, sr: 4 }],
    3: [{ x: 454, y: 348, w: 205, h: 158, sl: 63, sr: 2 }],
    4: [{ x: 667, y: 349, w: 233, h: 157, sl: 69, sr: 3 }],
  },
  down: {
    2: [
      { x: 1121, y: 342, w: 123, h: 121, sl: 6, sr: 14 },
      { x: 1339, y: 341, w: 156, h: 214, sl: 7, sr: 34 },
    ],
    3: [
      { x: 1039, y: 393, w: 175, h: 114, sl: 6, sr: 59 },
      { x: 1086, y: 520, w: 198, h: 194, sl: 11, sr: 57 },
    ],
  },
  upSteep: {
    2: [{ x: 1477, y: 563, w: 136, h: 148, sl: 81, sr: 4 }],
  },
  downSteep: {
    2: [{ x: 1333, y: 564, w: 128, h: 147, sl: 1, sr: 79 }],
    3: [{ x: 1086, y: 520, w: 198, h: 194, sl: 11, sr: 57 }],
  },
};

const VEHICLE_SPRITE_ART = {
  climber: {
    body: { x: 100, y: 80, w: 1350, h: 520 },
    wheel: { x: 255, y: 690, w: 300, h: 300 },
    rearX: 330,
    frontX: 1135,
    // This is the wheel-well center on the body, not the detached tire center.
    axleY: 465,
  },
  buggy: {
    body: { x: 48, y: 195, w: 1302, h: 492 },
    wheel: { x: 1408, y: 451, w: 346, h: 346 }, // Exact square crop centered on wheel hub
    rearX: 240,
    frontX: 1150,
    axleY: 630,
  },
  moto: {
    body: { x: 109, y: 113, w: 1084, h: 632 },
    wheel: { x: 1387, y: 482, w: 354, h: 354 }, // Exact square crop centered on wheel hub
    rearX: 230,
    frontX: 1030,
    axleY: 720,
  },
};

function getVehicleArt(spec) {
  if (!spec) return null;
  if (spec.id === 'monster') {
    if (!monsterSprites || !monsterSprites.naturalWidth) return null;
    const skinId = (typeof Game !== 'undefined' && Game.selectedMonsterSkin) || 'orange';
    const art = MONSTER_ART[skinId] || MONSTER_ART.orange;
    return { ...art, img: monsterSprites };
  }
  const art = VEHICLE_SPRITE_ART[spec.id];
  if (!art) return null;
  let img = null;
  if (spec.id === 'climber') img = starterCarSprites;
  else if (spec.id === 'buggy') img = buggySprites;
  else if (spec.id === 'moto') img = motoSprites;
  if (!img || !img.naturalWidth) return null;
  return { ...art, img };
}

const BUGGY_ART = VEHICLE_SPRITE_ART.buggy;
const MOTO_ART = VEHICLE_SPRITE_ART.moto;

function maxFuel() { return CFG.FUEL.MAX + Game.upgrades.tank * CFG.FUEL.TANK_PER_LEVEL; }

window.Cargame = {
  touch: { gas: false, brake: false, left: false, right: false, boost: false },
  keys: {},
  clearInput() {
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.left = false;
    this.touch.right = false;
    this.touch.boost = false;
    this.keys = {};
    input.gas = false;
    input.boost = false;
    input.boosting = false;
    input.brake = false;
    input.left = false;
    input.right = false;
  },
  start() { Game.clearGameOverTimer(); startRun(); },
  resume() { Game.setScreen('play'); },
  toMenu() { Game.setScreen('menu'); resetWorld(true); },
  dismissPreloader() { if (Game && Game.preloader) Game.preloader.dismiss(true); },
  resetWorld(full = true) { resetWorld(full); },
};
if (typeof window !== 'undefined') {
  window.resetWorld = resetWorld;
}
window.Cargame.getNitro = () => ({ meter: nitro.meter, active: nitro.active, best: combo.best, mult: combo.mult });
window.Cargame.getCombo = () => ({ mult: combo.mult, chain: combo.chain, best: combo.best, timer: combo.timer });
window.Cargame.getCam = () => ({ x: cam.x, y: cam.y, zoom: cam.zoom, angle: cam.angle });

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('keydown', (e) => {
    if (window.Cargame && window.Cargame.keys && e.key) {
      window.Cargame.keys[e.key] = true;
      if (e.code) window.Cargame.keys[e.code] = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    if (window.Cargame && window.Cargame.keys && e.key) {
      window.Cargame.keys[e.key] = false;
      if (e.code) window.Cargame.keys[e.code] = false;
    }
  });
  window.addEventListener('blur', () => {
    if (window.Cargame && typeof window.Cargame.clearInput === 'function') {
      window.Cargame.clearInput();
    }
  });
}

function getOptimalPixelDensity() {
  const isMobile = (typeof Game !== 'undefined' && Game.shouldShowTouch && Game.shouldShowTouch()) ||
                   window.matchMedia('(max-width: 960px), (max-height: 540px), (pointer: coarse)').matches;
  return isMobile ? 1 : Math.min(1.5, displayDensity());
}

function setup() {
  pixelDensity(getOptimalPixelDensity());
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.parent('app');
  starterCarSprites = document.getElementById('starter-car-sprites-source');
  if (starterCarSprites) {
    starterCarSprites.addEventListener('error', () => {
      console.error('Could not load assets/starter-car-sprites.webp');
    }, { once: true });
  } else {
    console.error('Missing #starter-car-sprites-source image element');
  }
  buggySprites = document.getElementById('buggy-sprites-source');
  if (buggySprites) {
    buggySprites.addEventListener('error', () => {
      console.error('Could not load assets/dune_buggy.webp');
    }, { once: true });
  }
  motoSprites = document.getElementById('moto-sprites-source');
  if (motoSprites) {
    motoSprites.addEventListener('error', () => {
      console.error('Could not load assets/motorcross_bike.webp');
    }, { once: true });
  }
  monsterSprites = document.getElementById('monster-sprites-source');
  if (monsterSprites) {
    monsterSprites.addEventListener('error', () => {
      console.error('Could not load assets/image.webp');
    }, { once: true });
  }
  pickupsImg = document.getElementById('pickups-source');
  if (pickupsImg) {
    pickupsImg.addEventListener('error', () => {
      console.error('Could not load assets/pickups.webp');
    }, { once: true });
  } else {
    console.error('Missing #pickups-source image element');
  }
  terrainTexture = document.getElementById('terrain-source');
  if (terrainTexture) {
    terrainTexture.addEventListener('error', () => {
      console.error('Could not load assets/terrian.webp');
    }, { once: true });
  } else {
    console.error('Missing #terrain-source image element');
  }
  terrainSpriteSheet = document.getElementById('terrain-sprite-source');
  if (terrainSpriteSheet) {
    terrainSpriteSheet.addEventListener('error', () => {
      console.error('Could not load terrain sprite sheet');
    }, { once: true });
  } else {
    console.error('Missing #terrain-sprite-source image element');
  }
  vignetteGradient = null;
  refreshVignette();
  try {
    if (window.location && /[?&]perf=1/.test(window.location.search)) {
      perf.enabled = true;
      perfEl = document.createElement('div');
      perfEl.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;padding:6px 8px;background:rgba(0,0,0,.55);color:#b6f3ff;font:12px monospace;border-radius:6px;pointer-events:none';
      document.body.appendChild(perfEl);
    }
  } catch (e) {}
  frameRate(60);
  textFont('system-ui, sans-serif');
  try {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => { reducedMotion = motionQuery.matches; };
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', updateMotion);
    else if (motionQuery.addListener) motionQuery.addListener(updateMotion);
  } catch (e) {}
  const suspendForFocusLoss = () => {
    window.Cargame.clearInput();
    if (Game.state === 'playing') Game.setScreen('pause');
    if (typeof Game !== 'undefined' && Game.sound) {
      if (typeof Game.sound.silenceEngine === 'function') Game.sound.silenceEngine();
      if (typeof Game.sound.suspend === 'function') Game.sound.suspend();
    }
  };
  window.addEventListener('blur', suspendForFocusLoss);
  window.addEventListener('focus', () => {
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.resume === 'function') {
      Game.sound.resume();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      suspendForFocusLoss();
    } else {
      if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.resume === 'function') {
        Game.sound.resume();
      }
    }
  });
  try {
    const portraitMobile = window.matchMedia('(orientation: portrait) and (max-width: 860px)');
    const updateRotatePrompt = () => {
      if (portraitMobile.matches && Game.state === 'playing') Game.setScreen('pause');
    };
    if (portraitMobile.addEventListener) portraitMobile.addEventListener('change', updateRotatePrompt);
    else if (portraitMobile.addListener) portraitMobile.addListener(updateRotatePrompt);
    updateRotatePrompt();
  } catch (e) {}

  runSeed = Math.floor(Math.random() * 100000);
  resetWorld(true);
  makeClouds();

  Game.init();
  Game.setScreen('menu');

  if (Game && Game.preloader && typeof Game.preloader.onWorldReady === 'function') {
    Game.preloader.onWorldReady();
    setTimeout(() => {
      if (Game && Game.preloader && typeof Game.preloader.onComplete === 'function') {
        Game.preloader.onComplete();
      }
    }, 450);
  }

  lastFrame = millis();
}

function makeClouds() {
  clouds = [];
  const count = 20;
  for (let i = 0; i < count; i++) {
    const layer = i % 3; // 0 = far, 1 = mid, 2 = near
    const type = Math.floor(hash1(i * 5.9 + 1.2) * 3);
    const baseScale = layer === 0 ? 0.60 : (layer === 1 ? 0.90 : 1.30);
    const scaleJitter = 0.82 + hash1(i * 11.7) * 0.38;
    clouds.push({
      x: hash1(i * 3.3) * 7500 - 800,
      y: (layer === 0 ? 35 : (layer === 1 ? 70 : 110)) + hash1(i * 7.1) * 110,
      s: baseScale * scaleJitter,
      layer,
      type,
      driftSpeed: (0.45 + hash1(i * 9.1) * 0.7) * (layer === 0 ? 2.5 : (layer === 1 ? 5.0 : 8.0)),
    });
  }
}

/* build a fresh physics world (car at spawn) */
function resetWorld(full) {
  if (engine) {
    Events.off(engine, 'collisionStart', onCollisions);
    Composite.clear(engine.world, false);
    Engine.clear(engine);
  }
  engine = Engine.create({
    gravity: { x: 0, y: CFG.WORLD.GRAVITY },
    positionIterations: 8,
    velocityIterations: 6,
  });
  world = engine.world;
  startWall = null;
  hitStopMs = 0;

  terrain = new Terrain(engine, world, runSeed);
  const spawnX = 140;
  const vSpec = (typeof Game !== 'undefined' && Game.selectedVehicle && typeof CFG.getVehicle === 'function')
    ? CFG.getVehicle(Game.selectedVehicle)
    : (CFG.VEHICLES ? CFG.VEHICLES[0] : CFG.CAR);
  const spawnDrop = vSpec.WHEEL_R ? vSpec.WHEEL_R + 55 : 70;
  car = new Car(engine, world, terrain, spawnX, terrain.heightAt(spawnX) - spawnDrop, vSpec);

  // Invisible start gate: lets the player drive/flip forward, but not reverse
  // behind the spawn line once the run begins.
  const wallX = spawnX - ((vSpec.WIDTH || 104) / 2) - 18;
  startWall = Bodies.rectangle(wallX, terrain.heightAt(spawnX) - 80, 20, 360, {
    isStatic: true,
    angle: 0,
    label: 'start-wall',
    friction: 0,
    frictionStatic: 0,
    restitution: 0,
  });
  Composite.add(world, startWall);

  stats = { distance: 0, coins: 0, pickupCoins: 0, stuntCoins: 0, stageBonusCoins: 0, crates: 0, gems: 0, score: 0, stuntScore: 0, fuel: maxFuel() };
  fuelWarnState = 0;
  fuelSamples = [];
  fuelDrainRate = 0;
  fuelEta = null;
  fuelLowSoonWarned = false;
  airAngle = 0;
  airTime = 0;
  lastCarAngle = 0;
  for (let i = 0; i < stuntPopups.length; i++) stuntPopups[i].life = 0;
  stuntPopupCursor = 0;
  wheelieTimer = 0;
  stoppieTimer = 0;
  nearMissArmed = false;
  slowMoTimer = 0;
  runTime = 0;
  particles = [];
  for (let i = 0; i < 320; i++) particles.push({ type: 'spark', x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, size: 1 });
  particleCursor = 0;
  ruts = [];
  for (let i = 0; i < 96; i++) ruts.push({ x: 0, y: 0, a: 0, life: 0, max: 1, w: 3 });
  rutCursor = 0;
  weatherTimer = 0;
  driveDust[0] = 0;
  driveDust[1] = 0;
  exhaustAccumulator = 0;
  effectTime = 0;
  shake = 0;
  nitro.meter = (CFG.NITRO && CFG.NITRO.MAX) || 100;
  nitro.active = false;
  nitro.glow = 0;
  combo.mult = 1;
  combo.timer = 0;
  combo.chain = 0;
  combo.best = 1;
  acc = 0;
  accumulator.value = 0;
  window.Cargame.clearInput();

  terrain.ensureAround(spawnX);
  const initialBiome = terrain.biomeAt(spawnX);
  lastBiomeIndex = initialBiome.index;
  currentGravity = initialBiome.gravity != null ? initialBiome.gravity : CFG.WORLD.GRAVITY;
  targetGravity = currentGravity;
  if (engine && engine.gravity) {
    engine.gravity.y = currentGravity;
  }
  smoothedVx = 0;
  smoothedVy = 0;
  cam.x = spawnX;
  cam.y = car.y + cameraYOffset(vSpec);
  cam.zoom = (CFG.CAMERA.MAX_ZOOM || 0.88) * viewportScale();
  cam.angle = 0;

  Events.on(engine, 'collisionStart', onCollisions);
}

function startRun() {
  if (Game && Game.preloader && typeof Game.preloader.dismiss === 'function') {
    Game.preloader.dismiss(false);
  }
  Game.clearGameOverTimer();
  runSeed = Math.floor(Math.random() * 100000);
  resetWorld(true);
  Game.setScreen('play');
  Game.sound.ensure();
  Game.sound.resume();
}

function collectPickup(other) {
  if (!other || !other.plugin || other.plugin.taken) return;
  other.plugin.taken = true;
  haptic('light');
  if (terrain && typeof terrain.removeCollectible === 'function') {
    terrain.removeCollectible(other);
  }
  const pos = other.position || (other.plugin && other.plugin.baseY ? { x: other.position.x, y: other.plugin.baseY } : { x: car ? car.x : 0, y: car ? car.y : 0 });
  if (other.label === 'gem') {
    stats.gems = (stats.gems || 0) + 1;
    stats.score += ((CFG.COLLECT && CFG.COLLECT.GEM_SCORE) || 250);
    nitro.meter = Math.min((CFG.NITRO && CFG.NITRO.MAX) || 100, nitro.meter + 15);
    if (typeof Game !== 'undefined' && typeof Game.collectGem === 'function') {
      Game.collectGem(1);
    }
    if (typeof Game !== 'undefined' && Game.sound) {
      if (typeof Game.sound.gem === 'function') Game.sound.gem();
      else if (typeof Game.sound.purchase === 'function') Game.sound.purchase();
      else if (typeof Game.sound.upgrade === 'function') Game.sound.upgrade();
      else if (typeof Game.sound.coin === 'function') Game.sound.coin();
    }
    if (typeof spawnSparkles === 'function') spawnSparkles(pos.x, pos.y, 16);
    if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast('★ +1 RARE GEM! ✨');
  } else if (other.label === 'coin') {
    const biome = terrain && typeof terrain.biomeAt === 'function' ? terrain.biomeAt(pos.x) : null;
    const mult = (biome && biome.coinMultiplier) || 1.0;
    const coinGain = Math.max(1, Math.round(1 * mult));
    stats.coins += coinGain;
    stats.pickupCoins = (stats.pickupCoins || 0) + coinGain;
    nitro.meter = Math.min((CFG.NITRO && CFG.NITRO.MAX) || 100, nitro.meter + ((CFG.NITRO && CFG.NITRO.COIN_REFILL) || 4));
    stats.score += Math.round(CFG.COLLECT.COIN_SCORE * mult);
    if (typeof Game !== 'undefined' && typeof Game.collectCoin === 'function') {
      Game.collectCoin(coinGain);
    }
    if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
      Game.recordMissionProgress('coins', coinGain);
    }
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.coin === 'function') Game.sound.coin();
    if (typeof spawnCoinBurst === 'function') spawnCoinBurst(pos.x, pos.y);
    else if (typeof spawnSparkles === 'function') spawnSparkles(pos.x, pos.y, 8);
    const multLabel = mult > 1 ? ` (x${mult})` : '';
    if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast(`+${coinGain} COIN${coinGain > 1 ? 'S' : ''}${multLabel}`);
  } else if (other.label === 'crate') {
    const biome = terrain && typeof terrain.biomeAt === 'function' ? terrain.biomeAt(pos.x) : null;
    const mult = (biome && biome.coinMultiplier) || 1.0;
    const baseCoins = (CFG.COLLECT && CFG.COLLECT.CRATE_COINS) || 5;
    const coinGain = Math.max(1, Math.round(baseCoins * mult));
    stats.crates = (stats.crates || 0) + 1;
    stats.coins += coinGain;
    stats.pickupCoins = (stats.pickupCoins || 0) + coinGain;
    stats.score += Math.round(((CFG.COLLECT && CFG.COLLECT.CRATE_SCORE) || 50) * mult);
    nitro.meter = Math.min((CFG.NITRO && CFG.NITRO.MAX) || 100, nitro.meter + 10);
    if (typeof Game !== 'undefined' && typeof Game.collectCoin === 'function') {
      Game.collectCoin(coinGain);
    }
    if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
      Game.recordMissionProgress('crates', 1);
      Game.recordMissionProgress('coins', coinGain);
    }
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.coin === 'function') Game.sound.coin();
    if (typeof spawnCrateBreak === 'function') spawnCrateBreak(pos.x, pos.y);
    if (typeof spawnCoinBurst === 'function') spawnCoinBurst(pos.x, pos.y);
    if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast(`📦 CRATE SMASHED! +${coinGain} COINS`);
  } else {
    const previousFuel = stats.fuel;
    stats.fuel = Math.min(maxFuel(), stats.fuel + CFG.FUEL.CAN_AMOUNT);
    const gained = stats.fuel - previousFuel;
    const amount = gained < 1 ? '<1' : Math.round(gained);
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.fuel === 'function') Game.sound.fuel();
    if (typeof spawnSparkles === 'function') spawnSparkles(pos.x, pos.y, 10);
    if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast(gained > 0 ? '⛽ +' + amount : '⛽ TANK FULL');
  }
}

function checkCollectibleCollisions() {
  if (!car || car.dead || !terrain || typeof terrain.activeCollectibles !== 'function') return;

  const spec = car.spec || CFG.CAR;
  const halfW = ((spec.WIDTH || 104) / 2) + 14;
  const topY = spec.HEAD ? (spec.HEAD.y - 20) : -45;
  const botY = (spec.WHEEL_Y || 35) + (spec.WHEEL_R || 14) + 8;

  const carX = car.x;
  const carY = car.y;
  const cosA = Math.cos(car.angle);
  const sinA = Math.sin(car.angle);

  const rwx = car.wheelRear ? car.wheelRear.position.x : carX - (spec.WHEEL_X || 38);
  const rwy = car.wheelRear ? car.wheelRear.position.y : carY + (spec.WHEEL_Y || 31);
  const fwx = car.wheelFront ? car.wheelFront.position.x : carX + (spec.WHEEL_X || 38);
  const fwy = car.wheelFront ? car.wheelFront.position.y : carY + (spec.WHEEL_Y || 31);
  const wheelR = (spec.WHEEL_R || 14) + 10;

  for (const b of terrain.activeCollectibles()) {
    if (!b || !b.plugin || b.plugin.taken) continue;
    let px = b.position.x;
    let py = b.plugin.baseY != null ? b.plugin.baseY : b.position.y;
    const pr = (b.label === 'fuel'
      ? CFG.COLLECT.FUEL_R
      : (b.label === 'gem'
        ? ((CFG.COLLECT && CFG.COLLECT.GEM_R) || 14)
        : (b.label === 'crate' ? ((CFG.COLLECT && CFG.COLLECT.CRATE_R) || 18) : CFG.COLLECT.COIN_R))) + 6;

    // Coin & Gem magnet attraction field with Bézier Curve Trajectory & Nitro Vacuum (HCR feel)
    if (b.label === 'coin' || b.label === 'gem') {
      const isBoosting = typeof nitro !== 'undefined' && nitro && nitro.active;
      const baseR = (CFG.COLLECT && CFG.COLLECT.MAGNET_RADIUS) || 100;
      // Nitro vacuum expansion: +75% attract radius while boosting
      const magR = baseR * (isBoosting ? 1.75 : 1.0);
      const velX = (car.chassis && car.chassis.velocity ? car.chassis.velocity.x : (car.vx || 0));
      const velY = (car.chassis && car.chassis.velocity ? car.chassis.velocity.y : (car.vy || 0));
      // Dynamic lead target: aim ahead of car proportional to forward speed so high-speed runs don't outrun coins
      const leadX = carX + velX * 3.5;
      const leadY = (carY - 12) + velY * 2.0;

      const dmx = leadX - px;
      const dmy = leadY - py;
      const d2 = dmx * dmx + dmy * dmy;

      if (!b.plugin.flight && d2 < magR * magR) {
        // Initiate Bézier curve flight
        b.plugin.flight = true;
        b.plugin.flightT = 0;
        b.plugin.startX = px;
        b.plugin.startY = py;
        // Control point: mid-flight arch upwards
        b.plugin.ctrlX = (px + leadX) * 0.5;
        b.plugin.ctrlY = Math.min(py, leadY) - 35 - Math.min(45, Math.abs(leadX - px) * 0.2);
        b.plugin.trail = [];
      }

      if (b.plugin.flight) {
        // Advance parametric curve progress: faster homing when nitro boosting
        const stepT = (isBoosting ? 0.055 : 0.038);
        b.plugin.flightT = Math.min(1.0, (b.plugin.flightT || 0) + stepT);
        const t = b.plugin.flightT;
        const u = 1 - t;

        // Dynamic Quadratic Bézier: (1-t)^2 * P0 + 2(1-t)t * P1 + t^2 * P2
        const sX = b.plugin.startX;
        const sY = b.plugin.startY;
        const cX = b.plugin.ctrlX;
        const cY = b.plugin.ctrlY;

        px = u * u * sX + 2 * u * t * cX + t * t * leadX;
        py = u * u * sY + 2 * u * t * cY + t * t * leadY;

        // Record streak history for luminous comet trail rendering
        if (!b.plugin.trail) b.plugin.trail = [];
        b.plugin.trail.push({ x: px, y: py });
        if (b.plugin.trail.length > 6) b.plugin.trail.shift();

        if (b.plugin.baseY != null) b.plugin.baseY = py;
        Matter.Body.setPosition(b, { x: px, y: py });

        // If curve completed or coin reached close proximity, collect immediately
        const distToCar = Math.hypot(px - carX, py - carY);
        if (t >= 0.94 || distToCar < 32) {
          collectPickup(b);
          continue;
        }
      }
    }

    // 1. Horizontal range rejection
    if (Math.abs(px - carX) > halfW + pr + 30) continue;

    // 2. Direct wheel contact
    const dr2 = (px - rwx) * (px - rwx) + (py - rwy) * (py - rwy);
    if (dr2 <= (wheelR + pr) * (wheelR + pr)) {
      collectPickup(b);
      continue;
    }
    const df2 = (px - fwx) * (px - fwx) + (py - fwy) * (py - fwy);
    if (df2 <= (wheelR + pr) * (wheelR + pr)) {
      collectPickup(b);
      continue;
    }

    // 3. Oriented bounding box (OBB) covering the full body, hood, cabin, and roof
    const dx = px - carX;
    const dy = py - carY;
    const lx = dx * cosA + dy * sinA;
    const ly = -dx * sinA + dy * cosA;

    if (Math.abs(lx) <= halfW + pr && ly >= (topY - pr) && ly <= (botY + pr)) {
      collectPickup(b);
    }
  }
}

function onCollisions(evt) {
  let hardestImpact = 0;
  let impactWheel = null;
  const isCarPart = (b) => b && (b.label === 'chassis' || b.label === 'cabin' || b.label === 'wheel');

  for (const pair of evt.pairs) {
    if (!isCarPart(pair.bodyA) && !isCarPart(pair.bodyB)) continue;
    const self = isCarPart(pair.bodyA) ? pair.bodyA : pair.bodyB;
    const other = self === pair.bodyA ? pair.bodyB : pair.bodyA;

    if (other.label === 'coin' || other.label === 'gem' || other.label === 'fuel' || other.label === 'crate') {
      collectPickup(other);
      continue;
    }

    if (other.label === 'terrain') {
      if (self.label === 'cabin' && typeof car !== 'undefined' && car) {
        car.cabinContact = true;
      }
      if (self.label === 'wheel' && pair.collision && pair.collision.normal) {
        const n = pair.collision.normal;
        const rvx = (pair.bodyA.velocity ? pair.bodyA.velocity.x : 0) - (pair.bodyB.velocity ? pair.bodyB.velocity.x : 0);
        const rvy = (pair.bodyA.velocity ? pair.bodyA.velocity.y : 0) - (pair.bodyB.velocity ? pair.bodyB.velocity.y : 0);
        const closing = Math.max(0, rvx * n.x + rvy * n.y);
        if (closing > hardestImpact) {
          hardestImpact = closing;
          impactWheel = self;
        }
      }
    }
  }

  if (Game.state === 'playing' && hardestImpact > 1.1 && impactWheel) {
    const severity = clamp((hardestImpact - 1.1) / 9, 0, 1);
    car.applySuspensionImpact(impactWheel, severity);
    const damper = Math.max(Math.abs(car.suspensionState.rear.damperVelocity), Math.abs(car.suspensionState.front.damperVelocity));
    if (severity > 0.52) {
      const count = reducedMotion ? 2 : Math.round(2 + severity * 7);
      for (let i = 0; i < count; i++) spawnLandingParticle(impactWheel.position.x, terrain.heightAt(impactWheel.position.x) - 2, severity, i);
      if (!reducedMotion) shake = Math.max(shake, 1.5 + severity * 8);
      haptic(severity > 0.75 ? 'medium' : 'light');
      if (severity > 0.75) requestHitStop(30 + severity * 40);
    }
  }
}

/* ---------------- input ---------------- */

function readInput() {
  const t = (window.Cargame && window.Cargame.touch) || {};
  const k = (window.Cargame && window.Cargame.keys) || {};
  const isDown = typeof keyIsDown === 'function' ? keyIsDown : () => false;

  input.gas   = isDown(UP_ARROW)    || isDown(87) || isDown(119) || !!k['ArrowUp']    || !!k['KeyW'] || !!k['w'] || !!k['W'] || !!t.gas;
  const boostKey = isDown(32) || isDown(16) || isDown(88) || isDown(120) || !!k[' '] || !!k['Space'] || !!k['Shift'] || !!k['KeyX'] || !!k['x'] || !!k['X'] || !!t.boost;
  input.boost = boostKey && stats.fuel > 0 && nitro.meter > (CFG.NITRO.MIN_TO_FIRE || 8);
  input.boosting = input.boost;
  input.brake = isDown(DOWN_ARROW)  || isDown(83) || isDown(115) || !!k['ArrowDown']  || !!k['KeyS'] || !!k['s'] || !!k['S'] || !!t.brake;
  input.left  = isDown(LEFT_ARROW)  || isDown(65) || isDown(97)  || !!k['ArrowLeft']  || !!k['KeyA'] || !!k['a'] || !!k['A'] || !!t.left;
  input.right = isDown(RIGHT_ARROW) || isDown(68) || isDown(100) || !!k['ArrowRight'] || !!k['KeyD'] || !!k['d'] || !!k['D'] || !!t.right;

  // Hill Climb Racing airborne controls: Gas pitches nose-up (lean back / backflip), Brake pitches nose-down (frontflip)
  const isAir = (typeof car !== 'undefined' && car)
    ? ((typeof car.hasGroundContact === 'function' && !car.hasGroundContact()) || (typeof car.airborne === 'function' && car.airborne()))
    : false;
  if (isAir) {
    if (input.gas) input.left = true;
    if (input.brake) input.right = true;
  }
}

/* ---------------- fixed-timestep physics ---------------- */

function stepPhysics(state, dt) {
  const STEP = CFG.PHYSICS.STEP;
  stepFixed(accumulator, dt, STEP, CFG.PHYSICS.MAX_STEPS, (sdt) => {
    if (state === 'playing') {
      car.applyControls({
        gas: input.gas, brake: input.brake,
        left: input.left, right: input.right,
        boosting: !!(input.boosting && stats.fuel > 0 && nitro.meter > 0),
        fuel: stats.fuel,
      }, sdt);
      if (stats.fuel > 0) {
        const isDriving = input.gas || input.brake || input.boost;
        stats.fuel -= (isDriving ? CFG.FUEL.DRAIN_DRIVE : CFG.FUEL.DRAIN_IDLE) * sdt;
        stats.fuel = Math.max(0, stats.fuel);
        updateFuelWarnings();
      }
    }
    car.applySuspensionForces();
    updateNitro(sdt, state);
    if (Math.abs(currentGravity - targetGravity) > 0.001) {
      currentGravity += (targetGravity - currentGravity) * (1 - Math.exp(-sdt * 2.5));
      if (engine && engine.gravity) engine.gravity.y = currentGravity;
    }
    Engine.update(engine, STEP);
    car.updateTelemetry(sdt);
    if (state === 'playing' && Game.state === 'playing') {
      sampleFuelRate();
      spawnDriveEffects(sdt);
      checkCollectibleCollisions();
      const c = car.checkCrash(sdt);
      if (c) gameOver(c);
      const s = car.checkStall(sdt, stats.fuel);
      if (s) gameOver(s);
      updateStunts(sdt);
    }
  });
  acc = accumulator.value;
}

function updateStunts(sdt) {
  if (car.dead || Game.state !== 'playing') return;
  if (car.stuntJustCompleted === '360_LOOP') {
    car.stuntJustCompleted = null;
    if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
      Game.recordMissionProgress('flips', 1);
    }
    awardStunt('360° LOOP! ⚡', 500, 5, '#00ffcc');
    if (typeof spawnSparkles === 'function') {
      spawnSparkles(car.x, car.y - 20, 25);
    }
  }

  const isAir = car.airborne();
  const ST = CFG.STUNTS || {};
  if (isAir) {
    if (airTime === 0) {
      // takeoff: chain airs that start inside the landing window
      if (combo.timer > 0) {
        combo.chain += 1;
        combo.mult = Math.min(ST.COMBO_MAX || 4, 1 + combo.chain * (ST.COMBO_STEP || 0.5));
        combo.best = Math.max(combo.best, combo.mult);
        if (combo.mult >= 3.0 && !combo.gemAwarded) {
          combo.gemAwarded = true;
          stats.gems = (stats.gems || 0) + 1;
          if (typeof Game !== 'undefined' && typeof Game.collectGem === 'function') Game.collectGem(1);
          if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast('★ +1 BONUS GEM (3x STUNT COMBO)!');
        }
      } else {
        combo.chain = 0;
        combo.mult = 1;
        combo.gemAwarded = false;
      }
      combo.takeoffAngle = car.chassis.angle;
    }
    wheelieTimer = 0;
    stoppieTimer = 0;
    airTime += sdt;
    const curAngle = car.chassis.angle;
    let dAngle = curAngle - lastCarAngle;
    dAngle = Math.atan2(Math.sin(dAngle), Math.cos(dAngle));
    airAngle += dAngle;
    lastCarAngle = curAngle;

    // Detect 360-degree rotation (Frontflip / Backflip)
    if (airAngle >= Math.PI * 1.85) {
      airAngle -= Math.PI * 2;
      if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
        Game.recordMissionProgress('flips', 1);
      }
      awardStunt('FRONT FLIP!', 500, 5, '#00e5ff');
    } else if (airAngle <= -Math.PI * 1.85) {
      airAngle += Math.PI * 2;
      if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
        Game.recordMissionProgress('flips', 1);
      }
      awardStunt('BACK FLIP!', 500, 5, '#ff9100');
    }

    // Near-Miss / Neck-Save detection: inverted close to the ground
    const normA = Math.abs(Math.atan2(Math.sin(curAngle), Math.cos(curAngle)));
    const groundY = (terrain && typeof terrain.heightAt === 'function') ? terrain.heightAt(car.x) : 460;
    if (normA > 2.05 && (groundY - car.y) < 110) {
      nearMissArmed = true;
    }
  } else {
    // Landed
    const landedAir = airTime;
    const landedAngle = airAngle;
    const normLandingA = Math.abs(Math.atan2(Math.sin(car.chassis.angle), Math.cos(car.chassis.angle)));
    if (car.invertedTimer > 0.16) {
      nearMissArmed = true;
    }
    if (nearMissArmed && normLandingA < 0.72 && !car.dead) {
      nearMissArmed = false;
      slowMoTimer = 0.35;
      awardStunt('CLOSE SAVE! 🔥', 250, 3, '#ff6d00');
    }
    if (landedAir >= 0.45 && typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
      Game.recordMissionProgress('airtime', landedAir);
    }
    if (landedAir >= (ST.CLEAN_LANDING_MIN_AIR || 0.7)) {
      const dev = Math.abs(Math.atan2(Math.sin(car.chassis.angle), Math.cos(car.chassis.angle)));
      const rG = typeof car.rearWheelGrounded === 'function' ? car.rearWheelGrounded() : car.isGrounded(car.wheelRear);
      const fG = typeof car.frontWheelGrounded === 'function' ? car.frontWheelGrounded() : car.isGrounded(car.wheelFront);
      if (rG && fG && Math.abs(landedAngle) < Math.PI * 0.75) {
        if (dev < (ST.PERFECT_LANDING_DEV || 0.15)) {
          awardStunt('PERFECT LANDING!', ST.PERFECT_LANDING_SCORE || 350, ST.PERFECT_LANDING_COINS || 3, '#00e5ff');
        } else if (dev < 0.5) {
          awardStunt('CLEAN LANDING!', ST.CLEAN_LANDING_SCORE || 100, 1, '#00e676');
        }
      }
    }
    // open the combo window after any real air
    if (landedAir >= 0.45 || Math.abs(landedAngle) > 1.2) {
      combo.timer = ST.COMBO_WINDOW || 2.2;
    }
    if (airTime >= 1.1) {
      const bonusScore = Math.floor(airTime * 150);
      const bonusCoins = Math.floor(airTime * 2);
      awardStunt(`AIR TIME ${airTime.toFixed(1)}s!`, bonusScore, bonusCoins, '#ffd600');
    }
    airAngle = 0;
    airTime = 0;
    lastCarAngle = car.chassis.angle;

    // Ground stunts: Wheelie (rear wheel only) & Stoppie (front wheel only)
    const rearGrounded = typeof car.rearWheelGrounded === 'function' ? car.rearWheelGrounded() : car.isGrounded(car.wheelRear);
    const frontGrounded = typeof car.frontWheelGrounded === 'function' ? car.frontWheelGrounded() : car.isGrounded(car.wheelFront);
    const kmh = typeof car.speedKmh === 'function' ? car.speedKmh() : Math.abs(car.chassis.velocity.x * 3.6);

    if (kmh > 8) {
      if (rearGrounded && !frontGrounded) {
        wheelieTimer += sdt;
        stoppieTimer = 0;
        if (wheelieTimer >= 0.85) {
          awardStunt('WHEELIE! 🏆', 200, 2, '#ffd600');
          wheelieTimer = 0;
        }
      } else if (frontGrounded && !rearGrounded) {
        stoppieTimer += sdt;
        wheelieTimer = 0;
        if (stoppieTimer >= 0.85) {
          awardStunt('STOPPIE! ⚡', 250, 3, '#00e5ff');
          stoppieTimer = 0;
        }
      } else {
        wheelieTimer = 0;
        stoppieTimer = 0;
      }
    } else {
      wheelieTimer = 0;
      stoppieTimer = 0;
    }
  }
}

function awardStunt(label, basePts, coins, col) {
  const mult = combo.mult || 1;
  const scorePts = Math.round(basePts * mult);
  if (mult > 1 && !reducedMotion) shake = Math.max(shake, 2.0 + mult);
  triggerStunt(label + (mult > 1 ? ' x' + mult.toFixed(1) : ''), scorePts, coins, mult > 1 ? '#ffd600' : col);
}

function triggerStunt(label, scorePts, coins, col = '#ffd600') {
  stats.stuntScore += scorePts;
  stats.score += scorePts;
  stats.coins += coins;
  stats.stuntCoins = (stats.stuntCoins || 0) + coins;
  if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
    Game.recordMissionProgress('stunts', 1);
  }
  // Stunts are the main nitro economy now: passive regen is deliberately slow,
  // so flipping/wheelieing is what actually pays for the next boost.
  const N = CFG.NITRO || {};
  const before = nitro.meter;
  const refill = (N.STUNT_REFILL || 14) * (combo.mult || 1);
  nitro.meter = Math.min(N.MAX || 100, nitro.meter + refill);
  const gained = Math.round(nitro.meter - before);
  if (coins > 0 && typeof Game.collectCoin === 'function') {
    for (let i = 0; i < coins; i++) Game.collectCoin();
  }
  /* Game.sound.stunt() suppressed on routine landings and stunts */
  spawnSparkles(car.x, car.y - 20, 16);
  haptic('medium');
  requestHitStop(55);
  Game.toast(`★ ${label} +${scorePts} PTS ★` + (gained > 0 ? ` ⚡+${gained}` : ''));
  const sp = stuntPopups[stuntPopupCursor];
  stuntPopupCursor = (stuntPopupCursor + 1) % stuntPopups.length;
  sp.text = `${label} +${scorePts}` + (gained > 0 ? `  ⚡+${gained}` : '');
  sp.x = car.x;
  sp.y = car.y - 45;
  sp.col = col;
  sp.life = 55;
  sp.maxLife = 55;
}

function updateNitro(sdt, state) {
  const N = CFG.NITRO || {};
  const max = N.MAX || 100;
  const want = state === 'playing' && Game.state === 'playing' && input.boost && stats.fuel > 0 && nitro.meter > 0;
  nitro.active = !!want;
  if (want) {
    nitro.meter = Math.max(0, nitro.meter - (N.DRAIN || 38) * sdt);
    if (car && car.chassis) {
      const power = N.POWER || 0.008;
      // Push horizontally along the terrain slope through the center of mass.
      // The old code pushed along the car's nose angle, so boosting while
      // the nose was up acted like a rocket flip instead of forward speed.
      // Applying at the center keeps the surge from adding pitch torque.
      const slope = (car.terrain && typeof car.terrain.slopeAt === 'function')
        ? car.terrain.slopeAt(car.chassis.position.x, 18)
        : 0;
      const grounded = car.hasGroundContact ? car.hasGroundContact() : true;
      // In the air nitro is a weak stabilizer, not a flip machine.
      const airScale = grounded ? 1 : 0.35;
      const fx = Math.cos(slope) * power * airScale;
      const fy = Math.sin(slope) * power * airScale;
      const com = car.chassis.position;
      const beforeTorque = car.chassis.torque;
      Matter.Body.applyForce(car.chassis, com, { x: fx, y: fy });
      // Matter adds r x F torque when the force point differs from COM by
      // even a fraction of a pixel. Force it back so boost never pitches.
      car.chassis.torque = beforeTorque;
      // Bleed off pitch spin while boosting so a small bump cannot grow
      // into a full backflip during the surge.
      const damp = N.PITCH_DAMPING != null ? N.PITCH_DAMPING : 0.06;
      car.chassis.angularVelocity *= Math.max(0, 1 - damp);
    }
    if (!reducedMotion) shake = Math.max(shake, N.SHAKE || 3.4);
    car.boostGlow = 1;
  } else {
    const grounded = car ? car.hasGroundContact() : true;
    const regen = grounded ? (N.REGEN_GROUND || 16) : (N.REGEN_AIR || 7);
    nitro.meter = Math.min(max, nitro.meter + regen * sdt);
    car.boostGlow = Math.max(0, (car.boostGlow || 0) - sdt * 4);
  }
  nitro.glow += ((nitro.active ? 1 : 0) - nitro.glow) * Math.min(1, sdt * 8);
  // exhaust flames + sparks while boosting
  if (nitro.active && car && !reducedMotion && Math.random() < 0.9) {
    const a = car.chassis.angle;
    const w = car.spec.WIDTH || 104;
    const bx = car.x - Math.cos(a) * (w * 0.55);
    const by = car.y - Math.sin(a) * (w * 0.55) - 6;
    spawnNitroFlame(bx, by, a);
    // Twin side nozzles so the surge reads from a front-on camera angle too.
    if (Math.random() < 0.55) {
      spawnNitroFlame(
        car.x - Math.cos(a) * (w * 0.46) - Math.sin(a) * 16,
        car.y - Math.sin(a) * (w * 0.46) + Math.cos(a) * 16, a);
    }
  }
  // Speed streaks trailing the car while the boost is lit.
  if (nitro.glow > 0.25 && car && !reducedMotion && Math.random() < 0.7) {
    const a = car.chassis.angle;
    const back = a + Math.PI;
    const w = (car.spec.WIDTH || 104) * (0.5 + Math.random() * 0.7);
    const off = (Math.random() - 0.5) * (car.spec.HEIGHT || 24) * 1.6;
    writeParticle('streak',
      car.x + Math.cos(back) * w - Math.sin(a) * off,
      car.y + Math.sin(back) * w + Math.cos(a) * off,
      Math.cos(back) * (7 + Math.random() * 5), Math.sin(back) * (7 + Math.random() * 5),
      0, 10 + Math.random() * 8, 14 + Math.random() * 16);
  }
  // stunt combo decay (landing opens a window; next air keeps the chain)
  if (combo.timer > 0) {
    combo.timer -= sdt;
    if (combo.timer <= 0) {
      combo.mult = 1;
      combo.chain = 0;
    }
  }
}

function spawnNitroFlame(x, y, angle) {
  const back = angle + Math.PI;
  for (let i = 0; i < 2; i++) {
    writeParticle('nitro', x, y,
      Math.cos(back) * (3 + Math.random() * 4) + (Math.random() - 0.5) * 1.6,
      Math.sin(back) * (3 + Math.random() * 4) - 1.2 - Math.random(),
      -0.02, 22 + Math.random() * 10, 5 + Math.random() * 7);
  }
  writeParticle('spark', x, y,
    Math.cos(back) * 2 + (Math.random() - 0.5) * 2,
    Math.sin(back) * 2 - 1, 0.1, 18 + Math.random() * 8, 3 + Math.random() * 3);
}

function sampleFuelRate() {
  fuelSamples.push({ t: runTime, fuel: stats.fuel });
  const cutoff = runTime - 2.5;
  while (fuelSamples.length > 2 && fuelSamples[0].t < cutoff) fuelSamples.shift();
  if (fuelSamples.length >= 2) {
    const first = fuelSamples[0];
    const span = Math.max(0.25, runTime - first.t);
    fuelDrainRate = (first.fuel - stats.fuel) / span;
  } else {
    fuelDrainRate = 0;
  }
  fuelEta = fuelDrainRate > 0.05 ? stats.fuel / fuelDrainRate : null;
  const low = maxFuel() * CFG.FUEL.LOW_FRACTION;
  const soonWindow = CFG.FUEL.ETA_WARN_SECONDS || 5;
  if (!fuelLowSoonWarned && fuelWarnState === 0 && stats.fuel > low && fuelDrainRate > 0.05) {
    const secondsToLow = (stats.fuel - low) / fuelDrainRate;
    if (secondsToLow <= soonWindow) {
      fuelLowSoonWarned = true;
      Game.toast('⚠ FUEL BURNING FAST — CHANGE PACE');
    }
  }
}

function updateFuelWarnings() {
  const low = maxFuel() * CFG.FUEL.LOW_FRACTION;
  const rearm = maxFuel() * CFG.FUEL.REARM_FRACTION;
  if (stats.fuel > rearm) {
    fuelWarnState = 0;
    fuelLowSoonWarned = false;
  } else if (stats.fuel <= 0) {
    if (fuelWarnState !== 2) {
      fuelWarnState = 2;
      Game.toast('⛽ OUT OF FUEL');
    }
  } else if (stats.fuel <= low && fuelWarnState === 0) {
    // Cans refill in chunks, so the gauge crosses this line repeatedly: the
    // warning only re-arms once the tank is back up to REARM_FRACTION.
    fuelWarnState = 1;
    Game.toast('⚠ LOW FUEL');
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.fuelWarning === 'function') {
      Game.sound.fuelWarning();
    }
  }
}


function gameOver(reason) {
  if (Game.state !== 'playing') return;
  haptic('heavy');
  if (!reducedMotion) shake = Math.max(shake, 9);
  const distance = Math.max(0, (car.x - car.spawnX) / CFG.WORLD.PX_PER_M);
  stats.distance = distance;
  stats.score = stats.coins * CFG.COLLECT.COIN_SCORE +
    Math.floor(distance / CFG.SCORE.DIST_DIV) * CFG.SCORE.DIST_DIV + stats.stuntScore;
  Game.gameOver(reason, {
    distance,
    coins: stats.coins,
    gems: stats.gems || 0,
    pickupCoins: stats.pickupCoins || 0,
    stuntCoins: stats.stuntCoins || 0,
    stageBonusCoins: stats.stageBonusCoins || 0,
    cratesSmashed: stats.crates || 0,
    score: stats.score,
  }, car ? car.crashReason : null);
}

/* ---------------- camera ---------------- */

let smoothedVx = 0;
let smoothedVy = 0;

/**
 * Viewport-aware scale factor so that the game world shows a consistent
 * field-of-view regardless of screen size.  Based on screen HEIGHT only
 * (wider screens just see more terrain ahead, which is fine).
 *
 * A square-root curve gently compensates for smaller screens:
 *   720px (ref)  → 1.00  (no change)
 *   600px tablet → 0.91
 *   360px phone  → 0.71  (car stays visible, terrain view widens)
 *
 * Clamped to [0.65, 1.0] so tiny screens never over-shrink.
 */
function viewportScale() {
  const REF_H = 720;
  const h = window.innerHeight || height;
  return clamp(Math.sqrt(h / REF_H), 0.65, 1.0);
}

function isSmallTouchViewport() {
  try {
    return (
      (window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches) ||
      ('ontouchstart' in window) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    ) && Math.min(window.innerWidth || width, window.innerHeight || height) < 520;
  } catch (e) {
    return false;
  }
}

// Same camera for every vehicle: the zoom is vehicle-independent, and the vertical
// offset follows the tyre bottoms so the ground sits at the same screen height
// whether the rig has 19px wheels or the monster's 30px ones.
function cameraYOffset(spec) {
  const reach = spec && spec.WHEEL_Y != null && spec.WHEEL_R != null ? spec.WHEEL_Y + spec.WHEEL_R : null;
  return reach == null ? CFG.CAMERA.Y_OFFSET : reach + CFG.CAMERA.GROUND_MARGIN;
}

function updateCamera(dt, alpha = 1) {
  const f = dt / 16.67;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const rawForwardSpeed = car.forwardSpeed();
  const rawVy = car.chassis.velocity ? car.chassis.velocity.y : 0;
  smoothedVx = lerp(smoothedVx, rawForwardSpeed, clamp(1 - Math.pow(0.85, f), 0, 1));
  smoothedVy = lerp(smoothedVy, rawVy, clamp(1 - Math.pow(0.88, f), 0, 1));

  // Trajectory lift & landing anticipation:
  // Smoothly blend in air lead ONLY during genuine sustained jumps (airTime > 0.15s),
  // preventing 1-frame wheel skips on bumps from causing vertical camera jumps.
  const isAirborne = typeof airTime === 'number' && airTime > 0.15;
  const airBlend = isAirborne ? clamp((airTime - 0.15) / 0.25, 0, 1) : 0;

  // Use low-pass filtered smoothedVy to eliminate high-frequency spring spikes
  const rise = clamp(-smoothedVy / 10, 0, 1) * airBlend;
  const descent = clamp(smoothedVy / 12, 0, 1) * airBlend;
  const airLead = -rise * (CFG.CAMERA.AIR_LIFT || 35) + descent * (CFG.CAMERA.DESCENT_LEAD || 25);

  const lookTime = 0.24;
  const look = clamp(smoothedVx * lookTime * 60 * CFG.CAMERA.LOOKAHEAD, -60, 120);
  const targetX = pose.x + look;
  const targetY = pose.y + cameraYOffset(car.spec) + airLead;

  // Stable exponential camera follow (rock-solid tracking without abrupt threshold switches)
  const followRateX = 1 - Math.pow(1 - CFG.CAMERA.FOLLOW_X, f);
  const followRateY = 1 - Math.pow(1 - CFG.CAMERA.FOLLOW_Y, f);
  cam.x = lerp(cam.x, targetX, clamp(followRateX, 0, 1));
  cam.y = lerp(cam.y, targetY, clamp(followRateY, 0, 1));

  // Subtle dynamic Dutch tilt (leans gently into steep climbs and airborne pitch)
  if (!reducedMotion) {
    const maxTilt = CFG.CAMERA.MAX_TILT || 0.03;
    const targetTilt = clamp(car.chassis.angle * 0.08, -maxTilt, maxTilt);
    cam.angle = lerp(cam.angle || 0, targetTilt, clamp(0.06 * f, 0, 1));
  } else {
    cam.angle = 0;
  }

  // Dynamic Speed FOV & Nitro Boost Surge Zoom
  const spd = Math.abs(smoothedVx);
  const topSpeed = CFG.CAMERA.REF_TOP_SPEED || 17;
  const minZoom = (CFG.CAMERA.MIN_ZOOM || 0.78) + (reducedMotion ? 0.04 : 0);
  let tz = map(spd, topSpeed * 0.40, topSpeed, CFG.CAMERA.MAX_ZOOM || 0.88, minZoom, true);
  tz *= 1 - Math.max(rise, descent * 0.3) * (CFG.CAMERA.AIR_ZOOM_OUT || 0.04);
  if (typeof nitro !== 'undefined' && nitro && nitro.active) {
    tz *= 1 - (CFG.CAMERA.BOOST_ZOOM_OUT || 0.04);
  }
  // Scale zoom by viewport size so mobile landscape sees the same world area as desktop
  tz *= viewportScale();

  cam.zoom = lerp(cam.zoom, tz, clamp(1 - Math.pow(0.96, f), 0, 1));
}

/* ---------------- Garage Showcase Canvas Renderer ---------------- */

function updateGarageShowcaseCanvas() {
  const canvas = document.getElementById('garage-car-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const vehicleId = (typeof Game !== 'undefined' && Game.inspectedVehicle) || 'climber';
  const spec = (CFG.VEHICLES && CFG.VEHICLES.find(v => v.id === vehicleId)) || CFG.CAR;

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Gentle idle suspension breathing bounce
  const t = (typeof millis === 'function' ? millis() : Date.now()) / 1000;
  const bounce = Math.sin(t * 2.4) * 2.5;
  const cx = W / 2;

  // Draw vehicle using unified mechanism
  const art = getVehicleArt(spec);
  if (art) {
    _drawGarageVehicle(ctx, spec, cx, H, bounce, art);
  } else {
    _drawGarageVector(ctx, spec, cx, H, bounce);
  }
}

function _drawGarageVehicle(ctx, spec, cx, H, bounce, art) {
  // Prominent showcase scale (~250-270px wide)
  const targetW = (spec.WIDTH || 104) * 2.45;
  const drawScale = targetW / art.body.w;
  const inGameScale = (spec.WHEEL_X * 2) / (art.frontX - art.rearX);
  const garageZoom = drawScale / inGameScale;

  const bodyW = art.body.w * drawScale;
  const bodyH = art.body.h * drawScale;
  const wheelD = (spec.WHEEL_R || 20) * 2 * (spec.WHEEL_DRAW_SCALE || 1) * garageZoom;

  // Anchor wheels directly onto turntable line (H - 24)
  const groundY = H - 24;
  const wheelBottomRelative = (art.axleY - art.body.y) * drawScale + wheelD / 2;
  const bodyY = groundY - wheelBottomRelative + bounce;
  const bodyX = cx - bodyW / 2;

  const rearWheelX = bodyX + (art.rearX - art.body.x) * drawScale;
  const frontWheelX = bodyX + (art.frontX - art.body.x) * drawScale;
  const wheelY = bodyY + (art.axleY - art.body.y) * drawScale;

  // Ground shadow right under tires (contracts/expands with bounce)
  ctx.save();
  const shadowSpread = Math.max(0.7, 1 - (bounce / 12));
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 4, targetW * 0.44 * shadowSpread, 7 * shadowSpread, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  // Spot shadow under each wheel
  ctx.beginPath();
  ctx.ellipse(rearWheelX, groundY + 3, wheelD * 0.48 * shadowSpread, 4.5 * shadowSpread, 0, 0, Math.PI * 2);
  ctx.ellipse(frontWheelX, groundY + 3, wheelD * 0.48 * shadowSpread, 4.5 * shadowSpread, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fill();
  ctx.restore();

  const oldSmoothing = ctx.imageSmoothingEnabled;
  const oldQuality = ctx.imageSmoothingQuality;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Draw vehicle body
  ctx.drawImage(art.img,
    art.body.x, art.body.y, art.body.w, art.body.h,
    bodyX, bodyY, bodyW, bodyH);

  // 2. Draw circular wheels at exact axle hubs on top
  ctx.drawImage(art.img,
    art.wheel.x, art.wheel.y, art.wheel.w, art.wheel.h,
    rearWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);
  ctx.drawImage(art.img,
    art.wheel.x, art.wheel.y, art.wheel.w, art.wheel.h,
    frontWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);

  ctx.imageSmoothingEnabled = oldSmoothing;
  ctx.imageSmoothingQuality = oldQuality;
}

function _drawGarageVector(ctx, spec, cx, canvasH, bounce) {
  const scale = 2.4;
  const wheelR = spec.WHEEL_R || 14;
  const wheelY = (spec.WHEEL_Y || 31) - 10;
  const groundY = canvasH - 24;
  const cy = groundY - (wheelY + wheelR) * scale + bounce;

  // Ground shadow
  ctx.save();
  const shadowSpread = Math.max(0.7, 1 - (bounce / 12));
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 4, (spec.WIDTH || 80) * 1.1 * shadowSpread, 7 * shadowSpread, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const W = spec.WIDTH || 80;
  const H = spec.HEIGHT || 24;
  const wheelX = spec.WHEEL_X || 38;

  if (spec.id === 'hillclimber') {
    // Compact classic hill car, with a low cabin and short front overhang.
    ctx.fillStyle = '#d95f24';
    ctx.strokeStyle = '#29232b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-W / 2, 1);
    ctx.lineTo(-W / 2 + 7, -H / 2 + 1);
    ctx.lineTo(-22, -H / 2 + 1);
    ctx.lineTo(-12, -34);
    ctx.lineTo(13, -34);
    ctx.lineTo(29, -H / 2 + 1);
    ctx.lineTo(W / 2 - 5, -H / 2 + 3);
    ctx.lineTo(W / 2, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#23394d';
    ctx.beginPath();
    ctx.moveTo(-18, -H / 2 - 1);
    ctx.lineTo(-10, -30);
    ctx.lineTo(1, -30);
    ctx.lineTo(1, -H / 2 - 1);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(5, -30);
    ctx.lineTo(12, -30);
    ctx.lineTo(25, -H / 2 - 1);
    ctx.lineTo(5, -H / 2 - 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5ead0';
    _roundRect(ctx, 3, -27, 8, 3.5, 1.5);
    ctx.fill();
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(W / 2 - 5, -7, 4, 4);
    ctx.fillStyle = '#f04b43';
    ctx.fillRect(-W / 2 + 1, -7, 4, 4);

  } else if (spec.id === 'buggy') {
    // Body
    ctx.fillStyle = '#00e676';
    ctx.strokeStyle = '#142818';
    ctx.lineWidth = 2.5;
    _roundRect(ctx, -W / 2, -H / 2 + 3, W, H - 4, 7);
    ctx.fill();
    ctx.stroke();

    // Roll cage
    ctx.strokeStyle = '#e6fff0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-34, -H / 2 + 2);
    ctx.lineTo(-16, -34);
    ctx.lineTo(12, -34);
    ctx.lineTo(36, 1);
    ctx.stroke();

    // Spoiler
    ctx.strokeStyle = '#00c853';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-W / 2 + 2, -18);
    ctx.lineTo(-W / 2 - 10, -22);
    ctx.stroke();

    // Helmet
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(2, -30, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd600';
    _roundRect(ctx, 5, -31, 8, 4, 1.5);
    ctx.fill();

    // Vent
    ctx.fillStyle = '#141e19';
    _roundRect(ctx, -4, 4, 18, 5, 2);
    ctx.fill();

  } else if (spec.id === 'moto') {
    // Tank & seat
    ctx.fillStyle = '#d50000';
    ctx.strokeStyle = '#1e1414';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(-8, -14);
    ctx.lineTo(14, -14);
    ctx.lineTo(24, -2);
    ctx.lineTo(12, 6);
    ctx.lineTo(-20, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front fork
    ctx.strokeStyle = '#c8d2e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(wheelX, wheelY - 4);
    ctx.stroke();

    // Handlebars
    ctx.strokeStyle = '#282828';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(12, -18);
    ctx.lineTo(16, -14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -20);
    ctx.lineTo(18, -18);
    ctx.stroke();

    // Rider
    ctx.fillStyle = '#d50000';
    ctx.beginPath();
    ctx.arc(2, -22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    _roundRect(ctx, 5, -23, 8, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = '#282828';
    _roundRect(ctx, -10, -6, 14, 12, 3);
    ctx.fill();

    // Exhaust
    ctx.strokeStyle = '#dcdce6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-wheelX, 0);
    ctx.stroke();

  } else {
    // Fallback: Climber vector
    ctx.fillStyle = '#ff9100';
    ctx.strokeStyle = '#1e1a28';
    ctx.lineWidth = 2.5;
    _roundRect(ctx, -W / 2, -H / 2, W, H, 9);
    ctx.fill();
    ctx.stroke();

    // Cabin
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.moveTo(-46, -H / 2 + 1);
    ctx.lineTo(-30, -40);
    ctx.lineTo(8, -40);
    ctx.lineTo(24, -H / 2 + 1);
    ctx.closePath();
    ctx.fill();

    // Windows
    ctx.fillStyle = 'rgba(34, 48, 70, 0.92)';
    ctx.beginPath();
    ctx.moveTo(-27, -37);
    ctx.lineTo(-11, -37);
    ctx.lineTo(-11, -15);
    ctx.lineTo(-38, -15);
    ctx.closePath();
    ctx.fill();

    // Headlight
    ctx.fillStyle = '#fff0a0';
    ctx.beginPath();
    ctx.ellipse(50, -3, 4.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Taillight
    ctx.fillStyle = '#ff5454';
    ctx.beginPath();
    ctx.ellipse(-50, -3, 4, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw wheels for vector vehicles
  const _drawWheel = (x, y, r) => {
    ctx.fillStyle = '#222';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hub
    ctx.fillStyle = spec.rimColor || '#ced4e0';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    // Axle
    ctx.fillStyle = '#888';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  };

  _drawWheel(-wheelX, wheelY, wheelR);
  _drawWheel(wheelX, wheelY, wheelR);

  ctx.restore();
}

function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ---------------- main loop ---------------- */

function draw() {
  const now = millis();
  const dt = Math.min(now - lastFrame, 80);
  lastFrame = now;
  if (perf.enabled) {
    perf.frames++;
    perf.worst = Math.max(perf.worst * 0.98, dt);
    if (now - perf.last >= 500) {
      perf.fps = Math.round(perf.frames * 1000 / Math.max(1, now - perf.last));
      perf.frames = 0;
      perf.last = now;
      if (perfEl) {
        const mem = performance && performance.memory ? ` mem:${Math.round(performance.memory.usedJSHeapSize / 1048576)}MB` : '';
        perfEl.textContent = `fps:${perf.fps} frame:${dt.toFixed(1)}ms worst:${perf.worst.toFixed(1)}ms parts:${particles.filter(p => p.life > 0).length}${mem}`;
      }
    }
  }
  const state = Game.state;

  if (state !== 'playing' && state !== 'crashing') {
    if (state === 'paused' || state === 'over') Game.sound.silenceEngine();
    updateParticles(dt);
    updateWeather(dt);
    updateRuts(dt);
    render(state, state === 'paused' ? clamp(accumulator.value / CFG.PHYSICS.STEP, 0, 1) : 1, dt);
    if (state === 'garage') {
      updateGarageShowcaseCanvas();
    }
    return;
  }

  if (state === 'playing' && hitStopMs > 0) {
    // Freeze-frame: physics holds still for a beat while the scene keeps rendering (and shaking).
    hitStopMs -= dt;
    render(state, clamp(accumulator.value / CFG.PHYSICS.STEP, 0, 1), dt);
    shake *= Math.pow(0.88, dt / 16.67);
    return;
  }

  if (state === 'playing') readInput();
  let physDt = dt;
  if (slowMoTimer > 0) {
    slowMoTimer = Math.max(0, slowMoTimer - dt / 1000);
    if (!reducedMotion) physDt = dt * 0.45;
  }
  runTime += physDt / 1000;
  effectTime += dt / 1000;

  stepPhysics(Game.state, physDt);
  const alpha = clamp(accumulator.value / CFG.PHYSICS.STEP, 0, 1);
  terrain.ensureAround(cam.x);
  updateCamera(dt, alpha);
  updateParticles(dt);
  updateWeather(dt);
  updateRuts(dt);

  if (state === 'playing' && Game.state === 'playing') {
    stats.distance = Math.max(0, (car.x - car.spawnX) / CFG.WORLD.PX_PER_M);
    if (typeof Game !== 'undefined' && typeof Game.recordMissionProgress === 'function') {
      Game.recordMissionProgress('distance', stats.distance, true);
    }
    stats.score = stats.coins * CFG.COLLECT.COIN_SCORE +
      Math.floor(stats.distance / CFG.SCORE.DIST_DIV) * CFG.SCORE.DIST_DIV + stats.stuntScore;
    const biome = terrain.biomeAt(car.x);
    if (biome.index !== lastBiomeIndex) {
      const isInitial = lastBiomeIndex === -1;
      lastBiomeIndex = biome.index;
      targetGravity = biome.gravity != null ? biome.gravity : CFG.WORLD.GRAVITY;
      if (typeof Game !== 'undefined') {
        if (typeof Game.showStageBanner === 'function') Game.showStageBanner(biome);
        // Stage checkpoint clear bonus and refuel (Hill Climb Racing milestone reward)
        if (!isInitial && biome.stageBonus > 0) {
          stats.coins += biome.stageBonus;
          stats.stageBonusCoins = (stats.stageBonusCoins || 0) + biome.stageBonus;
          if (typeof Game.collectCoin === 'function') {
            for (let i = 0; i < biome.stageBonus; i++) Game.collectCoin();
          }
          nitro.meter = Math.min((CFG.NITRO && CFG.NITRO.MAX) || 100, nitro.meter + 25);
          spawnSparkles(car.x, car.y - 35, 24);
          if (typeof Game === 'object' && typeof Game.toast === 'function') {
            Game.toast(`🏁 STAGE ${biome.stage || (biome.index + 1)} CHECKPOINT: +${biome.stageBonus} COINS!`);
          }
        } else if (!isInitial && typeof Game.toast === 'function') {
          Game.toast('ENTERING ' + biome.name);
        }
        /* Game.sound.stunt() suppressed */
      }
    }
    const kmh = car.speedKmh();
    const curStage = biome.stage || (biome.index + 1);
    const startM = biome.startMeters != null ? biome.startMeters : Math.round(biome.start / CFG.WORLD.PX_PER_M);
    const endM = biome.endMeters != null ? biome.endMeters : (startM + 600);
    const stageDist = Math.max(0, Math.floor(stats.distance - startM));
    const stageLen = Math.max(1, endM - startM);
    const biomeDisplay = `${biome.icon || '🏁'} STG ${curStage}: ${biome.name} [${stageDist}/${stageLen}m]`;

    Game.updateHUD({
      distance: stats.distance,
      coins: stats.coins,
      gems: stats.gems || 0,
      score: stats.score,
      biome: biomeDisplay,
      fuel: stats.fuel,
      fuelPercent: (stats.fuel / maxFuel()) * 100,
      fuelRate: fuelDrainRate,
      fuelEta: fuelEta,
      speed: kmh,
      topSpeed: car.spec.TOP_SPEED * 60 / CFG.WORLD.PX_PER_M * 3.6,
      throttle: car.throttle || 0,
      boosting: !!input.boosting,
    });
    Game.sound.updateEngine(kmh, car.driveState);
  } else {
    Game.sound.silenceEngine();
  }

  shake *= Math.pow(0.88, dt / 16.67);
  if (shake < 0.3) shake = 0;

  render(state, alpha, dt);
}
/* ---------------- rendering ---------------- */

function render(state, alpha = 1, dt = 16.67) {
  drawSky();
  drawParallax();

  push();
  // Smoothed noise shake (organic, no white-noise jitter) with a touch of roll.
  const shT = millis() * 0.045;
  const sx = shake ? (valueNoise(shT, 3) * 2 - 1) * shake : 0;
  const sy = shake ? (valueNoise(shT + 91, 7) * 2 - 1) * shake : 0;
  translate(width / 2 + sx, height / 2 + sy);
  if (shake && !reducedMotion) rotate((valueNoise(shT + 37, 5) * 2 - 1) * shake * 0.0012);
  scale(cam.zoom);
  if (cam.angle && !reducedMotion) rotate(cam.angle);
  translate(-cam.x, -cam.y);

  drawTerrain();
  drawRuts();
  drawCollectibles();
  drawParticles();
  drawCar(alpha);
  drawStuntPopups(dt);
  pop();

  drawForeground();
  drawBiomeGrade(state, dt);
  drawSpeedLines(state, dt);
  drawVignette();
}

function drawStuntPopups(dt) {
  if (!stuntPopups.length) return;
  const f = dt / 16.67;
  textAlign(CENTER, CENTER);
  textFont('Barlow Condensed, system-ui, sans-serif');
  textStyle(BOLD);
  for (let i = 0; i < stuntPopups.length; i++) {
    const sp = stuntPopups[i];
    if (sp.life <= 0) continue;
    sp.y -= 1.1 * f;
    sp.life -= f;
    const k = Math.max(0, sp.life / sp.maxLife);
    const alpha = Math.floor(k * 255);
    push();
    translate(sp.x, sp.y);
    const s = 1 + (1 - k) * 0.35;
    scale(s);
    stroke(10, 15, 25, alpha);
    strokeWeight(4);
    fill(sp.col || '#ffd600');
    textSize(20);
    text(sp.text, 0, 0);
    pop();
  }
}

function nightFactorAt(x) {
  const biomes = (CFG.TERRAIN && CFG.TERRAIN.BIOMES) || [];
  const blend = (CFG.TERRAIN && CFG.TERRAIN.BIOME_BLEND) || 600;
  const biomeNight = [0.0, 0.18, 0.30, 0.95, 0.85];
  let nf = biomeNight[0];
  for (let i = 1; i < biomes.length; i++) {
    const t = smoothstep(biomes[i].start - blend / 2, biomes[i].start + blend / 2, x);
    nf = lerp(nf, biomeNight[i] != null ? biomeNight[i] : 0.5, t);
  }
  // Subtle distance-based day-to-dusk-to-night cycle every ~1400m
  const distM = Math.max(0, x / ((CFG.WORLD && CFG.WORLD.PX_PER_M) || 60));
  const cycle = Math.max(0, Math.sin((distM / 1400) * Math.PI * 2 - 1.1)) * 0.45;
  return clamp(Math.max(nf, cycle), 0, 1);
}

function drawSky() {
  const palette = terrainPaletteAt(cam.x);
  const nf = nightFactorAt(cam.x);
  const skyTop = nf > 0.05 ? lerpColor(palette.skyTop, color(8, 12, 28), nf * 0.65) : palette.skyTop;
  const skyBot = nf > 0.05 ? lerpColor(palette.skyBottom, color(22, 26, 52), nf * 0.55) : palette.skyBottom;
  const g = drawingContext.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, skyTop.toString());
  g.addColorStop(0.34, lerpColor(skyTop, skyBot, 0.28).toString());
  g.addColorStop(0.68, lerpColor(skyTop, skyBot, 0.72).toString());
  g.addColorStop(1, skyBot.toString());
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);

  // Twinkling sky starfield during dusk/night/Moon Valley/Volcano
  if (nf > 0.15) {
    noStroke();
    const starAlpha = clamp((nf - 0.15) / 0.65, 0, 1);
    for (let i = 0; i < 36; i++) {
      const sx = ((hash1(i * 19.3 + 2.1) * (width + 200) - cam.x * 0.015) % (width + 200) + (width + 200)) % (width + 200) - 100;
      const sy = hash1(i * 31.7 + 5.4) * (height * 0.46);
      const twinkle = 0.55 + 0.45 * Math.sin(effectTime * (2.0 + (i % 4)) + i * 1.7);
      fill(235, 244, 255, Math.round(210 * starAlpha * twinkle));
      circle(sx, sy, (i % 5 === 0) ? 2.6 : 1.7);
    }
  }

  const sunX = width * 0.78, sunY = height * 0.17;
  const rg = drawingContext.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  if (nf > 0.5) {
    rg.addColorStop(0, 'rgba(210,230,255,0.85)');
    rg.addColorStop(0.25, 'rgba(150,190,255,0.32)');
    rg.addColorStop(1, 'rgba(120,160,255,0)');
  } else {
    rg.addColorStop(0, 'rgba(255,246,205,0.95)');
    rg.addColorStop(0.22, 'rgba(255,231,150,0.5)');
    rg.addColorStop(1, 'rgba(255,231,150,0)');
  }
  drawingContext.fillStyle = rg;
  drawingContext.fillRect(sunX - 200, sunY - 200, 400, 400);
  noStroke();
  fill(nf > 0.5 ? color(230, 240, 255) : color(255, 249, 220));
  circle(sunX, sunY, 62);
}

function drawParallax() {
  const palette = terrainPaletteAt(cam.x);
  noStroke();
  const span = width + 800;
  const time = typeof effectTime !== 'undefined' ? effectTime : (millis() / 1000);
  for (const c of clouds) {
    const parallaxFactor = c.layer === 0 ? 0.05 : (c.layer === 1 ? 0.12 : 0.20);
    let x = c.x + time * (c.driftSpeed || 4) - cam.x * parallaxFactor;
    x = (((x % span) + span) % span) - 400;
    const yParallax = 0.035 * (1 + c.layer * 0.4);
    const y = c.y - (cam.y - CFG.TERRAIN.BASE_Y) * yParallax;
    drawCloud(x, y, c.s, c.layer, c.type || 0, palette);
  }
  const far = lerpColor(palette.far, palette.skyBottom, 0.62);
  const mid = lerpColor(palette.far, palette.near, 0.42);
  const near = lerpColor(palette.near, palette.dirtDeep, 0.12);
  // Four bands sitting above the collision surface. They used to be pinned at
  // 0.62-0.81 of the screen height, which put all of them underneath the ground
  // polygon: the background read as one flat haze band instead of distance.
  // Wavelengths are kept short enough that 2-3 peaks are on screen at once,
  // which is what makes the distance read as rolling hills rather than a wall.
  drawHillLayer(0.04, height * 0.40, 120, far, 700, 3);
  drawHillLayer(0.09, height * 0.50, 86, mid, 520, 13);
  drawHillLayer(0.16, height * 0.60, 62, lerpColor(mid, near, 0.55), 380, 23);
  drawHillLayer(0.24, height * 0.70, 42, near, 280, 37);
  // Thin atmospheric wash just above the ground line to seat the layers.
  const haze = drawingContext.createLinearGradient(0, height * 0.36, 0, height * 0.62);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.6, palette.skyBottom.toString());
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  drawingContext.save();
  drawingContext.globalAlpha = 0.09;
  drawingContext.fillStyle = haze;
  drawingContext.fillRect(0, height * 0.36, width, height * 0.26);
  drawingContext.restore();
}

function terrainPaletteAt(x) {
  const biomes = CFG.TERRAIN.BIOMES;
  const keys = ['skyTop', 'skyBottom', 'dirt', 'dirtDeep', 'surface', 'surfaceEdge', 'surfaceDeep', 'far', 'near'];
  const palette = {};
  for (const key of keys) palette[key] = color(biomes[0][key]);
  const blend = CFG.TERRAIN.BIOME_BLEND;
  for (let i = 1; i < biomes.length; i++) {
    const t = smoothstep(biomes[i].start - blend / 2, biomes[i].start + blend / 2, x);
    for (const key of keys) palette[key] = lerpColor(palette[key], color(biomes[i][key]), t);
  }
  return palette;
}

function drawCloud(x, y, s = 1, layer = 1, type = 0, palette = null) {
  push();
  noStroke();

  const skyTop = (palette && palette.skyTop) || color(63, 127, 216);
  const skyBottom = (palette && palette.skyBottom) || color(223, 242, 255);

  // 1. Biome-tinted underbelly shadow
  const shadowBase = color(172, 196, 226);
  const shadowCol = lerpColor(shadowBase, skyTop, 0.42);

  // 2. Atmospheric perspective on solid body (No transparency = zero overlapping seams!)
  const layerFade = layer === 0 ? 0.25 : (layer === 1 ? 0.10 : 0.0);
  const bodyCol = lerpColor(color(255, 255, 255), skyBottom, layerFade);
  const shadowTinted = lerpColor(shadowCol, skyBottom, layerFade * 0.7);

  // 3. Sunlit crest highlight (warm ivory catching high sun)
  const sunCol = lerpColor(color(255, 254, 242), skyBottom, layerFade * 0.5);

  if (type === 1) {
    // ==== TYPE 1: Nimbus Cruiser (Wide, layered cruising cloud) ====
    // 1. Underbelly shadow base
    fill(shadowTinted);
    ellipse(x, y + 14 * s, 142 * s, 30 * s);
    ellipse(x - 48 * s, y + 12 * s, 68 * s, 26 * s);
    ellipse(x + 46 * s, y + 13 * s, 72 * s, 26 * s);
    ellipse(x + 78 * s, y + 11 * s, 48 * s, 20 * s);

    // 2. Main solid white body (merges all lobes into one unified seamless cloud)
    fill(bodyCol);
    ellipse(x, y + 6 * s, 140 * s, 34 * s);
    ellipse(x - 50 * s, y + 4 * s, 66 * s, 30 * s);
    ellipse(x - 18 * s, y - 8 * s, 74 * s, 42 * s);
    ellipse(x + 24 * s, y - 5 * s, 64 * s, 36 * s);
    ellipse(x + 52 * s, y + 4 * s, 68 * s, 30 * s);
    ellipse(x + 82 * s, y + 6 * s, 46 * s, 22 * s);

    // 3. Sunlit crest highlights (sun in upper-right)
    fill(sunCol);
    ellipse(x - 14 * s, y - 14 * s, 54 * s, 26 * s);
    ellipse(x + 28 * s, y - 10 * s, 48 * s, 22 * s);
    ellipse(x + 58 * s, y + 0 * s, 42 * s, 18 * s);
    ellipse(x + 84 * s, y + 3 * s, 28 * s, 14 * s);

  } else if (type === 2) {
    // ==== TYPE 2: Wispy Scout Cloudlet (Dynamic small cloud) ====
    // 1. Underbelly shadow
    fill(shadowTinted);
    ellipse(x, y + 10 * s, 68 * s, 22 * s);
    ellipse(x - 24 * s, y + 9 * s, 42 * s, 18 * s);
    ellipse(x + 24 * s, y + 8 * s, 46 * s, 18 * s);

    // 2. Main solid white body
    fill(bodyCol);
    ellipse(x, y + 4 * s, 68 * s, 24 * s);
    ellipse(x - 24 * s, y + 3 * s, 42 * s, 20 * s);
    ellipse(x - 4 * s, y - 6 * s, 48 * s, 28 * s);
    ellipse(x + 22 * s, y - 3 * s, 46 * s, 24 * s);

    // 3. Sunlit crest highlights
    fill(sunCol);
    ellipse(x - 2 * s, y - 10 * s, 34 * s, 16 * s);
    ellipse(x + 24 * s, y - 7 * s, 32 * s, 16 * s);

  } else {
    // ==== TYPE 0: Grand Cumulus (Majestic billowy towering cloud) ====
    // 1. Underbelly shadow base
    fill(shadowTinted);
    ellipse(x, y + 16 * s, 108 * s, 36 * s);
    ellipse(x - 42 * s, y + 14 * s, 72 * s, 32 * s);
    ellipse(x + 42 * s, y + 15 * s, 76 * s, 32 * s);
    ellipse(x - 12 * s, y + 4 * s, 84 * s, 46 * s);
    ellipse(x + 20 * s, y + 6 * s, 74 * s, 42 * s);

    // 2. Main solid white body
    fill(bodyCol);
    ellipse(x, y + 7 * s, 106 * s, 38 * s);
    ellipse(x - 42 * s, y + 5 * s, 70 * s, 34 * s);
    ellipse(x + 42 * s, y + 6 * s, 74 * s, 34 * s);
    ellipse(x - 12 * s, y - 14 * s, 84 * s, 54 * s);
    ellipse(x + 20 * s, y - 10 * s, 72 * s, 48 * s);

    // 3. Sunlit crest highlights
    fill(sunCol);
    ellipse(x - 10 * s, y - 22 * s, 62 * s, 34 * s);
    ellipse(x + 24 * s, y - 16 * s, 54 * s, 30 * s);
    ellipse(x + 48 * s, y + 0 * s, 44 * s, 22 * s);
  }

  pop();
}

function drawHillLayer(factor, baseY, amp, col, wave, salt) {
  noStroke();
  fill(col);
  const offY = (cam.y - CFG.TERRAIN.BASE_Y) * factor * 0.35;
  beginShape();
  vertex(-12, height + 12);
  for (let x = -12; x <= width + 12; x += 14) {
    const wx = cam.x * factor + x;
    const n = valueNoise(wx / wave, runSeed + salt) - 0.5;
    const n2 = valueNoise(wx / (wave * 0.4), runSeed + salt + 40) - 0.5;
    vertex(x, baseY - offY + n * amp + n2 * amp * 0.35);
  }
  vertex(width + 12, height + 12);
  endShape(CLOSE);
  if (amp > 100) {
    noFill();
    stroke(255, 255, 255, 24);
    strokeWeight(2);
    beginShape();
    for (let x = -12; x <= width + 12; x += 14) {
      const wx = cam.x * factor + x;
      const n = valueNoise(wx / wave, runSeed + salt) - 0.5;
      const n2 = valueNoise(wx / (wave * 0.4), runSeed + salt + 40) - 0.5;
      vertex(x, baseY - offY + n * amp + n2 * amp * 0.35 - 2);
    }
    endShape();
    noStroke();
  }
}

const terrainPts = [];
let terrainSpriteChain = null;

function terrainArtSpans(bucket) {
  return Object.keys(TERRAIN_SPRITE_ART[bucket]).map(Number).sort((a, b) => a - b);
}

// Screen-space slope angle: positive = surface falls to the right (y grows down).
function terrainArtBucket(a) {
  if (a > 0.55) return 'downSteep';
  if (a > 0.14) return 'down';
  if (a >= -0.14) return 'flat';
  if (a > -0.55) return 'up';
  return 'upSteep';
}

function pickTerrainArtSpan(bucket, r) {
  let target;
  if (bucket === 'flat') {
    target = r < 0.10 ? 11 : r < 0.18 ? 10 : r < 0.36 ? 4 : r < 0.56 ? 3 : r < 0.86 ? 2 : 1;
  } else if (bucket === 'up') target = r < 0.4 ? 2 : r < 0.75 ? 3 : 4;
  else if (bucket === 'down') target = r < 0.5 ? 2 : 3;
  else if (bucket === 'upSteep') target = 2;
  else target = r < 0.5 ? 2 : 3;
  const spans = terrainArtSpans(bucket);
  if (spans.indexOf(target) >= 0) return target;
  for (let i = spans.length - 1; i >= 0; i--) if (spans[i] <= target) return spans[i];
  return spans[0];
}

function pickTerrainArt(bucket, span, r) {
  const table = TERRAIN_SPRITE_ART[bucket];
  const pool = table[span] || table[terrainArtSpans(bucket)[0]];
  return pool[Math.floor(r * pool.length) % pool.length];
}

// Largest span of this pool whose ends still share the same slope, so a rotated
// piece lands flush on the terrain instead of digging in or floating.
function fitTerrainArtSpan(bucket, preferred, x0) {
  const spans = terrainArtSpans(bucket);
  let i = spans.indexOf(preferred);
  if (i < 0) {
    i = spans.length - 1;
    while (i > 0 && spans[i] > preferred) i--;
  }
  while (i > 0) {
    const aL = terrain.slopeAt(x0 + 8, 26);
    const aR = terrain.slopeAt(x0 + spans[i] * TERRAIN_SPRITE_CELL - 8, 26);
    if (Math.abs(aL - aR) <= 0.16) break;
    i--;
  }
  return spans[i];
}

function buildTerrainSpriteEntry(x0, cell) {
  const rndA = hash1(cell * 5.1 + 2.7 + runSeed);
  const rndB = hash1(cell * 3.3 + 8.8 + runSeed);
  let bucket = terrainArtBucket(terrain.slopeAt(x0 + 110, 26));
  let span = fitTerrainArtSpan(bucket, pickTerrainArtSpan(bucket, rndA), x0);
  let art = pickTerrainArt(bucket, span, rndB);
  let w = span * TERRAIN_SPRITE_CELL + 10;
  let cx = x0 + w / 2;
  let aC = terrain.slopeAt(cx, 26);
  const bucketC = terrainArtBucket(aC);
  if (bucketC !== bucket) {
    bucket = bucketC;
    span = fitTerrainArtSpan(bucket, span, x0);
    art = pickTerrainArt(bucket, span, rndB);
    w = span * TERRAIN_SPRITE_CELL + 10;
    cx = x0 + w / 2;
    aC = terrain.slopeAt(cx, 26);
  }
  const rot = aC - Math.atan2(art.sr - art.sl, art.w * 0.7);
  return { x0, span, w, art, scale: w / art.w, cx, rot, y: terrain.heightAt(cx) };
}

function extendTerrainSpriteChain(rightX) {
  if (!terrainSpriteChain || terrainSpriteChain.seed !== runSeed) {
    terrainSpriteChain = { seed: runSeed, entries: [], nextX: -10 * TERRAIN_SPRITE_CELL };
  }
  const chain = terrainSpriteChain;
  let guard = 0;
  while (chain.nextX <= rightX + 600 && guard++ < 900) {
    const entry = buildTerrainSpriteEntry(chain.nextX, Math.round(chain.nextX / TERRAIN_SPRITE_CELL));
    chain.entries.push(entry);
    chain.nextX = entry.x0 + entry.span * TERRAIN_SPRITE_CELL;
  }
}

// terrian.png stays retired: its top band is opaque black, so stretching it
// under the surface prints black wedges on hills. The sprite crust below is
// streamed from the alpha-cut tileset instead: every piece is rotated to the
// local terrain slope, chained on a fixed 64px cell grid (deterministic, no
// camera-relative flicker) and clipped 8px above the surface line.
function drawGroundTexture(count, bottom, palette) { return; }

function drawGroundSprites(count, bottom) {
  // The collision mesh is sampled at the same points below.  Sprite tiles have
  // different baked slopes and create visible seams/floating wedges, so the
  // ground is intentionally rendered as one continuous illustrated surface.
  return;
  const left = terrainPts[0].x;
  const right = terrainPts[count - 1].x;
  extendTerrainSpriteChain(right);
  const ctx = drawingContext;
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, terrainPts[0].y - 8);
  for (let i = 1; i < count; i++) ctx.lineTo(terrainPts[i].x, terrainPts[i].y - 8);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  for (const e of terrainSpriteChain.entries) {
    if (e.x0 + e.w < left - 40 || e.x0 > right + 40) continue;
    ctx.save();
    ctx.translate(e.cx, e.y - 6);
    ctx.rotate(e.rot);
    ctx.drawImage(
      terrainSpriteSheet,
      e.art.x, e.art.y, e.art.w, e.art.h,
      -e.w / 2, -((e.art.sl + e.art.sr) / 2) * e.scale,
      e.w, e.art.h * e.scale,
    );
    ctx.restore();
  }
  ctx.restore();
  ctx.imageSmoothingEnabled = smoothing;
}


function drawTerrain() {
  const palette = terrainPaletteAt(cam.x);
  const halfW = width / (2 * cam.zoom) + 140;
  let count = 0;
  terrain.forEachPoint(cam.x - halfW, cam.x + halfW, (x, y) => {
    if (count < terrainPts.length) {
      terrainPts[count].x = x;
      terrainPts[count].y = y;
    } else {
      terrainPts.push({ x, y });
    }
    count++;
  });
  if (count < 2) return;
  const bottom = cam.y + height / (2 * cam.zoom) + 500;

  // ---- 1. dirt body (single clean polygon, zero seams) ----
  noStroke();
  fill(palette.dirt);
  beginShape();
  for (let i = 0; i < count; i++) vertex(terrainPts[i].x, terrainPts[i].y + 14);
  vertex(terrainPts[count - 1].x, bottom);
  vertex(terrainPts[0].x, bottom);
  endShape(CLOSE);

  const ctx = drawingContext;
  const left = terrainPts[0].x;
  const right = terrainPts[count - 1].x;

  // ---- 2. soft depth gradient (darkens with depth) ----
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(terrainPts[0].x, terrainPts[0].y);
  for (let i = 1; i < count; i++) ctx.lineTo(terrainPts[i].x, terrainPts[i].y);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.clip();
  // translucent deep-color wash growing with depth
  const grad = ctx.createLinearGradient(0, terrain.heightAt(cam.x), 0, bottom);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.35, 'rgba(0,0,0,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(left - 60, terrainPts[0].y - 40, (right - left) + 120, bottom - terrainPts[0].y + 200);

  // ---- 3. wavy strata bands (Hill Climb depth cue) ----
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = palette.dirtDeep.toString();
  for (let band = 0; band < 2; band++) {
    const yOff = 130 + band * 150;
    const wob = 26 + band * 10;
    ctx.beginPath();
    for (let x = left - 60; x <= right + 60; x += 24) {
      const y = terrain.heightAt(x) + yOff
        + Math.sin(x * 0.008 + band * 2.1 + runSeed) * wob
        + Math.sin(x * 0.021 + band * 1.3) * wob * 0.35;
      if (x === left - 60) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = right + 60; x >= left - 60; x -= 24) {
      const y = terrain.heightAt(x) + yOff + 44
        + Math.sin(x * 0.008 + band * 2.1 + runSeed) * wob
        + Math.sin(x * 0.021 + band * 1.3) * wob * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // ---- 4. embedded stones (deterministic hash, clipped inside ground) ----
  const stoneStep = 52;
  const sStart = Math.floor((left - 40) / stoneStep) * stoneStep;
  for (let sx = sStart; sx < right + 40; sx += stoneStep) {
    const h1 = hash1(sx * 0.731 + runSeed * 1.7);
    const h2 = hash1(sx * 1.317 + 77.7);
    const h3 = hash1(sx * 0.413 + 913.2);
    if (h1 < 0.30) continue; // gaps keep it natural
    const gy = terrain.heightAt(sx);
    const depth = 46 + h2 * 420;
    const sy = gy + depth;
    if (sy > bottom - 20) continue;
    const r = 5 + h3 * 11;
    const squash = 0.75 + h2 * 0.35;
    // shadow / outline
    ctx.fillStyle = 'rgba(30,18,10,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, r + 2, (r + 2) * squash, 0, 0, Math.PI * 2);
    ctx.fill();
    // stone body (tinted by biome dirtDeep)
    ctx.fillStyle = palette.dirtDeep.toString();
    ctx.beginPath();
    ctx.ellipse(sx, sy, r, r * squash, 0, 0, Math.PI * 2);
    ctx.fill();
    // top highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.25, sy - r * 0.3, r * 0.45, r * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // tiny pebbles
    if (h1 > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.ellipse(sx + r + 9, sy + 6, 3.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- 5. dangling roots under the grass ----
  ctx.strokeStyle = 'rgba(70,42,22,0.55)';
  ctx.lineWidth = 2;
  const rootStep = 74;
  const rStart = Math.floor((left - 40) / rootStep) * rootStep;
  for (let rx = rStart; rx < right + 40; rx += rootStep) {
    const hr = hash1(rx * 0.917 + runSeed * 0.3);
    if (hr < 0.45) continue;
    const gy = terrain.heightAt(rx + hr * 20);
    const len = 14 + hr * 26;
    ctx.beginPath();
    ctx.moveTo(rx, gy + 14);
    ctx.quadraticCurveTo(rx + 4, gy + 14 + len * 0.6, rx - 3 + hr * 8, gy + 14 + len);
    ctx.stroke();
  }
  ctx.restore();

  // ---- 6. continuous grassy cap, aligned to the collision samples ----
  // The cap is a smooth wavy band, not per-vertex jitter: two long sine lobes
  // give the rounded, scalloped underside of a Hill Climb style tile strip,
  // while a per-point hash used to make the lip look like torn paper.
  const grassDeep = (palette.surfaceDeep || palette.surface);
  const lipAt = (gx) => 21
    + Math.sin(gx * 0.0108 + runSeed * 0.7) * 6.5
    + Math.sin(gx * 0.0041 + 1.9) * 4.5;

  noStroke();
  fill(palette.surface);
  beginShape();
  for (let i = 0; i < count; i++) vertex(terrainPts[i].x, terrainPts[i].y);
  for (let i = count - 1; i >= 0; i--) {
    vertex(terrainPts[i].x, terrainPts[i].y + lipAt(terrainPts[i].x));
  }
  endShape(CLOSE);

  // Darker underside gives the grass visible thickness instead of reading as a
  // 2px outline drawn on the dirt.
  fill(grassDeep);
  beginShape();
  for (let i = 0; i < count; i++) {
    const gx = terrainPts[i].x;
    vertex(gx, terrainPts[i].y + lipAt(gx) - 9 - Math.sin(gx * 0.0072 + 2.4) * 2.5);
  }
  for (let i = count - 1; i >= 0; i--) {
    vertex(terrainPts[i].x, terrainPts[i].y + lipAt(terrainPts[i].x));
  }
  endShape(CLOSE);

  // Warm topsoil band hugging the grass line: the layered HCR-style dirt read.
  // Kept thin and desaturated toward the dirt itself; tinting it toward the
  // lime surfaceEdge turned the whole earth profile olive.
  const topsoil = lerpColor(palette.dirt, color(255, 255, 255), 0.16);
  fill(topsoil);
  beginShape();
  for (let i = 0; i < count; i++) {
    const gx = terrainPts[i].x;
    vertex(gx, terrainPts[i].y + lipAt(gx));
  }
  for (let i = count - 1; i >= 0; i--) {
    const gx = terrainPts[i].x;
    vertex(gx, terrainPts[i].y + lipAt(gx) + 30 + Math.sin(gx * 0.0052 + 0.6) * 9);
  }
  endShape(CLOSE);

  // AO kiss under the grass cap: darkest right under the lip, fading into soil.
  const ao = ctx.createLinearGradient(0, terrainPts[0].y, 0, terrainPts[0].y + 34);
  ao.addColorStop(0, 'rgba(20, 12, 6, 0.18)');
  ao.addColorStop(1, 'rgba(20, 12, 6, 0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const gx = terrainPts[i].x;
    const y = terrainPts[i].y + lipAt(gx);
    if (i === 0) ctx.moveTo(gx, y);
    else ctx.lineTo(gx, y);
  }
  for (let i = count - 1; i >= 0; i--) {
    const gx = terrainPts[i].x;
    ctx.lineTo(gx, terrainPts[i].y + lipAt(gx) + 24);
  }
  ctx.closePath();
  ctx.fill();

  // Thin dark underside lip keeps the grass edge from melting into the dirt.
  noFill();
  stroke(0, 0, 0, 42);
  strokeWeight(2.2);
  beginShape();
  for (let i = 0; i < count; i++) {
    const gx = terrainPts[i].x;
    vertex(gx, terrainPts[i].y + lipAt(gx) - 1);
  }
  endShape();
  noStroke();

  // Sunlit top edge: bold light line + thin white inner gloss for readability.
  noFill();
  stroke(palette.surfaceEdge);
  strokeWeight(6);
  beginShape();
  for (let i = 0; i < count; i++) vertex(terrainPts[i].x, terrainPts[i].y + 1);
  endShape();
  stroke(255, 255, 255, 70);
  strokeWeight(1.5);
  beginShape();
  for (let i = 0; i < count; i++) vertex(terrainPts[i].x, terrainPts[i].y + 4.5);
  endShape();
  noStroke();

  // ---- 6a. grass fringe: soft tufts leaning with the slope ----
  const grassStep = 11;
  const gStart = Math.floor((left - 40) / grassStep) * grassStep;
  for (let gx = gStart; gx <= right + 40; gx += grassStep) {
    const h0 = hash1(gx * 0.731 + runSeed * 1.7);
    if (h0 < 0.14) continue; // sparse bald patches keep it natural
    const gy = terrain.heightAt(gx);
    const slope = terrain.slopeAt(gx, 10);
    const lean = -slope * 30;
    const blades = 4 + Math.floor(h0 * 3); // 4-6 blades per tuft
    for (let b = 0; b < blades; b++) {
      const hb = hash1(gx * 1.37 + b * 91.7);
      const hgt = 8 + hb * 11;
      const bx = gx + (hb - 0.5) * 11;
      const tipX = bx + lean * (0.6 + hb * 0.4) + (hb - 0.5) * 11;
      const tipY = gy + 4 - hgt;
      const midY = gy + 4 - hgt * 0.5;
      const midX = bx + (tipX - bx) * 0.5;
      // Full blade in the surface tone, lit upper half in the edge tone. That
      // two-tone split is what makes the fringe read as soft grass rather than
      // a row of dark spikes.
      stroke(palette.surface);
      strokeWeight(2.6);
      line(bx, gy + 4, tipX, tipY);
      stroke(palette.surfaceEdge);
      strokeWeight(1.7);
      line(midX, midY, tipX, tipY);
    }
    // occasional soft moss clump hanging below the lip
    if (h0 > 0.88) {
      noStroke();
      fill(grassDeep);
      const len = 5 + h0 * 7;
      ellipse(gx, gy + lipAt(gx) + len * 0.35, 8, len);
    }
  }

  // ---- 6b. dirt texture: speckles + embedded stones in the earth band ----
  for (let i = 0; i < count; i += 2) {
    const gx = terrainPts[i].x, gy = terrainPts[i].y;
    const h1 = hash1(gx * 0.617 + runSeed * 0.7);
    if (h1 < 0.42) continue;
    const dy = gy + 30 + hash1(gx * 0.911) * 130;
    if (dy > bottom) continue;
    noStroke();
    if (h1 > 0.80) {
      fill(255, 255, 255, 40);
      ellipse(gx, dy, 13 + h1 * 9, 8 + h1 * 5);
      fill(0, 0, 0, 36);
      ellipse(gx, dy + 3, 13 + h1 * 9, 5);
    } else {
      if (h1 > 0.60) fill(0, 0, 0, 33);
      else fill(255, 255, 255, 22);
      ellipse(gx, dy, 5 + h1 * 8, 3.5 + h1 * 4);
    }
  }
  // ---- 6c. biome-specific track details ----
  drawTrackDetails(left, right);
  // ---- 6d. distance-based stage entrance checkpoints ----
  drawStageCheckpoints(left, right);
  // ---- 6e. dynamic rope bridges (HCR BridgeBlock) ----
  drawBridges(left, right);
  // ---- 6f. 360° Stunt Loops (HCR LoopBlock) ----
  drawLoops(left, right);
  // ---- 6e. streamed sprite crust on top ----
  drawGroundSprites(count, bottom);
}

function drawBridges(left, right) {
  if (!terrain || !terrain.bridges) return;
  for (const br of terrain.bridges.values()) {
    if (br.endX < left - 50 || br.startX > right + 50) continue;
    push();

    // 1. Suspension support ropes & steel cables
    stroke('#475569');
    strokeWeight(2.5);
    noFill();
    beginShape();
    vertex(br.startX, br.startY - 18);
    for (let p = 0; p < br.planks.length; p++) {
      const pl = br.planks[p];
      vertex(pl.position.x, pl.position.y - 14);
    }
    vertex(br.endX, br.endY - 18);
    endShape();

    // Vertical wire stays connecting top cable to wooden planks
    stroke('#64748b');
    strokeWeight(1.2);
    for (let p = 0; p < br.planks.length; p += 2) {
      const pl = br.planks[p];
      line(pl.position.x, pl.position.y - 14, pl.position.x, pl.position.y);
    }

    // 2. Wooden bridge posts / piers at cliff edges
    stroke('#271c19');
    strokeWeight(4);
    line(br.startX, br.startY + 25, br.startX, br.startY - 22);
    line(br.endX, br.endY + 25, br.endX, br.endY - 22);

    // 3. Articulated wooden planks
    rectMode(CENTER);
    for (let p = 0; p < br.planks.length; p++) {
      const pl = br.planks[p];
      push();
      translate(pl.position.x, pl.position.y);
      rotate(pl.angle);
      // Dark wooden underside shadow
      noStroke();
      fill('#3e2723');
      rect(0, 3, 24, 7, 2);
      // Weathered wood plank face
      fill(p % 2 === 0 ? '#8d6e63' : '#795548');
      stroke('#271c19');
      strokeWeight(1.6);
      rect(0, 0, 23, 7, 1.5);
      // Steel bolt rivets on plank edges
      fill('#d7ccc8');
      noStroke();
      circle(-8, 0, 2);
      circle(8, 0, 2);
      pop();
    }
    pop();
  }
}


function drawLoops(left, right) {
  if (!terrain || !terrain.loops) return;
  for (const loop of terrain.loops.values()) {
    if (loop.endX < left - 180 || loop.startX > right + 180) continue;
    const xc = loop.xc;
    const yc = loop.yc;
    const R = loop.radius;
    const time = typeof effectTime !== 'undefined' ? effectTime : (millis() / 1000);

    push();
    // 1. Concrete & heavy steel foundation pillars anchored into ground
    stroke('#1e293b');
    strokeWeight(6);
    const groundLeft = terrain.heightAt(xc - R * 0.7);
    const groundRight = terrain.heightAt(xc + R * 0.7);
    line(xc - R * 0.6, yc + R * 0.4, xc - R * 0.7, groundLeft + 15);
    line(xc + R * 0.6, yc + R * 0.4, xc + R * 0.7, groundRight + 15);
    line(xc, yc + R, xc, terrain.heightAt(xc) + 20);

    // Diagonal lattice support struts
    stroke('#475569');
    strokeWeight(2.5);
    line(xc - R * 0.6, yc + R * 0.4, xc, terrain.heightAt(xc));
    line(xc + R * 0.6, yc + R * 0.4, xc, terrain.heightAt(xc));

    // 2. Structural radial lattice truss ring
    stroke('#334155');
    strokeWeight(2.0);
    const numSpokes = 16;
    for (let s = 0; s < numSpokes; s++) {
      const a = (s / numSpokes) * Math.PI * 2;
      const cosA = Math.cos(a), sinA = Math.sin(a);
      line(xc + (R - 12) * cosA, yc + (R - 12) * sinA, xc + (R + 12) * cosA, yc + (R + 12) * sinA);
      // Cross braces
      const nextA = ((s + 1) / numSpokes) * Math.PI * 2;
      line(xc + (R - 12) * cosA, yc + (R - 12) * sinA, xc + (R + 12) * Math.cos(nextA), yc + (R + 12) * Math.sin(nextA));
    }

    // 3. Outer & inner tubular steel rails
    noFill();
    // Outer rail (dark steel border + chrome highlight)
    stroke('#0f172a');
    strokeWeight(5);
    ellipse(xc, yc, (R + 12) * 2);
    stroke('#64748b');
    strokeWeight(2.5);
    ellipse(xc, yc, (R + 12) * 2);

    // Inner rail
    stroke('#0f172a');
    strokeWeight(5);
    ellipse(xc, yc, (R - 12) * 2);
    stroke('#475569');
    strokeWeight(2.5);
    ellipse(xc, yc, (R - 12) * 2);

    // 4. Center Driving Track / Rail (yellow hazard stripe / glowing neon trajectory)
    stroke('#020617');
    strokeWeight(10);
    ellipse(xc, yc, R * 2);

    stroke('#ffb703');
    strokeWeight(6);
    ellipse(xc, yc, R * 2);

    // 5. Animated Neon Chevrons along direction of travel
    const numArrows = 8;
    for (let k = 0; k < numArrows; k++) {
      const baseAng = (k / numArrows) * Math.PI * 2;
      const animAng = (baseAng + time * 2.2) % (Math.PI * 2);
      const ax = xc + R * Math.cos(animAng);
      const ay = yc - R * Math.sin(animAng);
      const tangAng = -animAng - Math.PI / 2;

      push();
      translate(ax, ay);
      rotate(tangAng);
      stroke('#00ffff');
      strokeWeight(2.5);
      line(-5, -4, 3, 0);
      line(-5, 4, 3, 0);
      pop();
    }

    // 6. Loop Entrance & Exit Transition Ramps
    const groundIn = terrain.heightAt(xc - R - 25);
    const groundOut = terrain.heightAt(xc + R + 25);
    stroke('#ffb703');
    strokeWeight(5);
    line(xc - R - 25, groundIn, xc - 10, yc + R);
    line(xc + 10, yc + R, xc + R + 25, groundOut);

    // 7. Stunt Crown / Star at the Loop Apex (12 o'clock)
    const apexX = xc;
    const apexY = yc - R - 18;
    noStroke();
    fill('rgba(0, 229, 255, 0.25)');
    circle(apexX, apexY, 28 + Math.sin(time * 6) * 4);
    fill('#00e5ff');
    circle(apexX, apexY, 14);
    fill('#ffffff');
    circle(apexX, apexY, 6);

    // Stunt badge text
    textAlign(CENTER, CENTER);
    textFont('sans-serif');
    textStyle(BOLD);
    textSize(9);
    fill('#0f172a');
    text('360°', apexX, apexY - 14);
    fill('#00e5ff');
    text('360°', apexX, apexY - 15);

    pop();
  }
}

function drawStageCheckpoints(left, right) {
  const biomes = (CFG.TERRAIN && CFG.TERRAIN.BIOMES) || [];
  for (const b of biomes) {
    if (!b.start || b.start <= 0) continue;
    const gx = b.start;
    if (gx < left - 180 || gx > right + 180) continue;
    const gy = terrain.heightAt(gx);
    const slope = terrain.slopeAt(gx, 12);

    push();
    translate(gx, gy + 2);
    rotate(slope);

    // Twin steel truss uprights: left (-48) and right (+48)
    const towerH = 135;
    const gantryY = -125;
    stroke('#334155');
    strokeWeight(3.5);
    line(-48, 0, -48, -towerH);
    line(48, 0, 48, -towerH);

    // Cross truss bracing on uprights
    stroke('#475569');
    strokeWeight(1.5);
    for (let y = -20; y >= -towerH + 15; y -= 24) {
      line(-54, y, -42, y - 12);
      line(-42, y, -54, y - 12);
      line(42, y, 54, y - 12);
      line(54, y, 42, y - 12);
    }

    // Overhead gantry billboard background
    rectMode(CENTER);
    noStroke();
    fill('#090d16');
    rect(0, gantryY, 120, 28, 4);
    stroke(b.surfaceEdge || '#38bdf8');
    strokeWeight(2);
    rect(0, gantryY, 120, 28, 4);

    // Checkered banner ribbon along bottom of gantry
    const chkSize = 5;
    noStroke();
    for (let cx = -55; cx < 55; cx += chkSize * 2) {
      fill(255);
      rect(cx + chkSize / 2, gantryY + 11, chkSize, chkSize);
      fill(20);
      rect(cx + chkSize * 1.5, gantryY + 11, chkSize, chkSize);
    }

    // Overhead gantry text
    fill(255);
    textSize(9);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    const stageM = b.startMeters != null ? b.startMeters : Math.round(b.start / 50);
    fill('#facc15');
    text(`${b.icon || '🏁'} STAGE ${b.stage || 2} · ${stageM}M`, 0, gantryY - 4);
    fill(b.surfaceEdge || '#ffffff');
    textSize(7);
    text(b.name, 0, gantryY + 4);

    // Hazard strobe beacons on tower tips
    const flash = (Math.sin(runTime * 10) + 1) / 2;
    fill(flash > 0.4 ? '#f59e0b' : '#78350f');
    stroke('#fbbf24');
    strokeWeight(1);
    circle(-48, -towerH - 3, 7);
    circle(48, -towerH - 3, 7);

    pop();
  }
}

function drawTrackDetails(left, right) {
  const step = 34;
  const start = Math.floor(left / step) * step;
  for (let x = start; x <= right; x += step) {
    const h = hash1(x * 1.913 + runSeed * 0.31);
    if (h < 0.45) continue;
    const biome = terrain.biomeAt(x).index;
    const gy = terrain.heightAt(x);
    const slope = terrain.slopeAt(x, 8);
    push();
    translate(x, gy + 2);
    rotate(slope);
    noStroke();
    if (biome === 0) {
      if (h > 0.86) {
        stroke(43, 126, 54);
        strokeWeight(1.8);
        line(0, 0, 0, -9);
        noStroke();
        fill('#ffde59');
        circle(0, -11, 4.6);
        fill(h > 0.93 ? '#ff6b81' : '#b388ff');
        circle(-3.2, -10, 3.2);
        circle(3.2, -10, 3.2);
        circle(0, -14, 3.2);
      } else {
        stroke(47, 128, 58);
        strokeWeight(2);
        for (let b = -1; b <= 1; b++) line(0, 0, b * 4, -7 - h * 5);
        noStroke();
      }
    } else if (biome === 1) {
      if (h > 0.78) {
        stroke('#2e7d32');
        strokeWeight(5);
        line(0, 0, 0, -15);
        line(-5, -8, -5, -12);
        line(5, -6, 5, -10);
        stroke('#f2b867');
        strokeWeight(1);
        line(1.5, -3, 1.5, -13);
        noStroke();
      } else {
        fill('rgba(255,220,170,0.28)');
        ellipse(0, 1, 8 + h * 8, 3 + h * 3);
        fill('rgba(60,35,24,0.25)');
        ellipse(1, 2, 5 + h * 5, 2 + h * 2);
      }
    } else if (biome === 2) {
      if (h > 0.82) {
        fill('rgba(245,250,255,0.75)');
        ellipse(0, 1, 12 + h * 10, 4 + h * 4);
      } else {
        fill('rgba(180,196,208,0.35)');
        ellipse(0, 1, 7 + h * 7, 4 + h * 3);
        fill('rgba(40,55,68,0.22)');
        ellipse(1, 3, 4 + h * 4, 2 + h * 2);
      }
    } else {
      // Moon Valley (biome === 3): lunar dust, grey craters and regolith rocks
      if (h > 0.75) {
        fill('rgba(200, 205, 220, 0.55)');
        ellipse(0, 1, 14 + h * 12, 4 + h * 4);
        fill('rgba(30, 32, 45, 0.45)');
        ellipse(0, 2, 8 + h * 6, 2.5 + h * 2);
      } else {
        fill('rgba(130, 136, 155, 0.40)');
        ellipse(0, 1, 6 + h * 6, 3 + h * 3);
        fill('rgba(20, 22, 32, 0.35)');
        ellipse(1, 2, 4 + h * 4, 2);
      }
    }
    pop();
  }
}

/* ---------------- collectibles ---------------- */

function drawCollectibles() {
  const t = runTime;
  const sheetReady = pickupsImg && pickupsImg.naturalWidth > 0;
  const prevSmoothing = drawingContext.imageSmoothingEnabled;
  if (sheetReady) drawingContext.imageSmoothingEnabled = false;
  for (const b of terrain.activeCollectibles()) {
    const pl = b.plugin;
    const bob = pl.flight ? 0 : Math.sin(t * 3.5 + pl.phase) * 5;
    const x = b.position.x, y = (pl.baseY != null ? pl.baseY : b.position.y) + bob;

    // Luminous Bézier flight trail (HCR vacuum streak feel)
    if (pl.flight && pl.trail && pl.trail.length > 1) {
      push();
      const isGem = pl.type === 'gem';
      drawingContext.save();
      drawingContext.shadowBlur = isGem ? 12 : 10;
      drawingContext.shadowColor = isGem ? '#00e5ff' : '#facc15';
      noFill();
      for (let i = 1; i < pl.trail.length; i++) {
        const pA = pl.trail[i - 1];
        const pB = pl.trail[i];
        const alphaRatio = i / pl.trail.length;
        strokeWeight(alphaRatio * (isGem ? 4.5 : 3.5));
        stroke(isGem ? `rgba(0, 229, 255, ${0.15 + alphaRatio * 0.7})` : `rgba(250, 204, 21, ${0.15 + alphaRatio * 0.7})`);
        line(pA.x, pA.y, pB.x, pB.y);
      }
      drawingContext.restore();
      pop();
    }

    if (pl.type === 'gem') {
      push();
      translate(x, y);
      const pulse = 1 + Math.sin(t * 5 + pl.phase) * 0.12;
      scale(pulse);
      drawingContext.save();
      drawingContext.shadowBlur = 14;
      drawingContext.shadowColor = '#00e5ff';
      // Faceted Diamond Gem body
      stroke(255, 255, 255, 230);
      strokeWeight(1.8);
      fill(0, 229, 255);
      beginShape();
      vertex(-12, -4);
      vertex(-6, -14);
      vertex(6, -14);
      vertex(12, -4);
      vertex(0, 14);
      endShape(CLOSE);
      // Inner facet table
      fill(180, 245, 255, 210);
      beginShape();
      vertex(-6, -14);
      vertex(6, -14);
      vertex(4, -4);
      vertex(-4, -4);
      endShape(CLOSE);
      // Inner side facets
      fill(0, 180, 216, 170);
      beginShape();
      vertex(-12, -4);
      vertex(-4, -4);
      vertex(0, 14);
      endShape(CLOSE);
      // Sparkle gleam
      noStroke();
      fill(255, 255, 255, 240);
      circle(-3, -8, 3.5);
      drawingContext.restore();
      pop();
      continue;
    }
    if (pl.type === 'crate') {
      const groundSlope = terrain ? terrain.slopeAt(x, 10) : 0;
      const groundY = terrain ? terrain.heightAt(x) : y + 18;
      push();
      translate(x, groundY - 14);
      rotate(groundSlope);
      rectMode(CENTER);
      // Outer wooden crate frame
      stroke('#271c19');
      strokeWeight(2.2);
      fill('#8d6e63');
      rect(0, 0, 32, 32, 4);
      // Inner recessed wood planks
      fill('#a1887f');
      rect(0, 0, 24, 24, 2);
      // Diagonal brace & plank seams
      stroke('#4e342e');
      strokeWeight(2);
      line(-11, -11, 11, 11);
      line(-11, 11, 11, -11);
      // Corner iron rivets
      noStroke();
      fill('#d7ccc8');
      circle(-12, -12, 3);
      circle(12, -12, 3);
      circle(-12, 12, 3);
      circle(12, 12, 3);
      // Gold coin star badge in center
      stroke('#78350f');
      strokeWeight(1.5);
      fill('#fbbf24');
      circle(0, 0, 13);
      noStroke();
      fill('#78350f');
      textSize(9);
      textAlign(CENTER, CENTER);
      text('★', 0, 0.5);
      pop();
      continue;
    }
    if (sheetReady && (pl.type === 'coin' || pl.type === 'fuel')) {
      if (pl.type === 'coin') {
        // Two-frame spin: wide star-front <-> thin edge, like a flipping coin.
        const spin = (Math.sin(t * 5 + pl.phase) + 1) / 2; // 0..1
        const crop = spin > 0.28 ? PICKUP_ART.coinFront : PICKUP_ART.coinEdge;
        const squish = 1 + Math.sin(t * 7 + pl.phase) * 0.07;
        const h = CFG.COLLECT.COIN_R * 2.9 * squish;
        const w = (CFG.COLLECT.COIN_R * 2.9 * (crop.w / crop.h)) / squish;
        drawingContext.drawImage(pickupsImg,
          crop.x, crop.y, crop.w, crop.h,
          x - w / 2, y - h / 2, w, h);
      } else {
        const crop = PICKUP_ART.fuel;
        const h = CFG.COLLECT.FUEL_R * 3.1;
        const w = h * (crop.w / crop.h);
        drawingContext.drawImage(pickupsImg,
          crop.x, crop.y, crop.w, crop.h,
          x - w / 2, y - h / 2, w, h);
      }
      continue;
    }
    if (pl.type === 'coin') {
      push();
      noStroke();
      fill(255, 216, 80, 70);
      circle(x, y, 40);
      fill(255, 213, 74);
      stroke(184, 134, 11);
      strokeWeight(2);
      circle(x, y, 26);
      noStroke();
      fill(255, 248, 225, 200);
      const sw = 10 + Math.sin(t * 6 + pl.phase) * 4;
      ellipse(x - 4, y - 5, sw * 0.6, sw * 0.9);
      fill(120, 80, 10);
      noStroke();
      textSize(15);
      textAlign(CENTER, CENTER);
      text('$', x, y + 1);
      pop();
    } else {
      push();
      translate(x, y);
      stroke(60, 20, 20);
      strokeWeight(2);
      fill(229, 57, 53);
      rectMode(CENTER);
      rect(0, 2, 22, 26, 4);
      fill(178, 30, 30);
      rect(7, -14, 8, 7, 2);
      noStroke();
      fill(255, 255, 255, 235);
      rect(0, 3, 13, 4.5, 1.5);
      rect(0, 3, 4.5, 13, 1.5);
      pop();
    }
  }
  drawingContext.imageSmoothingEnabled = prevSmoothing;
}

/* ---------------- particles ---------------- */

function writeParticle(type, x, y, vx, vy, g, life, size) {
  if (!particles.length) {
    for (let i = 0; i < 320; i++) particles.push({ type: 'spark', x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, size: 1 });
  }
  const p = particles[particleCursor];
  particleCursor = (particleCursor + 1) % particles.length;
  p.type = type;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.g = g;
  p.life = life;
  p.max = life;
  p.size = size;
}

function spawnSparkles(x, y, n) {
  const count = reducedMotion ? Math.ceil(n / 2) : n;
  for (let i = 0; i < count; i++) {
    const a = random(TWO_PI);
    const sp = random(1, 4);
    writeParticle('spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp - 1, 0.12, random(18, 34), random(3, 6));
  }
}

function spawnCoinBurst(x, y) {
  const count = reducedMotion ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.5;
    const sp = 2.0 + Math.random() * 3.5;
    writeParticle('spark', x, y, Math.cos(a) * sp, -Math.abs(Math.sin(a) * sp) - 1.5, 0.15, random(20, 36), random(4, 7));
  }
}

function spawnCrateBreak(x, y) {
  const count = reducedMotion ? 5 : 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.6;
    const sp = 2.5 + Math.random() * 4.5;
    writeParticle('debris', x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14,
      Math.cos(a) * sp, -Math.abs(Math.sin(a) * sp) - 1.8, 0.16, random(22, 42), random(4, 8));
  }
}

function spawnLandingParticle(x, y, severity, index) {
  const side = index % 2 ? 1 : -1;
  writeParticle('debris', x + side * random(1, 7), y, side * random(0.5, 1.5) + car.chassis.velocity.x * 0.08, -random(0.8, 2.2) - severity, 0.11, random(16, 30), random(1.5, 3.5));
  writeParticle('dust', x + side * random(2, 10), y, -side * random(0.4, 1.5), -random(0.2, 0.9), 0.018, random(22, 38), random(5, 9 + severity * 4));
}

function spawnDriveEffects(dt) {
  if (Game.state !== 'playing') return;
  const speed = Math.abs(car.forwardSpeed());
  const dir = car.forwardSpeed() >= 0 ? 1 : -1;
  const slip = Math.abs((car.wheelRear.angularVelocity + car.wheelFront.angularVelocity) * 0.5 * car.spec.WHEEL_R) - speed;
  const load = clamp(Math.abs(car.suspensionState.rear.damperVelocity) * 0.12 + slip * 0.08 + car.throttle * 0.3, 0, 1);
  if (car && car.inLoop && !reducedMotion) {
    const a = car.chassis.angle;
    const sparkX = car.x - Math.cos(a) * 20;
    const sparkY = car.y + 10;
    writeParticle('spark', sparkX, sparkY,
      (Math.random() - 0.5) * 4,
      (Math.random() - 0.5) * 4 - 2,
      0.15, 20 + Math.random() * 10, 4 + Math.random() * 3);
  }


  if (input.gas && stats.fuel > 0 && speed > 1.2) {
    for (let i = 0; i < 2; i++) {
      const w = i === 0 ? car.wheelRear : car.wheelFront;
      if (car.isGrounded(w)) driveDust[i] += dt * (7 + slip * 0.4);
      if (driveDust[i] >= 1) {
        driveDust[i] -= 1;
        writeParticle('dust', w.position.x - dir * car.spec.WHEEL_R * 0.7, terrain.heightAt(w.position.x) - 3,
          -dir * random(0.6, 2.0) + car.chassis.velocity.x * 0.1, -random(0.3, 1.1), 0.02, random(20, 36), random(4, 8));
      }
      if (car.isGrounded(w) && (slip > 1.15 || input.brake || load > 0.72) && speed > 2) {
        writeRut(w.position.x, terrain.heightAt(w.position.x), terrain.slopeAt(w.position.x, 10), slip > 2.2 || input.brake || load > 0.86);
      }
    }
  } else if (speed > 2 && (input.brake || load > 0.72) && car.isGrounded(car.wheelRear)) {
    const w = car.wheelRear;
    writeRut(w.position.x, terrain.heightAt(w.position.x), terrain.slopeAt(w.position.x, 10), input.brake || load > 0.86);
  }

  if (input.gas && stats.fuel > 0) {
    exhaustAccumulator += dt * 4;
    if (exhaustAccumulator >= 1) {
      exhaustAccumulator -= 1;
      const a = car.chassis.angle;
      const cos = Math.cos(a), sin = Math.sin(a);
      const lx = -car.spec.WIDTH * 0.52, ly = 5;
      writeParticle('smoke', car.x + lx * cos - ly * sin, car.y + lx * sin + ly * cos,
        car.chassis.velocity.x * 0.3 - dir * 0.4, -0.4, -0.01, random(24, 40), random(4, 7));
    }
  }
}

function updateParticles(dt) {
  const f = dt / 16.67;
  for (const p of particles) {
    if (p.life <= 0) continue;
    if (p.type === 'leaf') {
      p.vx += Math.sin(effectTime * 3 + p.y * 0.02) * 0.035 * f;
      p.vy = Math.min(p.vy + 0.015 * f, 0.85);
    } else if (p.type === 'snow') {
      p.vx += Math.sin(effectTime * 1.8 + p.x * 0.006) * 0.018 * f;
      p.vy = Math.min(p.vy + 0.01 * f, 0.55);
    } else if (p.type === 'ash') {
      p.vx += Math.sin(effectTime * 2.2 + p.y * 0.015) * 0.012 * f;
      p.vy = Math.max(p.vy - 0.002 * f, 0.12);
    } else if (p.type === 'ember') {
      p.vx += Math.sin(effectTime * 3.4 + p.y * 0.025) * 0.028 * f;
      p.vy = Math.max(p.vy - 0.012 * f, -1.35);
    }
    p.x += p.vx * f;
    p.y += p.vy * f;
    p.vy += p.g * f;
    p.vx *= 0.985;
    p.life -= f;
  }
}

function drawParticles() {
  noStroke();
  for (const p of particles) {
    if (p.life <= 0) continue;
    const k = p.life / p.max;
    if (p.type === 'dust') {
      fill(158, 122, 82, 160 * k);
      circle(p.x, p.y, p.size * (2 - k));
    } else if (p.type === 'debris') {
      fill(92, 67, 43, 220 * k);
      circle(p.x, p.y, p.size * k + 1);
    } else if (p.type === 'smoke') {
      fill(88, 88, 96, 120 * k);
      circle(p.x, p.y, p.size * (2.2 - k));
    } else if (p.type === 'streak') {
      // nitro speed line: a thin cyan bar fading out behind the car
      drawingContext.save();
      drawingContext.globalAlpha = Math.min(1, k * 1.2) * 0.75;
      drawingContext.strokeStyle = '#b6f3ff';
      drawingContext.lineWidth = 2;
      drawingContext.lineCap = 'round';
      drawingContext.beginPath();
      drawingContext.moveTo(p.x, p.y);
      drawingContext.lineTo(p.x - p.vx * 2.6, p.y - p.vy * 2.6);
      drawingContext.stroke();
      drawingContext.restore();
    } else if (p.type === 'nitro') {
      // hot core (gold) -> cyan edge over life: k goes 1 (birth) -> 0 (death)
      const rr = Math.round(255 * (1 - k) + 0 * k);
      const gg = Math.round(214 * (1 - k) + 229 * k);
      const bb = Math.round(0 * (1 - k) + 255 * k);
      const sz = p.size * k + 2.5;
      // High-performance hardware-accelerated radial glow (no costly shadowBlur software penalty)
      noStroke();
      fill(0, 229, 255, 60 * k);
      circle(p.x, p.y, sz * 2.2);
      fill(rr, gg, bb, 235 * k);
      circle(p.x, p.y, sz);
      fill(255, 255, 255, 220 * k);
      circle(p.x, p.y, sz * 0.45);
    } else if (p.type === 'leaf') {
      fill(p.size > 4 ? color(221, 156, 56, 210 * k) : color(126, 169, 65, 210 * k));
      ellipse(p.x, p.y, p.size, p.size * 0.55);
    } else if (p.type === 'snow') {
      fill(245, 250, 255, 220 * k);
      circle(p.x, p.y, p.size);
    } else if (p.type === 'ash') {
      fill(150, 132, 116, 150 * k);
      circle(p.x, p.y, p.size);
    } else if (p.type === 'star') {
      fill(210, 230, 255, 200 * k);
      circle(p.x, p.y, p.size);
    } else if (p.type === 'ember') {
      fill(255, 90, 20, 90 * k);
      circle(p.x, p.y, p.size * 2.2);
      fill(255, 195, 60, 240 * k);
      circle(p.x, p.y, p.size);
    } else {
      fill(255, 232, 130, 230 * k);
      circle(p.x, p.y, p.size * k + 1);
    }
  }
}

function drawForeground() {
  if (typeof terrain === 'undefined' || !terrain) return;
  const span = width + 180;
  noStroke();
  for (let i = 0; i < 12; i++) {
    const s = hash1(i * 31.7 + 4.2);
    const speedFactor = 1.32 + (i % 3) * 0.18;
    let x = (s * span + i * 83 - cam.x * speedFactor) % span;
    if (x < 0) x += span;
    x -= 90;
    const layer = i % 3;
    const y = height - (layer === 0 ? 2 : (layer === 1 ? 14 : 28));
    const scale = (layer === 0 ? 1.7 : (layer === 1 ? 1.15 : 0.75)) * (0.7 + hash1(i * 7.3) * 0.8);
    if (i % 4 === 2) {
      fill(18, 28, 22, layer === 0 ? 90 : 55);
      ellipse(x, y, 34 * scale, 13 * scale);
      fill(0, 0, 0, 28);
      ellipse(x + 4, y + 3, 22 * scale, 7 * scale);
    } else {
      stroke(16, 30, 21, layer === 0 ? 88 : 54);
      strokeWeight(2.6 * scale);
      for (let b = -2; b <= 2; b++) {
        const h = (10 + hash1(i * 11.1 + b * 3.7) * 18) * scale;
        line(x, y, x + b * 5 * scale + Math.sin(effectTime * 2 + i) * 2, y - h);
      }
      noStroke();
    }
  }
}

function refreshVignette() {
  if (!drawingContext) return;
  const ctx = drawingContext;
  const cx = width / 2, cy = height / 2;
  const g = ctx.createRadialGradient(
    cx, cy, Math.min(width, height) * 0.42,
    cx, cy, Math.max(width, height) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(4,8,18,0.38)');
  vignetteGradient = g;
}

function updateWeather(dt) {
  if (!terrain || !cam) return;
  const biome = terrain.biomeAt(cam.x).index;
  weatherTimer += dt / 1000;
  const rate = reducedMotion ? 0.5 : (biome === 4 ? 18 : (biome === 2 ? 22 : (biome === 1 ? 8 : 4)));
  while (weatherTimer >= 1 / rate) {
    weatherTimer -= 1 / rate;
    const zoom = Math.max(0.35, cam.zoom || 1);
    const x = cam.x + (Math.random() - 0.5) * (width / zoom + 240);
    const y = cam.y - (height / zoom) / 2 - Math.random() * 120;
    if (biome === 4) {
      const emberY = cam.y + (height / zoom) * 0.35 + Math.random() * 90;
      writeParticle('ember', x, emberY, (Math.random() - 0.5) * 0.6, -0.55 - Math.random() * 0.65, -0.004, 180 + Math.random() * 110, 2.0 + Math.random() * 2.4);
    } else if (biome === 3) {
      writeParticle('star', x, y, (Math.random() - 0.5) * 0.1, 0.05 + Math.random() * 0.15, 0, 300 + Math.random() * 150, 1.2 + Math.random() * 1.8);
    } else if (biome === 2) {
      writeParticle('snow', x, y, (Math.random() - 0.5) * 0.25, 0.25 + Math.random() * 0.35, 0, 260 + Math.random() * 120, 2.2 + Math.random() * 2.4);
    } else if (biome === 1) {
      writeParticle('ash', x, y, (Math.random() - 0.5) * 0.35, 0.35 + Math.random() * 0.45, 0, 220 + Math.random() * 120, 1.6 + Math.random() * 2.2);
    } else {
      writeParticle('leaf', x, y, (Math.random() - 0.5) * 0.8, 0.35 + Math.random() * 0.5, 0.004, 240 + Math.random() * 140, Math.random() < 0.6 ? 3.5 : 6.0);
    }
  }
}

function writeRut(x, y, angle, strong) {
  const r = ruts[rutCursor];
  rutCursor = (rutCursor + 1) % ruts.length;
  r.x = x;
  r.y = y;
  r.a = angle;
  r.life = strong ? 150 : 90;
  r.max = r.life;
  r.w = strong ? 5.5 : 3.2;
}

function updateRuts(dt) {
  const f = dt / 16.67;
  for (const r of ruts) {
    if (r.life <= 0) continue;
    r.life -= f;
  }
}

function drawRuts() {
  if (!ruts.length) return;
  const ctx = drawingContext;
  ctx.save();
  for (const r of ruts) {
    if (r.life <= 0) continue;
    const k = Math.max(0, r.life / r.max);
    ctx.save();
    ctx.translate(r.x, r.y + 3);
    ctx.rotate(r.a);
    ctx.fillStyle = `rgba(48, 34, 22, ${0.22 * k})`;
    ctx.fillRect(-7, -r.w * 0.35, 14, r.w * 0.7);
    ctx.restore();
  }
  ctx.restore();
}

function drawVignette() {
  const ctx = drawingContext;
  if (!vignetteGradient) refreshVignette();
  ctx.fillStyle = vignetteGradient;
  ctx.fillRect(0, 0, width, height);
  if (slowMoTimer > 0 && !reducedMotion) {
    const k = clamp(slowMoTimer / 0.35, 0, 1);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 160, 0, ${(0.48 * k).toFixed(3)})`;
    ctx.lineWidth = 10 * k;
    ctx.strokeRect(0, 0, width, height);
    ctx.restore();
  }
}

/* ---------------- juice: hit-stop, haptics, color grade, speed lines ---------------- */

function requestHitStop(ms) {
  if (reducedMotion) return;
  hitStopMs = Math.max(hitStopMs, Math.min(ms, 90));
}

// Haptics: Capacitor Haptics plugin when installed, else Web Vibration API (Android WebView/Chrome).
function haptic(kind) {
  try {
    const cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
    if (cap && typeof cap.impact === 'function') {
      cap.impact({ style: kind === 'heavy' ? 'HEAVY' : (kind === 'medium' ? 'MEDIUM' : 'LIGHT') });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'heavy' ? 45 : (kind === 'medium' ? 22 : 8));
    }
  } catch (e) { /* haptics are best-effort */ }
}

const BIOME_GRADE = [
  [255, 214, 120, 0.05],   // Green Hills: warm sunlight
  [255, 110, 40, 0.10],    // Red Canyon: baked orange
  [120, 180, 255, 0.09],   // Alpine Pass: cold blue
  [150, 120, 255, 0.10],   // Moon Valley: violet night
  [255, 60, 30, 0.12],     // Volcanic Ridge: ember red
];

function drawBiomeGrade(state, dt) {
  if (typeof terrain === 'undefined' || !terrain || (state !== 'playing' && state !== 'crashing' && state !== 'paused')) return;
  const b = terrain.biomeAt(cam.x);
  const target = BIOME_GRADE[b.index] || BIOME_GRADE[0];
  const k = clamp(1 - Math.pow(0.97, dt / 16.67), 0, 1);
  for (let i = 0; i < 4; i++) gradeTint[i] = lerp(gradeTint[i], target[i], k);
  if (gradeTint[3] < 0.005) return;
  const ctx = drawingContext;
  ctx.fillStyle = `rgba(${gradeTint[0] | 0},${gradeTint[1] | 0},${gradeTint[2] | 0},${gradeTint[3].toFixed(3)})`;
  ctx.fillRect(0, 0, width, height);
}

function drawSpeedLines(state, dt) {
  const want = (state === 'playing' && nitro && nitro.active && !reducedMotion) ? 1 : 0;
  boostFx = lerp(boostFx, want, clamp(1 - Math.pow(want ? 0.86 : 0.93, dt / 16.67), 0, 1));
  if (boostFx < 0.02) return;
  const ctx = drawingContext;
  const cx = width * 0.5, cy = height * 0.5;
  const inner = Math.min(width, height) * 0.42;
  const outer = Math.hypot(cx, cy);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255,236,170,${(0.34 * boostFx).toFixed(3)})`;
  const t = millis() * 0.004;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + hash1(i * 5.1) * 0.2;
    const ph = (t * (0.8 + hash1(i * 3.3)) + hash1(i * 9.7)) % 1;
    const r0 = inner + (outer - inner) * ph * 0.7;
    const r1 = r0 + (outer - inner) * (0.18 + 0.2 * hash1(i * 1.9));
    ctx.lineWidth = 1 + hash1(i * 7.7) * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- keyboard ---------------- */

function keyPressed() {
  const k = typeof key === 'string' ? key : '';
  if (k === 'p' || k === 'P' || k === 'Escape') {
    if (Game.state === 'playing') {
      Game.setScreen('pause');
      return false;
    }
    if (Game.state === 'paused') {
      Game.setScreen('play');
      return false;
    }
    if (Game.state === 'garage') {
      Game.setScreen('menu');
      return false;
    }
  } else if (k === 'm' || k === 'M') {
    const muted = (typeof Game !== 'undefined' && typeof Game.toggleMute === 'function')
      ? Game.toggleMute()
      : (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.toggleMute === 'function')
        ? Game.sound.toggleMute()
        : false;
    if (typeof Game !== 'undefined' && Game.state !== 'menu' && typeof Game.toast === 'function' && typeof Game.toggleMute !== 'function') {
      Game.toast(muted ? 'SOUND OFF' : 'SOUND ON');
    }
    return false;
  } else if (k === 'r' || k === 'R') {
    if (Game.state !== 'menu') {
      startRun();
      return false;
    }
  } else if (k === 'Enter' || k === ' ') {
    if (Game.state === 'menu' || Game.state === 'over') {
      startRun();
      return false;
    }
    if (Game.state === 'paused') {
      Game.setScreen('play');
      return false;
    }
  }
  return true;
}

function windowResized() {
  pixelDensity(getOptimalPixelDensity());
  resizeCanvas(windowWidth, windowHeight);
  vignetteGradient = null;
  refreshVignette();
}
/* ---------------- car ---------------- */

function interpolatedBodyPose(body, alpha) {
  const position = body.positionPrev || body.position;
  const anglePrev = body.anglePrev == null ? body.angle : body.anglePrev;
  const angleDelta = Math.atan2(Math.sin(body.angle - anglePrev), Math.cos(body.angle - anglePrev));
  return {
    x: lerp(position.x, body.position.x, alpha),
    y: lerp(position.y, body.position.y, alpha),
    angle: anglePrev + angleDelta * alpha,
  };
}

function drawWheel(w, alpha, spec, wheelIndex) {
  const c = spec || (car && car.spec) || CFG.CAR;
  const r = c.WHEEL_R || CFG.CAR.WHEEL_R;
  const rimColor = c.rimColor || '#ceced4';
  let pose = interpolatedBodyPose(w, alpha);
  if (car && car.chassis) {
    const cPose = interpolatedBodyPose(car.chassis, alpha);
    const cos = Math.cos(cPose.angle), sin = Math.sin(cPose.angle);
    const isRear = wheelIndex === 0 || w === car.wheelRear;
    const ax = cPose.x + (isRear ? -c.WHEEL_X : c.WHEEL_X) * cos - c.WHEEL_Y * sin;
    const ay = cPose.y + (isRear ? -c.WHEEL_X : c.WHEEL_X) * sin + c.WHEEL_Y * cos;
    const dx = pose.x - ax, dy = pose.y - ay;
    const latDev = dx * cos + dy * sin;
    if (Math.abs(latDev) > 2.0) {
      const exc = latDev > 0 ? (latDev - 2.0) : (latDev + 2.0);
      pose = { x: pose.x - cos * exc, y: pose.y - sin * exc, angle: pose.angle };
    }
  }
  push();
  translate(pose.x, pose.y);
  rotate(pose.angle);
  rectMode(CENTER);

  // tire
  stroke(18, 16, 22);
  strokeWeight(2.5);
  fill(32, 30, 38);
  circle(0, 0, r * 2);

  // treads
  noStroke();
  fill(58, 55, 66);
  const numTreads = r > 18 ? 8 : 6;
  for (let i = 0; i < numTreads; i++) {
    push();
    rotate((TWO_PI / numTreads) * i);
    rect(r - 4.5, -3, 5, 6, 1.5);
    pop();
  }

  // rim
  fill(rimColor);
  circle(0, 0, r * 1.25);

  // spokes
  stroke(90, 96, 110);
  strokeWeight(2.2);
  for (let i = 0; i < 4; i++) {
    const a = (PI / 2) * i;
    line(-cos(a) * r * 0.55, -sin(a) * r * 0.55, cos(a) * r * 0.55, sin(a) * r * 0.55);
  }

  // hub
  noStroke();
  fill(50, 54, 66);
  circle(0, 0, r * 0.42);
  pop();
}

function drawSuspension(alpha) {
  const spec = (car && car.spec) || CFG.CAR;
  if (!car) return;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
  const wheels = [car.wheelRear, car.wheelFront];
  for (let i = 0; i < 2; i++) {
    const axleX = i === 0 ? -spec.WHEEL_X : spec.WHEEL_X;
    const ax = pose.x + axleX * cos - spec.WHEEL_Y * sin;
    const ay = pose.y + axleX * sin + spec.WHEEL_Y * cos;
    let wheelPose = interpolatedBodyPose(wheels[i], alpha);
    const dX0 = wheelPose.x - ax, dY0 = wheelPose.y - ay;
    const latDev = dX0 * cos + dY0 * sin;
    if (Math.abs(latDev) > 2.0) {
      const exc = latDev > 0 ? (latDev - 2.0) : (latDev + 2.0);
      wheelPose = { x: wheelPose.x - cos * exc, y: wheelPose.y - sin * exc, angle: wheelPose.angle };
    }
    const dx = wheelPose.x - ax, dy = wheelPose.y - ay;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length, ny = dx / length;
    push();
    if (spec.id === 'monster') {
      stroke(190, 202, 220);
      strokeWeight(4);
    } else if (spec.id === 'buggy') {
      stroke(230, 190, 50); // Gold performance coilover
      strokeWeight(2.5);
    } else if (spec.id === 'moto') {
      stroke(215, 220, 230); // Chrome stanchion / swingarm
      strokeWeight(2.5);
    } else {
      stroke(225, 230, 220);
      strokeWeight(2.5);
    }
    line(ax, ay, wheelPose.x, wheelPose.y);
    const amplitude = Math.min(4, Math.abs(dx * nx + dy * ny) * 0.5 + 1.5);
    strokeWeight(spec.id === 'monster' ? 3 : 2);
    beginShape();
    for (let j = 0; j <= 6; j++) {
      const t = 0.18 + j / 6 * 0.64;
      const side = j % 2 ? amplitude : -amplitude;
      vertex(ax + dx * t + nx * side, ay + dy * t + ny * side);
    }
    noFill();
    endShape();
    pop();
  }
}

// Twin exhaust cones drawn behind the car. The particle system alone was too
// sparse to sell a boost at speed, so the glow is anchored to the body and the
// particles only add the sparks.
function drawBoostFlames(alpha = 1) {
  const glow = nitro.glow;
  if (!car || glow <= 0.02) return;
  const spec = car.spec || CFG.CAR;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
  const w = spec.WIDTH || 104;
  const h = spec.HEIGHT || 24;
  const flicker = reducedMotion ? 0.92 : (0.82 + 0.18 * Math.sin(effectTime * 46) + Math.random() * 0.08);
  const reach = (44 + w * 0.46) * glow * flicker;

  const ctx = drawingContext;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  for (let i = 0; i < 2; i++) {
    const ox = -w * (i === 0 ? 0.58 : 0.46);
    const oy = (i === 0 ? 5 : -h * 0.30);
    const len = reach * (i === 0 ? 1 : 0.74);
    const spread = h * 0.55;
    const g = ctx.createLinearGradient(ox, oy, ox - len, oy);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.18, 'rgba(170,248,255,0.85)');
    g.addColorStop(0.55, 'rgba(0,200,255,0.42)');
    g.addColorStop(1, 'rgba(0,110,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox, oy - spread * 0.32);
    ctx.quadraticCurveTo(ox - len * 0.55, oy - spread * 0.50, ox - len, oy);
    ctx.quadraticCurveTo(ox - len * 0.55, oy + spread * 0.50, ox, oy + spread * 0.32);
    ctx.closePath();
    ctx.fill();
    // White-hot inner core so the plume has a readable centre at speed.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(ox, oy - spread * 0.16);
    ctx.quadraticCurveTo(ox - len * 0.32, oy, ox - len * 0.55, oy);
    ctx.quadraticCurveTo(ox - len * 0.32, oy, ox, oy + spread * 0.16);
    ctx.closePath();
    ctx.fill();
  }
  // Body-wide cyan bloom while boosting.
  ctx.globalCompositeOperation = 'lighter';
  const bloom = ctx.createRadialGradient(0, 0, 4, 0, 0, w * 0.9);
  bloom.addColorStop(0, 'rgba(0,229,255,0.30)');
  bloom.addColorStop(1, 'rgba(0,229,255,0)');
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.9, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

function drawHeadlights(alpha = 1) {
  if (!car || !car.chassis) return;
  const nf = nightFactorAt(car.x);
  if (nf < 0.12) return;
  const intensity = clamp((nf - 0.12) / 0.55, 0, 1);
  const spec = car.spec || CFG.CAR;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const w = spec.WIDTH || 104;
  const hx = w * 0.48;
  const hy = -2;
  const beamLen = 220 + (w * 0.6);

  const ctx = drawingContext;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.globalCompositeOperation = 'lighter';

  // Volumetric forward headlight cone
  const g = ctx.createLinearGradient(hx, hy, hx + beamLen, hy + 18);
  g.addColorStop(0, `rgba(255, 248, 200, ${(0.52 * intensity).toFixed(3)})`);
  g.addColorStop(0.35, `rgba(255, 232, 140, ${(0.24 * intensity).toFixed(3)})`);
  g.addColorStop(1, 'rgba(255, 220, 110, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(hx, hy - 5);
  ctx.lineTo(hx + beamLen, hy - 48);
  ctx.lineTo(hx + beamLen, hy + 64);
  ctx.lineTo(hx, hy + 5);
  ctx.closePath();
  ctx.fill();

  // Bright headlight lens flare
  ctx.fillStyle = `rgba(255, 252, 220, ${(0.88 * intensity).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(hx, hy, 5.5, 0, TWO_PI);
  ctx.fill();

  // Red taillight glow (brightens when braking)
  const brakeBoost = (typeof input !== 'undefined' && input && input.brake) ? 1.45 : 0.75;
  ctx.fillStyle = `rgba(255, 50, 50, ${clamp(0.65 * intensity * brakeBoost, 0, 0.95).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(-w * 0.48, hy, 4.5 * brakeBoost, 0, TWO_PI);
  ctx.fill();

  ctx.restore();
}

function drawCar(alpha = 1) {
  drawBoostFlames(alpha);
  drawHeadlights(alpha);
  const spec = (car && car.spec) || CFG.CAR;
  const chassisPose = interpolatedBodyPose(car.chassis, alpha);

  // Unified Sprite Rendering (Monster, Jeep, Buggy, Moto)
  const art = getVehicleArt(spec);
  if (art) {
    const spriteScale = (spec.WHEEL_X * 2) / (art.frontX - art.rearX);
    const bodyCenterX = (art.rearX + art.frontX) / 2;
    const bodyCenterY = art.body.y + art.body.h / 2;
    const bodyOffsetX = ((art.body.x + art.body.w / 2) - bodyCenterX) * spriteScale;
    const wheelCenterY = spec.WHEEL_Y - car.suspension.restLength;
    const bodyOffsetY = wheelCenterY - (art.axleY - bodyCenterY) * spriteScale;
    const smoothing = drawingContext.imageSmoothingEnabled;
    const quality = drawingContext.imageSmoothingQuality;
    drawingContext.imageSmoothingEnabled = true;
    drawingContext.imageSmoothingQuality = 'high';

    push();
    translate(chassisPose.x, chassisPose.y);
    rotate(chassisPose.angle);
    const bodyW = art.body.w * spriteScale;
    const bodyH = art.body.h * spriteScale;
    const bodyLeft = bodyOffsetX - bodyW / 2;
    const bodyTop = bodyOffsetY - bodyH / 2;

    drawingContext.drawImage(art.img,
      art.body.x, art.body.y, art.body.w, art.body.h,
      bodyLeft, bodyTop, bodyW, bodyH);
    pop();

    drawSuspension(alpha);
    drawGlobalWheel(car.wheelRear, alpha, art.wheel, spec, art.img, 0);
    drawGlobalWheel(car.wheelFront, alpha, art.wheel, spec, art.img, 1);

    drawingContext.imageSmoothingEnabled = smoothing;
    drawingContext.imageSmoothingQuality = quality;
    return;
  }

  // ---- Custom Vehicle Vector Art ----
  push();
  translate(chassisPose.x, chassisPose.y);
  rotate(chassisPose.angle);
  rectMode(CENTER);

  const W = spec.WIDTH || CFG.CAR.WIDTH;
  const H = spec.HEIGHT || CFG.CAR.HEIGHT;
  const hd = spec.HEAD || CFG.CAR.HEAD;

  if (spec.id === 'monster') {
    // ---- Monster Truck ----
    // Heavy suspension lift struts
    stroke(120, 130, 150);
    strokeWeight(3.5);
    line(-spec.WHEEL_X, H / 2 - 2, -spec.WHEEL_X, spec.WHEEL_Y - 4);
    line(spec.WHEEL_X, H / 2 - 2, spec.WHEEL_X, spec.WHEEL_Y - 4);

    // Main Chassis
    stroke(20, 28, 45);
    strokeWeight(2.5);
    fill(21, 101, 192); // Deep blue
    rect(0, 0, W, H, 8);

    // Speed stripe
    noStroke();
    fill(0, 229, 255);
    rect(2, 2, W - 14, 5, 2);

    // Roll Cage & Roof Lights
    stroke(220, 230, 250);
    strokeWeight(2.5);
    noFill();
    beginShape();
    vertex(-38, -H / 2 + 2);
    vertex(-24, -42);
    vertex(18, -42);
    vertex(32, -H / 2 + 2);
    endShape();

    // 4 Roof spotlights
    noStroke();
    fill(255, 214, 0);
    for (let i = -18; i <= 14; i += 10) {
      circle(i, -45, 6.5);
    }

    // Windows
    fill(20, 35, 60, 220);
    beginShape();
    vertex(-22, -39); vertex(14, -39); vertex(26, -H / 2); vertex(-32, -H / 2);
    endShape(CLOSE);

    // Driver head
    const driverShift = (typeof input !== 'undefined' && input) ? ((input.left ? -2.5 : 0) + (input.right ? 2.5 : 0)) : 0;
    fill(255, 214, 170);
    circle(hd.x + driverShift, hd.y, 13);
    fill(21, 101, 192);
    arc(hd.x + driverShift, hd.y, 14, 14, PI, TWO_PI);

    // Bull bar bumper
    stroke(240, 240, 240);
    strokeWeight(3);
    line(W / 2 - 2, -4, W / 2 + 8, -14);
    line(W / 2 + 8, -14, W / 2 + 8, 4);

  } else if (spec.id === 'buggy') {
    // ---- Dune Buggy ----
    stroke(20, 40, 30);
    strokeWeight(2.5);
    fill(0, 230, 118); // Neon Green
    rect(0, 3, W, H - 4, 7);

    // Tubular roll cage
    stroke(230, 255, 240);
    strokeWeight(2.5);
    noFill();
    beginShape();
    vertex(-34, -H / 2 + 2);
    vertex(-16, -34);
    vertex(12, -34);
    vertex(36, 1);
    endShape();

    // Rear wing / spoiler
    stroke(0, 200, 83);
    strokeWeight(3);
    line(-W / 2 + 2, -18, -W / 2 - 10, -22);
    stroke(230, 255, 240);
    line(-W / 2 - 14, -23, -W / 2 - 2, -23);

    // Cockpit & Driver with helmet visor
    const driverShift = (typeof input !== 'undefined' && input) ? ((input.left ? -2.5 : 0) + (input.right ? 2.5 : 0)) : 0;
    noStroke();
    fill(255, 214, 170);
    circle(hd.x + driverShift, hd.y, 13);
    fill(38, 50, 56);
    circle(hd.x + driverShift, hd.y, 14);
    fill(255, 214, 0);
    rect(hd.x + 3 + driverShift, hd.y, 8, 4, 1.5); // Visor

    // Side air vent
    fill(20, 30, 25);
    rect(-4, 4, 18, 5, 2);

  } else if (spec.id === 'moto') {
    // ---- Motocross Bike ----
    stroke(30, 20, 20);
    strokeWeight(2.5);
    fill(213, 0, 0); // Crimson
    // Tank & seat
    beginShape();
    vertex(-24, 0);
    vertex(-8, -14);
    vertex(14, -14);
    vertex(24, -2);
    vertex(12, 6);
    vertex(-20, 6);
    endShape(CLOSE);

    // Front fork
    stroke(200, 210, 225);
    strokeWeight(3);
    line(14, -14, spec.WHEEL_X, spec.WHEEL_Y - 4);
    // Handlebars
    stroke(40, 40, 40);
    strokeWeight(3);
    line(12, -18, 16, -14);
    line(10, -20, 18, -18);

    // Rider dynamic weight shift / lean
    const riderLean = (typeof input !== 'undefined' && input) ? ((input.left ? -8 : 0) + (input.right ? 7 : 0)) : 0;
    const rHeadX = hd.x + riderLean;
    const rHeadY = hd.y + Math.abs(riderLean) * 0.15;
    noStroke();
    fill(255, 214, 170);
    circle(rHeadX, rHeadY, 13);
    fill(213, 0, 0);
    circle(rHeadX, rHeadY, 14);
    fill(255, 255, 255);
    rect(rHeadX + 3, rHeadY - 1, 8, 4, 1.5); // Goggles
    fill(40, 40, 40);
    rect(-10 + riderLean * 0.45, -6, 14, 12, 3); // Torso
    // Arms reaching to handlebars
    stroke(40, 40, 40);
    strokeWeight(2.5);
    line(-5 + riderLean * 0.45, -2, 12, -18);

    // Chrome Exhaust
    stroke(220, 220, 230);
    strokeWeight(2.5);
    line(-16, 4, -spec.WHEEL_X, 0);

  } else if (spec.id === 'hillclimber') {
    // ---- Compact Classic Hill Climber ----
    stroke(38, 31, 34);
    strokeWeight(2.5);
    fill(217, 95, 36);
    beginShape();
    vertex(-W / 2, 1); vertex(-W / 2 + 7, -H / 2 + 1);
    vertex(-22, -H / 2 + 1); vertex(-12, -34); vertex(13, -34);
    vertex(29, -H / 2 + 1); vertex(W / 2 - 5, -H / 2 + 3);
    vertex(W / 2, 1); endShape(CLOSE);
    fill(35, 57, 77);
    beginShape(); vertex(-18, -H / 2 - 1); vertex(-10, -30);
    vertex(1, -30); vertex(1, -H / 2 - 1); endShape(CLOSE);
    beginShape(); vertex(5, -30); vertex(12, -30);
    vertex(25, -H / 2 - 1); vertex(5, -H / 2 - 1); endShape(CLOSE);
    noStroke();
    fill(255, 238, 182); rect(3, -27, 8, 3.5, 1.5);
    fill(255, 240, 160); rect(W / 2 - 5, -7, 4, 4, 1);
    fill(240, 75, 67); rect(-W / 2 + 1, -7, 4, 4, 1);

  } else {
    // ---- Original orange starter car ----
    stroke(30, 26, 40);
    strokeWeight(2.5);
    fill(255, 145, 0);
    rect(0, 0, W, H, 9);

    // cabin
    fill(255, 176, 32);
    beginShape();
    vertex(-46, -H / 2 + 1);
    vertex(-30, -40);
    vertex(8, -40);
    vertex(24, -H / 2 + 1);
    endShape(CLOSE);

    // windows
    noStroke();
    fill(34, 48, 70, 235);
    beginShape();
    vertex(-27, -37); vertex(-11, -37); vertex(-11, -15); vertex(-38, -15);
    endShape(CLOSE);
    beginShape();
    vertex(-7, -37); vertex(4, -37); vertex(17, -15); vertex(-7, -15);
    endShape(CLOSE);

    // driver head + cap
    const driverShift = (typeof input !== 'undefined' && input) ? ((input.left ? -2.5 : 0) + (input.right ? 2.5 : 0)) : 0;
    fill(255, 214, 170);
    circle(hd.x + driverShift, hd.y, 13);
    fill(40, 70, 170);
    arc(hd.x + driverShift, hd.y, 14, 14, PI, TWO_PI);
    rect(hd.x + 2 + driverShift, hd.y - 2, 11, 3.5, 1.5);

    // details
    noStroke();
    fill(255, 240, 160);
    ellipse(50, -3, 9, 8);
    fill(255, 84, 84);
    ellipse(-50, -3, 8, 7);
    fill(46, 42, 56);
    rect(-54, 6, 14, 7, 3);
    fill(255, 226, 160, 170);
    rect(4, 5, 66, 4, 2);
  }

  pop();

  drawSuspension(alpha);
  drawWheel(car.wheelRear, alpha, spec, 0);
  drawWheel(car.wheelFront, alpha, spec, 1);
}

function drawGlobalWheel(body, alpha, crop, spec, imgSource, wheelIndex) {
  let pose = interpolatedBodyPose(body, alpha);
  // Visual Prismatic Alignment Guide (prevents sprite disconnect at steep angles/flips):
  if (car && car.chassis && (spec || car.spec)) {
    const sp = spec || car.spec;
    const cPose = interpolatedBodyPose(car.chassis, alpha);
    const cos = Math.cos(cPose.angle), sin = Math.sin(cPose.angle);
    const isRear = wheelIndex === 0 || body === car.wheelRear;
    const anchorLocalX = isRear ? -sp.WHEEL_X : sp.WHEEL_X;
    const anchorLocalY = sp.WHEEL_Y;
    const ax = cPose.x + anchorLocalX * cos - anchorLocalY * sin;
    const ay = cPose.y + anchorLocalX * sin + anchorLocalY * cos;
    // Unit vectors along and across the shock strut in world space
    const strutX = -sin, strutY = cos;
    const latX = cos, latY = sin;
    const dx = pose.x - ax, dy = pose.y - ay;
    // Constrain lateral deviation strictly within 2px of the shock absorber centerline
    const lateralDist = dx * latX + dy * latY;
    const maxLatSlack = 2.0;
    if (Math.abs(lateralDist) > maxLatSlack) {
      const excess = lateralDist > 0 ? (lateralDist - maxLatSlack) : (lateralDist + maxLatSlack);
      pose = {
        x: pose.x - latX * excess,
        y: pose.y - latY * excess,
        angle: pose.angle
      };
    }
  }
  const r = (spec && spec.WHEEL_R) || CFG.CAR.WHEEL_R;
  const diameter = r * 2 * (spec.WHEEL_DRAW_SCALE || 1);
  const smoothing = drawingContext.imageSmoothingEnabled;
  const quality = drawingContext.imageSmoothingQuality;
  drawingContext.imageSmoothingEnabled = true;
  drawingContext.imageSmoothingQuality = 'high';
  push();
  translate(pose.x, pose.y);
  rotate(pose.angle);
  drawingContext.drawImage(imgSource,
    crop.x, crop.y, crop.w, crop.h,
    -diameter / 2, -diameter / 2, diameter, diameter);
  pop();
  drawingContext.imageSmoothingEnabled = smoothing;
  drawingContext.imageSmoothingQuality = quality;
}

const drawSpriteWheel = drawGlobalWheel;
const drawMonsterWheel = drawGlobalWheel;
