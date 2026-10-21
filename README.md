# Turbo Hills — 2D Arcade Car Game

> A physics-driven side-view hill-climb arcade racer built with **HTML5 Canvas, vanilla JavaScript, p5.js, and Matter.js**. No build step required.

![Turbo Hills Gameplay Preview](assets/preview-gameplay.png)

<p align="center">
  <img src="assets/preview-garage.png" alt="Garage Showroom Preview" width="100%">
</p>

## Run it

Any static server works (CDN scripts require network access):

```bash
# option A — Python
python -m http.server 8000

# option B — Node
npx serve .
```

Then open <http://localhost:8000>. (Opening `index.html` directly also works in most browsers.)

## Controls

| Key | Action |
|---|---|
| ↑ / W | Accelerate |
| ↓ / S | Brake / Reverse |
| ← → / A D | Tilt in the air |
| P / Esc | Pause |
| M | Mute / unmute |
| R | Restart |
| Enter | Start / retry |

Phone-sized touch layouts get on-screen buttons automatically; larger screens use keyboard controls.

## Gameplay

- Drive right over procedurally generated, endlessly scrolling terrain
- Terrain starts gently and grows rougher over distance, passing through green hills, red canyon, and alpine biomes
- Collect 🪙 coins (+10 score each) and ⛽ fuel cans
- Fuel burns fast under throttle: a full tank is ~25s of pedal, and the cans you drive over between two of them give back slightly less than you burned — so a flat-out run ends dry around 1–2km unless you feather the throttle or upgrade the tank
- Fuel cans get scarcer the further you get (every 4th terrain chunk early, every 5th past 3km), so long runs need throttle discipline
- If the driver's head touches the ground → **WRECKED!**; coast to a stop on an empty tank → **OUT OF FUEL!**
- Score = 10 points per coin plus one point per metre; best score is saved in `localStorage`
- Coins persist in your wallet; spend them in the garage to unlock new vehicles and upgrade engine, fuel tank, and suspension

## Vehicles & Custom Paint Jobs

- 🚗 **Starter Car (Default - Free)**: The original orange car with balanced, all-round handling.
- 🚗 **Hill Climber (400 🪙)**: Compact classic car with quick pickup, planted tires, and steady landings.
- 🛻 **Monster Crusher (250 🪙)**: Giant 30px bouncy tires, massive hill climb torque, and long-travel suspension. Includes **9 selectable pixel-art paint skins** (Blaze Orange, Crimson Fury, Lightning Blue, Venom Green, Golden Tiger, Shadow Stealth, Arctic Phantom, Purple Nitro, and Cyber Cyan)!
- 🏎️ **Dune Buggy (500 🪙)**: Lightweight speed racer with high air agility and downforce spoiler.
- 🏍️ **Motocross Pro (750 🪙)**: Ultra-agile 2-wheeler designed for insane air flips and stunts.

## Project layout

```
index.html          page shell, HUD & menus, CDN imports
css/style.css       2D arcade HUD, telemetry plates, overlays, touch controls
js/config.js        tuning constants, math utils, event bus
js/terrain.js       seeded infinite terrain + coin/fuel spawner
js/car.js           chassis, wheels, suspension, crash detection
js/game.js          state machine, HUD, WebAudio sounds
js/sketch.js        p5 loop, camera, parallax rendering, particles
assets/             car & terrain sprites, sound effects, preview screenshots
test/sim-test.js    physics + DOM-id validation (npm test)
test/drive-test.js  multi-seed full-throttle driving validation
test/browser-test.js headless browser logic & audio validation
```

## Tests

```bash
npm install
npm test
```

Simulates the game headlessly in Matter.js:

- terrain purity, flat spawn, chunk rebuild continuity, no impassable walls
- throttle driving: distance, upright ride, ground clearance, no false crashes
- reverse: capped speed, stable (no flip), no crash
- drop test: lands upright and settles
- flip test: upside-down car triggers crash detection after grace
- pickups spawn in chunks; every DOM id referenced by JS exists in the HTML
- fuel economy: tank burn rate, can cadence vs burn rate per gap, projected dry distance, idle vs throttle burn
- 5 terrain seeds x 40s full throttle: must cover >4km, never flip or crash
