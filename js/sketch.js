/* ============================================================
 * Turbo Hills — p5 sketch: loop, camera, rendering, particles
 * ============================================================ */

const { Engine, Bodies, Composite, Constraint, Events, Query, Body } = Matter;

let engine, world, terrain, car;
let cam = { x: 0, y: 0, zoom: 1 };
let shake = 0;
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
let stats = { distance: 0, coins: 0, score: 0, stuntScore: 0, fuel: 100 };
let fuelWarnState = 0; // 0 = normal, 1 = low, 2 = empty
let airAngle = 0;
let airTime = 0;
let lastCarAngle = 0;
let stuntPopups = [];
let wheelieTimer = 0;
let stoppieTimer = 0;
let particles = [];
let clouds = [];
let input = { gas: false, brake: false, left: false, right: false };
let lastFrame = 0;
let carSprites = null;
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

const CAR_ART = {
  body: { x: 39, y: 171, w: 1251, h: 510 },
  wheel: { x: 1380, y: 383, w: 357, h: 358 },
  rearAxleX: 305,
  frontAxleX: 1024,
  axleCenterY: 618,
  bakedWheelRadius: 118,
};

function maxFuel() { return CFG.FUEL.MAX + Game.upgrades.tank * 20; }

window.Cargame = {
  touch: { gas: false, brake: false, left: false, right: false },
  keys: {},
  clearInput() {
    this.touch.gas = false;
    this.touch.brake = false;
    this.touch.left = false;
    this.touch.right = false;
    this.keys = {};
    input.gas = false;
    input.brake = false;
    input.left = false;
    input.right = false;
  },
  start() { Game.clearGameOverTimer(); startRun(); },
  resume() { Game.setScreen('play'); },
  toMenu() { Game.setScreen('menu'); resetWorld(true); },
};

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

function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.parent('app');
  carSprites = document.getElementById('car-sprites-source');
  if (carSprites) {
    carSprites.addEventListener('error', () => {
      console.error('Could not load assets/car-sprites.png');
    }, { once: true });
  } else {
    console.error('Missing #car-sprites-source image element');
  }
  monsterSprites = document.getElementById('monster-sprites-source');
  if (monsterSprites) {
    monsterSprites.addEventListener('error', () => {
      console.error('Could not load assets/image.png');
    }, { once: true });
  }
  pickupsImg = document.getElementById('pickups-source');
  if (pickupsImg) {
    pickupsImg.addEventListener('error', () => {
      console.error('Could not load assets/pickups.png');
    }, { once: true });
  } else {
    console.error('Missing #pickups-source image element');
  }
  terrainTexture = document.getElementById('terrain-source');
  if (terrainTexture) {
    terrainTexture.addEventListener('error', () => {
      console.error('Could not load assets/terrian.png');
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
  pixelDensity(Math.min(2, displayDensity()));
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
    if (Game.state === 'playing' || Game.state === 'crashing') Game.setScreen('pause');
  };
  window.addEventListener('blur', suspendForFocusLoss);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendForFocusLoss();
  });

  runSeed = Math.floor(Math.random() * 100000);
  resetWorld(true);
  makeClouds();

  Game.init();
  Game.setScreen('menu');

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

  terrain = new Terrain(engine, world, runSeed);
  const spawnX = 140;
  const vSpec = (typeof Game !== 'undefined' && Game.selectedVehicle && typeof CFG.getVehicle === 'function')
    ? CFG.getVehicle(Game.selectedVehicle)
    : (CFG.VEHICLES ? CFG.VEHICLES[0] : CFG.CAR);
  const spawnDrop = vSpec.WHEEL_R ? vSpec.WHEEL_R + 55 : 70;
  car = new Car(engine, world, terrain, spawnX, terrain.heightAt(spawnX) - spawnDrop, vSpec);

  stats = { distance: 0, coins: 0, score: 0, stuntScore: 0, fuel: maxFuel() };
  fuelWarnState = 0;
  airAngle = 0;
  airTime = 0;
  lastCarAngle = 0;
  stuntPopups = [];
  wheelieTimer = 0;
  stoppieTimer = 0;
  runTime = 0;
  particles = [];
  for (let i = 0; i < 320; i++) particles.push({ type: 'spark', x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, size: 1 });
  particleCursor = 0;
  driveDust[0] = 0;
  driveDust[1] = 0;
  exhaustAccumulator = 0;
  effectTime = 0;
  shake = 0;
  acc = 0;
  accumulator.value = 0;
  window.Cargame.clearInput();

  terrain.ensureAround(spawnX);
  lastBiomeIndex = terrain.biomeAt(spawnX).index;
  smoothedVx = 0;
  cam.x = spawnX;
  cam.y = terrain.heightAt(spawnX) + CFG.CAMERA.Y_OFFSET;
  cam.zoom = 1;

  Events.on(engine, 'collisionStart', onCollisions);
}

function startRun() {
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
  if (terrain && typeof terrain.removeCollectible === 'function') {
    terrain.removeCollectible(other);
  }
  const pos = other.position || (other.plugin && other.plugin.baseY ? { x: other.position.x, y: other.plugin.baseY } : { x: car ? car.x : 0, y: car ? car.y : 0 });
  if (other.label === 'coin') {
    stats.coins += 1;
    stats.score += CFG.COLLECT.COIN_SCORE;
    if (typeof Game !== 'undefined' && typeof Game.collectCoin === 'function') Game.collectCoin();
    if (typeof Game !== 'undefined' && Game.sound && typeof Game.sound.coin === 'function') Game.sound.coin();
    if (typeof spawnSparkles === 'function') spawnSparkles(pos.x, pos.y, 8);
    if (typeof Game !== 'undefined' && typeof Game.toast === 'function') Game.toast('+' + stats.coins + ' COINS 🪙');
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
    const px = b.position.x;
    const py = b.position.y;
    const pr = (b.label === 'fuel' ? CFG.COLLECT.FUEL_R : CFG.COLLECT.COIN_R) + 6;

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

    if (other.label === 'coin' || other.label === 'fuel') {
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
    Game.sound.thump(severity, damper);
    if (severity > 0.52) {
      const count = reducedMotion ? 2 : Math.round(2 + severity * 7);
      for (let i = 0; i < count; i++) spawnLandingParticle(impactWheel.position.x, terrain.heightAt(impactWheel.position.x) - 2, severity, i);
      if (!reducedMotion) shake = Math.max(shake, 1.5 + severity * 7.5);
      Game.sound.impact(severity);
    }
  }
}

/* ---------------- input ---------------- */

function readInput() {
  const t = (window.Cargame && window.Cargame.touch) || {};
  const k = (window.Cargame && window.Cargame.keys) || {};
  const isDown = typeof keyIsDown === 'function' ? keyIsDown : () => false;

  input.gas   = isDown(UP_ARROW)    || isDown(87) || isDown(119) || !!k['ArrowUp']    || !!k['KeyW'] || !!k['w'] || !!k['W'] || !!t.gas;
  input.brake = isDown(DOWN_ARROW)  || isDown(83) || isDown(115) || !!k['ArrowDown']  || !!k['KeyS'] || !!k['s'] || !!k['S'] || !!t.brake;
  input.left  = isDown(LEFT_ARROW)  || isDown(65) || isDown(97)  || !!k['ArrowLeft']  || !!k['KeyA'] || !!k['a'] || !!k['A'] || !!t.left;
  input.right = isDown(RIGHT_ARROW) || isDown(68) || isDown(100) || !!k['ArrowRight'] || !!k['KeyD'] || !!k['d'] || !!k['D'] || !!t.right;
}

/* ---------------- fixed-timestep physics ---------------- */

function stepPhysics(state, dt) {
  const STEP = CFG.PHYSICS.STEP;
  stepFixed(accumulator, dt, STEP, CFG.PHYSICS.MAX_STEPS, (sdt) => {
    if (state === 'playing') {
      car.applyControls({
        gas: input.gas, brake: input.brake,
        left: input.left, right: input.right,
        fuel: stats.fuel,
      }, sdt);
      if (stats.fuel > 0) {
        stats.fuel -= (input.gas ? CFG.FUEL.DRAIN_DRIVE : CFG.FUEL.DRAIN_IDLE) * sdt;
        stats.fuel = Math.max(0, stats.fuel);
        updateFuelWarnings();
      }
    }
    car.applySuspensionForces();
    Engine.update(engine, STEP);
    car.updateTelemetry(sdt);
    if (state === 'playing' && Game.state === 'playing') spawnDriveEffects(sdt);
    if (state === 'playing' && Game.state === 'playing') {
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
  const isAir = car.airborne();
  if (isAir) {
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
      triggerStunt('FRONT FLIP!', 500, 5, '#00e5ff');
    } else if (airAngle <= -Math.PI * 1.85) {
      airAngle += Math.PI * 2;
      triggerStunt('BACK FLIP!', 500, 5, '#ff9100');
    }
  } else {
    // Landed
    if (airTime >= 1.1) {
      const bonusScore = Math.floor(airTime * 150);
      const bonusCoins = Math.floor(airTime * 2);
      triggerStunt(`AIR TIME ${airTime.toFixed(1)}s!`, bonusScore, bonusCoins, '#ffd600');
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
          triggerStunt('WHEELIE! 🏆', 200, 2, '#ffd600');
          wheelieTimer = 0;
        }
      } else if (frontGrounded && !rearGrounded) {
        stoppieTimer += sdt;
        wheelieTimer = 0;
        if (stoppieTimer >= 0.85) {
          triggerStunt('STOPPIE! ⚡', 250, 3, '#00e5ff');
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

function triggerStunt(label, scorePts, coins, col = '#ffd600') {
  stats.stuntScore += scorePts;
  stats.score += scorePts;
  stats.coins += coins;
  if (coins > 0 && typeof Game.collectCoin === 'function') {
    for (let i = 0; i < coins; i++) Game.collectCoin();
  }
  if (Game.sound && typeof Game.sound.stunt === 'function') {
    Game.sound.stunt();
  }
  spawnSparkles(car.x, car.y - 20, 16);
  Game.toast(`★ ${label} +${scorePts} PTS ★`);
  stuntPopups.push({
    text: `${label} +${scorePts}`,
    x: car.x,
    y: car.y - 45,
    col: col,
    life: 55,
    maxLife: 55,
  });
}

function updateFuelWarnings() {
  if (stats.fuel <= 0 && fuelWarnState !== 2) {
    fuelWarnState = 2;
    Game.toast('⛽ OUT OF FUEL');
  } else if (stats.fuel > maxFuel() * 0.25 && fuelWarnState !== 0) {
    fuelWarnState = 0;
  } else if (stats.fuel <= maxFuel() * 0.25 && fuelWarnState !== 1) {
    fuelWarnState = 1;
    Game.toast('⚠ LOW FUEL');
  }
}


function gameOver(reason) {
  if (Game.state !== 'playing') return;
  const distance = Math.max(0, (car.x - car.spawnX) / 50);
  stats.distance = distance;
  stats.score = stats.coins * CFG.COLLECT.COIN_SCORE +
    Math.floor(distance / CFG.SCORE.DIST_DIV) * CFG.SCORE.DIST_DIV + stats.stuntScore;
  Game.gameOver(reason, {
    distance,
    coins: stats.coins,
    score: stats.score,
  });
}

/* ---------------- camera ---------------- */

let smoothedVx = 0;

function updateCamera(dt, alpha = 1) {
  const f = dt / 16.67;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const rawForwardSpeed = car.forwardSpeed();
  smoothedVx = lerp(smoothedVx, rawForwardSpeed, clamp(1 - Math.pow(0.85, f), 0, 1));
  const lookTime = 0.24;
  const look = clamp(smoothedVx * lookTime * 60 * CFG.CAMERA.LOOKAHEAD, -60, 120);
  const targetX = pose.x + look;
  const targetY = pose.y + CFG.CAMERA.Y_OFFSET;
  const followRateX = 1 - Math.pow(1 - CFG.CAMERA.FOLLOW_X, f);
  const followRateY = 1 - Math.pow(1 - CFG.CAMERA.FOLLOW_Y, f);
  cam.x = lerp(cam.x, targetX, clamp(followRateX, 0, 1));
  cam.y = lerp(cam.y, targetY, clamp(followRateY, 0, 1));

  const spd = Math.abs(smoothedVx);
  const topSpeed = (car.spec && car.spec.TOP_SPEED) || CFG.CAR.TOP_SPEED;
  const minZoom = CFG.CAMERA.MIN_ZOOM + (reducedMotion ? 0.04 : 0);
  const tz = map(spd, topSpeed * 0.35, topSpeed, CFG.CAMERA.MAX_ZOOM, minZoom, true);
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
  ctx.imageSmoothingEnabled = false;

  // Gentle idle bounce
  const t = (typeof millis === 'function' ? millis() : Date.now()) / 1000;
  const bounce = Math.sin(t * 2.0) * 3;
  const cx = W / 2;
  const cy = H / 2 + 10 + bounce;

  // Ground shadow
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, H - 20, 80, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fill();
  ctx.restore();

  // Draw vehicle based on type
  if (spec.id === 'monster' && monsterSprites && monsterSprites.naturalWidth > 0) {
    _drawGarageMonster(ctx, spec, cx, cy);
  } else if (spec.id === 'climber' && carSprites && carSprites.naturalWidth > 0) {
    _drawGarageClimber(ctx, spec, cx, cy);
  } else {
    _drawGarageVector(ctx, spec, cx, cy);
  }
}

function _drawGarageMonster(ctx, spec, cx, cy) {
  const skinId = (typeof Game !== 'undefined' && Game.selectedMonsterSkin) || 'orange';
  const art = MONSTER_ART[skinId] || MONSTER_ART.orange;

  // Scale to fit nicely in canvas
  const targetW = 260;
  const spriteNatW = art.body.w;
  const drawScale = targetW / spriteNatW;

  const bodyW = art.body.w * drawScale;
  const bodyH = art.body.h * drawScale;
  const wheelD = art.wheel.w * drawScale;

  // Position body
  const bodyX = cx - bodyW / 2;
  const bodyY = cy - bodyH / 2 - wheelD * 0.25;

  // Draw body
  ctx.drawImage(monsterSprites,
    art.body.x, art.body.y, art.body.w, art.body.h,
    bodyX, bodyY, bodyW, bodyH);

  // Draw wheels at exact axle hubs
  const rearWheelX = bodyX + (art.rearX - art.body.x) * drawScale;
  const frontWheelX = bodyX + (art.frontX - art.body.x) * drawScale;
  const wheelY = bodyY + (art.axleY - art.body.y) * drawScale;

  ctx.drawImage(monsterSprites,
    art.wheel.x, art.wheel.y, art.wheel.w, art.wheel.h,
    rearWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);
  ctx.drawImage(monsterSprites,
    art.wheel.x, art.wheel.y, art.wheel.w, art.wheel.h,
    frontWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);
}

function _drawGarageClimber(ctx, spec, cx, cy) {
  const body = CAR_ART.body;
  const wheel = CAR_ART.wheel;

  const targetW = 220;
  const drawScale = targetW / body.w;

  const bodyW = body.w * drawScale;
  const bodyH = body.h * drawScale;
  const wheelScale = spec.WHEEL_DRAW_SCALE || 1;
  const wheelD = wheel.w * drawScale * wheelScale;

  const bodyX = cx - bodyW / 2;
  const bodyY = cy - bodyH / 2 - wheelD * 0.15;

  // Axle positions
  const rearWheelX = bodyX + (CAR_ART.rearAxleX - body.x) * drawScale;
  const frontWheelX = bodyX + (CAR_ART.frontAxleX - body.x) * drawScale;
  const wheelY = bodyY + (CAR_ART.axleCenterY - body.y) * drawScale;

  // Clip out baked wheels so sprite body doesn't show duplicate wheels
  ctx.save();
  ctx.beginPath();
  ctx.rect(bodyX, bodyY, bodyW, bodyH);
  const tireR = CAR_ART.bakedWheelRadius * drawScale * wheelScale;
  for (const wx of [rearWheelX, frontWheelX]) {
    ctx.moveTo(wx + tireR, wheelY);
    ctx.arc(wx, wheelY, tireR, 0, Math.PI * 2);
  }
  ctx.clip('evenodd');
  ctx.drawImage(carSprites,
    body.x, body.y, body.w, body.h,
    bodyX, bodyY, bodyW, bodyH);
  ctx.restore();

  // Draw wheel sprites at axles
  ctx.drawImage(carSprites,
    wheel.x, wheel.y, wheel.w, wheel.h,
    rearWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);
  ctx.drawImage(carSprites,
    wheel.x, wheel.y, wheel.w, wheel.h,
    frontWheelX - wheelD / 2, wheelY - wheelD / 2, wheelD, wheelD);
}

function _drawGarageVector(ctx, spec, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);

  const scale = 2.2;
  ctx.scale(scale, scale);

  const W = spec.WIDTH || 80;
  const H = spec.HEIGHT || 24;
  const wheelR = spec.WHEEL_R || 14;
  const wheelX = spec.WHEEL_X || 38;
  const wheelY = (spec.WHEEL_Y || 31) - 10;

  if (spec.id === 'buggy') {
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
  const state = Game.state;

  if (state !== 'playing' && state !== 'crashing') {
    if (state === 'paused' || state === 'over') Game.sound.silenceEngine();
    render(state, state === 'paused' ? clamp(accumulator.value / CFG.PHYSICS.STEP, 0, 1) : 1, dt);
    if (state === 'garage') {
      updateGarageShowcaseCanvas();
    }
    return;
  }

  if (state === 'playing') readInput();
  runTime += dt / 1000;
  effectTime += dt / 1000;

  stepPhysics(Game.state, dt);
  const alpha = clamp(accumulator.value / CFG.PHYSICS.STEP, 0, 1);
  terrain.ensureAround(cam.x);
  updateCamera(dt, alpha);
  updateParticles(dt);

  if (state === 'playing' && Game.state === 'playing') {
    stats.distance = Math.max(0, (car.x - car.spawnX) / 50);
    stats.score = stats.coins * CFG.COLLECT.COIN_SCORE +
      Math.floor(stats.distance / CFG.SCORE.DIST_DIV) * CFG.SCORE.DIST_DIV + stats.stuntScore;
    const biome = terrain.biomeAt(car.x);
    if (biome.index !== lastBiomeIndex) {
      lastBiomeIndex = biome.index;
      Game.toast('ENTERING ' + biome.name);
    }
    const kmh = car.speedKmh();
    Game.updateHUD({
      distance: stats.distance,
      coins: stats.coins,
      score: stats.score,
      biome: biome.name,
      fuel: stats.fuel,
      fuelPercent: (stats.fuel / maxFuel()) * 100,
      speed: kmh,
      topSpeed: car.spec.TOP_SPEED * 60 / 50 * 3.6,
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
  const sx = shake ? random(-shake, shake) : 0;
  const sy = shake ? random(-shake, shake) : 0;
  translate(width / 2 + sx, height / 2 + sy);
  scale(cam.zoom);
  translate(-cam.x, -cam.y);

  drawTerrain();
  drawCollectibles();
  drawParticles();
  drawCar(alpha);
  drawStuntPopups(dt);
  pop();

  drawVignette();
}

function drawStuntPopups(dt) {
  if (!stuntPopups.length) return;
  const f = dt / 16.67;
  textAlign(CENTER, CENTER);
  textFont('Barlow Condensed, system-ui, sans-serif');
  textStyle(BOLD);
  for (let i = stuntPopups.length - 1; i >= 0; i--) {
    const sp = stuntPopups[i];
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
    if (sp.life <= 0) stuntPopups.splice(i, 1);
  }
}

function drawSky() {
  const palette = terrainPaletteAt(cam.x);
  const g = drawingContext.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, palette.skyTop.toString());
  g.addColorStop(0.34, lerpColor(palette.skyTop, palette.skyBottom, 0.28).toString());
  g.addColorStop(0.68, lerpColor(palette.skyTop, palette.skyBottom, 0.72).toString());
  g.addColorStop(1, palette.skyBottom.toString());
  drawingContext.fillStyle = g;
  drawingContext.fillRect(0, 0, width, height);

  const sunX = width * 0.78, sunY = height * 0.17;
  const rg = drawingContext.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  rg.addColorStop(0, 'rgba(255,246,205,0.95)');
  rg.addColorStop(0.22, 'rgba(255,231,150,0.5)');
  rg.addColorStop(1, 'rgba(255,231,150,0)');
  drawingContext.fillStyle = rg;
  drawingContext.fillRect(sunX - 200, sunY - 200, 400, 400);
  noStroke();
  fill(255, 249, 220);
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
  const far = lerpColor(palette.far, palette.skyBottom, 0.55);
  const mid = lerpColor(palette.far, palette.near, 0.45);
  const near = lerpColor(palette.near, palette.dirtDeep, 0.12);
  drawHillLayer(0.06, height * 0.62, 110, far, 1500, 3);
  drawHillLayer(0.12, height * 0.71, 80, mid, 980, 13);
  drawHillLayer(0.20, height * 0.81, 55, lerpColor(mid, near, 0.45), 660, 23);
  const haze = drawingContext.createLinearGradient(0, height * 0.42, 0, height * 0.84);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.48, palette.skyBottom.toString());
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  drawingContext.save();
  drawingContext.globalAlpha = 0.11;
  drawingContext.fillStyle = haze;
  drawingContext.fillRect(0, height * 0.42, width, height * 0.42);
  drawingContext.restore();
}

function terrainPaletteAt(x) {
  const biomes = CFG.TERRAIN.BIOMES;
  const keys = ['skyTop', 'skyBottom', 'dirt', 'dirtDeep', 'surface', 'surfaceEdge', 'far', 'near'];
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
  if (!terrainSpriteSheet || terrainSpriteSheet.naturalWidth < 1) return;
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

  // ---- 6. fallback surface band (only if sprite sheet not loaded) ----
  if (!terrainSpriteSheet || terrainSpriteSheet.naturalWidth < 1) {
    noStroke();
    fill(palette.surface);
    beginShape();
    for (let i = 0; i < count; i++) vertex(terrainPts[i].x, terrainPts[i].y);
    for (let i = count - 1; i >= 0; i--) vertex(terrainPts[i].x, terrainPts[i].y + 18);
    endShape(CLOSE);
  }

  // ---- 6b. streamed sprite crust on top ----
  drawGroundSprites(count, bottom);
}
/* ---------------- collectibles ---------------- */

function drawCollectibles() {
  const t = runTime;
  const sheetReady = pickupsImg && pickupsImg.naturalWidth > 0;
  const prevSmoothing = drawingContext.imageSmoothingEnabled;
  if (sheetReady) drawingContext.imageSmoothingEnabled = false;
  for (const b of terrain.activeCollectibles()) {
    const pl = b.plugin;
    const bob = Math.sin(t * 3 + pl.phase) * 4;
    const x = b.position.x, y = pl.baseY + bob;
    if (sheetReady && (pl.type === 'coin' || pl.type === 'fuel')) {
      if (pl.type === 'coin') {
        // Two-frame spin: wide star-front <-> thin edge, like a flipping coin.
        const spin = (Math.sin(t * 5 + pl.phase) + 1) / 2; // 0..1
        const crop = spin > 0.28 ? PICKUP_ART.coinFront : PICKUP_ART.coinEdge;
        const h = CFG.COLLECT.COIN_R * 2.9;
        const w = h * (crop.w / crop.h);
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
  Game.sound.scrub(load);

  if (input.gas && stats.fuel > 0 && speed > 1.2) {
    for (let i = 0; i < 2; i++) {
      const w = i === 0 ? car.wheelRear : car.wheelFront;
      if (car.isGrounded(w)) driveDust[i] += dt * (7 + slip * 0.4);
      if (driveDust[i] >= 1) {
        driveDust[i] -= 1;
        writeParticle('dust', w.position.x - dir * car.spec.WHEEL_R * 0.7, terrain.heightAt(w.position.x) - 3,
          -dir * random(0.6, 2.0) + car.chassis.velocity.x * 0.1, -random(0.3, 1.1), 0.02, random(20, 36), random(4, 8));
      }
    }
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
    } else {
      fill(255, 232, 130, 230 * k);
      circle(p.x, p.y, p.size * k + 1);
    }
  }
}

function drawVignette() {
  const ctx = drawingContext;
  const cx = width / 2, cy = height / 2;
  const g = ctx.createRadialGradient(
    cx, cy, Math.min(width, height) * 0.42,
    cx, cy, Math.max(width, height) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(4,8,18,0.38)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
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
    const muted = Game.sound.toggleMute();
    if (Game.state !== 'menu') Game.toast(muted ? 'SOUND OFF' : 'SOUND ON');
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
  resizeCanvas(windowWidth, windowHeight);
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

function drawWheel(w, alpha, spec) {
  const c = spec || (car && car.spec) || CFG.CAR;
  const r = c.WHEEL_R || CFG.CAR.WHEEL_R;
  const rimColor = c.rimColor || '#ceced4';
  const pose = interpolatedBodyPose(w, alpha);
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
  if (!car || (spec.id !== 'climber' && spec.id !== 'monster')) return;
  const pose = interpolatedBodyPose(car.chassis, alpha);
  const cos = Math.cos(pose.angle), sin = Math.sin(pose.angle);
  const wheels = [car.wheelRear, car.wheelFront];
  for (let i = 0; i < 2; i++) {
    const wheelPose = interpolatedBodyPose(wheels[i], alpha);
    const axleX = i === 0 ? -spec.WHEEL_X : spec.WHEEL_X;
    const ax = pose.x + axleX * cos - spec.WHEEL_Y * sin;
    const ay = pose.y + axleX * sin + spec.WHEEL_Y * cos;
    const dx = wheelPose.x - ax, dy = wheelPose.y - ay;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length, ny = dx / length;
    push();
    stroke(spec.id === 'monster' ? 190 : 225, spec.id === 'monster' ? 202 : 230, 220);
    strokeWeight(spec.id === 'monster' ? 4 : 2.5);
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

function drawCar(alpha = 1) {
  const spec = (car && car.spec) || CFG.CAR;
  const chassisPose = interpolatedBodyPose(car.chassis, alpha);

  // 1. Monster Truck with 9 Skins from assets/image.png
  if (spec.id === 'monster' && monsterSprites && monsterSprites.naturalWidth > 0) {
    const skinId = (typeof Game !== 'undefined' && Game.selectedMonsterSkin) || 'orange';
    const art = MONSTER_ART[skinId] || MONSTER_ART.orange;
    const spriteScale = (spec.WHEEL_X * 2) / (art.frontX - art.rearX);
    const bodyCenterX = (art.rearX + art.frontX) / 2;
    const bodyCenterY = art.body.y + art.body.h / 2;
    const bodyOffsetX = ((art.body.x + art.body.w / 2) - bodyCenterX) * spriteScale;
    const wheelCenterY = spec.WHEEL_Y - car.suspension.restLength;
    const bodyOffsetY = wheelCenterY - (art.axleY - bodyCenterY) * spriteScale;
    const smoothing = drawingContext.imageSmoothingEnabled;
    drawingContext.imageSmoothingEnabled = false;

    push();
    translate(chassisPose.x, chassisPose.y);
    rotate(chassisPose.angle);
    const bodyW = art.body.w * spriteScale;
    const bodyH = art.body.h * spriteScale;
    const bodyLeft = bodyOffsetX - bodyW / 2;
    const bodyTop = bodyOffsetY - bodyH / 2;

    drawingContext.drawImage(monsterSprites,
      art.body.x, art.body.y, art.body.w, art.body.h,
      bodyLeft, bodyTop, bodyW, bodyH);
    pop();

    drawSuspension(alpha);
    drawMonsterWheel(car.wheelRear, alpha, art.wheel, spec);
    drawMonsterWheel(car.wheelFront, alpha, art.wheel, spec);

    drawingContext.imageSmoothingEnabled = smoothing;
    return;
  }

  // 2. Classic Climber Sprite
  if (spec.id === 'climber' && spec.sprite && carSprites && carSprites.naturalWidth > 0) {
    const body = CAR_ART.body;
    const wheel = CAR_ART.wheel;
    const wheelScale = spec.WHEEL_DRAW_SCALE || 1;
    const spriteScale = (spec.WHEEL_X * 2) / (CAR_ART.frontAxleX - CAR_ART.rearAxleX);
    const bodyCenterX = (CAR_ART.rearAxleX + CAR_ART.frontAxleX) / 2;
    const bodyCenterY = body.y + body.h / 2;
    const bodyOffsetX = ((body.x + body.w / 2) - bodyCenterX) * spriteScale;
    const wheelCenterY = spec.WHEEL_Y - car.suspension.restLength;
    const bodyOffsetY = wheelCenterY - (CAR_ART.axleCenterY - bodyCenterY) * spriteScale;
    const smoothing = drawingContext.imageSmoothingEnabled;
    drawingContext.imageSmoothingEnabled = false;

    push();
    translate(chassisPose.x, chassisPose.y);
    rotate(chassisPose.angle);
    const bodyW = body.w * spriteScale;
    const bodyH = body.h * spriteScale;
    const bodyLeft = bodyOffsetX - bodyW / 2;
    const bodyTop = bodyOffsetY - bodyH / 2;
    const ctx = drawingContext;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bodyLeft, bodyTop, bodyW, bodyH);
    for (const axleX of [CAR_ART.rearAxleX, CAR_ART.frontAxleX]) {
      const tireX = bodyOffsetX + (axleX - bodyCenterX) * spriteScale;
      const tireY = bodyOffsetY + (CAR_ART.axleCenterY - bodyCenterY) * spriteScale;
      ctx.moveTo(tireX + CAR_ART.bakedWheelRadius * spriteScale * wheelScale, tireY);
      ctx.arc(tireX, tireY, CAR_ART.bakedWheelRadius * spriteScale * wheelScale, 0, TWO_PI);
    }
    ctx.clip('evenodd');
    ctx.drawImage(carSprites,
      body.x, body.y, body.w, body.h,
      bodyLeft, bodyTop, bodyW, bodyH);
    ctx.restore();
    pop();

    drawSuspension(alpha);
    drawSpriteWheel(car.wheelRear, alpha, wheel, spec);
    drawSpriteWheel(car.wheelFront, alpha, wheel, spec);
    drawingContext.imageSmoothingEnabled = smoothing;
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

  } else {
    // ---- Turbo Climber (Classic 4x4) ----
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
  drawWheel(car.wheelRear, alpha, spec);
  drawWheel(car.wheelFront, alpha, spec);
}

function drawSpriteWheel(body, alpha, crop, spec) {
  const pose = interpolatedBodyPose(body, alpha);
  const r = (spec && spec.WHEEL_R) || CFG.CAR.WHEEL_R;
  const diameter = r * 2 * (spec.WHEEL_DRAW_SCALE || 1);
  const smoothing = drawingContext.imageSmoothingEnabled;
  drawingContext.imageSmoothingEnabled = false;
  push();
  translate(pose.x, pose.y);
  rotate(pose.angle);
  drawingContext.drawImage(carSprites,
    crop.x, crop.y, crop.w, crop.h,
    -diameter / 2, -diameter / 2, diameter, diameter);
  pop();
  drawingContext.imageSmoothingEnabled = smoothing;
}

function drawMonsterWheel(body, alpha, crop, spec) {
  const pose = interpolatedBodyPose(body, alpha);
  const r = (spec && spec.WHEEL_R) || 35;
  const diameter = r * 2 * (spec.WHEEL_DRAW_SCALE || 1);
  const smoothing = drawingContext.imageSmoothingEnabled;
  drawingContext.imageSmoothingEnabled = false;
  push();
  translate(pose.x, pose.y);
  rotate(pose.angle);
  drawingContext.drawImage(monsterSprites,
    crop.x, crop.y, crop.w, crop.h,
    -diameter / 2, -diameter / 2, diameter, diameter);
  pop();
  drawingContext.imageSmoothingEnabled = smoothing;
}
