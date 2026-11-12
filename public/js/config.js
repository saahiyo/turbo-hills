// Shared Matter.js alias. Defined in the first script loaded so terrain.js and
// car.js do not depend on each other's load order.
const M = (typeof Matter !== 'undefined') ? Matter : undefined;

const CFG = {
  WORLD: {
    GRAVITY: 1.30,
    PX_PER_M: 50, // world scale: 50px = 1m (distance readout, km/h, fuel ramp)
  },
  TERRAIN: {
    // A 64px collision cadence keeps fuel/coin chunk timing stable while the
    // wider wavelengths below make each contact point part of one smooth hill.
    SPACING: 64,
    POINTS_PER_CHUNK: 10,
    BASE_Y: 520,
    FLAT_RADIUS: 520,
    THICKNESS: 110,
    FRICTION: 1.05,
    STATIC_FRICTION: 1.4,
    GROW_START: 520,
    GROW_END: 9000,
    DIFFICULTY_START: 1200,
    DIFFICULTY_END: 52000,
    MIN_HILL_SCALE: 0.82,
    MAX_HILL_SCALE: 1.45,
    AUTHORED_START: 660,
    AUTHORED_SPACING: 760,
    BIOME_BLEND: 9000,
    BIOMES: [
      {
        stage: 1,
        name: 'GREEN HILLS', icon: '🌲',
        start: 0, startMeters: 0, endMeters: 440,
        stageBonus: 0,
        gravity: 1.30,
        friction: 1.05, staticFriction: 1.4,
        coinMultiplier: 1.0,
        skyTop: '#5b93c9', skyBottom: '#f4ead0',
        dirt: '#8a5a33', dirtDeep: '#4e3421', surface: '#3f9e4d', surfaceEdge: '#b5e61d', surfaceDeep: '#1d6b31',
        far: '#789c9a', near: '#4f8060',
      },
      {
        stage: 2,
        name: 'RED CANYON', icon: '🏜️',
        start: 22000, startMeters: 440, endMeters: 1000,
        stageBonus: 30,
        gravity: 1.30,
        friction: 0.82, staticFriction: 1.10,
        coinMultiplier: 1.25,
        skyTop: '#dc8550', skyBottom: '#f6d6a2',
        dirt: '#87513a', dirtDeep: '#5d392e', surface: '#c77a45', surfaceEdge: '#f2b867', surfaceDeep: '#93491f',
        far: '#c99873', near: '#9e704d',
      },
      {
        stage: 3,
        name: 'ALPINE PASS', icon: '❄️',
        start: 50000, startMeters: 1000, endMeters: 1600,
        stageBonus: 50,
        gravity: 1.15,
        friction: 0.32, staticFriction: 0.45,
        coinMultiplier: 1.5,
        skyTop: '#49678f', skyBottom: '#c7e3ef',
        dirt: '#566879', dirtDeep: '#3a4958', surface: '#859eaa', surfaceEdge: '#b7d9e3', surfaceDeep: '#4d6572',
        far: '#8097ad', near: '#617988',
      },
      {
        stage: 4,
        name: 'MOON VALLEY', icon: '🌙',
        start: 80000, startMeters: 1600, endMeters: 2500,
        stageBonus: 75,
        gravity: 0.46,
        friction: 1.25, staticFriction: 1.65,
        coinMultiplier: 1.95,
        skyTop: '#060814', skyBottom: '#181b2d',
        dirt: '#3a3d4d', dirtDeep: '#232533', surface: '#83889b', surfaceEdge: '#c0c5d6', surfaceDeep: '#52576b',
        far: '#222538', near: '#32364c',
      },
      {
        stage: 5,
        name: 'VOLCANIC RIDGE', icon: '🌋',
        start: 125000, startMeters: 2500, endMeters: 4000,
        stageBonus: 100,
        gravity: 1.55,
        friction: 1.35, staticFriction: 1.80,
        coinMultiplier: 2.5,
        skyTop: '#2b090a', skyBottom: '#7f1d1d',
        dirt: '#3b1812', dirtDeep: '#1f0d0a', surface: '#ea580c', surfaceEdge: '#fb923c', surfaceDeep: '#9a3412',
        far: '#451a1a', near: '#6b2020',
      },
    ],
  },
  VEHICLES: [
    {
      id: 'climber',
      name: 'Starter Car',
      tagline: 'The original orange starter car with balanced, all-round handling',
      icon: '🚗',
      cost: 0,
      WIDTH: 104,
      HEIGHT: 24,
      WHEEL_R: 19,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 38,
      WHEEL_Y: 30,
      WHEEL_AXLE_STIFFNESS: 0.00015,
      WHEEL_AXLE_DAMPING: 0.004,
      WHEEL_AXLE_MAX_FORCE: 0.002,
      CHASSIS_DENSITY: 0.0023,
      WHEEL_DENSITY: 0.0016,
      TIRE_RESTITUTION: 0.06,
      CHASSIS_RESTITUTION: 0.04,
      ENGINE_TORQUE: 0.036,
      REVERSE_TORQUE: 0.042,
      AIR_TORQUE: 0.15,
      GROUND_TORQUE: 0.315,
      AIR_LEVEL_ASSIST: 0.02,
      PITCH_COMP: 0,
      LEVEL_ASSIST: 0.095,
      TOP_SPEED: 17.5,
      AIR_DRAG: 0.0015,
      FORWARD_FORCE: 0.0036,
      REVERSE_FORCE: -0.0029,
      TIRE_FRICTION: 1.45,
      TIRE_STATIC_FRICTION: 1.80,
      SUSPENSION: { restLength: 12, minLength: 8, maxLength: 16, stiffness: 0.31, damping: 0.18 },
      THROTTLE_ATTACK: 0.080,
      THROTTLE_RELEASE: 0.055,
      BRAKE_ATTACK: 0.065,
      HEAD: { x: 2, y: -30 },
      CABIN: { w: 46, h: 26, x: -6, y: -24 },
      ROOF_HEIGHT: 40,
      HEAD_GRACE: 0.60,
      ROLL_ANGLE: 2.20,
      ROLL_GRACE: 1.5,
      color: '#ff9100',
      roofColor: '#ffb020',
      rimColor: '#ced4e0',
      sprite: true,
      stats: { speed: 70, climb: 85, balance: 75 },
    },
    {
      id: 'hillclimber',
      name: 'Hill Climber',
      tagline: 'Compact classic hill car with low weight, quick pickup, and a planted two-wheel setup',
      icon: '🚗',
      cost: 400,
      WIDTH: 94,
      HEIGHT: 22,
      WHEEL_R: 17,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 34,
      WHEEL_Y: 28,
      CHASSIS_DENSITY: 0.0020,
      WHEEL_DENSITY: 0.0015,
      TIRE_RESTITUTION: 0.08,
      CHASSIS_RESTITUTION: 0.025,
      ENGINE_TORQUE: 0.028,
      REVERSE_TORQUE: 0.025,
      AIR_TORQUE: 0.12,
      GROUND_TORQUE: 0.266,
      AIR_LEVEL_ASSIST: 0.018,
      PITCH_COMP: 0,
      LEVEL_ASSIST: 0.08,
      TOP_SPEED: 16.5,
      AIR_DRAG: 0.0015,
      FORWARD_FORCE: 0.0024,
      REVERSE_FORCE: -0.0019,
      TIRE_FRICTION: 1.52,
      TIRE_STATIC_FRICTION: 1.92,
      SUSPENSION: { restLength: 10, minLength: 2, maxLength: 18, stiffness: 0.30, damping: 0.14 },
      THROTTLE_ATTACK: 0.070,
      THROTTLE_RELEASE: 0.060,
      BRAKE_ATTACK: 0.065,
      HEAD: { x: 0, y: -27 },
      CABIN: { w: 39, h: 22, x: -4, y: -21 },
      ROOF_HEIGHT: 35,
      HEAD_GRACE: 0.60,
      ROLL_ANGLE: 2.25,
      ROLL_GRACE: 1.5,
      color: '#e26424',
      roofColor: '#f08a32',
      rimColor: '#ded8c8',
      sprite: false,
      stats: { speed: 68, climb: 79, balance: 88 },
    },
    {
      id: 'monster',
      name: 'Monster Crusher',
      tagline: 'Giant 30px bouncy tires & massive torque',
      icon: '🛻',
      cost: 250,
      WIDTH: 100,
      HEIGHT: 24,
      WHEEL_R: 30,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 50,
      WHEEL_Y: 32,
      CHASSIS_DENSITY: 0.0025,
      WHEEL_DENSITY: 0.0017,
      TIRE_RESTITUTION: 0.22,
      CHASSIS_RESTITUTION: 0.05,
      ENGINE_TORQUE: 0.095,
      REVERSE_TORQUE: 0.086,
      AIR_TORQUE: 0.12,
      GROUND_TORQUE: 0.36,
      AIR_LEVEL_ASSIST: 0.015,
      PITCH_COMP: 0,
      LEVEL_ASSIST: 0.05,
      TOP_SPEED: 18.5,
      AIR_DRAG: 0.0015,
      FORWARD_FORCE: 0.0077,
      REVERSE_FORCE: -0.006,
      TIRE_FRICTION: 1.50,
      TIRE_STATIC_FRICTION: 1.90,
      SUSPENSION: { restLength: 13, minLength: 3, maxLength: 25, stiffness: 0.25, damping: 0.110 },
      THROTTLE_ATTACK: 0.075,
      THROTTLE_RELEASE: 0.055,
      BRAKE_ATTACK: 0.070,
      HEAD: { x: 3, y: -35 },
      CABIN: { w: 62, h: 30, x: -2, y: -25 },
      ROOF_HEIGHT: 42,
      HEAD_GRACE: 0.65,
      ROLL_ANGLE: 2.20,
      ROLL_GRACE: 1.5,
      color: '#2979ff',
      roofColor: '#00b0ff',
      rimColor: '#ffd600',
      sprite: true,
      stats: { speed: 84, climb: 99, balance: 89 },
    },
    {
      id: 'buggy',
      name: 'Dune Buggy',
      tagline: 'Sand rail tube-chassis speed demon with high air agility',
      icon: '🏎️',
      cost: 500,
      WIDTH: 98,
      HEIGHT: 22,
      WHEEL_R: 19,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 40,
      WHEEL_Y: 28,
      CHASSIS_DENSITY: 0.0021,
      WHEEL_DENSITY: 0.0015,
      TIRE_RESTITUTION: 0.15,
      CHASSIS_RESTITUTION: 0.04,
      ENGINE_TORQUE: 0.034,
      REVERSE_TORQUE: 0.03,
      AIR_TORQUE: 0.18,
      GROUND_TORQUE: 0.336,
      AIR_LEVEL_ASSIST: 0.020,
      PITCH_COMP: 0,
      LEVEL_ASSIST: 0.065,
      TOP_SPEED: 20.0,
      AIR_DRAG: 0.0015,
      FORWARD_FORCE: 0.0027,
      REVERSE_FORCE: -0.0021,
      TIRE_FRICTION: 1.42,
      TIRE_STATIC_FRICTION: 1.78,
      SUSPENSION: { restLength: 12, minLength: 3, maxLength: 22, stiffness: 0.27, damping: 0.115 },
      THROTTLE_ATTACK: 0.070,
      THROTTLE_RELEASE: 0.050,
      BRAKE_ATTACK: 0.055,
      HEAD: { x: -2, y: -26 },
      CABIN: { w: 42, h: 22, x: -4, y: -20 },
      ROOF_HEIGHT: 35,
      HEAD_GRACE: 0.58,
      ROLL_ANGLE: 2.20,
      ROLL_GRACE: 1.5,
      color: '#c2b280',
      roofColor: '#d6c89c',
      rimColor: '#e0d8c3',
      sprite: true,
      stats: { speed: 95, climb: 82, balance: 80 },
    },
    {
      id: 'moto',
      name: 'Motocross Pro',
      tagline: 'Ultra agile 2-wheeler for insane flips',
      icon: '🏍️',
      cost: 750,
      WIDTH: 76,
      HEIGHT: 18,
      WHEEL_R: 18,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 32,
      WHEEL_Y: 26,
      CHASSIS_DENSITY: 0.0019,
      WHEEL_DENSITY: 0.0014,
      TIRE_RESTITUTION: 0.16,
      CHASSIS_RESTITUTION: 0.04,
      ENGINE_TORQUE: 0.022,
      REVERSE_TORQUE: 0.019,
      AIR_TORQUE: 0.22,
      GROUND_TORQUE: 0.294,
      AIR_LEVEL_ASSIST: 0.016,
      PITCH_COMP: 0,
      LEVEL_ASSIST: 0.06,
      TOP_SPEED: 19.0,
      AIR_DRAG: 0.0008,
      FORWARD_FORCE: 0.0019,
      REVERSE_FORCE: -0.0013,
      TIRE_FRICTION: 1.40,
      TIRE_STATIC_FRICTION: 1.75,
      SUSPENSION: { restLength: 11, minLength: 3, maxLength: 20, stiffness: 0.28, damping: 0.115 },
      THROTTLE_ATTACK: 0.070,
      THROTTLE_RELEASE: 0.050,
      BRAKE_ATTACK: 0.055,
      HEAD: { x: -4, y: -28 },
      CABIN: { w: 26, h: 18, x: 0, y: -16 },
      ROOF_HEIGHT: 28,
      HEAD_GRACE: 0.55,
      ROLL_ANGLE: 2.20,
      ROLL_GRACE: 1.4,
      color: '#d32f2f',
      roofColor: '#ef5350',
      rimColor: '#e0e0e0',
      sprite: true,
      stats: { speed: 85, climb: 82, balance: 95 },
    },
  ],
  MONSTER_SKINS: [
    { id: 'orange', name: 'Blaze Orange', color: '#ff6d00', icon: '🟠', row: 0, col: 0, cost: 0, currency: 'coin' },
    { id: 'red', name: 'Crimson Fury', color: '#ff1744', icon: '🔴', row: 0, col: 1, cost: 0, currency: 'coin' },
    { id: 'blue', name: 'Lightning Blue', color: '#2979ff', icon: '🔵', row: 0, col: 2, cost: 0, currency: 'coin' },
    { id: 'green', name: 'Venom Green', color: '#00e676', icon: '🟢', row: 1, col: 0, cost: 3, currency: 'gem' },
    { id: 'gold', name: 'Golden Tiger', color: '#ffd600', icon: '🟡', row: 1, col: 1, cost: 5, currency: 'gem' },
    { id: 'black', name: 'Shadow Stealth', color: '#212121', icon: '⚫', row: 1, col: 2, cost: 8, currency: 'gem' },
    { id: 'white', name: 'Arctic Phantom', color: '#eceff1', icon: '⚪', row: 2, col: 0, cost: 10, currency: 'gem' },
    { id: 'purple', name: 'Purple Nitro', color: '#aa00ff', icon: '🟣', row: 2, col: 1, cost: 12, currency: 'gem' },
    { id: 'cyan', name: 'Cyber Cyan', color: '#00e5ff', icon: '🩵', row: 2, col: 2, cost: 15, currency: 'gem' },
  ],
  getMonsterSkin(id) {
    const s = this.MONSTER_SKINS.find((item) => item.id === id);
    return s || this.MONSTER_SKINS[0];
  },
  getVehicle(id) {
    const v = this.VEHICLES.find((item) => item.id === id);
    return v || this.VEHICLES[0];
  },
  CAR: {
    WIDTH: 104,
    HEIGHT: 24,
    WHEEL_R: 14,
    WHEEL_DRAW_SCALE: 1.25,
    WHEEL_X: 38,
    WHEEL_Y: 31,
    // Wheel-joint axle guide: spring-damper on the suspension arm's swing
    // angle, resolved along the wheel's axle (perpendicular to that arm).
    // Tuned so a heavy landing plants the wheel (<2 deg of arm swing) while
    // the launch window, wheelie strength and traction model stay intact.
    WHEEL_AXLE_STIFFNESS: 0.00005,
    WHEEL_AXLE_DAMPING: 0.002,
    WHEEL_AXLE_MAX_FORCE: 0.0008,
    ENGINE_TORQUE: 0.15,
    REVERSE_TORQUE: 0.22,
    AIR_TORQUE: 0.16,
    GROUND_TORQUE: 0.45,
    AIR_LEVEL_ASSIST: 0.02,
    PITCH_COMP: 0.09,
    LEVEL_ASSIST: 0.16,
    TOP_SPEED: 16,
    TIRE_FRICTION: 1.15,
    TIRE_STATIC_FRICTION: 1.5,
    SUSPENSION: { restLength: 10, minLength: 3, maxLength: 17, stiffness: 0.26, damping: 0.075 },
    THROTTLE_ATTACK: 0.080,
    THROTTLE_RELEASE: 0.055,
    BRAKE_ATTACK: 0.065,
    HEAD: { x: 2, y: -30 },
    CABIN: { w: 46, h: 26, x: -6, y: -24 },
    ROOF_HEIGHT: 40,
    HEAD_GRACE: 0.60,
    ROLL_ANGLE: 2.20,
    ROLL_GRACE: 1.5,
    FALL_MARGIN: 600,
  },
  FUEL: {
    START: 100,
    MAX: 100,
    DRAIN_DRIVE: 4.2, // units burned per second at full throttle (~25s per tank)
    DRAIN_IDLE: 1.15, // units burned per second while coasting or braking
    CAN_AMOUNT: 20,   // units restored by one collected can
    TANK_PER_LEVEL: 20, // extra tank capacity per garage upgrade level
    STOP_TIME: 2.0,   // seconds stopped on an empty tank before 'OUT OF FUEL'
    LOW_FRACTION: 0.25, // gauge + warning threshold (fraction of tank)
    REARM_FRACTION: 0.6, // how full the tank must get before LOW can warn again
    ETA_WARN_SECONDS: 5, // warn early when full-throttle drain reaches the low line in ~this many seconds

    /* Cans thin out the further you drive, so a full-throttle run can never
     * be sustained forever: at ~12.5m/s the climber burns more between two
     * cans than one can refills, which is what makes fuel a real limit.
     *   from   - distance in metres where this band starts
     *   every  - spawn slot is every N terrain chunks
     *   phase  - chunk remainder that carries the slot
     *   chance - odds the slot actually spawns a can               */
    SPAWN: [
      { from: 0, every: 4, phase: 2, chance: 0.75 },
      { from: 3000, every: 5, phase: 2, chance: 0.70 },
    ],
  },
  NITRO: {
    MAX: 100,          // meter size
    DRAIN: 30,         // per second while boosting (~3.3s of burn from full)
    REGEN_GROUND: 6,   // per second while grounded (not boosting) - slow on
    REGEN_AIR: 2.5,    // purpose: the meter is meant to be earned, not idled
    COIN_REFILL: 3,    // bonus nitro per coin collected
    STUNT_REFILL: 16,  // bonus nitro per stunt, multiplied by the combo
    BOOST_TOP_MULT: 1.75, // top-speed multiplier while boosting
    MIN_TO_FIRE: 8,    // need at least this much to start a boost
    POWER: 0.017,      // directional thrust force (absolute, tuned vs wheel drive force)
    PITCH_DAMPING: 0.06,  // extra angular-velocity damping while boosting
    SHAKE: 3.4,        // camera shake floor while boosting
    INVERT_GRACE: 0.8, // seconds upside-down near ground before crash
  },
  STUNTS: {
    FLIP_SCORE: 500,
    AIR_SCORE_PER_SEC: 150,
    WHEELIE_SCORE: 200,
    STOPPIE_SCORE: 250,
    CLEAN_LANDING_SCORE: 100, // both wheels, upright, hard-enough air
    CLEAN_LANDING_MIN_AIR: 0.7,
    PERFECT_LANDING_SCORE: 350,
    PERFECT_LANDING_COINS: 3,
    PERFECT_LANDING_DEV: 0.15, // rad (~8.5 deg) from flat ground
    COMBO_WINDOW: 2.2,  // seconds after landing during which next air keeps combo alive
    COMBO_STEP: 0.5,    // +0.5x per chained air (2nd air = 1.5x, 3rd = 2x, ...)
    COMBO_MAX: 4.0,
  },
  PHYSICS: {
    STEP: 1000 / 60,
    MAX_STEPS: 5,
  },
  CAMERA: {
    FOLLOW_X: 0.075,
    FOLLOW_Y: 0.05,
    LOOKAHEAD: 0.35,
    Y_OFFSET: 55,     // fallback vertical offset when a vehicle spec has no wheel geometry
    GROUND_MARGIN: 6, // px of ground kept visible below the tyres; vertical framing is
                      // (WHEEL_Y + WHEEL_R + this) so every vehicle sits at the same screen height
    REF_TOP_SPEED: 17, // speed (px/frame) that maps to MIN_ZOOM; fixed so zoom depends on the
                       // actual speed, not on which vehicle is driven
    MIN_ZOOM: 0.78,
    MAX_ZOOM: 0.88,
    AIR_ZOOM_OUT: 0.04, // subtle zoom-out factor at the top of a jump
    AIR_LIFT: 35,      // px the camera smoothly lifts during sustained jumps
    DESCENT_LEAD: 25,  // px the camera smoothly leads downward during sustained descent
    BOOST_ZOOM_OUT: 0.04, // subtle FOV pull-back during nitro boost
    MAX_TILT: 0.03,    // subtle Dutch tilt in radians (~1.7 deg)
  },
  COLLECT: {
    COIN_R: 13,
    FUEL_R: 15,
    GEM_R: 14,
    CRATE_R: 18,
    COIN_SCORE: 10,
    GEM_SCORE: 250,
    CRATE_COINS: 5,
    CRATE_SCORE: 50,
    MAGNET_RADIUS: 95,
    MAGNET_SPEED: 5.5,
  },
  MISSIONS: [
    { id: 'dist_500',  type: 'distance', target: 500,  reward: 40, currency: 'coin', icon: '🏁', text: 'Drive 500m in a run' },
    { id: 'dist_1000', type: 'distance', target: 1000, reward: 80, currency: 'coin', icon: '🛣️', text: 'Drive 1,000m in a run' },
    { id: 'coins_25',  type: 'coins',    target: 25,   reward: 35, currency: 'coin', icon: '🪙', text: 'Collect 25 coins' },
    { id: 'coins_60',  type: 'coins',    target: 60,   reward: 75, currency: 'coin', icon: '💰', text: 'Collect 60 coins' },
    { id: 'crates_3',  type: 'crates',   target: 3,    reward: 45, currency: 'coin', icon: '📦', text: 'Smash 3 coin crates' },
    { id: 'flips_3',   type: 'flips',    target: 3,    reward: 50, currency: 'coin', icon: '🌀', text: 'Land 3 flips' },
    { id: 'stunts_5',  type: 'stunts',   target: 5,    reward: 2,  currency: 'gem',  icon: '⚡', text: 'Pull off 5 stunts' },
    { id: 'air_10',    type: 'airtime',  target: 10,   reward: 2,  currency: 'gem',  icon: '🚀', text: 'Get 10s of air time' },
  ],
  SCORE: {
    DIST_DIV: 1,
  },
};

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash1(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function valueNoise(p, seed) {
  const i0 = Math.floor(p);
  const f = p - i0;
  const s = f * f * (3 - 2 * f);
  const a = hash1(i0 + seed * 57.13);
  const b = hash1(i0 + 1 + seed * 57.13);
  return a * (1 - s) + b * s;
}

function stepFixed(accumulatorState, dt, step, maxSteps, callback) {
  accumulatorState.value += clamp(dt, 0, 80);
  let steps = 0;
  while (accumulatorState.value >= step && steps < maxSteps) {
    callback(step / 1000);
    accumulatorState.value -= step;
    steps++;
  }
  return steps;
}

const GameEvents = {
  _h: {},
  on(type, fn) { (this._h[type] = this._h[type] || []).push(fn); },
  emit(type, data) {
    const list = this._h[type];
    if (list) for (const fn of list) fn(data);
  },
};
