/* Lightweight browser-logic tests: game-over timer cancellation,
 * shortcut default handling, actual fuel gained, and dependency alignment. */
const fs = require('fs');
const path = require('path');
const Matter = require('matter-js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
let failures = 0;

function check(name, condition, detail) {
  console.log((condition ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  [' + detail + ']' : ''));
  if (!condition) failures++;
}

/* ---- restart/game-over timer ---- */
{
  const callbacks = new Map();
  let nextTimer = 1;
  const fakeSetTimeout = (fn) => { const id = nextTimer++; callbacks.set(id, fn); return id; };
  const fakeClearTimeout = (id) => callbacks.delete(id);
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, {
          textContent: '',
          classList: { add() {}, remove() {}, toggle() {} },
        });
      }
      return elements.get(id);
    },
  };
  const cfg = new Function(read('js/config.js') + '\nreturn CFG;')();
  const storage = { getItem() { return null; }, setItem() {} };
  const gameCode = read('js/game.js');
  const Game = new Function('window', 'document', 'localStorage', 'matchMedia', 'CFG', 'clamp',
    'setTimeout', 'clearTimeout', gameCode + '\nreturn Game;')(
      {}, document, storage, () => ({ matches: false }), cfg, (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
      fakeSetTimeout, fakeClearTimeout);

  Game.state = 'playing';
  Game.gameOver('crashed', { distance: 123, coins: 2, score: 42 });
  check('game-over schedules delayed overlay', Game.overTimer !== null && callbacks.size === 1);
  Game.clearGameOverTimer();
  Game.state = 'menu';
  for (const fn of callbacks.values()) fn();
  check('restart clears delayed overlay timer', Game.overTimer === null && callbacks.size === 0 && Game.state === 'menu');
}

/* ---- keyboard and pickup behavior ---- */
{
  const cfgCode = read('js/config.js');
  const sketchCode = read('js/sketch.js');
  const cfgApi = new Function(cfgCode + '\nreturn { CFG };')();
  const toasts = [];
  const removed = [];
  const Game = {
    state: 'menu',
    upgrades: { tank: 0 },
    sound: {
      muted: false,
      toggleMute() { this.muted = !this.muted; return this.muted; },
      fuel() {}, coin() {}, crash() {},
    },
    collectCoin() {},
    toast(msg) { toasts.push(msg); },
    setScreen(name) { this.state = ({ pause: 'paused', play: 'playing' })[name]; },
  };
  const window = { Cargame: null };
  const api = new Function('Matter', 'CFG', 'Game', 'window', 'document', 'key', 'random', 'TWO_PI', sketchCode + `
    return {
      press(value) { key = value; return keyPressed(); },
      setFuel(value) { stats.fuel = value; },
      getFuel() { return stats.fuel; },
      checkFuelWarnings() { updateFuelWarnings(); },
      useTerrain(value) { terrain = value; },
      setTerrain(value) { terrain = value; },
      collideFuel() {
        const chassis = { label: 'chassis' };
        const fuel = { label: 'fuel', plugin: {}, position: { x: 1, y: 2 } };
        onCollisions({ pairs: [{ bodyA: chassis, bodyB: fuel }] });
      },
      clearInput() {
        window.Cargame.clearInput();
        return { touch: { ...window.Cargame.touch }, input: { ...input } };
      },
      showcase() { return updateGarageShowcaseCanvas(); },
      stepStunts(carMock, dt) {
        car = carMock;
        updateStunts(dt);
        return { popups: stuntPopups, stats };
      },
    };
  `)(Matter, cfgApi.CFG, Game, window, {
    getElementById(id) {
      if (id === 'garage-car-canvas') {
        return {
          width: 520, height: 220,
          getContext() {
            return {
              clearRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {},
              closePath() {}, stroke() {}, fill() {}, arc() {}, ellipse() {}, save() {},
              restore() {}, scale() {}, translate() {}, clip() {}, quadraticCurveTo() {},
            };
          },
        };
      }
      return null;
    },
  }, '', Math.random, Math.PI * 2);
  const press = (value) => api.press(value);
  api.useTerrain({ removeCollectible() {} });

  check('unrelated key is not suppressed', press('q') === true);
  check('non-string key is not suppressed', press(undefined) === true);
  Game.state = 'menu';
  check('inactive restart shortcut is not suppressed', press('r') === true);
  Game.state = 'over';
  check('inactive pause shortcut is not suppressed', press('p') === true);
  Game.state = 'playing';
  check('inactive start shortcut is not suppressed', press('Enter') === true);
  check('active pause shortcut is handled', press('p') === false && Game.state === 'paused');
  check('active resume shortcut is handled', press('Escape') === false && Game.state === 'playing');
  check('mute shortcut is handled', press('m') === false && Game.sound.muted);

  toasts.length = 0;
  api.setTerrain({ removeCollectible() {} });
  const fuelCfg = cfgApi.CFG.FUEL;
  const start = 90;
  const expectedGain = Math.min(fuelCfg.MAX, start + fuelCfg.CAN_AMOUNT) - start;
  api.setFuel(start);
  api.collideFuel();
  check('fuel toast reports actual amount gained',
    api.getFuel() === start + expectedGain && toasts[0] === '⛽ +' + Math.round(expectedGain), toasts[0]);
  toasts.length = 0;
  api.collideFuel();
  check('full tank fuel toast reports no gain', toasts[0] === '⛽ TANK FULL', toasts[0]);

  toasts.length = 0;
  api.setFuel(fuelCfg.MAX * fuelCfg.LOW_FRACTION - 1);
  api.checkFuelWarnings();
  api.setFuel(0);
  api.checkFuelWarnings();
  check('fuel warnings identify low and empty states',
    toasts[0] === '⚠ LOW FUEL' && toasts[1] === '⛽ OUT OF FUEL', toasts.join(' | '));
  toasts.length = 0;
  // Cans make the gauge cross the low line repeatedly, so the warning must fire
  // once and stay quiet until the tank is genuinely topped back up.
  api.setFuel(fuelCfg.MAX * fuelCfg.REARM_FRACTION + 1);
  api.checkFuelWarnings();
  api.setFuel(fuelCfg.MAX * fuelCfg.LOW_FRACTION - 1);
  api.checkFuelWarnings();
  api.setFuel(fuelCfg.MAX * fuelCfg.LOW_FRACTION + 1);
  api.checkFuelWarnings();
  api.setFuel(fuelCfg.MAX * fuelCfg.LOW_FRACTION - 1);
  api.checkFuelWarnings();
  check('low fuel warning fires once and does not repeat while the gauge hovers low',
    toasts.length === 1 && toasts[0] === '⚠ LOW FUEL', toasts.join(' | '));

  toasts.length = 0;
  api.setFuel(fuelCfg.MAX * fuelCfg.REARM_FRACTION + 1);
  api.checkFuelWarnings();
  api.setFuel(fuelCfg.MAX * fuelCfg.LOW_FRACTION - 1);
  api.checkFuelWarnings();
  check('low fuel warning re-arms after a refill',
    toasts.length === 1 && toasts[0] === '⚠ LOW FUEL', toasts.join(' | '));
  window.Cargame.touch.gas = true;
  window.Cargame.touch.brake = true;
  window.Cargame.touch.left = true;
  window.Cargame.touch.right = true;
  window.Cargame.touch.boost = true;
  const cleared = api.clearInput();
  check('restart and visibility input clearing resets touch flags',
    !cleared.touch.gas && !cleared.touch.brake && !cleared.touch.left && !cleared.touch.right && !cleared.touch.boost &&
    !cleared.input.gas && !cleared.input.brake && !cleared.input.left && !cleared.input.right && !cleared.input.boost && !cleared.input.boosting);

  let showcaseErrors = 0;
  for (const v of ['climber', 'monster', 'buggy', 'moto']) {
    Game.inspectedVehicle = v;
    try {
      api.showcase();
    } catch (e) {
      showcaseErrors++;
    }
  }
  check('garage showcase renders all 4 vehicles without error', showcaseErrors === 0, 'errors=' + showcaseErrors);

  toasts.length = 0;
  const wheelieCar = {
    dead: false,
    x: 200, y: 100,
    chassis: { angle: -0.2, velocity: { x: 5, y: 0 } },
    airborne() { return false; },
    rearWheelGrounded() { return true; },
    frontWheelGrounded() { return false; },
    speedKmh() { return 25; }
  };
  Game.state = 'playing';
  for (let i = 0; i < 60; i++) api.stepStunts(wheelieCar, 1 / 60);
  check('sustained wheelie triggers WHEELIE stunt', toasts.some(t => t.includes('WHEELIE')), toasts.find(t => t.includes('WHEELIE')));

  toasts.length = 0;
  const stoppieCar = {
    dead: false,
    x: 200, y: 100,
    chassis: { angle: 0.2, velocity: { x: 5, y: 0 } },
    airborne() { return false; },
    rearWheelGrounded() { return false; },
    frontWheelGrounded() { return true; },
    speedKmh() { return 25; }
  };
  for (let i = 0; i < 60; i++) api.stepStunts(stoppieCar, 1 / 60);
  check('sustained stoppie triggers STOPPIE stunt', toasts.some(t => t.includes('STOPPIE')), toasts.find(t => t.includes('STOPPIE')));
}

{
  const cfgApi = new Function(read('js/config.js') + '\nreturn { stepFixed };')();
  const accumulator = { value: 0 };
  let steps = 0;
  cfgApi.stepFixed(accumulator, 80, 1000 / 60, 5, () => { steps++; });
  const firstResidual = accumulator.value;
  cfgApi.stepFixed(accumulator, 1000 / 60, 1000 / 60, 5, () => { steps++; });
  check('fixed-step catch-up preserves residual time', steps === 5 && firstResidual > 0 && accumulator.value >= 0, 'steps=' + steps + ' residual=' + firstResidual.toFixed(2));
}

{
  const pkg = JSON.parse(read('package.json'));
  const html = read('index.html');
  const declared = String(pkg.devDependencies['matter-js']).replace(/^[^\d]*/, '');
  const cdn = html.match(/matter-js\/([\d.]+)\/matter\.min\.js/);
  check('browser Matter.js matches package version', !!cdn && cdn[1] === declared, 'browser=' + (cdn && cdn[1]) + ' package=' + declared);
}

{
  const expectedSounds = [
    'coin.wav',
    'fuel.wav',
    'crash.ogg',
    'thump.ogg',
    'stunt.ogg',
    'click.wav',
    'upgrade.wav',
    'engine_car.wav',
    'engine_truck.wav'
  ];
  const missing = expectedSounds.filter(f => !fs.existsSync(path.join(root, 'assets', 'sounds', f)));
  check('all required sound asset files are present on disk', missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : 'count=' + expectedSounds.length);

  const audioDataCode = read('js/audio-data.js');
  const dummyWindow = {};
  new Function('window', audioDataCode)(dummyWindow);
  const audioDataKeys = Object.keys(dummyWindow.TURBO_AUDIO_DATA || {});
  check('embedded audio data contains all 9 sound assets',
    expectedSounds.every(f => audioDataKeys.includes(f.replace(/\.[^.]+$/, ''))),
    'keys=' + audioDataKeys.length
  );

  const gameCode = read('js/game.js');
  const Game = new Function('window', 'document', 'localStorage', 'matchMedia', 'clamp', 'setTimeout', 'clearTimeout', gameCode + '\nreturn Game;')(
    {}, { getElementById() { return { textContent: '', classList: { add() {}, remove() {}, toggle() {} } }; } },
    { getItem() { return null; }, setItem() {} }, () => ({ matches: false }),
    (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    () => 1, () => {}
  );
  check('SoundFX implements all sound methods safely',
    typeof Game.sound.coin === 'function' &&
    typeof Game.sound.fuel === 'function' &&
    typeof Game.sound.crash === 'function' &&
    typeof Game.sound.thump === 'function' &&
    typeof Game.sound.stunt === 'function' &&
    typeof Game.sound.click === 'function' &&
    typeof Game.sound.upgrade === 'function' &&
    typeof Game.sound.updateEngine === 'function' &&
    typeof Game.sound.silenceEngine === 'function' &&
    typeof Game.sound.toggleMute === 'function'
  );
  let threw = false;
  try {
    Game.sound.coin();
    Game.sound.fuel();
    Game.sound.crash();
    Game.sound.thump(1, 2);
    Game.sound.stunt();
    Game.sound.click();
    Game.sound.upgrade();
    Game.sound.updateEngine(30, true);
    Game.sound.silenceEngine();
  } catch (e) {
    threw = true;
  }
  check('SoundFX methods execute cleanly in headless context', !threw);
}

console.log('');
if (failures) {
  console.log(failures + ' test(s) FAILED');
  process.exit(1);
}
console.log('All browser-logic tests passed.');
