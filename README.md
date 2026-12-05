# Turbo Hills — 2D Arcade Car Game

> A physics-driven side-view hill-climb arcade racer built with **HTML5 Canvas, vanilla JavaScript, p5.js, and Matter.js**. No build step required.

[![Play Online](https://img.shields.io/badge/Play_Online-turbo--hills.pages.dev-0ea5e9?style=for-the-badge)](https://turbo-hills.pages.dev)
[![GitHub stars](https://img.shields.io/github/stars/saahiyo/turbo-hills?style=for-the-badge)](https://github.com/saahiyo/turbo-hills/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

![Turbo Hills Gameplay Preview](assets/preview-gameplay.png)

<p align="center">
  <img src="assets/preview-garage.png" alt="Garage Showroom Preview" width="100%">
</p>

## Play

- **Web (live):** [turbo-hills.pages.dev](https://turbo-hills.pages.dev)
- **Local:** any static server (CDN scripts need network access)

```bash
# option A — Python
python -m http.server 8000

# option B — Node
npm start
# or: npx serve .
```

Then open <http://localhost:8000>. Opening `index.html` directly also works in most browsers.

Android APK install steps are on the [live landing page](https://turbo-hills.pages.dev).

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
- Collect coins (+10 score each) and fuel cans
- Fuel burns fast under throttle: a full tank is ~25s of pedal, and cans restore slightly less than you burned reaching them — flat-out runs dry around 1–2km unless you feather the throttle or upgrade the tank
- Fuel cans get scarcer the further you get (every 4th terrain chunk early, every 5th past 3km)
- Driver head hits the ground → **WRECKED!**; empty tank coasts to a stop → **OUT OF FUEL!**
- Score = 10 points per coin plus one point per metre; best score is saved in `localStorage`
- Coins persist in your wallet; spend them in the garage to unlock vehicles and upgrade engine, fuel tank, and suspension

## Vehicles & Custom Paint Jobs

- **Starter Car (Default - Free)**: Original orange car with balanced, all-round handling
- **Hill Climber (400 coins)**: Compact classic with quick pickup, planted tires, and steady landings
- **Monster Crusher (250 coins)**: Giant 30px bouncy tires, hill-climb torque, long-travel suspension, and **9 pixel-art paint skins**
- **Dune Buggy (500 coins)**: Lightweight speed racer with high air agility and downforce spoiler
- **Motocross Pro (750 coins)**: Ultra-agile two-wheeler for air flips and stunts

## Project layout

```
index.html          game shell, HUD & menus, CDN imports
landing.html        marketing / APK download page
css/style.css       arcade HUD, overlays, touch controls
js/                 config, terrain, car, game loop, rendering
assets/             sprites, audio, preview screenshots
public/             Cloudflare Pages sync output
android/            Capacitor Android wrapper
test/               headless physics + browser validation
worker.js           Cloudflare Worker entry
```

## Tests

```bash
npm install
npm test
```

Headless Matter.js checks cover:

- terrain purity, flat spawn, chunk continuity, no impassable walls
- throttle driving: distance, upright ride, ground clearance, no false crashes
- reverse: capped speed, stable (no flip), no crash
- drop / flip crash detection
- pickup spawning and DOM id coverage
- fuel economy (burn rate, can cadence, projected dry distance)
- multi-seed full-throttle runs (>4km without flip/crash)

## Deploy

```bash
npm run deploy:pages   # sync → Cloudflare Pages (turbo-hills)
npm run cap:sync       # sync → Capacitor Android project
```

## License

MIT — see [LICENSE](LICENSE).
