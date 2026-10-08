const CFG = {
  WORLD: {
    GRAVITY: 1.05,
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
        name: 'GREEN HILLS', start: 0,
         skyTop: '#5b93c9', skyBottom: '#f4ead0',
         dirt: '#8a5a33', dirtDeep: '#4e3421', surface: '#3f9e4d', surfaceEdge: '#b5e61d', surfaceDeep: '#1d6b31',
         far: '#789c9a', near: '#4f8060',
      },
      {
        name: 'RED CANYON', start: 34000,
        skyTop: '#dc8550', skyBottom: '#f6d6a2',
        dirt: '#87513a', dirtDeep: '#5d392e', surface: '#c77a45', surfaceEdge: '#f2b867', surfaceDeep: '#93491f',
        far: '#c99873', near: '#9e704d',
      },
      {
        name: 'ALPINE PASS', start: 80000,
        skyTop: '#49678f', skyBottom: '#c7e3ef',
        dirt: '#566879', dirtDeep: '#3a4958', surface: '#859eaa', surfaceEdge: '#b7d9e3', surfaceDeep: '#4d6572',
        far: '#8097ad', near: '#617988',
      },
    ],
  },
  VEHICLES: [
    {
      id: 'climber',
      name: 'Trail Jeep',
      tagline: 'Classic olive-green 4x4 trail rig with reliable climbing traction',
      icon: '🚙',
      cost: 0,
      WIDTH: 104,
      HEIGHT: 24,
      WHEEL_R: 19,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 38,
      WHEEL_Y: 30,
      CHASSIS_DENSITY: 0.00140,
      WHEEL_DENSITY: 0.00090,
      TIRE_RESTITUTION: 0.20,
      CHASSIS_RESTITUTION: 0.06,
      ENGINE_TORQUE: 0.32,
      REVERSE_TORQUE: 0.36,
      AIR_TORQUE: 0.20,
      GROUND_TORQUE: 1.25,
      AIR_LEVEL_ASSIST: 0.02,
      PITCH_COMP: 0.09,
      LEVEL_ASSIST: 0.16,
      TOP_SPEED: 17.0,
      FORWARD_FORCE: 0.026,
      REVERSE_FORCE: -0.022,
      TIRE_FRICTION: 1.40,
      TIRE_STATIC_FRICTION: 1.75,
      SUSPENSION: { restLength: 12, minLength: 3, maxLength: 22, stiffness: 0.28, damping: 0.068 },
      THROTTLE_ATTACK: 0.080,
      THROTTLE_RELEASE: 0.055,
      BRAKE_ATTACK: 0.065,
      HEAD: { x: 2, y: -30 },
      CABIN: { w: 46, h: 26, x: -6, y: -24 },
      ROOF_HEIGHT: 40,
      HEAD_GRACE: 0.60,
      ROLL_ANGLE: 2.20,
      ROLL_GRACE: 1.5,
      color: '#556b2f',
      roofColor: '#6b8e23',
      rimColor: '#2b331f',
      sprite: true,
      stats: { speed: 70, climb: 85, balance: 75 },
    },
    {
      id: 'monster',
      name: 'Monster Crusher',
      tagline: 'Giant 36px bouncy tires & massive torque',
      icon: '🛻',
      cost: 250,
      WIDTH: 120,
      HEIGHT: 28,
      WHEEL_R: 36,
      WHEEL_DRAW_SCALE: 1.0,
      WHEEL_X: 60,
      WHEEL_Y: 38,
      CHASSIS_DENSITY: 0.00135,
      WHEEL_DENSITY: 0.00085,
      TIRE_RESTITUTION: 0.28,
      CHASSIS_RESTITUTION: 0.08,
      ENGINE_TORQUE: 0.44,
      REVERSE_TORQUE: 0.48,
      AIR_TORQUE: 0.26,
      GROUND_TORQUE: 1.80,
      AIR_LEVEL_ASSIST: 0.026,
      PITCH_COMP: 0.11,
      LEVEL_ASSIST: 0.19,
      TOP_SPEED: 18.5,
      FORWARD_FORCE: 0.032,
      REVERSE_FORCE: -0.026,
      TIRE_FRICTION: 1.45,
      TIRE_STATIC_FRICTION: 1.85,
      SUSPENSION: { restLength: 15, minLength: 3, maxLength: 30, stiffness: 0.27, damping: 0.065 },
      THROTTLE_ATTACK: 0.075,
      THROTTLE_RELEASE: 0.055,
      BRAKE_ATTACK: 0.070,
      HEAD: { x: 4, y: -42 },
      CABIN: { w: 74, h: 36, x: -2, y: -30 },
      ROOF_HEIGHT: 50,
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
      CHASSIS_DENSITY: 0.00130,
      WHEEL_DENSITY: 0.00085,
      TIRE_RESTITUTION: 0.22,
      CHASSIS_RESTITUTION: 0.06,
      ENGINE_TORQUE: 0.36,
      REVERSE_TORQUE: 0.38,
      AIR_TORQUE: 0.28,
      GROUND_TORQUE: 1.35,
      AIR_LEVEL_ASSIST: 0.020,
      PITCH_COMP: 0.09,
      LEVEL_ASSIST: 0.15,
      TOP_SPEED: 19.5,
      FORWARD_FORCE: 0.028,
      REVERSE_FORCE: -0.024,
      TIRE_FRICTION: 1.38,
      TIRE_STATIC_FRICTION: 1.72,
      SUSPENSION: { restLength: 12, minLength: 3, maxLength: 22, stiffness: 0.29, damping: 0.065 },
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
      CHASSIS_DENSITY: 0.00120,
      WHEEL_DENSITY: 0.00080,
      TIRE_RESTITUTION: 0.25,
      CHASSIS_RESTITUTION: 0.06,
      ENGINE_TORQUE: 0.30,
      REVERSE_TORQUE: 0.32,
      AIR_TORQUE: 0.36,
      GROUND_TORQUE: 1.05,
      AIR_LEVEL_ASSIST: 0.016,
      PITCH_COMP: 0.08,
      LEVEL_ASSIST: 0.14,
      TOP_SPEED: 18.5,
      FORWARD_FORCE: 0.025,
      REVERSE_FORCE: -0.020,
      TIRE_FRICTION: 1.35,
      TIRE_STATIC_FRICTION: 1.68,
      SUSPENSION: { restLength: 11, minLength: 3, maxLength: 20, stiffness: 0.30, damping: 0.065 },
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
    { id: 'orange', name: 'Blaze Orange', color: '#ff6d00', icon: '🟠', row: 0, col: 0, cost: 0 },
    { id: 'red', name: 'Crimson Fury', color: '#ff1744', icon: '🔴', row: 0, col: 1, cost: 0 },
    { id: 'blue', name: 'Lightning Blue', color: '#2979ff', icon: '🔵', row: 0, col: 2, cost: 0 },
    { id: 'green', name: 'Venom Green', color: '#00e676', icon: '🟢', row: 1, col: 0, cost: 60 },
    { id: 'gold', name: 'Golden Tiger', color: '#ffd600', icon: '🟡', row: 1, col: 1, cost: 100 },
    { id: 'black', name: 'Shadow Stealth', color: '#212121', icon: '⚫', row: 1, col: 2, cost: 140 },
    { id: 'white', name: 'Arctic Phantom', color: '#eceff1', icon: '⚪', row: 2, col: 0, cost: 180 },
    { id: 'purple', name: 'Purple Nitro', color: '#aa00ff', icon: '🟣', row: 2, col: 1, cost: 220 },
    { id: 'cyan', name: 'Cyber Cyan', color: '#00e5ff', icon: '🩵', row: 2, col: 2, cost: 280 },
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
    ROOF_MARGIN: 10,
    FALL_MARGIN: 600,
  },
  FUEL: {
    START: 100,
    MAX: 100,
    DRAIN_DRIVE: 4.0, // units burned per second at full throttle (~25s per tank)
    DRAIN_IDLE: 0.55, // units burned per second while coasting or braking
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
      { from: 3000, every: 4, phase: 2, chance: 0.70 },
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
    Y_OFFSET: 55,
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
    COIN_SCORE: 10,
  },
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
