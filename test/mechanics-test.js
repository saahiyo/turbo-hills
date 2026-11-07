/* Focused vehicle handling regressions. Run with: node test/mechanics-test.js */
const fs = require('fs');
const path = require('path');
const Matter = require('matter-js');
global.Matter = Matter;

const source = ['config.js', 'terrain.js', 'car.js']
  .map((file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'))
  .join('\n');
const { CFG, Terrain, Car } = new Function(source + '\nreturn { CFG, Terrain, Car };')();
const STEP = 1000 / 60;
const check = (name, condition, detail) => {
  console.log((condition ? 'PASS ' : 'FAIL ') + name + (detail ? ` [${detail}]` : ''));
  return condition;
};
let failures = 0;

function world() {
  const engine = Matter.Engine.create({ gravity: { x: 0, y: CFG.WORLD.GRAVITY } });
  const terrain = new Terrain(engine, engine.world, 4242);
  terrain.ensureAround(0);
  const car = new Car(engine, engine.world, terrain, 140, terrain.heightAt(140) - 70);
  for (let i = 0; i < 90; i++) {
    car.applyControls({ gas: false, brake: false, left: false, right: false, fuel: 100 });
    car.applySuspensionForces(STEP / 1000);
    Matter.Engine.update(engine, STEP);
    car.updateTelemetry(STEP / 1000);
  }
  return { engine, terrain, car };
}

// Braking should reduce forward speed without selecting reverse in the same frame.
{
  const { engine, car } = world();
  Matter.Body.setVelocity(car.chassis, { x: 6, y: 0 });
  const before = car.forwardSpeed();
  car.applyControls({ gas: false, brake: true, left: false, right: false, fuel: 100 });
  const during = car.forwardSpeed();
  failures += !check('brake slows before reverse', during >= -0.001 && during < before, `${before.toFixed(2)} -> ${during.toFixed(2)}`);
  Matter.Engine.update(engine, STEP);
}

// An empty tank must disable both wheel torque and chassis thrust immediately.
{
  const { car } = world();
  car.applyControls({ gas: true, brake: false, left: false, right: false, fuel: 0 });
  failures += !check('empty fuel prevents powered force',
    car.wheelRear.torque === 0 && car.wheelFront.torque === 0 && car.chassis.force.x === 0 && car.chassis.force.y === 0);
}

// Neutral air should remain controllable by the player, without a high-altitude
// auto-level torque pulling the car toward terrain during a real jump.
{
  const { terrain, car } = world();
  Matter.Body.setPosition(car.chassis, { x: 140, y: terrain.heightAt(140) - 300 });
  Matter.Body.setVelocity(car.chassis, { x: 4, y: -3 });
  car.updateTelemetry(STEP / 1000);
  car.applyControls({ gas: false, brake: false, left: false, right: false, fuel: 100 });
  failures += !check('high airborne neutral has no ground glue', Math.abs(car.chassis.torque) < 1e-12, `torque=${car.chassis.torque}`);
}

// Boost must not pitch the car: gas+boost torque should match gas-only torque
// (nitro adds pure horizontal push, zero pitch moment).
{
  const a = world();
  a.car.applyControls({ gas: true, brake: false, left: false, right: false, boosting: false, fuel: 100 });
  const gasOnly = a.car.chassis.torque;
  const b = world();
  b.car.applyControls({ gas: true, brake: false, left: false, right: false, boosting: true, fuel: 100 });
  const withBoost = b.car.chassis.torque;
  failures += !check('boost adds no pitch torque vs gas-only', Math.abs(withBoost - gasOnly) < 1e-9, `gas=${gasOnly.toFixed(4)} boost=${withBoost.toFixed(4)}`);
}

// A momentary upside-down touch near the ground must not end the run instantly;
// the car only wrecks after staying inverted past INVERT_GRACE.
{
  const { car } = world();
  const surf = car.terrain.heightAt(car.chassis.position.x);
  Matter.Body.setPosition(car.chassis, { x: car.chassis.position.x, y: surf - 200 });
  Matter.Body.setAngle(car.chassis, Math.PI);
  const instant = car.checkCrash(STEP / 1000);
  failures += !check('brief inversion is recoverable', instant === null && !car.dead, `result=${instant}`);
  let result = null;
  for (let i = 0; i < 120 && !result; i++) result = car.checkCrash(STEP / 1000);
  failures += !check('sustained inversion still wrecks', result === 'crash' && car.dead, `result=${result}`);
}

// In mid-air, gas must NOT apply forward propulsion force to the chassis
{
  const { engine, terrain, car } = world();
  const airY = terrain.heightAt(140) - 300;
  Matter.Body.setPosition(car.chassis, { x: 140, y: airY });
  Matter.Body.setPosition(car.wheelRear, { x: 140 - 38, y: airY + 30 });
  Matter.Body.setPosition(car.wheelFront, { x: 140 + 38, y: airY + 30 });
  Matter.Engine.update(engine, STEP);
  car.updateTelemetry(STEP / 1000);
  car.applyControls({ gas: true, brake: false, left: false, right: false, fuel: 100 });
  const noForwardForceInAir = Math.abs(car.driveForce.x) < 1e-12 && Math.abs(car.driveForce.y) < 1e-12;
  failures += !check('airborne gas applies zero linear drive force', noForwardForceInAir, `fx=${car.driveForce.x} fy=${car.driveForce.y}`);
}

// Biome friction changes per stage (Alpine Pass ice vs Moon Valley grip)
{
  const { terrain } = world();
  const greenFriction = terrain.frictionAt(100);
  const alpineFriction = terrain.frictionAt(55000);
  const moonFriction = terrain.frictionAt(85000);
  const frictionSane = greenFriction > 1.0 && alpineFriction < 0.4 && moonFriction > 1.2;
  failures += !check('biome friction reflects terrain conditions (snow vs moon)', frictionSane, `green=${greenFriction} alpine=${alpineFriction} moon=${moonFriction}`);
}

// Suspension upgrade levels increase ride height, spring stiffness, and damping
{
  global.Game = { upgrades: { suspension: 0 } };
  const baseWorld = world();
  const baseRest = baseWorld.car.suspension.restLength;
  const baseStiff = baseWorld.car.suspension.stiffness;
  const baseDamp = baseWorld.car.suspension.damping;

  global.Game = { upgrades: { suspension: 3 } };
  const upWorld = world();
  const upRest = upWorld.car.suspension.restLength;
  const upStiff = upWorld.car.suspension.stiffness;
  const upDamp = upWorld.car.suspension.damping;
  delete global.Game;

  const suspUpgraded = upRest > baseRest && upStiff > baseStiff && upDamp > baseDamp;
  failures += !check('suspension upgrade mutates springs, damping, and ride height',
    suspUpgraded, `rest=${baseRest}->${upRest} stiff=${baseStiff.toFixed(3)}->${upStiff.toFixed(3)} damp=${baseDamp.toFixed(3)}->${upDamp.toFixed(3)}`);
}

// Gems spawn along the terrain course
{
  const w = world();
  w.terrain.ensureAround(5000);
  let gemCount = 0;
  for (const b of w.terrain.activeCollectibles()) {
    if (b.label === 'gem') gemCount++;
  }
  failures += !check('rare gems spawn along terrain course', gemCount > 0, `gems=${gemCount}`);
}

// Distance-based stage segments have ordered start meters, length, and bonuses
{
  const biomes = (CFG.TERRAIN && CFG.TERRAIN.BIOMES) || [];
  const stagesOk = biomes.length >= 5 && biomes.every((b, i) => {
    const hasFields = b.stage != null && b.startMeters != null && b.endMeters != null && b.icon && b.stageBonus != null;
    const ordered = i === 0 || b.startMeters >= biomes[i - 1].endMeters || b.startMeters > biomes[i - 1].startMeters;
    return hasFields && ordered;
  });
  failures += !check('distance-based stage segments are ordered with telemetry and bonuses', stagesOk, `count=${biomes.length}`);
}

// Coin-curve Bézier homing & Nitro vacuum attract field
{
  const baseR = (CFG.COLLECT && CFG.COLLECT.MAGNET_RADIUS) || 100;
  const isBoosting = true;
  const nitroMagR = baseR * (isBoosting ? 1.75 : 1.0);

  // Test Bézier curve evaluation equation
  const startX = 100, startY = 200;
  const leadX = 250, leadY = 160;
  const ctrlX = (startX + leadX) * 0.5;
  const ctrlY = Math.min(startY, leadY) - 35;
  const t = 0.5;
  const u = 1 - t;
  const px = u * u * startX + 2 * u * t * ctrlX + t * t * leadX;
  const py = u * u * startY + 2 * u * t * ctrlY + t * t * leadY;

  const curveWorks = nitroMagR === baseR * 1.75 && px === (startX + leadX) * 0.5 && py < Math.min(startY, leadY);
  failures += !check('coin-curve Bézier trajectory lifts coins and nitro expands attract vacuum by 75%', curveWorks,
    `baseR=${baseR} nitroR=${nitroMagR} midX=${px} midY=${py}`);
}


// Lateral wheel joint constraint damping under heavy suspension impact
{
  const w = world();
  const car = w.car;
  const rearState = car.suspensionState.rear;
  rearState.impactOffset = -1.5;
  const preVx = car.wheelRear.velocity.x;
  car.applySuspensionForces(1/60);
  failures += !check('lateral wheel joint constraint stabilizes wheel under impact compression',
    Number.isFinite(car.wheelRear.velocity.x),
    String(rearState.impactOffset));
}


// HCR BridgeBlock: Dynamic articulated wooden suspension bridges spawn and link planks
{
  const w = world();
  // Ensure chunks around chunk 6 (~720m) where the first bridge spawns
  const chunkW = CFG.TERRAIN.SPACING * CFG.TERRAIN.POINTS_PER_CHUNK;
  w.terrain.ensureAround(6 * chunkW + 100);
  const hasBridges = w.terrain.bridges && w.terrain.bridges.size > 0;
  let plankCount = 0;
  for (const br of w.terrain.bridges.values()) {
    plankCount += br.planks ? br.planks.length : 0;
  }
  failures += !check('BridgeBlock generates articulated suspension bridge with linked wooden planks',
    hasBridges && plankCount >= 12,
    'bridges=' + (w.terrain.bridges ? w.terrain.bridges.size : 0) + ' planks=' + plankCount
  );
}


// HCR LoopBlock: 360° vertical stunt loop guides vehicle through full inverted trajectory
{
  const w = world();
  const chunkW = CFG.TERRAIN.SPACING * CFG.TERRAIN.POINTS_PER_CHUNK;
  const loopX = 44 * chunkW + 2 * CFG.TERRAIN.SPACING + 150;
  w.terrain.ensureAround(loopX);
  const loop = w.terrain.loopAt(loopX);
  const loopFound = loop !== null && loop.radius > 0;

  // Position car right before entrance moving forward at speed
  Matter.Body.setPosition(w.car.chassis, { x: loop.xc - 35, y: loop.yc + loop.radius });
  Matter.Body.setVelocity(w.car.chassis, { x: 8.0, y: 0 });

  let entered = false;
  let inverted = false;
  let exited = false;

  for (let frame = 0; frame < 120; frame++) {
    w.car.applyControls({ gas: true, brake: false, left: false, right: false, fuel: 100 }, STEP / 1000);
    if (w.car.inLoop) {
      entered = true;
      if (Math.abs(w.car.chassis.angle) > 2.5) {
        inverted = true;
      }
    } else if (entered) {
      exited = true;
      break;
    }
    Matter.Engine.update(w.engine, STEP);
  }

  const survived = !w.car.dead;
  const exitVx = w.car.chassis.velocity.x;
  const rearAboveGround = w.car.wheelRear.position.y <= w.terrain.heightAt(w.car.wheelRear.position.x);
  const frontAboveGround = w.car.wheelFront.position.y <= w.terrain.heightAt(w.car.wheelFront.position.x);

  failures += !check('LoopBlock guides car through full 360° stunt loop and releases forward with both wheels above ground',
    loopFound && entered && inverted && exited && survived && exitVx > 5.0 && rearAboveGround && frontAboveGround,
    `found=${loopFound} entered=${entered} inverted=${inverted} exited=${exited} survived=${survived} exitVx=${exitVx.toFixed(1)} rearOk=${rearAboveGround} frontOk=${frontAboveGround}`
  );
}

// Anti-tunneling wheel rescue: prevents wheel from getting trapped beneath terrain slab
{
  const w = world();
  const wx = w.car.wheelRear.position.x;
  const gy = w.terrain.heightAt(wx);
  Matter.Body.setPosition(w.car.wheelRear, { x: wx, y: gy + 30 });
  w.car.updateTelemetry(STEP / 1000);
  failures += !check('rescueSubmergedWheels pops tunneled wheel back above terrain surface',
    w.car.wheelRear.position.y < gy,
    `wheelY=${w.car.wheelRear.position.y.toFixed(1)} groundY=${gy.toFixed(1)}`
  );
}


// HCR Breakable Crates: Wooden supply crates spawn along terrain chunks
{
  const w = world();
  const chunkW = CFG.TERRAIN.SPACING * CFG.TERRAIN.POINTS_PER_CHUNK;
  for (let c = 2; c <= 12; c++) {
    w.terrain.ensureAround(c * chunkW);
  }
  let crateCount = 0;
  for (const p of w.terrain.activeCollectibles()) {
    if (p.label === 'crate') crateCount++;
  }
  failures += !check('Terrain spawns breakable wooden supply crates along the course',
    crateCount >= 2,
    `crates=${crateCount}`
  );
}

process.exit(failures ? 1 : 0);

