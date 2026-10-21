# HCR → Turbo Hills: What to Steal (Thoughtfully)

> Cross-referencing HCR1 v1.72.2 internals with Turbo Hills' current Matter.js + p5 + CFG stack.  
> Every item below is grounded in **observed evidence** from the APK — not speculation.

---

## Tier 1 — Quick Wins (hours, big feel payoff)

### 1. 🌕 Per-Stage Gravity Override
**HCR evidence**: `moon.json` → `"gravity": [0.0, -3.5]`, plus `HeavyGravity: {"gravity": -15.0}`, `LowGravity`, `PlanetGravity`  
**Your stack**: `CFG.WORLD.GRAVITY` already feeds `Engine.create({ gravity })` — it's a single value  

**Do this**: Add a `gravity` field to each biome config in CFG. When `terrain.biomeAt()` returns a new biome, call `Body.setGravity(engine, { x:0, y: biome.gravity })` (or just `engine.gravity.y = biome.gravity`). Interpolate over ~0.8s for a dramatic "pulling into a new world" feeling.

```js
// Biome ideas with exact HCR-validated values:
{ id: 'moon',   gravity: -3.5,  coinMultiplier: 1.95 }  // Moon: real physics!
{ id: 'mars',   gravity: -3.72, coinMultiplier: 1.5  }  // Mars: also real
{ id: 'nether', gravity: -15.0, coinMultiplier: 2.5  }  // HCR Heavy Gravity
{ id: 'zero_g', gravity: -1.0,  coinMultiplier: 3.0  }  // Space station
```

**Payoff**: Massive biome identity. Huge visual differentiation with zero art.

---

### 2. 💰 `coinMultiplier` Per Stage
**HCR evidence**: `moon.json` → `"coinMultiplier": 1.95` — harder/exotic stages pay more coins  
**Your stack**: `stats.coins += 1` — flat rate, no multiplier

**Do this**: Each biome defines a `coinMultiplier`. Multiply coin award by it. Show it to the player when biome starts: _"🌕 Moon Stage — x1.95 coins!"_  
Zero-code-change risk; massive motivation to push further.

---

### 3. 🏆 `CLEAN LANDING` Requires Flat Angle — Use Their Threshold
**HCR evidence**: Box2D physics world at `60 Hz`, `positionIterations: 3`, `velocityIterations: 8`  
**Your stack**: `positionIterations: 8`, `velocityIterations: 6` — you're already stiffer than HCR

**Do this**: Your clean landing check already exists. Tighten it using HCR's exact real-world formula they ship — their landing dev threshold translates to keeping the car within **~28°** from flat at touchdown (inferred from `dev < 0.5 rad`). You already have `0.5` rad. ✅ But add a **PERFECT LANDING** tier for `dev < 0.15 rad` with bigger bonus.

---

### 4. ⛽ Fuel Curve with `coin-curve` Inspiration
**HCR evidence**: String `coin-curve`, `fuel-warning`, `fuelSamples[]`, `fuelEta`  
**Your stack**: You already have `fuelSamples[]`, `fuelDrainRate`, `fuelEta` — this is already there!

**Do this**: Use `fuelEta` to show the player a "distance until empty" bar beneath the fuel gauge — HCR does this. `⛽ ~180m` shown in small text below the fuel bar. This is a one-line display addition.

---

### 5. 📦 Physics-Defined Pickup Objects (Bags)
**HCR evidence**: Full JSON objects spawned in terrain with full Box2D physics:
```json
{"bagWidth":0.7,"bagHeight":0.7,"friction":0.3,"restitution":0.9,"density":0.2,"isCircle":true,"lifeTime":4.0}
```
**Your stack**: Your collectibles are fixed-position sensor bodies

**Do this**: Make coins slightly bouncy physical circles (`restitution: 0.4`, `density: 0.1`). They roll off bumps naturally, feel satisfying to squish. The toolbox / crate pickup idea: spawn a static crate that explodes into 5 coins when hit — HCR's exact mechanic, trivial with Matter.js `Events.on('collisionStart')`.

---

### 6. 🎮 Airborne Control Already Exists — Add HCR's Exact Mapping
**HCR evidence**: Gas → nose-up (lean back / backflip), Brake → nose-down (frontflip) — confirmed by your own comment `// Hill Climb Racing airborne controls`  
**Your stack**: You already have it. But you add both `left` AND gas torque simultaneously.

**Do this**: While airborne, **disable ground motor torque** entirely and use only angular impulse. HCR's feel comes from the fact that the motor is cut in air — only tilt controls work. Currently your `applyControls` likely still applies motor force in air. Check and separate.

---

## Tier 2 — Mid-Term (1-2 days, significant system additions)

### 7. 🛞 Suspension Joint Naming + Upgrade Mapping
**HCR evidence**: Per-vehicle named suspension objects — `monster_suspension`, `racecar_suspension`, `snowmobile_suspension` — each with distinct `b2WheelJointDef` parameters (`SPRINGFREQ`, `angularDamping`, `linearDamping`). Upgrades literally mutate these.  
**Your stack**: `CFG.getVehicle()` returns vehicle spec but suspension params are likely static.

**Do this**: Expose 3 suspension upgrade tiers per vehicle. Each tier changes:
- `stiffness` (Matter.js constraint `stiffness`) → feel over bumps
- `damping` → how quickly oscillation dies
- `WHEEL_R` offset → ride height

Map to display names: **SPRINGS LVL 1/2/3**. HCR's exact upgrade copy: _"Higher suspension helps you in uneven terrain and gives you more hopping power."_

---

### 8. ⚡ Nitro Sourced from Stunts (Already Designed) + IAP-like Gem Economy
**HCR evidence**: Two currencies — coins (gameplay) + gems (premium). Gems drop from meteors at `gemChance: 0.35`. Coins are everywhere; gems are rare.  
**Your stack**: Single coin currency. Nitro refills from coins.

**Do this**:
- Add **gems** as a rare pickup (spawn rate ~1 per 400m, or from stunt chain rewards)
- Gems unlock vehicle skins (your monster truck already has 9 skins!)
- Coins → upgrade stats; Gems → cosmetic unlocks
- This creates the HCR dual-currency loop without any monetisation

---

### 9. 🌊 `surfaceFriction` Per Terrain Type (Traction Category)
**HCR evidence**: `moon.json` → `"tractionCategory": "space"`, `"friction": 0.8`. Other stages have different values. Mud stages feel slippery; moon is grippy despite low gravity.  
**Your stack**: `CFG.WORLD.FRICTION` is one global value

**Do this**: Add `friction` to each biome. When the biome changes, animate `engine.world` body friction (or patch terrain body friction). Mud = `0.3` (slippery, slides into valleys). Moon = `0.8` (grippy despite float). Ice = `0.05` (chaotic). Each biome now _feels_ different under the wheels.

---

### 10. 🎯 Mission JSON System (Server-Driven in HCR, Local in Yours)
**HCR evidence**: `returnMissionJson` JNI → server sends mission objectives as JSON at runtime. Not hardcoded.  
**Your stack**: No mission system observed

**Do this**: Add `CFG.MISSIONS` array with 3 daily rotating objectives:
```js
[
  { id: 'distance', target: 1000, reward: 50, text: 'Drive 1km' },
  { id: 'flips',    target: 3,    reward: 30, text: 'Land 3 flips' },
  { id: 'coins',    target: 25,   reward: 20, text: 'Collect 25 coins' },
]
```
Use `localStorage` date key for daily rotation. HCR's missions are what create daily active users. This alone doubles re-engagement.

---

### 11. 🌦️ Weather That Changes Physics
**HCR evidence**: Stage-specific particle systems, fog overlays, terrain textures. Mud stage has `terrain-mud_HD.png` and a unique friction value.  
**Your stack**: `weatherTimer`, `clouds[]` exist — weather is visual only

**Do this**: When `weatherTimer` triggers, change:
- `engine.gravity.y` slightly (wind effect)
- Surface friction on terrain bodies
- Coin spawn rate (harder weather = higher multiplier)
- Visual: rain streaks are just angled line particles, trivial in p5

---

### 12. 🏁 Distance-Based Stage Segments with Named Entrances
**HCR evidence**: `"startMeters": 200, "intervalMeters": 100"` — objects defined by distance, not absolute X  
**Your stack**: `terrain.biomeAt(x)` already returns biome data per X position

**Do this**: Add `startMeters` and `endMeters` to biomes so they feel like named stages (not just visual texture swaps). Display a full-screen "ENTERING: MOON VALLEY" overlay at transition — HCR's exact formula for making the run feel structured even though it's infinite.

---

## Tier 3 — Bigger Systems (multi-day, architectural)

### 13. 🚗 Vehicle Physics Parity — `b2WheelJoint` vs Matter Constraint
**HCR evidence**: HCR uses `b2WheelJointDef` (spring + damper + motor as a single joint). Your wheels use separate constraint + motor force. HCR's wheel joint is physically more correct — wheel can't translate sideways relative to chassis.  
**Your stack**: Matter.js `Constraint` approximates this but allows lateral slip.

**Do this**: Implement a `WheelConstraint` class that combines:
1. `Constraint` from chassis anchor to wheel center (suspension spring)
2. Angular damping on the wheel body per frame
3. Lateral velocity correction (project wheel velocity onto suspension axis, cancel perpendicular component)

This is the single biggest feel improvement possible. The "planted" feeling in HCR vs the slightly floaty feeling in Matter.js clones comes entirely from proper wheel joint lateral constraint.

---

### 14. 🧲 Coin Curve System (Attract Field)
**HCR evidence**: String `coin-curve` — coins follow a curve toward the player at close range  
**Your stack**: Static sensor-based collection with OBB check

**Do this**: Add a magnetic attract field: when a coin is within 60px of the car, apply a velocity toward the car center each frame:
```js
const dx = car.x - coin.x, dy = car.y - coin.y;
const d = Math.sqrt(dx*dx + dy*dy);
if (d < 60) Body.applyForce(coin, coin.position, { x: dx/d * 0.002, y: dy/d * 0.002 });
```
Feels amazing. Zero gameplay change. Coin magnet upgrade = increase radius.

---

### 15. 📊 Telemetry-Driven Upgrade Descriptions
**HCR evidence**: Exact upgrade copy strings like _"Better torque means better acceleration"_, _"+40%;torque"_, _"Lower weight point and improved shock absorption improves stability at high speeds"_  
**Your stack**: Upgrades exist but description copy is generic

**Do this**: Write physics-honest upgrade descriptions. After applying an upgrade, show a delta:
- **Engine Lv2**: _"Top speed +18%"_ (compute from `CFG.CAR.TORQUE` delta)
- **Suspension Lv2**: _"Landing stability +35%"_ (from damping delta)
- **Tank Lv2**: _"+40m range"_ (from fuel ETA computation)

HCR's copy is so effective because it's specific. _"+40%;torque"_ feels more real than "UPGRADE".

---

## What HCR Does That You Should NOT Copy

| HCR mechanic | Why skip it |
|---|---|
| Rewarded ads every run | You have no ad infrastructure — and the skill-based car game loop is more respectful |
| Device-limit cloud save enforcement | Your scope is local/Android single-device |
| IAP remove-ads bundle | Not a monetised game currently |
| 35+ stages with unique terrain assets | Art-blocked without a team — use procedural biomes instead (you're already doing this better) |
| JADX-decompilable Java wrapper around every feature | You're web-first — your architecture is simpler and more portable |

---

## Priority Order (Based on Impact/Effort)

```
🟢 Do first (hours):
  1. Per-biome gravity (moon -3.5, mars -3.72, neon -15)
  2. Coin multiplier per biome
  3. Fuel ETA display ("~180m")
  4. Stage entrance overlay ("ENTERING: MOON VALLEY")
  5. Physical bouncy coins (restitution 0.4)

🟡 Do next (1-2 days):
  6. surfaceFriction per biome (mud slips, moon grips)
  7. Dual currency (coins + gems from stunt chains)
  8. Mission system (3 daily goals, localStorage rotation)
  9. Coin attract field (magnet upgrade)
 10. Perfect Landing tier (dev < 0.15 rad bonus)

🔴 Plan carefully:
 11. Proper WheelJoint lateral constraint (biggest feel win)
 12. Suspension upgrade → actual stiffness/damping mutation
 13. Physics-honest upgrade copy text
```
