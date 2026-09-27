/* ============================================================
 * Headless physics validation for Turbo Hills.
 * Loads the browser game modules (config/terrain/car) with
 * Matter.js from node_modules and simulates real gameplay:
 *   1. terrain purity / flat spawn / rebuild continuity
 *   2. driving: the car must accelerate and stay upright
 *   3. drop test: car must land and settle stably
 *   4. flip test: upside-down car must trigger crash detection
 *   5. pickups: chunks must spawn coins
 * ============================================================ */

const fs = require('fs');
const path = require('path');
const Matter = require('matter-js');
global.Matter = Matter; // game modules reference the global `Matter`

const code = ['config.js', 'terrain.js', 'car.js']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'))
  .join('\n');

let api;
try {
  api = new Function(code + '\nreturn { CFG, Terrain, Car, valueNoise };')();
} catch (e) {
  console.error('FAIL: could not load game modules');
  console.error(e);
  process.exit(1);
}

const { CFG, Terrain, Car } = api;
const Engine = Matter.Engine;
const STEP = 1000 / 60;
let failures = 0;

function check(name, cond, extra) {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  [' + extra + ']' : ''));
  if (!cond) failures++;
}

const na = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // normalise angle to [-PI, PI]

function makeWorld(seed) {
  const engine = Engine.create({ gravity: { x: 0, y: CFG.WORLD.GRAVITY } });
  const terrain = new Terrain(engine, engine.world, seed);
  return { engine, terrain };
}

/* ---- 1. terrain ---- */
{
  const { terrain } = makeWorld(12345);
  terrain.ensureAround(0);
  terrain.ensureAround(5000);

  check('heightAt is deterministic', terrain.heightAt(1234) === terrain.heightAt(1234));
  check('spawn zone is flat (within flat radius)',
    Math.abs(terrain.heightAt(0) - CFG.TERRAIN.BASE_Y) < 0.001 &&
    Math.abs(terrain.heightAt(140) - CFG.TERRAIN.BASE_Y) < 0.001);
  let hills = false;
  for (let x = 1000; x < 8000; x += 50) {
    if (Math.abs(terrain.heightAt(x) - CFG.TERRAIN.BASE_Y) > 30) { hills = true; break; }
  }
  check('hills rise beyond spawn zone', hills);

  const xs = [];
  for (let x = -500; x < 7000; x += 64) xs.push(x);
  const h1 = xs.map((x) => terrain.heightAt(x));
  terrain.clear();
  terrain.ensureAround(3000);
  const h2 = xs.map((x) => terrain.heightAt(x));
  check('heights identical after chunk rebuild', h1.every((v, i) => v === h2[i]));

  let steep = false;
  for (let x = 0; x < 8000; x += 32) {
    const d = Math.abs(terrain.heightAt(x + 32) - terrain.heightAt(x)) / 32;
    if (d > 2.8) { steep = true; break; } // > ~70 deg walls
  }
  check('no impassable walls in first 8000px', !steep);
}

/* ---- 2. driving ---- */
{
  const { engine, terrain } = makeWorld(777);
  const x0 = 140;
  const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 70);
  terrain.ensureAround(0);
  const input = { gas: true, brake: false, left: false, right: false, fuel: 100 };

  for (let i = 0; i < 900; i++) {          // 15 seconds of full throttle
    terrain.ensureAround(car.x);
    car.applyControls(input);
    car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
  }
  const dx = car.x - x0;
  check('car accelerates forward under throttle', dx > 400, 'moved ' + Math.floor(dx) + 'px');
  check('car stays upright while driving', Math.abs(na(car.angle)) < 1.0, 'angle ' + car.angle.toFixed(2));
  const clearance = terrain.heightAt(car.x) - car.y;
  check('car rides above the ground', clearance > 10 && clearance < 90, 'clearance ' + Math.floor(clearance));

  let crash = null;
  for (let i = 0; i < 120 && !crash; i++) {
    car.applyControls(input);
    car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
    crash = car.checkCrash(STEP / 1000);
  }
  check('no false crash during normal driving', crash === null);
}

/* ---- 3. reverse on flat ground (fresh world) ---- */
{
  const { engine, terrain } = makeWorld(4242);
  const x0 = 140;
  const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 70);
  terrain.ensureAround(0);
  const idle = { gas: false, brake: false, left: false, right: false, fuel: 100 };
  for (let i = 0; i < 90; i++) {           // settle on the ground
    car.applyControls(idle);
    car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
  }

  const rev = { gas: false, brake: true, left: false, right: false, fuel: 100 };
  let revCrash = false, worstAngle = 0;
  for (let i = 0; i < 500; i++) {
    terrain.ensureAround(car.x);
    car.applyControls(rev);
    car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
    worstAngle = Math.max(worstAngle, Math.abs(na(car.angle)));
    if (car.checkCrash(STEP / 1000)) revCrash = true;
  }
  check('car reverses backwards', car.x < x0 - 500,
    'moved ' + Math.round(car.x - x0) + 'px');
  check('reverse stays stable (no flip)', worstAngle < 1.0, 'worst angle ' + worstAngle.toFixed(2));
  check('reverse causes no crash', !revCrash);
}

/* ---- 3. drop test ---- */
{
  const { engine, terrain } = makeWorld(4242);
  const x0 = 140;
  const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 350);
  terrain.ensureAround(0);
  const idle = { gas: false, brake: false, left: false, right: false, fuel: 100 };
  let minTravel = Infinity;
  let maxTravel = 0;
  let maxDamper = 0;
  let wasGrounded = false;
  let impactApplied = false;

  for (let i = 0; i < 600; i++) {
    const preVy = car.chassis.velocity.y;
    car.applyControls(idle);
    car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
    const grounded = car.hasGroundContact();
    if (!wasGrounded && grounded && !impactApplied) {
      car.applySuspensionImpact(car.wheelRear, Math.max(0, Math.min(1, (preVy - 1.1) / 9)));
      impactApplied = true;
    }
    wasGrounded = grounded;
    minTravel = Math.min(minTravel, car.suspensionState.rear.travel, car.suspensionState.front.travel);
    maxTravel = Math.max(maxTravel, car.suspensionState.rear.travel, car.suspensionState.front.travel);
    maxDamper = Math.max(maxDamper, Math.abs(car.suspensionState.rear.damperVelocity), Math.abs(car.suspensionState.front.damperVelocity));
  }
  check('dropped car lands upright', Math.abs(na(car.angle)) < 0.6, 'angle ' + car.angle.toFixed(2));
  const vy = Math.abs(car.chassis.velocity.y);
  check('dropped car comes to rest', vy < 1.5, 'vy ' + vy.toFixed(2));
  check('drop compresses and rebounds through suspension', minTravel < car.suspension.restLength - 1 && maxTravel > car.suspension.restLength + 1 && maxDamper > 0.5 && Math.abs(car.suspensionState.rear.travel - car.suspension.restLength) < 3,
    'compression ' + (car.suspension.restLength - minTravel).toFixed(1) + ' extension ' + (maxTravel - car.suspension.restLength).toFixed(1) + ' damper ' + maxDamper.toFixed(1));
}

/* ---- 4. flip & roof collision detection ---- */
{
  for (const vId of ['climber', 'monster', 'buggy', 'moto']) {
    const { engine, terrain } = makeWorld(99);
    const x0 = 140;
    const spec = CFG.getVehicle ? CFG.getVehicle(vId) : CFG.VEHICLES.find((v) => v.id === vId);
    const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 75, spec);
    Matter.Body.setAngle(car.chassis, Math.PI);   // upside down
    terrain.ensureAround(0);

    let crashed = false;
    let minClearance = Infinity;
    for (let i = 0; i < 400 && !crashed; i++) {
      car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
      car.updateTelemetry(STEP / 1000);
      crashed = !!car.checkCrash(STEP / 1000);
      const groundY = terrain.heightAt(car.chassis.position.x);
      minClearance = Math.min(minClearance, groundY - car.chassis.position.y);
    }
    check(`upside-down ${vId} triggers crash after grace`, crashed);
    check(`upside-down ${vId} cabin prevents sinking into terrain`, minClearance >= (spec.ROOF_HEIGHT || 40) - 8, `clearance ${Math.round(minClearance)}px`);
  }

  // Verify mid-air full 360 flip does not falsely trigger crash
  const { engine, terrain } = makeWorld(777);
  const spec = CFG.getVehicle ? CFG.getVehicle('monster') : null;
  const car = new Car(engine, engine.world, terrain, 140, terrain.heightAt(140) - 250, spec);
  terrain.ensureAround(0);
  let airCrashed = false;
  for (let deg = 0; deg <= 360; deg += 15) {
    Matter.Body.setAngle(car.chassis, (deg * Math.PI) / 180);
    if (car.checkCrash(STEP / 1000)) { airCrashed = true; break; }
  }
  check('mid-air flip rotation produces no false crash', !airCrashed);
}

/* ---- 5. pickups spawn ---- */
{
  const { terrain } = makeWorld(31337);
  terrain.ensureAround(4000);
  const pickups = [...terrain.activeCollectibles()];
  const coins = pickups.filter((p) => p.label === 'coin').length;
  const fuel = pickups.filter((p) => p.label === 'fuel').length;
  check('chunks spawn coins', coins > 0, coins + ' coins');
  check('chunks spawn fuel cans', fuel > 0, fuel + ' fuel cans');
}

/* ---- 6. multi-vehicle drive tests ---- */
{
  for (const vId of ['monster', 'buggy', 'moto']) {
    const { engine, terrain } = makeWorld(777);
    const spec = CFG.getVehicle ? CFG.getVehicle(vId) : CFG.VEHICLES.find((v) => v.id === vId);
    const x0 = 140;
    const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 75, spec);
    terrain.ensureAround(0);
    const input = { gas: true, brake: false, left: false, right: false, fuel: 100 };
    let crashed = false;
    for (let i = 0; i < 400 && !crashed; i++) {
      terrain.ensureAround(car.x);
      car.applyControls(input);
      car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
     car.updateTelemetry(STEP / 1000);
      crashed = !!car.checkCrash(STEP / 1000);
    }
    const dx = car.x - x0;
    check(`vehicle ${vId} drives forward stably`, dx > 1000 && !crashed, `moved ${Math.round(dx)}px`);
  }

  for (const vId of ['climber', 'monster', 'buggy', 'moto']) {
    const { engine, terrain } = makeWorld(999);
    const x0 = 800;
    const car = new Car(engine, engine.world, terrain, x0, terrain.heightAt(x0) - 70, vId);
    terrain.ensureAround(x0);
    const rev = { gas: false, brake: true, left: false, right: false, fuel: 100 };
    for (let i = 0; i < 150; i++) {
      car.applyControls(rev);
      car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
      car.updateTelemetry(STEP / 1000);
    }
    const dx = car.x - x0;
    check(`vehicle ${vId} reverses stably`, dx < -300 && !car.dead, `moved ${Math.round(dx)}px`);
  }
}

{
  const { terrain } = makeWorld(8128);
  terrain.ensureAround(500);
  check('authored terrain begins after safe zone', Math.abs(terrain.heightAt(760) - CFG.TERRAIN.BASE_Y) > 2);
  const normal = terrain.normalAt(760);
  check('terrain normal is finite and normalized', Number.isFinite(normal.x) && Number.isFinite(normal.y) && Math.abs(Math.hypot(normal.x, normal.y) - 1) < 0.001);
  check('terrain curvature helper is finite', Number.isFinite(terrain.curvatureAt(760)));
}

{
  const { engine, terrain } = makeWorld(144);
  terrain.heightAt = () => CFG.TERRAIN.BASE_Y;
  terrain.ensureAround(0);
  const car = new Car(engine, engine.world, terrain, 140, CFG.TERRAIN.BASE_Y - 70);
  const gas = { gas: true, brake: false, left: false, right: false, fuel: 100 };
  const coast = { gas: false, brake: false, left: false, right: false, fuel: 100 };
  let sixtyTime = null;
  let oneSecondSpeed = 0;
  for (let i = 0; i < 300; i++) {
    car.applyControls(gas); car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP); car.updateTelemetry(STEP / 1000);
    if (i === 59) oneSecondSpeed = Math.abs(car.forwardSpeed());
    if (sixtyTime === null && car.speedKmh() >= 60) sixtyTime = (i + 1) / 60;
  }
  const poweredSpeed = Math.abs(car.forwardSpeed());
  for (let i = 0; i < 60; i++) { car.applyControls(coast); car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP); car.updateTelemetry(STEP / 1000); }
  check('flat throttle reaches 60 km/h in a stable launch window', sixtyTime !== null && sixtyTime >= 2.5 && sixtyTime <= 4.2 && oneSecondSpeed < CFG.CAR.TOP_SPEED * 0.9, '60kmh=' + (sixtyTime === null ? 'none' : sixtyTime.toFixed(2)));
  check('coast releases speed', Math.abs(car.forwardSpeed()) < poweredSpeed * 0.98);
}

{
  const { engine, terrain } = makeWorld(5150);
  const car = new Car(engine, engine.world, terrain, 140, terrain.heightAt(140) - 70, CFG.getVehicle('climber'));
  terrain.ensureAround(0);
  for (let i = 0; i < 90; i++) { car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP); car.updateTelemetry(STEP / 1000); }
  Matter.Body.setPosition(car.wheelFront, { x: car.wheelFront.position.x + 70, y: car.wheelFront.position.y - 55 });
  for (let i = 0; i < 90; i++) { car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP); car.updateTelemetry(STEP / 1000); }
  check('one-wheel contact stays finite', Number.isFinite(car.chassis.position.x) && Number.isFinite(car.suspensionState.front.travel));
  check('one-wheel contact preserves suspension telemetry', car.suspensionState.rear.travel >= 0 && car.suspensionState.front.travel >= 0);
}

for (const seed of [17, 2026]) {
  for (const spec of CFG.VEHICLES) {
    const { engine, terrain } = makeWorld(seed);
    const car = new Car(engine, engine.world, terrain, 140, terrain.heightAt(140) - (spec.WHEEL_R + 55), spec);
    const input = { gas: true, brake: false, left: false, right: false, fuel: 100 };
    let airborne = false;
    for (let i = 0; i < 600; i++) {
      terrain.ensureAround(car.x);
      car.applyControls(input);
      car.applySuspensionForces(STEP / 1000); Engine.update(engine, STEP);
      car.updateTelemetry(STEP / 1000);
      airborne = airborne || car.airborne();
    }
    check(`representative ${spec.id} seed ${seed} remains finite and passable`, car.x - 140 > 500 && Number.isFinite(car.chassis.angle), 'moved ' + Math.round(car.x - 140) + ' air=' + airborne);
  }
}

{
  // Ground weight shifting and wheelie mechanics
  for (const vId of ['climber', 'monster', 'buggy', 'moto']) {
    const { engine, terrain } = makeWorld(101);
    terrain.heightAt = () => CFG.TERRAIN.BASE_Y;
    terrain.ensureAround(0);
    const spec = CFG.getVehicle ? CFG.getVehicle(vId) : CFG.VEHICLES.find((v) => v.id === vId);
    const car = new Car(engine, engine.world, terrain, 140, CFG.TERRAIN.BASE_Y - 70, spec);
    const gas = { gas: true, brake: false, left: false, right: false, fuel: 100 };
    for (let i = 0; i < 140; i++) {
      car.applyControls(gas);
      car.applySuspensionForces(STEP / 1000);
      Engine.update(engine, STEP);
      car.updateTelemetry(STEP / 1000);
    }
    const neutralAngle = car.angle;
    const wheelieInput = { gas: true, brake: false, left: true, right: false, fuel: 100 };
    let wheeliePitched = false;
    for (let i = 0; i < 60; i++) {
      car.applyControls(wheelieInput);
      car.applySuspensionForces(STEP / 1000);
      Engine.update(engine, STEP);
      car.updateTelemetry(STEP / 1000);
      if (neutralAngle - car.angle > 0.08) wheeliePitched = true;
    }
    check(`${vId} weight shift left pitches backward for wheelie`, wheeliePitched && !car.dead, `neutral=${neutralAngle.toFixed(2)} current=${car.angle.toFixed(2)}`);
  }
}


const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const jsAll = ['game.js', 'sketch.js']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'))
  .join('\n');
const ids = new Set();
for (const m of jsAll.matchAll(/getElementById\(\s*['"]([\w-]+)['"]\s*\)/g)) ids.add(m[1]);
for (const m of jsAll.matchAll(/setText\(\s*['"]([\w-]+)['"]/g)) ids.add(m[1]);
let missing = 0;
for (const id of ids) {
  const ok = html.includes('id="' + id + '"');
  console.log((ok ? 'PASS  ' : 'FAIL  ') + 'DOM id present: ' + id);
  if (!ok) missing++;
}
if (missing) { console.log(missing + ' missing DOM id(s)'); process.exit(1); }

console.log('');
if (failures) {
  console.log(failures + ' test(s) FAILED');
  process.exit(1);
}
console.log('All tests passed.');
