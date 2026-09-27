/* ============================================================
 * Multi-seed full-throttle validation: the car must cover
 * distance, hold near top speed, stay grounded and never flip
 * or crash across several terrain seeds (40s of driving each).
 * ============================================================ */
const fs = require('fs');
const path = require('path');
const Matter = require('matter-js');
global.Matter = Matter;

const code = ['config.js', 'terrain.js', 'car.js']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'))
  .join('\n');
const { CFG, Terrain, Car } = new Function(code + '\nreturn { CFG, Terrain, Car };')();

const STEP = 1000 / 60;
const na = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let fails = 0;

for (const seed of [777, 123, 555, 31337, 42]) {
  const engine = Matter.Engine.create({ gravity: { x: 0, y: CFG.WORLD.GRAVITY } });
  const terrain = new Terrain(engine, engine.world, seed);
  const car = new Car(engine, engine.world, terrain, 140, terrain.heightAt(140) - 70);
  terrain.ensureAround(0);
  const input = { gas: true, brake: false, left: false, right: false, fuel: 100 };

  let crashed = false, worstAngle = 0, maxV = 0, minClear = 999;
  for (let i = 0; i < 2400 && !crashed; i++) {
    terrain.ensureAround(car.x);
    car.applyControls(input);
     car.applySuspensionForces(STEP / 1000); Matter.Engine.update(engine, STEP);
     car.updateTelemetry(STEP / 1000);
    crashed = !!car.checkCrash(STEP / 1000);
    worstAngle = Math.max(worstAngle, Math.abs(na(car.angle)));
    maxV = Math.max(maxV, Math.abs(car.chassis.velocity.x));
    minClear = Math.min(minClear, terrain.heightAt(car.x) - car.y);
  }
  const ok = !crashed && worstAngle < 1.4 && (car.x - 140) > 4000 && minClear > 5;
  if (!ok) fails++;
  console.log((ok ? 'PASS' : 'FAIL') + ' seed=' + seed,
    'moved=' + Math.round(car.x - 140),
    'maxV=' + maxV.toFixed(1),
    'worstAngle=' + worstAngle.toFixed(2),
    'minClear=' + Math.round(minClear),
    'crashed=' + crashed);
}
process.exit(fails ? 1 : 0);

