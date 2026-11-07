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
  Game.showStageBanner({ name: 'MOON VALLEY', gravity: 0.46, coinMultiplier: 1.95, friction: 1.25 });
  const bTitle = document.getElementById('stage-banner-title');
  const bSub = document.getElementById('stage-banner-sub');
  check('stage entrance banner displays biome telemetry', bTitle.textContent === 'MOON VALLEY' && bSub.textContent.includes('LOW GRAVITY') && bSub.textContent.includes('x1.95 COINS'), bTitle.textContent + ' | ' + bSub.textContent);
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
      collideCoin(x = 1) {
        const chassis = { label: 'chassis' };
        const coin = { label: 'coin', plugin: {}, position: { x, y: 2 } };
        onCollisions({ pairs: [{ bodyA: chassis, bodyB: coin }] });
      },
      collideGem(x = 1) {
        const chassis = { label: 'chassis' };
        const gem = { label: 'gem', plugin: {}, position: { x, y: 2 } };
        onCollisions({ pairs: [{ bodyA: chassis, bodyB: gem }] });
      },
      getGems() { return stats.gems; },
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

  toasts.length = 0;
  const perfectCar = {
    dead: false,
    x: 200, y: 100,
    chassis: { angle: 0.05, velocity: { x: 5, y: 0 } },
    airborne() { return true; },
    rearWheelGrounded() { return false; },
    frontWheelGrounded() { return false; },
    speedKmh() { return 25; }
  };
  for (let i = 0; i < 50; i++) api.stepStunts(perfectCar, 1 / 60);
  perfectCar.airborne = () => false;
  perfectCar.rearWheelGrounded = () => true;
  perfectCar.frontWheelGrounded = () => true;
  api.stepStunts(perfectCar, 1 / 60);
  check('flat landing triggers PERFECT LANDING stunt', toasts.some(t => t.includes('PERFECT LANDING')), toasts.find(t => t.includes('PERFECT LANDING')));

  toasts.length = 0;
  api.setTerrain({
    removeCollectible() {},
    biomeAt(x) {
      if (x >= 80000) return { name: 'MOON VALLEY', coinMultiplier: 1.95 };
      return { name: 'GREEN HILLS', coinMultiplier: 1.0 };
    }
  });
  api.collideCoin(85000);
  check('Moon Valley coin collection awards 1.95x multiplier', toasts.some(t => t.includes('x1.95')), toasts.find(t => t.includes('x1.95')));

  toasts.length = 0;
  api.collideGem();
  check('gem collection awards 1 gem and triggers toast', api.getGems() === 1 && toasts.some(t => t.includes('GEM')), toasts.find(t => t.includes('GEM')));

  toasts.length = 0;
  const saveCar = {
    dead: false,
    invertedTimer: 0.22,
    x: 200, y: 400,
    chassis: { angle: 0.1, velocity: { x: 5, y: 0 } },
    airborne() { return false; },
    rearWheelGrounded() { return true; },
    frontWheelGrounded() { return true; },
    speedKmh() { return 25; }
  };
  api.stepStunts(saveCar, 1 / 60);
  check('recovering from near-inversion triggers CLOSE SAVE stunt', toasts.some(t => t.includes('CLOSE SAVE')), toasts.find(t => t.includes('CLOSE SAVE')));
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
  const local = html.includes('js/lib/matter.min.js') && fs.existsSync(path.join(root, 'js', 'lib', 'matter.min.js'));
  const versionMatches = (cdn && cdn[1] === declared) || (local && declared === '0.20.0');
  check('browser Matter.js matches package version', versionMatches, 'browser=' + (cdn ? cdn[1] : (local ? 'local-bundled (0.20.0)' : 'null')) + ' package=' + declared);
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
    typeof Game.sound.fuelWarning === 'function' &&
    typeof Game.sound.gem === 'function' &&
    typeof Game.sound.crash === 'function' &&
    typeof Game.sound.thump === 'function' &&
    typeof Game.sound.scrub === 'function' &&
    typeof Game.sound.impact === 'function' &&
    typeof Game.sound.stunt === 'function' &&
    typeof Game.sound.click === 'function' &&
    typeof Game.sound.upgrade === 'function' &&
    typeof Game.sound.purchase === 'function' &&
    typeof Game.sound.engine_car === 'function' &&
    typeof Game.sound.engine_truck === 'function' &&
    typeof Game.sound.updateEngine === 'function' &&
    typeof Game.sound.silenceEngine === 'function' &&
    typeof Game.sound.toggleMute === 'function' &&
    typeof Game.sound.suspend === 'function' &&
    typeof Game.sound.resume === 'function'
  );
  let threw = false;
  try {
    Game.sound.coin();
    Game.sound.fuel();
    Game.sound.fuelWarning();
    Game.sound.gem();
    Game.sound.crash();
    Game.sound.thump(1, 2);
    Game.sound.scrub(0.5);
    Game.sound.impact(0.8);
    Game.sound.stunt();
    Game.sound.click();
    Game.sound.upgrade();
    Game.sound.purchase();
    Game.sound.engine_car();
    Game.sound.engine_truck();
    Game.sound.updateEngine(30, true);
    Game.sound.silenceEngine();
    Game.sound.suspend();
    Game.sound.resume();
  } catch (e) {
    threw = true;
  }
  check('SoundFX methods execute cleanly in headless context', !threw);
}

/* ---- persistence, config-derived ids, pause-while-crashing guard ---- */
{
  const cfgApi = new Function(read('js/config.js') + '\nreturn { CFG, clamp };')();
  const C = cfgApi.CFG;
  let writes = [];
  const store = { getItem() { return null; }, setItem(k, v) { writes.push([k, v]); } };
  const el = () => ({ textContent: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {} });
  const gameCode = read('js/game.js');
  const makeGame = () => new Function('window', 'document', 'localStorage', 'matchMedia', 'CFG', 'clamp', 'setTimeout', 'clearTimeout', gameCode + '\nreturn Game;')(
    {}, { getElementById: el }, store, () => ({ matches: false }), C, cfgApi.clamp, () => 1, () => {});

  const allSkins = C.MONSTER_SKINS.map((s) => s.id);
  const allVehicles = C.VEHICLES.map((v) => v.id);
  let g = makeGame();
  check('Game vehicle/skin ids are derived from CFG',
    JSON.stringify(g.vehicleIds()) === JSON.stringify(allVehicles) && JSON.stringify(g.skinIds()) === JSON.stringify(allSkins));

  g.loadProgress(JSON.stringify({
    wallet: 12, gems: 8, unlockedVehicles: allVehicles, selectedVehicle: 'moto',
    unlockedMonsterSkins: allSkins, selectedMonsterSkin: 'gold',
    upgrades: { engine: 2, tank: 1, suspension: 3 },
  }));
  const lostSkins = allSkins.filter((id) => !g.unlockedMonsterSkins.includes(id));
  check('save/load keeps every purchasable skin', lostSkins.length === 0, lostSkins.length ? 'lost: ' + lostSkins.join(',') : 'count=' + allSkins.length);
  check('save/load keeps every vehicle and the selection', allVehicles.every((id) => g.unlockedVehicles.includes(id)) && g.selectedVehicle === 'moto');
  check('save/load keeps a premium selected skin', g.selectedMonsterSkin === 'gold', g.selectedMonsterSkin);
  check('save/load restores wallet, gems, and upgrades', g.wallet === 12 && g.gems === 8 && g.upgrades.engine === 2 && g.upgrades.tank === 1 && g.upgrades.suspension === 3);

  g = makeGame();
  g.loadProgress(JSON.stringify({ unlockedVehicles: ['bogus'], unlockedMonsterSkins: ['bogus'], selectedVehicle: 'bogus' }));
  check('save/load drops unknown ids but keeps free defaults',
    g.unlockedVehicles.length === 1 && g.unlockedVehicles[0] === 'climber' &&
    ['orange', 'red', 'blue'].every((id) => g.unlockedMonsterSkins.includes(id)) && !g.unlockedMonsterSkins.includes('bogus'));
  let badJsonThrew = false;
  try { g.loadProgress('{not json'); g.loadProgress('null'); } catch (e) { badJsonThrew = true; }
  check('save/load tolerates corrupt data', !badJsonThrew);

  g = makeGame();
  writes = [];
  for (let i = 0; i < 50; i++) g.collectCoin();
  for (let i = 0; i < 5; i++) g.collectGem();
  check('collecting coins and gems does not touch storage before flush', writes.length === 0, writes.length + ' writes');
  g.flushSave();
  check('flushSave writes once with full wallet and gems', writes.length === 1 && JSON.parse(writes[0][1]).wallet === 50 && JSON.parse(writes[0][1]).gems === 5, writes.length + ' writes');
  g.flushSave();
  check('flushSave is a no-op when nothing changed', writes.length === 1);

  g = makeGame();
  g.state = 'crashing';
  g.setScreen('pause');
  check('cannot pause while the crash animation is running', g.state === 'crashing', g.state);

  // Daily Missions rotation, completion, rewards, and persistence
  g = makeGame();
  const mDay1 = g.getDailyMissions('2026-11-07');
  const mDay2 = g.getDailyMissions('2026-11-08');
  check('getDailyMissions returns 3 distinct missions and rotates by date',
    mDay1.length === 3 && new Set(mDay1.map((m) => m.id)).size === 3 &&
    JSON.stringify(mDay1.map((m) => m.id)) !== JSON.stringify(mDay2.map((m) => m.id)));

  const firstMission = g.getDailyMissions()[0];
  const preWallet = g.wallet;
  const preGems = g.gems;
  const changed = g.recordMissionProgress(firstMission.type, firstMission.target);
  const expectedCoins = firstMission.currency === 'gem' ? 0 : firstMission.reward;
  const expectedGems = firstMission.currency === 'gem' ? firstMission.reward : 0;
  check('recordMissionProgress completes target mission and awards coins/gems',
    changed === true && g.missionsState.completed[firstMission.id] === true &&
    g.wallet === preWallet + expectedCoins &&
    g.gems === preGems + expectedGems);

  const dupComplete = g.recordMissionProgress(firstMission.type, firstMission.target);
  check('completed daily mission is not rewarded twice on same day', dupComplete === false);

  // Next Unlock / Upgrade Milestone Goal calculation
  g = makeGame();
  g.wallet = 15;
  const nextGoal = g.getNextGoal();
  check('getNextGoal identifies closest next upgrade/unlock and progress percentage',
    nextGoal && typeof nextGoal.label === 'string' && nextGoal.cost === 30 && nextGoal.pct === 50,
    JSON.stringify(nextGoal));
}

console.log('');
if (failures) {
  console.log(failures + ' test(s) FAILED');
  process.exit(1);
}
console.log('All browser-logic tests passed.');
